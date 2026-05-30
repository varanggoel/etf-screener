import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { and, or, inArray, lte, gte, eq, gt, ilike } from 'drizzle-orm';
import { getCached, setCached } from '@/lib/cache';
import { getInavMap } from '@/lib/nse';
import { getBatchReturns } from '@/lib/returns';

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return isNaN(n) ? null : n;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const q = (searchParams.get('q') ?? '').trim();
  const categories = searchParams.getAll('category');
  const amcs = searchParams.getAll('amc');
  const expenseMax = parseFloat(searchParams.get('expenseMax') ?? '2') / 100;
  const aumMin = parseFloat(searchParams.get('aumMin') ?? '0');
  const indexTracked = searchParams.get('indexTracked') ?? '';
  const dividendOnly = searchParams.get('dividend') === '1';
  const yieldMin = parseFloat(searchParams.get('yieldMin') ?? '0'); // percent
  const prem = searchParams.get('prem') ?? ''; // 'premium' | 'discount' | ''
  const ret1yMin = searchParams.has('ret1yMin') ? parseFloat(searchParams.get('ret1yMin')!) : null;
  const ret1yMax = searchParams.has('ret1yMax') ? parseFloat(searchParams.get('ret1yMax')!) : null;
  const ret3yMin = searchParams.has('ret3yMin') ? parseFloat(searchParams.get('ret3yMin')!) : null;
  const ret3yMax = searchParams.has('ret3yMax') ? parseFloat(searchParams.get('ret3yMax')!) : null;

  const sort = searchParams.get('sort') ?? 'aum_cr';
  const sortDir = searchParams.get('sortDir') ?? 'desc';
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1'));
  const pageSize = 25;

  if (!process.env.DATABASE_URL) {
    console.error('/api/etfs: DATABASE_URL is not set');
    return NextResponse.json(
      { data: [], total: 0, page, pageSize, error: 'Database is not configured (DATABASE_URL missing).' },
      { status: 200 }
    );
  }

  const cacheKey = `screener:${searchParams.toString()}`;
  const cached = await getCached(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    // ---- SQL-level filters (cheap, indexable) ----
    // Only currently NSE-listed ETFs (delisted symbols are kept in the DB but hidden).
    const conditions = [eq(etfs.delisted, false)];
    if (q) {
      const like = `%${q}%`;
      const searchCond = or(ilike(etfs.ticker, like), ilike(etfs.name, like), ilike(etfs.shortName, like));
      if (searchCond) conditions.push(searchCond);
    }
    if (categories.length) conditions.push(inArray(etfs.category, categories));
    if (amcs.length) conditions.push(inArray(etfs.amc, amcs));
    if (expenseMax < 0.02) conditions.push(lte(etfs.expenseRatio, expenseMax.toString()));
    if (aumMin > 0) conditions.push(gte(etfs.aumCr, aumMin.toString()));
    if (indexTracked) conditions.push(eq(etfs.indexTracked, indexTracked));
    if (dividendOnly) conditions.push(gt(etfs.divYield, '0'));
    if (yieldMin > 0) conditions.push(gte(etfs.divYield, (yieldMin / 100).toString()));

    // Fetch the full matching set (≤ ~400 rows) so computed-field filters and
    // pagination stay correct.
    const rows = await db.select().from(etfs)
      .where(conditions.length ? and(...conditions) : undefined);

    // ---- Enrichment: live iNAV + batched returns ----
    const [inavMap, batchReturns] = await Promise.all([
      getInavMap(),
      getBatchReturns(),
    ]);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let enriched = rows.map((r: any) => {
      const t = r.ticker.toUpperCase();
      const live = inavMap[t];
      const br = batchReturns[t];
      const inav = live?.inav ?? num(r.inavValue);
      const premiumDiscountPct = live?.premiumDiscountPct ?? null;
      const oneYearReturn = live?.oneYearReturn ?? br?.oneYear ?? null;
      const threeYearReturn = br?.threeYear ?? null;
      return {
        ...r,
        inav,
        premiumDiscountPct,
        oneYearReturn,
        threeYearReturn,
        trackingError: num(r.trackingError),
      };
    });

    // ---- In-memory filters on computed fields ----
    if (prem === 'premium') enriched = enriched.filter(e => e.premiumDiscountPct != null && e.premiumDiscountPct > 0);
    else if (prem === 'discount') enriched = enriched.filter(e => e.premiumDiscountPct != null && e.premiumDiscountPct < 0);
    if (ret1yMin != null) enriched = enriched.filter(e => e.oneYearReturn != null && e.oneYearReturn >= ret1yMin);
    if (ret1yMax != null) enriched = enriched.filter(e => e.oneYearReturn != null && e.oneYearReturn <= ret1yMax);
    if (ret3yMin != null) enriched = enriched.filter(e => e.threeYearReturn != null && e.threeYearReturn >= ret3yMin);
    if (ret3yMax != null) enriched = enriched.filter(e => e.threeYearReturn != null && e.threeYearReturn <= ret3yMax);

    // ---- Sort ----
    const sortKey: Record<string, (e: typeof enriched[number]) => number | string> = {
      aum_cr: e => num(e.aumCr) ?? -Infinity,
      expense_ratio: e => num(e.expenseRatio) ?? Infinity,
      pe_ratio: e => num(e.peRatio) ?? Infinity,
      name: e => (e.name ?? '').toString().toLowerCase(),
      one_year_return: e => e.oneYearReturn ?? -Infinity,
      three_year_return: e => e.threeYearReturn ?? -Infinity,
      premium_discount: e => e.premiumDiscountPct ?? -Infinity,
    };
    const keyFn = sortKey[sort] ?? sortKey.aum_cr;
    enriched.sort((a, b) => {
      const av = keyFn(a);
      const bv = keyFn(b);
      let cmp: number;
      if (typeof av === 'string' || typeof bv === 'string') cmp = String(av).localeCompare(String(bv));
      else cmp = (av as number) - (bv as number);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    // ---- Paginate ----
    const total = enriched.length;
    const start = (page - 1) * pageSize;
    const data = enriched.slice(start, start + pageSize);

    const response = { data, total, page, pageSize };
    await setCached(cacheKey, response, 300);
    return NextResponse.json(response);
  } catch (e) {
    console.error('/api/etfs failed:', e);
    return NextResponse.json(
      { data: [], total: 0, page, pageSize, error: 'Failed to load ETFs.' },
      { status: 200 }
    );
  }
}

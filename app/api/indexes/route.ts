import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { isNotNull, and, eq } from 'drizzle-orm';
import { getCached, setCached } from '@/lib/cache';

// Distinct indices tracked and AMCs (active ETFs only), for the screener's dropdowns.
export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ indexes: [], amcs: [] });
  }
  const cached = await getCached<{ indexes: string[]; amcs: string[]; categories: string[] }>('facets:v6');
  if (cached) return NextResponse.json(cached);

  try {
    const [idxRows, amcRows, catRows] = await Promise.all([
      db.selectDistinct({ indexTracked: etfs.indexTracked }).from(etfs)
        .where(and(isNotNull(etfs.indexTracked), eq(etfs.delisted, false))),
      db.selectDistinct({ amc: etfs.amc }).from(etfs)
        .where(and(isNotNull(etfs.amc), eq(etfs.delisted, false))),
      db.selectDistinct({ category: etfs.category }).from(etfs)
        .where(and(isNotNull(etfs.category), eq(etfs.delisted, false))),
    ]);

    const AMC_PREFIXES = [
      'aditya birla', 'axis ', 'bajaj finserv', 'baroda', 'dsp ', 'edelweiss',
      'hdfc ', 'icici prudential', 'kotak ', 'lic mf', 'mirae asset', 'motilal oswal',
      'nippon india', 'sbi ', 'tata ', 'uti ', 'zerodha', 'shriram', 'groww',
      'bandhan', 'whiteoak', 'navi ', 'trust mf', 'bajaj ', 'helios', 'samco',
      'quantum ', 'invesco', 'pgim', '360 one', 'canara robeco', 'franklin',
    ];
    const GENERIC_TERMS = new Set(['commodity', 'gold', 'silver', 'index', 'liquid', 'shariah', 'equity index']);

    // Normalise commodity duplicates before deduplication
    const GOLD_VARIANTS = new Set([
      'gold', 'commodity - gold', 'commodity gold', 'commodity-gold', 'commodity   gold',
      'commoditygold', 'domestic price of gold', 'domestic price of physical gold',
    ]);
    const SILVER_VARIANTS = new Set([
      'silver', 'commodity - silver', 'commodity-silver', 'commoditysilver',
      'domestic price of silver', 'domestic price of physical silver',
      'physical price of silver',
    ]);

    const normaliseIndex = (v: string): string | null => {
      if (!v || v.length < 4) return null;
      const lower = v.toLowerCase().replace(/\s+/g, ' ').trim();
      if (GOLD_VARIANTS.has(lower)) return 'Gold Price (Domestic)';
      if (SILVER_VARIANTS.has(lower)) return 'Silver Price (Domestic)';
      if (GENERIC_TERMS.has(lower)) return null;
      if (AMC_PREFIXES.some(p => lower.startsWith(p))) return null;
      return v.trim();
    };

    const indexes = Array.from(
      new Set(
        idxRows
          .map(r => normaliseIndex((r.indexTracked ?? '').trim()))
          .filter((v): v is string => v !== null)
      )
    ).sort((a, b) => a.localeCompare(b));
    const amcs = Array.from(
      new Set(amcRows.map(r => (r.amc ?? '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    const categories = Array.from(
      new Set(catRows.map(r => (r.category ?? '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    const payload = { indexes, amcs, categories };
    await setCached('facets:v6', payload, 3600);
    return NextResponse.json(payload);
  } catch (e) {
    console.error('/api/indexes failed:', e);
    return NextResponse.json({ indexes: [], amcs: [] });
  }
}

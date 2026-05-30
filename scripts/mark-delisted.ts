import { config } from 'dotenv';
config({ path: '.env.local' });
import { db } from '../lib/db';
import { etfs } from '../drizzle/schema';
import { fetchNSEEtfsWithInav, fetchNSEEtfCsv } from '../lib/nse';
import { inArray, notInArray, sql } from 'drizzle-orm';

/**
 * Marks ETFs not currently listed on NSE as delisted (reversible flag) so the
 * screener only shows tradeable funds. Source of truth = union of NSE's
 * official ETF security CSV and the live /api/etf list.
 */
(async () => {
  // CSV is the authoritative source — if it fails, abort entirely to avoid mass-delisting.
  let csv: Awaited<ReturnType<typeof fetchNSEEtfCsv>>;
  try {
    csv = await fetchNSEEtfCsv();
    console.log(`NSE CSV fetched: ${csv.length} symbols`);
  } catch (e) {
    console.error('NSE CSV fetch failed — aborting to avoid mass-delisting:', (e as Error).message);
    process.exit(1);
  }

  if (csv.length < 200) {
    console.error(`Refusing to run: NSE CSV returned only ${csv.length} symbols (expected 200+). Aborting.`);
    process.exit(1);
  }

  const api = await fetchNSEEtfsWithInav().catch(() => []);
  console.log(`NSE live API: ${api.length} symbols`);

  const listed = new Set<string>();
  for (const r of csv) listed.add(r.symbol.toUpperCase());
  for (const r of api) listed.add(r.symbol.toUpperCase());

  const listedArr = Array.from(listed);
  const all = await db.select({ ticker: etfs.ticker }).from(etfs);
  const toDelist = all.map(r => r.ticker).filter(t => !listed.has(t.toUpperCase()));

  // Re-list anything that is back in NSE's list, delist anything that isn't.
  await db.update(etfs).set({ delisted: false }).where(inArray(etfs.ticker, listedArr));
  await db.update(etfs).set({ delisted: true }).where(notInArray(etfs.ticker, listedArr));

  const [{ count: active }] = await db.select({ count: sql<number>`count(*)::int` }).from(etfs).where(sql`delisted = false`);
  const [{ count: dead }] = await db.select({ count: sql<number>`count(*)::int` }).from(etfs).where(sql`delisted = true`);

  console.log(`NSE-listed symbols: ${listed.size}`);
  console.log(`Marked delisted:    ${toDelist.length}`);
  console.log(`Active ETFs now:    ${active}`);
  console.log(`Delisted ETFs now:  ${dead}`);
  console.log('Delisted:', toDelist.sort().join(', '));
  process.exit(0);
})().catch(e => { console.error('ERR', e); process.exit(1); });

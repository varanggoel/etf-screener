import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { fetchAmfiAaumMap, applyAumUpdates } from '../lib/amfi';
import { eq } from 'drizzle-orm';

const db = drizzle(neon(process.env.DATABASE_URL!));

/**
 * Fills `etfs.aum_cr` from AMFI's scheme-wise quarterly Average AUM, matched by
 * AMFI code. AMFI is the only official free source of per-scheme AUM for Indian
 * ETFs (Yahoo/NSE do not expose it). Run quarterly after AMFI publishes.
 */
async function loadAum() {
  console.log('Fetching AMFI scheme-wise AAUM…');
  const aaum = await fetchAmfiAaumMap();
  console.log(`AAUM map: ${aaum.size} schemes`);

  const all = await db.select({ ticker: etfs.ticker, amfiCode: etfs.amfiCode })
    .from(etfs).where(eq(etfs.delisted, false));

  const updates: { ticker: string; aumCr: number }[] = [];
  let noCode = 0, noMatch = 0;
  for (const etf of all) {
    if (!etf.amfiCode) { noCode++; continue; }
    const aum = aaum.get(etf.amfiCode);
    if (aum == null) { noMatch++; continue; }
    updates.push({ ticker: etf.ticker, aumCr: aum });
  }

  // Single bulk UPDATE (one round-trip) — far more reliable than N HTTP calls.
  const updated = await applyAumUpdates(db, updates);

  console.log(`\nDone: ${updated} updated, ${noMatch} no AAUM match, ${noCode} missing amfiCode`);
  process.exit(0);
}

loadAum().catch(e => { console.error(e); process.exit(1); });

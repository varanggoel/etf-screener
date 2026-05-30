import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs, navHistory } from '../drizzle/schema';
import { parseAMFINav } from '../lib/amfi';
import { eq } from 'drizzle-orm';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

/** Loads the latest AMFI NAV snapshot into nav_history for ETFs with an amfiCode. */
async function loadNav() {
  console.log('Fetching latest AMFI NAV snapshot...');
  const records = await parseAMFINav();
  const byCode = new Map(records.map(r => [r.amfiCode, r]));
  console.log(`AMFI returned ${records.length} scheme NAVs`);

  const all = await db.select({ ticker: etfs.ticker, amfiCode: etfs.amfiCode })
    .from(etfs).where(eq(etfs.delisted, false));

  let updated = 0, missing = 0;
  for (const etf of all) {
    const rec = etf.amfiCode ? byCode.get(etf.amfiCode) : undefined;
    if (!rec) { missing++; continue; }
    await db.insert(navHistory)
      .values({ ticker: etf.ticker, date: rec.date, nav: rec.nav.toFixed(4) })
      .onConflictDoUpdate({ target: [navHistory.ticker, navHistory.date], set: { nav: rec.nav.toFixed(4) } });
    updated++;
  }
  console.log(`Done: ${updated} NAVs written, ${missing} without an AMFI match`);
  process.exit(0);
}

loadNav().catch(e => { console.error(e); process.exit(1); });

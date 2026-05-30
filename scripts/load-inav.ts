import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { fetchNSEEtfsWithInav } from '../lib/nse';
import { eq } from 'drizzle-orm';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

async function loadInav() {
  console.log('Fetching iNAV data from NSE...');
  const nseRecords = await fetchNSEEtfsWithInav();
  console.log(`Got ${nseRecords.length} records from NSE`);

  const inavMap = new Map<string, number>();
  for (const r of nseRecords) {
    const val = parseFloat(r.nav ?? '');
    if (r.symbol && !isNaN(val) && val > 0) {
      inavMap.set(r.symbol.toUpperCase(), val);
    }
  }

  const allEtfs = await db.select({ ticker: etfs.ticker }).from(etfs);
  let updated = 0, skipped = 0;
  const now = new Date();

  for (const etf of allEtfs) {
    const inav = inavMap.get(etf.ticker.toUpperCase());
    if (inav) {
      await db.update(etfs)
        .set({ inavValue: inav.toFixed(4), inavUpdatedAt: now })
        .where(eq(etfs.ticker, etf.ticker));
      updated++;
    } else {
      skipped++;
    }
  }

  console.log(`Done: ${updated} updated, ${skipped} no iNAV data`);
  process.exit(0);
}

loadInav().catch(console.error);

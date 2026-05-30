import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { fetchYahooMetadata } from '../lib/yahoo';
import { eq } from 'drizzle-orm';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

/**
 * Enriches the `etfs` table with the metadata Yahoo actually carries for Indian
 * ETFs: PE ratio, trailing dividend yield, and 52-week high/low. AUM comes from
 * AMFI instead (see scripts/load-aum.ts) — Yahoo does not expose net assets for
 * .NS ETFs. Expense ratio, inception date and tracking error have no reliable
 * free source and are left untouched.
 */
async function loadMetadata() {
  const all = await db.select({ ticker: etfs.ticker, yahooTicker: etfs.yahooTicker })
    .from(etfs).where(eq(etfs.delisted, false));
  console.log(`Loading Yahoo metadata for ${all.length} active ETFs...`);

  let updated = 0, empty = 0, failed = 0;
  for (let i = 0; i < all.length; i += 5) {
    const batch = all.slice(i, i + 5);
    await Promise.all(batch.map(async (etf) => {
      try {
        const m = await fetchYahooMetadata(etf.yahooTicker);
        if (!m) { failed++; return; }
        const set: Record<string, unknown> = { metadataUpdatedAt: new Date() };
        if (m.trailingPE != null) set.peRatio = m.trailingPE.toFixed(2);
        if (m.trailingAnnualDividendYield != null) set.divYield = m.trailingAnnualDividendYield.toFixed(4);
        if (m.fiftyTwoWeekHigh != null) set.fiftyTwoWeekHigh = m.fiftyTwoWeekHigh.toFixed(2);
        if (m.fiftyTwoWeekLow != null) set.fiftyTwoWeekLow = m.fiftyTwoWeekLow.toFixed(2);
        // AUM is sourced from AMFI (load-aum.ts), not Yahoo.
        if (Object.keys(set).length > 1) {
          await db.update(etfs).set(set).where(eq(etfs.ticker, etf.ticker));
          updated++;
        } else {
          empty++;
        }
      } catch (e) {
        console.error(`✗ ${etf.ticker}: ${(e as Error).message}`);
        failed++;
      }
    }));
    if (i + 5 < all.length) await new Promise(r => setTimeout(r, 1500));
    if (i % 50 === 0) console.log(`  …${i}/${all.length}`);
  }

  console.log(`\nDone: ${updated} updated, ${empty} no usable metadata, ${failed} failed`);
  process.exit(0);
}

loadMetadata().catch(e => { console.error(e); process.exit(1); });

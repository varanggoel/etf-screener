import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs, priceHistory } from '../drizzle/schema';
import { fetchYahooHistory } from '../lib/yahoo';
import { eq } from 'drizzle-orm';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

// Range to load, from CLI: `tsx scripts/load-prices.ts 5y` (default 1y).
// 1y → daily bars; 3y/5y → weekly bars (enough for 1Y/3Y/5Y return anchors).
const RANGE = process.argv[2] ?? '1y';

async function loadPrices() {
  const allEtfs = await db.select({ ticker: etfs.ticker, yahooTicker: etfs.yahooTicker })
    .from(etfs).where(eq(etfs.delisted, false));
  console.log(`Loading ${RANGE} price history for ${allEtfs.length} ETFs...`);

  let success = 0, failed = 0;

  for (let i = 0; i < allEtfs.length; i += 5) {
    const batch = allEtfs.slice(i, i + 5);
    await Promise.all(batch.map(async (etf) => {
      try {
        const { bars } = await fetchYahooHistory(etf.yahooTicker, RANGE);
        for (const bar of bars) {
          await db.insert(priceHistory).values({
            ticker: etf.ticker,
            date: bar.time,
            open: bar.open?.toFixed(2),
            high: bar.high?.toFixed(2),
            low: bar.low?.toFixed(2),
            close: bar.close.toFixed(2),
            volume: bar.volume,
          }).onConflictDoUpdate({
            target: [priceHistory.ticker, priceHistory.date],
            set: {
              open: bar.open?.toFixed(2),
              high: bar.high?.toFixed(2),
              low: bar.low?.toFixed(2),
              close: bar.close.toFixed(2),
              volume: bar.volume,
            },
          });
        }
        console.log(`✓ ${etf.ticker}: ${bars.length} bars`);
        success++;
      } catch (e) {
        console.error(`✗ ${etf.ticker}: ${(e as Error).message}`);
        failed++;
      }
    }));
    if (i + 5 < allEtfs.length) await new Promise(r => setTimeout(r, 2000));
  }

  console.log(`\nDone: ${success} succeeded, ${failed} failed`);
  process.exit(0);
}

loadPrices().catch(console.error);

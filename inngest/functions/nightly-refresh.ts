import { inngest } from '../client';
import { db } from '@/lib/db';
import { etfs, priceHistory, navHistory } from '@/drizzle/schema';
import { redis } from '@/lib/cache';
import { fetchYahooHistory, fetchYahooMetadata } from '@/lib/yahoo';
import { parseAMFINav, fetchAmfiAaumMap, applyAumUpdates } from '@/lib/amfi';
import { fetchNSEEtfsWithInav, fetchNSEEtfCsv } from '@/lib/nse';
import { eq, inArray, notInArray } from 'drizzle-orm';

async function upsertPriceHistory(ticker: string, bars: Array<{ time: string; open: number; high: number; low: number; close: number; volume: number }>) {
  if (!bars.length) return;
  for (const bar of bars) {
    await db.insert(priceHistory).values({
      ticker,
      date: bar.time,
      open: bar.open.toFixed(2),
      high: bar.high.toFixed(2),
      low: bar.low.toFixed(2),
      close: bar.close.toFixed(2),
      volume: bar.volume,
    }).onConflictDoUpdate({
      target: [priceHistory.ticker, priceHistory.date],
      set: {
        open: bar.open.toFixed(2),
        high: bar.high.toFixed(2),
        low: bar.low.toFixed(2),
        close: bar.close.toFixed(2),
        volume: bar.volume,
      },
    });
  }
}

export const nightlyRefresh = inngest.createFunction(
  {
    id: 'nightly-refresh',
    name: 'Nightly ETF Data Refresh',
    triggers: [{ cron: 'TZ=Asia/Kolkata 30 1 * * *' }],
  } as any,
  async ({ step }: { step: any }) => {
    // Keep the listed/delisted set in sync with NSE (source of truth = official
    // ETF CSV ∪ live /api/etf). Guard against an NSE outage wiping the list.
    await step.run('reconcile-listings', async () => {
      const [csv, api] = await Promise.all([
        fetchNSEEtfCsv().catch(() => []),
        fetchNSEEtfsWithInav().catch(() => []),
      ]);
      const listed = new Set<string>();
      for (const r of csv) listed.add(r.symbol.toUpperCase());
      for (const r of api) listed.add(r.symbol.toUpperCase());
      if (listed.size < 100) {
        console.error(`reconcile-listings: only ${listed.size} symbols from NSE — skipping to avoid mass-delisting`);
        return { skipped: true, listed: listed.size };
      }
      const listedArr = Array.from(listed);
      await db.update(etfs).set({ delisted: false }).where(inArray(etfs.ticker, listedArr));
      await db.update(etfs).set({ delisted: true }).where(notInArray(etfs.ticker, listedArr));
      return { listed: listed.size };
    });

    const allEtfs = await step.run('fetch-etf-list', async () => {
      return db.select().from(etfs).where(eq(etfs.delisted, false));
    });

    for (let i = 0; i < allEtfs.length; i += 10) {
      const batch = allEtfs.slice(i, i + 10);
      await step.run(`refresh-prices-batch-${i}`, async () => {
        await Promise.all(batch.map(async (etf: any) => {
          try {
            const { bars } = await fetchYahooHistory(etf.yahooTicker, '1y');
            await upsertPriceHistory(etf.ticker, bars);
            await redis.del(`history:${etf.ticker}:1y`);
          } catch (e) {
            console.error(`Price refresh failed: ${etf.ticker}`, e);
          }
        }));
        await new Promise(r => setTimeout(r, 2000));
      });
    }

    // Refresh Yahoo metadata (PE, dividend yield, 52-week high/low) in batches.
    for (let i = 0; i < allEtfs.length; i += 10) {
      const batch = allEtfs.slice(i, i + 10);
      await step.run(`refresh-metadata-batch-${i}`, async () => {
        await Promise.all(batch.map(async (etf: any) => {
          try {
            const m = await fetchYahooMetadata(etf.yahooTicker);
            if (!m) return;
            const set: Record<string, unknown> = { metadataUpdatedAt: new Date() };
            if (m.trailingPE != null) set.peRatio = m.trailingPE.toFixed(2);
            if (m.trailingAnnualDividendYield != null) set.divYield = m.trailingAnnualDividendYield.toFixed(4);
            if (m.fiftyTwoWeekHigh != null) set.fiftyTwoWeekHigh = m.fiftyTwoWeekHigh.toFixed(2);
            if (m.fiftyTwoWeekLow != null) set.fiftyTwoWeekLow = m.fiftyTwoWeekLow.toFixed(2);
            // AUM comes from the AMFI AAUM step below, not Yahoo.
            if (Object.keys(set).length > 1) {
              await db.update(etfs).set(set).where(eq(etfs.ticker, etf.ticker));
            }
          } catch (e) {
            console.error(`Metadata refresh failed: ${etf.ticker}`, e);
          }
        }));
        await new Promise(r => setTimeout(r, 1500));
      });
    }

    // AUM from AMFI's scheme-wise quarterly Average AUM (matched by amfiCode).
    // The only official free per-scheme AUM source; refreshed nightly so new
    // quarters get picked up automatically. Never throws the whole job.
    await step.run('refresh-aaum', async () => {
      try {
        const aaum = await fetchAmfiAaumMap();
        const updates: { ticker: string; aumCr: number }[] = [];
        for (const etf of allEtfs) {
          const aum = etf.amfiCode ? aaum.get(etf.amfiCode) : undefined;
          if (aum != null) updates.push({ ticker: etf.ticker, aumCr: aum });
        }
        const updated = await applyAumUpdates(db, updates);
        return { aaumSchemes: aaum.size, updated };
      } catch (e) {
        console.error('refresh-aaum failed:', e);
        return { error: (e as Error).message };
      }
    });

    await step.run('refresh-amfi-nav', async () => {
      const amfiRecords = await parseAMFINav();
      const amfiMap = new Map(amfiRecords.map(r => [r.amfiCode, r]));
      for (const etf of allEtfs) {
        const record = amfiMap.get(etf.amfiCode ?? '');
        if (record) {
          await db.insert(navHistory)
            .values({ ticker: etf.ticker, date: record.date, nav: record.nav.toFixed(4) })
            .onConflictDoUpdate({
              target: [navHistory.ticker, navHistory.date],
              set: { nav: record.nav.toFixed(4) },
            });
        }
      }
      await redis.del('amfi:latest');
    });

    await step.run('refresh-inav', async () => {
      const nseRecords = await fetchNSEEtfsWithInav();
      const inavMap = new Map<string, number>();
      for (const r of nseRecords) {
        const val = parseFloat(r.nav ?? '');
        if (r.symbol && !isNaN(val) && val > 0) inavMap.set(r.symbol.toUpperCase(), val);
      }
      const now = new Date();
      for (const etf of allEtfs) {
        const inav = inavMap.get(etf.ticker.toUpperCase());
        if (inav) {
          await db.update(etfs)
            .set({ inavValue: inav.toFixed(4), inavUpdatedAt: now })
            .where(eq(etfs.ticker, etf.ticker));
        }
      }
    });

    return { refreshed: allEtfs.length, completedAt: new Date().toISOString() };
  }
);

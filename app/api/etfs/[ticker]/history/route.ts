import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs, priceHistory } from '@/drizzle/schema';
import { eq, and, gte, asc, desc } from 'drizzle-orm';
import { getCached, setCached } from '@/lib/cache';
import { fetchYahooHistory } from '@/lib/yahoo';
import { getIntradayTTL } from '@/lib/market';

const RANGE_TO_DAYS: Record<string, number> = {
  '1w': 7, '1m': 31, '3m': 92, '6m': 183, 'ytd': 366,
  '1y': 366, '3y': 1100, '5y': 1830, 'max': 9999,
};

const MIN_BARS: Record<string, number> = {
  '1y': 200, '3y': 100, '5y': 150, 'max': 50,
};

export async function GET(
  req: Request,
  { params }: { params: { ticker: string } }
) {
  const ticker = params.ticker.toUpperCase();
  const { searchParams } = new URL(req.url);
  const range = searchParams.get('range') ?? '1y';

  const [etf] = await db.select().from(etfs).where(eq(etfs.ticker, ticker));
  if (!etf) return NextResponse.json({ error: 'ETF not found' }, { status: 404 });

  // Intraday handled separately
  if (range === '1d') {
    const cacheKey = `intraday:${ticker}`;
    const cached = await getCached(cacheKey);
    if (cached) return NextResponse.json({ ticker, range, isIntraday: true, stale: false, data: cached });

    try {
      const { bars } = await fetchYahooHistory(etf.yahooTicker, '1d');
      await setCached(cacheKey, bars, getIntradayTTL());
      return NextResponse.json({ ticker, range, isIntraday: true, stale: false, data: bars });
    } catch (e) {
      return NextResponse.json({ error: 'Intraday data unavailable', data: [] }, { status: 503 });
    }
  }

  const cacheKey = `history:${ticker}:${range}`;
  const cached = await getCached(cacheKey);
  if (cached) return NextResponse.json({ ticker, range, isIntraday: false, stale: false, data: cached });

  // Try Postgres first
  const days = RANGE_TO_DAYS[range] ?? 366;
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - days);
  const fromStr = fromDate.toLocaleDateString('en-CA');

  const dbRows = await db.select().from(priceHistory)
    .where(and(eq(priceHistory.ticker, ticker), gte(priceHistory.date, fromStr)))
    .orderBy(asc(priceHistory.date));

  const minBars = MIN_BARS[range] ?? 10;
  if (dbRows.length >= minBars) {
    // Verify the data actually covers the requested range, not just that row count is sufficient.
    // Without this check, a DB populated only from 2024 would satisfy the count for a 3y/5y range
    // and never fall through to Yahoo to fetch the older data.
    const gapDays = (new Date(dbRows[0].date + 'T00:00:00').getTime() - new Date(fromStr + 'T00:00:00').getTime()) / 86_400_000;
    const coverageOk = gapDays <= days * 0.15; // allow up to 15% gap (holidays, new listings)

    if (coverageOk) {
      const bars = dbRows.map(r => ({
        time: r.date,
        open: parseFloat(r.open as string),
        high: parseFloat(r.high as string),
        low: parseFloat(r.low as string),
        close: parseFloat(r.close as string),
        volume: r.volume ?? 0,
      }));
      await setCached(cacheKey, bars, 3600);
      return NextResponse.json({ ticker, range, isIntraday: false, stale: false, data: bars });
    }
  }

  // Fetch from Yahoo Finance
  try {
    const { bars } = await fetchYahooHistory(etf.yahooTicker, range);

    // Upsert into Postgres
    for (const bar of bars) {
      await db.insert(priceHistory).values({
        ticker,
        date: bar.time as string,
        open: (bar.open as number).toFixed(2),
        high: (bar.high as number).toFixed(2),
        low: (bar.low as number).toFixed(2),
        close: (bar.close as number).toFixed(2),
        volume: bar.volume as number,
      }).onConflictDoUpdate({
        target: [priceHistory.ticker, priceHistory.date],
        set: {
          open: (bar.open as number).toFixed(2),
          high: (bar.high as number).toFixed(2),
          low: (bar.low as number).toFixed(2),
          close: (bar.close as number).toFixed(2),
          volume: bar.volume as number,
        },
      });
    }

    await setCached(cacheKey, bars, 3600);
    return NextResponse.json({ ticker, range, isIntraday: false, stale: false, data: bars });
  } catch (e) {
    // Serve stale Postgres data
    const staleRows = await db.select().from(priceHistory)
      .where(eq(priceHistory.ticker, ticker))
      .orderBy(desc(priceHistory.date))
      .limit(365);

    if (staleRows.length > 0) {
      const bars = staleRows.reverse().map(r => ({
        time: r.date,
        open: parseFloat(r.open as string),
        high: parseFloat(r.high as string),
        low: parseFloat(r.low as string),
        close: parseFloat(r.close as string),
        volume: r.volume ?? 0,
      }));
      return NextResponse.json({
        ticker, range, isIntraday: false, stale: true,
        message: 'Showing cached data. Live data temporarily unavailable.',
        data: bars,
      });
    }
    return NextResponse.json({ error: 'Price history unavailable', data: [] }, { status: 503 });
  }
}

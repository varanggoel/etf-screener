import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { inArray } from 'drizzle-orm';
import { getCached, setCached } from '@/lib/cache';
import { fetchYahooQuote } from '@/lib/yahoo';
import { getQuoteTTL } from '@/lib/market';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tickersParam = searchParams.get('tickers') ?? '';
  const tickers = tickersParam.split(',').map(t => t.trim().toUpperCase()).filter(Boolean).slice(0, 25);

  if (!tickers.length) return NextResponse.json({ quotes: {} });

  const etfRows = await db.select({ ticker: etfs.ticker, yahooTicker: etfs.yahooTicker })
    .from(etfs)
    .where(inArray(etfs.ticker, tickers));

  const quotes: Record<string, any> = {};

  await Promise.all(etfRows.map(async (etf) => {
    const cached = await getCached<any>(`quote:${etf.ticker}`);
    if (cached) {
      quotes[etf.ticker] = { ...cached, updatedAt: new Date().toISOString() };
      return;
    }
    try {
      const quote = await fetchYahooQuote(etf.yahooTicker);
      await setCached(`quote:${etf.ticker}`, quote, getQuoteTTL());
      quotes[etf.ticker] = { ...quote, updatedAt: new Date().toISOString() };
    } catch (e) {
      console.error('Failed to fetch quote:', etf.ticker, e);
    }
  }));

  return NextResponse.json({ quotes });
}

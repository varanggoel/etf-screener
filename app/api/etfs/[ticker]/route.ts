import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs, navHistory } from '@/drizzle/schema';
import { eq, desc } from 'drizzle-orm';
import { getCached, setCached } from '@/lib/cache';
import { fetchYahooQuote } from '@/lib/yahoo';
import { getQuoteTTL } from '@/lib/market';
import { calculateReturns } from '@/lib/returns';
import { getInavMap } from '@/lib/nse';

export async function GET(
  _req: Request,
  { params }: { params: { ticker: string } }
) {
  const ticker = params.ticker.toUpperCase();

  const [etf] = await db.select().from(etfs).where(eq(etfs.ticker, ticker));
  if (!etf) return NextResponse.json({ error: 'ETF not found' }, { status: 404 });

  // Try Redis for live quote
  let quote = await getCached<any>(`quote:${ticker}`);
  if (!quote) {
    try {
      quote = await fetchYahooQuote(etf.yahooTicker);
      await setCached(`quote:${ticker}`, quote, getQuoteTTL());
    } catch (e) {
      console.error('Failed to fetch live quote:', ticker, e);
      quote = { price: null, change: null, changePct: null, volume: null };
    }
  }

  // Latest NAV
  const [latestNav] = await db.select().from(navHistory)
    .where(eq(navHistory.ticker, ticker))
    .orderBy(desc(navHistory.date))
    .limit(1);

  const latestNAV = latestNav ? parseFloat(latestNav.nav as string) : null;
  const premiumDiscountPct = (quote.price && latestNAV)
    ? ((quote.price - latestNAV) / latestNAV) * 100
    : null;

  // Live indicative NAV (iNAV) from NSE + premium/discount vs the live price.
  const inavMap = await getInavMap();
  const live = inavMap[ticker];
  const inav = live?.inav ?? (etf.inavValue ? parseFloat(etf.inavValue as string) : null);
  const rawInavPct = (quote.price && inav)
    ? ((quote.price - inav) / inav) * 100
    : live?.premiumDiscountPct ?? null;
  // >25% means NSE's iNAV API mapped the wrong fund's value to this ticker
  const inavPremiumDiscountPct = rawInavPct != null && Math.abs(rawInavPct) <= 25 ? rawInavPct : null;

  const returns = await calculateReturns(ticker);

  return NextResponse.json({
    ...etf,
    expenseRatio: etf.expenseRatio ? parseFloat(etf.expenseRatio as string) : null,
    aumCr: etf.aumCr ? parseFloat(etf.aumCr as string) : null,
    peRatio: etf.peRatio ? parseFloat(etf.peRatio as string) : null,
    fiftyTwoWeekHigh: etf.fiftyTwoWeekHigh ? parseFloat(etf.fiftyTwoWeekHigh as string) : null,
    fiftyTwoWeekLow: etf.fiftyTwoWeekLow ? parseFloat(etf.fiftyTwoWeekLow as string) : null,
    trackingError: etf.trackingError ? parseFloat(etf.trackingError as string) : null,
    ...quote,
    latestNAV,
    premiumDiscountPct,
    inav,
    inavPremiumDiscountPct,
    returns,
  });
}

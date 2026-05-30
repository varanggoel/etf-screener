import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { getInavMap } from '@/lib/nse';
import { isMarketOpen } from '@/lib/market';

/**
 * GET /api/inav            -> live iNAV for all NSE ETFs
 * GET /api/inav?tickers=A,B -> live iNAV for the given tickers only
 *
 * Values are sourced from NSE and cached in Redis (60s open / 3600s closed).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tickersParam = searchParams.get('tickers') ?? '';
  const wanted = tickersParam
    .split(',')
    .map(t => t.trim().toUpperCase())
    .filter(Boolean);

  const map = await getInavMap();

  const inav = wanted.length
    ? Object.fromEntries(wanted.filter(t => map[t]).map(t => [t, map[t]]))
    : map;

  return NextResponse.json({
    inav,
    marketOpen: isMarketOpen(),
    updatedAt: new Date().toISOString(),
  });
}

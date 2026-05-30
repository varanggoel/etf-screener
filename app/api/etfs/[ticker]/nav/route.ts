import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs, navHistory } from '@/drizzle/schema';
import { eq, and, gte, lte, asc } from 'drizzle-orm';
import { fetchAMFIHistory } from '@/lib/amfi';

export async function GET(
  req: Request,
  { params }: { params: { ticker: string } }
) {
  const ticker = params.ticker.toUpperCase();
  const { searchParams } = new URL(req.url);
  const from = searchParams.get('from') ?? '2020-01-01';
  const to = searchParams.get('to') ?? new Date().toLocaleDateString('en-CA');

  const [etf] = await db.select().from(etfs).where(eq(etfs.ticker, ticker));
  if (!etf) return NextResponse.json({ error: 'ETF not found' }, { status: 404 });

  let rows = await db.select().from(navHistory)
    .where(and(eq(navHistory.ticker, ticker), gte(navHistory.date, from), lte(navHistory.date, to)))
    .orderBy(asc(navHistory.date));

  if (rows.length < 10 && etf.amfiCode) {
    try {
      const amfiFrom = from.replace(/(\d{4})-(\d{2})-(\d{2})/, (_, y, m, d) => {
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return `${d}-${months[parseInt(m)-1]}-${y}`;
      });
      const amfiTo = to.replace(/(\d{4})-(\d{2})-(\d{2})/, (_, y, m, d) => {
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return `${d}-${months[parseInt(m)-1]}-${y}`;
      });

      const records = await fetchAMFIHistory(etf.amfiCode, amfiFrom, amfiTo);
      for (const r of records) {
        await db.insert(navHistory).values({ ticker, date: r.date, nav: r.nav.toFixed(4) })
          .onConflictDoUpdate({ target: [navHistory.ticker, navHistory.date], set: { nav: r.nav.toFixed(4) } });
      }

      rows = await db.select().from(navHistory)
        .where(and(eq(navHistory.ticker, ticker), gte(navHistory.date, from), lte(navHistory.date, to)))
        .orderBy(asc(navHistory.date));
    } catch (e) {
      console.error('AMFI history fetch failed:', ticker, e);
    }
  }

  return NextResponse.json({
    ticker,
    data: rows.map(r => ({ date: r.date, nav: parseFloat(r.nav as string) })),
  });
}

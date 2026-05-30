import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { eq } from 'drizzle-orm';
import { ETFChart } from '@/components/Chart/ETFChart';
import { StatsPanel } from '@/components/ETFDetail/StatsPanel';
import { RelatedETFs } from '@/components/ETFDetail/RelatedETFs';
import { ETFDetailClient } from './ETFDetailClient';
import type { Metadata } from 'next';

interface PageProps {
  params: { ticker: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return {
    title: `${params.ticker.toUpperCase()} | India ETF Screener`,
  };
}

export default async function ETFDetailPage({ params }: PageProps) {
  const ticker = params.ticker.toUpperCase();
  const [etf] = await db.select().from(etfs).where(eq(etfs.ticker, ticker));

  if (!etf) notFound();

  const expenseRatio = etf.expenseRatio ? parseFloat(etf.expenseRatio as string) : null;
  const aumCr = etf.aumCr ? parseFloat(etf.aumCr as string) : null;
  const peRatio = etf.peRatio ? parseFloat(etf.peRatio as string) : null;
  const fiftyTwoWeekHigh = etf.fiftyTwoWeekHigh ? parseFloat(etf.fiftyTwoWeekHigh as string) : null;
  const fiftyTwoWeekLow = etf.fiftyTwoWeekLow ? parseFloat(etf.fiftyTwoWeekLow as string) : null;
  const divYield = etf.divYield ? parseFloat(etf.divYield as string) : null;

  return (
    <div className="space-y-6">
      <ETFDetailClient
        ticker={ticker}
        name={etf.name}
      />

      <ETFChart ticker={ticker} />

      <StatsPanel
        expenseRatio={expenseRatio}
        aumCr={aumCr}
        peRatio={peRatio}
        fiftyTwoWeekHigh={fiftyTwoWeekHigh}
        fiftyTwoWeekLow={fiftyTwoWeekLow}
        indexTracked={etf.indexTracked}
        amc={etf.amc}
        inceptionDate={etf.inceptionDate}
        divYield={divYield}
      />

      <RelatedETFs ticker={ticker} category={etf.category} />
    </div>
  );
}

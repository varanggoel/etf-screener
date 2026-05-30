'use client';

import useSWR from 'swr';
import { QuoteHeader } from '@/components/ETFDetail/QuoteHeader';
import { ReturnsBadges } from '@/components/ETFDetail/ReturnsBadges';
import { formatINAV, formatPremium, premiumColor } from '@/lib/format';

const fetcher = (url: string) => fetch(url).then(r => r.json());

interface ETFDetailClientProps {
  ticker: string;
  name: string;
}

export function ETFDetailClient({ ticker, name }: ETFDetailClientProps) {
  const { data, isLoading } = useSWR(`/api/etfs/${ticker}`, fetcher, {
    refreshInterval: 60000,
  });

  const rawPct = data?.inavPremiumDiscountPct;
  // >25% means NSE's iNAV API mapped the wrong fund's value to this ticker
  const pct = rawPct != null && Math.abs(rawPct) <= 25 ? rawPct : null;

  return (
    <div className="space-y-4">
      <QuoteHeader
        ticker={ticker}
        name={name}
        price={data?.price}
        change={data?.change}
        changePct={data?.changePct}
        volume={data?.volume}
        loading={isLoading}
      />

      {data?.inav != null && (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 px-5 py-3.5">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wider">iNAV</span>
            <span className="text-gray-900 dark:text-white font-semibold tabular-nums">{formatINAV(data.inav)}</span>
          </div>
          {pct != null && (
            <div className={`flex items-center gap-1.5 font-semibold text-sm tabular-nums ${premiumColor(pct)}`}>
              <span className="text-xs">{pct > 0 ? '▲' : pct < 0 ? '▼' : ''}</span>
              <span>{Math.abs(pct).toFixed(2)}%</span>
              <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full ${pct > 0 ? 'bg-rose-500/15' : pct < 0 ? 'bg-emerald-500/15' : 'bg-gray-200 dark:bg-gray-800'}`}>
                {pct > 0 ? 'premium' : pct < 0 ? 'discount' : 'at par'} to iNAV
              </span>
            </div>
          )}
        </div>
      )}

      {data?.returns && (
        <ReturnsBadges returns={data.returns} />
      )}
    </div>
  );
}

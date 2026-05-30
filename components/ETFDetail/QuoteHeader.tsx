'use client';

import { formatPrice, formatVolume } from '@/lib/format';
import { isMarketOpen } from '@/lib/market';

interface QuoteHeaderProps {
  ticker: string;
  name: string;
  price?: number | null;
  change?: number | null;
  changePct?: number | null;
  volume?: number | null;
  loading?: boolean;
}

function MarketStatusBadge() {
  const open = isMarketOpen();
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-medium ${
      open ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400 dark:bg-gray-600'}`} />
      {open ? 'Market Open' : 'Market Closed'}
    </span>
  );
}

export function QuoteHeader({ ticker, name, price, change, changePct, volume, loading }: QuoteHeaderProps) {
  const isPositive = changePct != null && changePct >= 0;

  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
      <div className="flex-1">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">{ticker}</h1>
          <MarketStatusBadge />
        </div>
        <p className="text-gray-500 mt-1 text-sm">{name}</p>
      </div>

      <div className="text-right shrink-0">
        {loading ? (
          <div className="space-y-2">
            <div className="h-9 w-40 bg-gray-200 dark:bg-gray-800 rounded animate-pulse ml-auto" />
            <div className="h-5 w-28 bg-gray-200 dark:bg-gray-800 rounded animate-pulse ml-auto" />
          </div>
        ) : (
          <>
            <div className="text-3xl font-bold text-gray-900 dark:text-white tabular-nums">
              {price != null ? formatPrice(price) : '—'}
            </div>
            {changePct != null && change != null && (
              <div className={`mt-1.5 flex items-center justify-end gap-1.5 text-sm font-semibold tabular-nums ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                <span className="text-xs">{isPositive ? '▲' : '▼'}</span>
                <span>{change >= 0 ? '+' : ''}{change.toFixed(2)}</span>
                <span className="opacity-80">({Math.abs(changePct).toFixed(2)}%)</span>
              </div>
            )}
            {volume != null && (
              <div className="text-xs text-gray-500 mt-1.5">Vol: {formatVolume(volume)}</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

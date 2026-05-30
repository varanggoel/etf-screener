'use client';

import Link from 'next/link';
import { formatPrice, formatAUM, formatExpenseRatio, formatPE, premiumColor, formatINAV } from '@/lib/format';
import { isMarketOpen } from '@/lib/market';

interface ETFRowData {
  ticker: string;
  name: string;
  shortName?: string | null;
  amc?: string | null;
  category?: string | null;
  expenseRatio?: string | number | null;
  aumCr?: string | number | null;
  peRatio?: string | number | null;
  price?: number | null;
  change?: number | null;
  changePct?: number | null;
  volume?: number | null;
  inav?: number | null;
  premiumDiscountPct?: number | null;
}

interface LiveInav {
  inav: number;
  premiumDiscountPct: number | null;
}

interface ETFTableRowProps {
  etf: ETFRowData;
  liveQuote?: { price: number; change: number; changePct: number; volume: number } | null;
  liveInav?: LiveInav | null;
}

export function ETFTableRow({ etf, liveQuote, liveInav }: ETFTableRowProps) {
  const price = liveQuote?.price ?? null;
  const changePct = liveQuote?.changePct ?? null;
  const change = liveQuote?.change ?? null;
  const expRatio = etf.expenseRatio ? parseFloat(String(etf.expenseRatio)) : null;
  const aum = etf.aumCr ? parseFloat(String(etf.aumCr)) : null;
  const pe = etf.peRatio ? parseFloat(String(etf.peRatio)) : null;
  const marketOpen = isMarketOpen();

  const inav = liveInav?.inav ?? etf.inav ?? null;
  const rawPremiumDiscount =
    price != null && inav != null && inav > 0
      ? ((price - inav) / inav) * 100
      : liveInav?.premiumDiscountPct ?? etf.premiumDiscountPct ?? null;
  // >25% means NSE's iNAV API mapped the wrong fund's value to this ticker
  const premiumDiscount = rawPremiumDiscount != null && Math.abs(rawPremiumDiscount) <= 25
    ? rawPremiumDiscount
    : null;

  return (
    <tr className="border-b border-gray-200/80 dark:border-gray-800/60 hover:bg-gray-50 dark:hover:bg-white/[0.025] transition-colors group cursor-pointer">

      <td className="py-3.5 px-4">
        <Link href={`/etf/${etf.ticker}`} className="block">
          <div className="font-bold text-gray-900 dark:text-white text-sm tracking-wide group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {etf.ticker}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5 max-w-[260px] truncate group-hover:text-gray-600 dark:group-hover:text-gray-400 transition-colors">
            {etf.name}
          </div>
        </Link>
      </td>

      <td className="py-3.5 px-4 text-right">
        {price != null ? (
          <div>
            <div className="font-semibold text-gray-900 dark:text-white tabular-nums text-sm">{formatPrice(price)}</div>
            {changePct != null && (
              <div className={`text-xs mt-0.5 tabular-nums flex items-center justify-end gap-0.5 font-semibold ${changePct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                <span className="text-[10px]">{changePct >= 0 ? '▲' : '▼'}</span>
                <span>{Math.abs(changePct).toFixed(2)}%</span>
                {change != null && (
                  <span className="text-gray-400 dark:text-gray-600 font-normal ml-0.5 text-[10px]">(₹{Math.abs(change).toFixed(2)})</span>
                )}
              </div>
            )}
          </div>
        ) : (
          <span className="text-gray-400 dark:text-gray-700 text-sm">—</span>
        )}
      </td>

      <td className="py-3.5 px-4 text-right">
        {inav != null ? (
          <div>
            <div className="font-medium text-gray-700 dark:text-gray-200 tabular-nums text-sm">{formatINAV(inav)}</div>
            <div className="text-xs mt-0.5 flex items-center justify-end gap-1.5">
              {premiumDiscount != null && (
                <span className={`tabular-nums font-semibold text-[11px] ${premiumColor(premiumDiscount)}`}>
                  <span className="text-[9px]">{premiumDiscount > 0 ? '▲' : premiumDiscount < 0 ? '▼' : ''}</span>
                  {' '}{Math.abs(premiumDiscount).toFixed(2)}%
                  {' '}<span className="font-medium">{premiumDiscount > 0 ? 'prem' : premiumDiscount < 0 ? 'disc' : ''}</span>
                </span>
              )}
              <span className="flex items-center gap-1 text-[10px] text-gray-500 dark:text-gray-600">
                <span className={`inline-block h-1.5 w-1.5 rounded-full ${marketOpen ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-gray-700'}`} />
                {marketOpen ? 'Live' : 'Closed'}
              </span>
            </div>
          </div>
        ) : (
          <span className="text-gray-400 dark:text-gray-700 text-sm">—</span>
        )}
      </td>

      <td className="py-3.5 px-4 text-right">
        {expRatio != null ? (
          <span className="text-sm text-gray-700 dark:text-gray-300 tabular-nums font-medium">{formatExpenseRatio(expRatio)}</span>
        ) : (
          <span className="text-gray-400 dark:text-gray-700">—</span>
        )}
      </td>

      <td className="py-3.5 px-4 text-right">
        {aum != null ? (
          <span className="text-sm text-gray-700 dark:text-gray-300 tabular-nums font-medium">{formatAUM(aum)}</span>
        ) : (
          <span className="text-gray-400 dark:text-gray-700">—</span>
        )}
      </td>

      <td className="py-3.5 px-4 text-right">
        {pe != null ? (
          <span className="text-sm text-gray-700 dark:text-gray-300 tabular-nums font-medium">{formatPE(pe)}</span>
        ) : (
          <span className="text-gray-400 dark:text-gray-700">—</span>
        )}
      </td>

      <td className="py-3.5 px-4 text-right">
        <Link
          href={`/compare?tickers=${etf.ticker}`}
          className="text-xs text-gray-400 dark:text-gray-600 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
        >
          Compare →
        </Link>
      </td>
    </tr>
  );
}

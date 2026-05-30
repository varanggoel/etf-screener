import { formatPrice, formatAUM, formatExpenseRatio, premiumColor } from '@/lib/format';

interface StatsPanelProps {
  expenseRatio?: number | null;
  aumCr?: number | null;
  peRatio?: number | null;
  fiftyTwoWeekHigh?: number | null;
  fiftyTwoWeekLow?: number | null;
  indexTracked?: string | null;
  amc?: string | null;
  inceptionDate?: string | null;
  latestNAV?: number | null;
  premiumDiscountPct?: number | null;
  divYield?: number | null;
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 px-4 py-3.5">
      <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">{label}</div>
      <div className="text-gray-900 dark:text-white font-semibold text-sm">{value ?? <span className="text-gray-400 dark:text-gray-700 font-normal">—</span>}</div>
    </div>
  );
}

export function StatsPanel({
  expenseRatio, aumCr, peRatio, fiftyTwoWeekHigh, fiftyTwoWeekLow,
  indexTracked, amc, inceptionDate, latestNAV, premiumDiscountPct, divYield,
}: StatsPanelProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      <Stat label="Expense Ratio" value={expenseRatio != null ? formatExpenseRatio(expenseRatio) : null} />
      <Stat label="AUM" value={aumCr != null ? formatAUM(aumCr) : null} />
      <Stat label="PE Ratio" value={peRatio != null ? peRatio.toFixed(2) : null} />
      <Stat label="52W High" value={fiftyTwoWeekHigh != null ? formatPrice(fiftyTwoWeekHigh) : null} />
      <Stat label="52W Low" value={fiftyTwoWeekLow != null ? formatPrice(fiftyTwoWeekLow) : null} />
      <Stat label="Index Tracked" value={indexTracked} />
      <Stat label="AMC" value={amc} />
      <Stat label="Inception" value={inceptionDate ? new Date(inceptionDate).toLocaleDateString('en-IN') : null} />
      {latestNAV != null && (
        <Stat
          label="NAV"
          value={
            <span className="flex items-baseline gap-2 flex-wrap">
              <span>{formatPrice(latestNAV)}</span>
              {premiumDiscountPct != null && (
                <span className={`text-xs font-semibold ${premiumColor(premiumDiscountPct)}`}>
                  {premiumDiscountPct >= 0 ? '+' : ''}{premiumDiscountPct.toFixed(2)}%
                </span>
              )}
            </span>
          }
        />
      )}
      {divYield != null && (
        <Stat label="Dividend Yield" value={formatExpenseRatio(divYield)} />
      )}
    </div>
  );
}

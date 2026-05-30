import { formatPct } from '@/lib/format';

interface Returns {
  ytd?: number | null;
  oneYear?: number | null;
  threeYear?: number | null;
  fiveYear?: number | null;
}

interface ReturnsBadgesProps {
  returns: Returns;
}

export function ReturnsBadges({ returns }: ReturnsBadgesProps) {
  const items = [
    { label: 'YTD', value: returns.ytd },
    { label: '1Y', value: returns.oneYear },
    { label: '3Y', value: returns.threeYear },
    { label: '5Y', value: returns.fiveYear },
  ];

  return (
    <div className="flex flex-wrap gap-3">
      {items.map(({ label, value }) => (
        <div key={label} className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 px-4 py-3 text-center min-w-[80px]">
          <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">{label} Return</div>
          {value != null ? (
            <div className={`text-sm font-bold tabular-nums ${value >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              <span className="text-xs mr-0.5">{value >= 0 ? '▲' : '▼'}</span>
              {Math.abs(value).toFixed(2)}%
            </div>
          ) : (
            <span className="text-sm text-gray-400 dark:text-gray-700">N/A</span>
          )}
        </div>
      ))}
    </div>
  );
}

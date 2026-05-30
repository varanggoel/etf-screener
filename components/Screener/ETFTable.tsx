'use client';

import { ETFTableRow } from './ETFTableRow';
import { Skeleton } from '@/components/ui/skeleton';

interface ETFData {
  ticker: string;
  name: string;
  shortName?: string | null;
  amc?: string | null;
  category?: string | null;
  expenseRatio?: string | number | null;
  aumCr?: string | number | null;
  peRatio?: string | number | null;
}

interface ETFTableProps {
  etfs: ETFData[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  quotes: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inavMap?: Record<string, any>;
  loading?: boolean;
  sort: string;
  sortDir: string;
  onSort: (col: string) => void;
}

const COLS = [
  { key: 'name', label: 'Scheme', sortable: false },
  { key: 'price', label: 'Current NAV', sortable: false },
  { key: 'inav', label: 'iNAV', sortable: false },
  { key: 'expense_ratio', label: 'Expense Ratio', sortable: true },
  { key: 'aum_cr', label: 'AUM', sortable: true },
  { key: 'pe_ratio', label: 'P/E', sortable: true },
  { key: 'actions', label: '', sortable: false },
];

export function ETFTable({ etfs, quotes, inavMap = {}, loading, sort, sortDir, onSort }: ETFTableProps) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded" />
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-transparent">
            {COLS.map(col => (
              <th
                key={col.key}
                className={`py-3 px-4 text-[11px] font-semibold text-gray-500 uppercase tracking-widest ${
                  col.key !== 'name' && col.key !== 'actions' ? 'text-right' : 'text-left'
                } ${col.sortable ? 'cursor-pointer hover:text-gray-700 dark:hover:text-gray-300 select-none transition-colors' : ''}`}
                onClick={col.sortable ? () => onSort(col.key) : undefined}
              >
                {col.label}
                {col.sortable && sort === col.key && (
                  <span className="ml-1 text-blue-500 dark:text-blue-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {etfs.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-gray-500 dark:text-gray-500">
                No ETFs match your filters.
              </td>
            </tr>
          ) : (
            etfs.map(etf => (
              <ETFTableRow
                key={etf.ticker}
                etf={etf}
                liveQuote={quotes[etf.ticker] ?? null}
                liveInav={inavMap[etf.ticker] ?? null}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

'use client';

import { formatPrice, formatAUM, formatPct, formatExpenseRatio, changeColor } from '@/lib/format';

const COMPARE_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899'];

interface ETFMetrics {
  ticker: string;
  price?: number;
  changePct?: number;
  expenseRatio?: number;
  aumCr?: number;
  returns?: {
    ytd?: number | null;
    oneYear?: number | null;
    threeYear?: number | null;
    fiveYear?: number | null;
  };
}

interface MetricsTableProps {
  metrics: ETFMetrics[];
}

export function MetricsTable({ metrics }: MetricsTableProps) {
  if (!metrics.length) return null;

  const rows = [
    { label: 'Current Price', render: (m: ETFMetrics) => m.price ? formatPrice(m.price) : '—' },
    { label: 'Day Change', render: (m: ETFMetrics) => m.changePct != null ? <span className={changeColor(m.changePct)}>{formatPct(m.changePct)}</span> : '—' },
    { label: 'YTD Return', render: (m: ETFMetrics) => m.returns?.ytd != null ? <span className={changeColor(m.returns.ytd)}>{formatPct(m.returns.ytd)}</span> : '—' },
    { label: '1Y Return', render: (m: ETFMetrics) => m.returns?.oneYear != null ? <span className={changeColor(m.returns.oneYear)}>{formatPct(m.returns.oneYear)}</span> : '—' },
    { label: '3Y Return', render: (m: ETFMetrics) => m.returns?.threeYear != null ? <span className={changeColor(m.returns.threeYear)}>{formatPct(m.returns.threeYear)}</span> : '—' },
    { label: 'Expense Ratio', render: (m: ETFMetrics) => m.expenseRatio != null ? formatExpenseRatio(m.expenseRatio) : '—' },
    { label: 'AUM', render: (m: ETFMetrics) => m.aumCr != null ? formatAUM(m.aumCr) : '—' },
  ];

  return (
    <div className="overflow-x-auto mt-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-800">
            <th className="text-left py-2 pr-4 text-gray-600 dark:text-gray-400 font-medium w-32">Metric</th>
            {metrics.map((m, i) => (
              <th key={m.ticker} className="text-right py-2 px-4 font-medium" style={{ color: COMPARE_COLORS[i] }}>
                {m.ticker}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.label} className="border-b border-gray-200/50 dark:border-gray-800/50">
              <td className="py-2 pr-4 text-gray-600 dark:text-gray-400">{row.label}</td>
              {metrics.map(m => (
                <td key={m.ticker} className="py-2 px-4 text-right text-gray-900 dark:text-white">
                  {row.render(m)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

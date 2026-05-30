'use client';

const RANGES = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'Max'];

interface CompareChartToolbarProps {
  range: string;
  onChange: (range: string) => void;
}

export function CompareChartToolbar({ range, onChange }: CompareChartToolbarProps) {
  return (
    <div className="flex gap-1 flex-wrap">
      {RANGES.map(r => (
        <button
          key={r}
          onClick={() => onChange(r.toLowerCase())}
          className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
            range === r.toLowerCase()
              ? 'bg-blue-600 text-white'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

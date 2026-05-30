'use client';

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const fetcher = (url: string) => fetch(url).then(r => r.json());

const AUM_OPTIONS = [
  { label: 'Any', value: '0' },
  { label: '₹100 Cr+', value: '100' },
  { label: '₹500 Cr+', value: '500' },
  { label: '₹1,000 Cr+', value: '1000' },
  { label: '₹5,000 Cr+', value: '5000' },
];

export const RET1Y_BOUNDS: [number, number] = [-50, 100];
export const RET3Y_BOUNDS: [number, number] = [-50, 300];

export interface Filters {
  category: string[];
  amc: string[];
  expenseMax: number;
  aumMin: number;
  indexTracked: string;
  prem: string;
  ret1y: [number, number];
  ret3y: [number, number];
}

interface FilterSidebarProps {
  filters: Filters;
  onChange: (f: Partial<Filters>) => void;
  onReset: () => void;
}

function MultiSelect({ placeholder, options, selected, onChange }: {
  placeholder: string;
  options: string[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const toggle = (v: string) =>
    selected.includes(v) ? onChange(selected.filter(s => s !== v)) : onChange([...selected, v]);

  const summary =
    selected.length === 0 ? placeholder :
    selected.length === 1 ? selected[0] :
    `${selected.length} selected`;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center justify-between rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 px-2 py-1.5 text-sm text-left text-gray-900 dark:text-white focus:outline-none focus:border-blue-500"
      >
        <span className={`truncate ${selected.length === 0 ? 'text-gray-400 dark:text-gray-500' : ''}`}>{summary}</span>
        <svg className="ml-1 h-4 w-4 shrink-0 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 py-1 shadow-lg">
            {selected.length > 0 && (
              <button
                onClick={() => onChange([])}
                className="block w-full px-2 py-1 text-left text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
              >
                Clear selection
              </button>
            )}
            {options.map(opt => (
              <label key={opt} className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-800">
                <div
                  className={`h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    selected.includes(opt) ? 'border-blue-500 bg-blue-500' : 'border-gray-300 dark:border-gray-600'
                  }`}
                  onClick={() => toggle(opt)}
                >
                  {selected.includes(opt) && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                </div>
                <span className="truncate text-sm text-gray-700 dark:text-gray-300 select-none" onClick={() => toggle(opt)}>{opt}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function IndexCombo({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useSWR<{ indexes: string[] }>('/api/indexes', fetcher);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const all = data?.indexes ?? [];
  const filtered = useMemo(
    () => (query ? all.filter(i => i.toLowerCase().includes(query.toLowerCase())) : all).slice(0, 50),
    [all, query]
  );

  return (
    <div className="relative">
      <input
        type="text"
        value={open ? query : value}
        placeholder={value || 'Search index…'}
        onFocus={() => { setOpen(true); setQuery(''); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={e => setQuery(e.target.value)}
        className="w-full rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 px-2 py-1.5 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
      />
      {value && !open && (
        <button
          onClick={() => onChange('')}
          className="absolute right-2 top-1.5 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-white text-sm"
          aria-label="Clear"
        >×</button>
      )}
      {open && (
        <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg">
          {filtered.length === 0 ? (
            <div className="px-2 py-2 text-xs text-gray-500">No matches</div>
          ) : (
            filtered.map(idx => (
              <button
                key={idx}
                onMouseDown={() => { onChange(idx); setOpen(false); }}
                className="block w-full truncate px-2 py-1.5 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
              >
                {idx}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function FilterSidebar({ filters, onChange, onReset }: FilterSidebarProps) {
  const { data: facets } = useSWR<{ indexes: string[]; amcs: string[]; categories: string[] }>('/api/indexes', fetcher);
  const amcOptions = facets?.amcs ?? [];
  const categoryOptions = facets?.categories ?? [];

  const hasFilters =
    filters.category.length > 0 || filters.amc.length > 0 || filters.expenseMax < 2 || filters.aumMin > 0 ||
    !!filters.indexTracked || !!filters.prem ||
    filters.ret1y[0] > RET1Y_BOUNDS[0] || filters.ret1y[1] < RET1Y_BOUNDS[1] ||
    filters.ret3y[0] > RET3Y_BOUNDS[0] || filters.ret3y[1] < RET3Y_BOUNDS[1];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900 dark:text-white">Filters</h2>
        {hasFilters && (
          <button onClick={onReset} className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
            Reset all
          </button>
        )}
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Category</h3>
        <MultiSelect
          placeholder="All categories"
          options={categoryOptions}
          selected={filters.category}
          onChange={v => onChange({ category: v })}
        />
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">AMC</h3>
        <MultiSelect
          placeholder="All AMCs"
          options={amcOptions}
          selected={filters.amc}
          onChange={v => onChange({ amc: v })}
        />
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Index Tracked</h3>
        <IndexCombo value={filters.indexTracked} onChange={v => onChange({ indexTracked: v })} />
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
          Expense Ratio <span className="text-blue-600 dark:text-blue-400 font-semibold">≤ {filters.expenseMax.toFixed(2)}%</span>
        </h3>
        <Slider
          min={0} max={2} step={0.01}
          value={[filters.expenseMax]}
          onValueChange={(vals: number | readonly number[]) =>
            onChange({ expenseMax: Array.isArray(vals) ? (vals as number[])[0] : (vals as number) })
          }
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>0%</span><span>2%</span>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
          1Y Return <span className="text-blue-600 dark:text-blue-400 font-semibold">{filters.ret1y[0]}% – {filters.ret1y[1]}%</span>
        </h3>
        <Slider
          min={RET1Y_BOUNDS[0]} max={RET1Y_BOUNDS[1]} step={1}
          value={filters.ret1y}
          onValueChange={(vals: number | readonly number[]) =>
            onChange({ ret1y: (Array.isArray(vals) ? [...vals] : [vals]) as [number, number] })
          }
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{RET1Y_BOUNDS[0]}%</span><span>{RET1Y_BOUNDS[1]}%</span>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
          3Y Return <span className="text-blue-600 dark:text-blue-400 font-semibold">{filters.ret3y[0]}% – {filters.ret3y[1]}%</span>
        </h3>
        <Slider
          min={RET3Y_BOUNDS[0]} max={RET3Y_BOUNDS[1]} step={1}
          value={filters.ret3y}
          onValueChange={(vals: number | readonly number[]) =>
            onChange({ ret3y: (Array.isArray(vals) ? [...vals] : [vals]) as [number, number] })
          }
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{RET3Y_BOUNDS[0]}%</span><span>{RET3Y_BOUNDS[1]}%</span>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">vs iNAV</h3>
        <Select value={filters.prem || 'any'} onValueChange={(v: string | null) => onChange({ prem: v === 'any' ? '' : (v ?? '') })}>
          <SelectTrigger className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700">
            <SelectItem value="any" className="text-gray-900 dark:text-white">Any</SelectItem>
            <SelectItem value="premium" className="text-gray-900 dark:text-white">Trading at premium</SelectItem>
            <SelectItem value="discount" className="text-gray-900 dark:text-white">Trading at discount</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Minimum AUM</h3>
        <Select
          value={String(filters.aumMin)}
          onValueChange={(v: string | null) => onChange({ aumMin: parseInt(v ?? '0') })}
        >
          <SelectTrigger className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700">
            {AUM_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value} className="text-gray-900 dark:text-white">
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

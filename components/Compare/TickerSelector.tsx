'use client';

import { useState, useRef, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const COMPARE_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899'];

interface TickerSelectorProps {
  selected: string[];
  onChange: (tickers: string[]) => void;
  maxTickers?: number;
}

interface SearchResult {
  ticker: string;
  name: string;
  amc: string;
  category: string;
}

export function TickerSelector({ selected, onChange, maxTickers = 4 }: TickerSelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (query.length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults(data.results.filter((r: SearchResult) => !selected.includes(r.ticker)));
      } catch { setResults([]); }
    }, 200);
    return () => clearTimeout(t);
  }, [query, selected]);

  const add = (ticker: string) => {
    if (selected.length >= maxTickers || selected.includes(ticker)) return;
    onChange([...selected, ticker]);
    setQuery('');
    setResults([]);
    setOpen(false);
  };

  const remove = (ticker: string) => onChange(selected.filter(t => t !== ticker));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {selected.map((ticker, i) => (
          <Badge
            key={ticker}
            className="flex items-center gap-1 px-3 py-1 text-sm font-medium rounded-full"
            style={{ backgroundColor: `${COMPARE_COLORS[i]}22`, color: COMPARE_COLORS[i], border: `1px solid ${COMPARE_COLORS[i]}44` }}
          >
            {ticker}
            <button onClick={() => remove(ticker)} className="ml-1 hover:opacity-70 text-lg leading-none">&times;</button>
          </Badge>
        ))}
      </div>

      {selected.length < maxTickers && (
        <div className="relative">
          <Input
            ref={inputRef}
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            placeholder="Add ETF to compare..."
            className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500"
          />
          {open && results.length > 0 && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-md shadow-lg max-h-64 overflow-y-auto">
              {results.map(r => (
                <button
                  key={r.ticker}
                  onMouseDown={() => add(r.ticker)}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800 flex justify-between items-center"
                >
                  <div>
                    <span className="font-medium text-gray-900 dark:text-white">{r.ticker}</span>
                    <span className="ml-2 text-gray-600 dark:text-gray-400 text-sm">{r.name}</span>
                  </div>
                  <span className="text-xs text-gray-500">{r.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

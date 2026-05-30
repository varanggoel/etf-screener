'use client';

import { Suspense } from 'react';
import useSWR from 'swr';
import { useQueryStates, parseAsString, parseAsArrayOf, parseAsFloat, parseAsInteger } from 'nuqs';
import { ETFTable } from '@/components/Screener/ETFTable';
import { FilterSidebar, RET1Y_BOUNDS, RET3Y_BOUNDS, type Filters } from '@/components/Screener/FilterSidebar';
import { SearchBar } from '@/components/Screener/SearchBar';
import { isMarketOpen } from '@/lib/market';

const fetcher = (url: string) => fetch(url).then(r => r.json());

function buildApiUrl(filters: Filters, sort: string, sortDir: string, page: number, q: string) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  filters.category.forEach(c => params.append('category', c));
  filters.amc.forEach(a => params.append('amc', a));
  if (filters.expenseMax < 2) params.set('expenseMax', filters.expenseMax.toString());
  if (filters.aumMin > 0) params.set('aumMin', filters.aumMin.toString());
  if (filters.indexTracked) params.set('indexTracked', filters.indexTracked);
  if (filters.prem) params.set('prem', filters.prem);
  if (filters.ret1y[0] > RET1Y_BOUNDS[0]) params.set('ret1yMin', String(filters.ret1y[0]));
  if (filters.ret1y[1] < RET1Y_BOUNDS[1]) params.set('ret1yMax', String(filters.ret1y[1]));
  if (filters.ret3y[0] > RET3Y_BOUNDS[0]) params.set('ret3yMin', String(filters.ret3y[0]));
  if (filters.ret3y[1] < RET3Y_BOUNDS[1]) params.set('ret3yMax', String(filters.ret3y[1]));
  params.set('sort', sort);
  params.set('sortDir', sortDir);
  params.set('page', page.toString());
  return `/api/etfs?${params.toString()}`;
}

function ScreenerPage() {
  const [params, setParams] = useQueryStates({
    category: parseAsArrayOf(parseAsString).withDefault([]),
    amc: parseAsArrayOf(parseAsString).withDefault([]),
    expenseMax: parseAsFloat.withDefault(2),
    aumMin: parseAsFloat.withDefault(0),
    indexTracked: parseAsString.withDefault(''),
    prem: parseAsString.withDefault(''),
    ret1yMin: parseAsFloat.withDefault(RET1Y_BOUNDS[0]),
    ret1yMax: parseAsFloat.withDefault(RET1Y_BOUNDS[1]),
    ret3yMin: parseAsFloat.withDefault(RET3Y_BOUNDS[0]),
    ret3yMax: parseAsFloat.withDefault(RET3Y_BOUNDS[1]),
    sort: parseAsString.withDefault('aum_cr'),
    sortDir: parseAsString.withDefault('desc'),
    page: parseAsInteger.withDefault(1),
    q: parseAsString.withDefault(''),
  });

  const filters: Filters = {
    category: params.category,
    amc: params.amc,
    expenseMax: params.expenseMax,
    aumMin: params.aumMin,
    indexTracked: params.indexTracked,
    prem: params.prem,
    ret1y: [params.ret1yMin, params.ret1yMax],
    ret3y: [params.ret3yMin, params.ret3yMax],
  };

  const apiUrl = buildApiUrl(filters, params.sort, params.sortDir, params.page, params.q);
  const { data, isLoading, error: fetchError } = useSWR(apiUrl, fetcher, { keepPreviousData: true } as any);
  const apiError: string | null = data?.error ?? (fetchError ? 'Could not reach the ETF service.' : null);

  const batchTickerStr = (data?.data ?? []).map((e: any) => e.ticker).join(',');
  const { data: quotesData } = useSWR(
    batchTickerStr ? `/api/quotes/batch?tickers=${batchTickerStr}` : null,
    fetcher,
    { refreshInterval: () => isMarketOpen() ? 60000 : 0 }
  );
  const { data: inavData } = useSWR(
    batchTickerStr ? `/api/inav?tickers=${batchTickerStr}` : null,
    fetcher,
    { refreshInterval: () => isMarketOpen() ? 60000 : 0 }
  );

  const handleSort = (col: string) => {
    if (params.sort === col) setParams({ sortDir: params.sortDir === 'asc' ? 'desc' : 'asc', page: 1 });
    else setParams({ sort: col, sortDir: 'desc', page: 1 });
  };

  const handleFilterChange = (partial: Partial<Filters>) => {
    const next: Record<string, unknown> = { page: 1 };
    for (const [k, v] of Object.entries(partial)) {
      if (k === 'ret1y') { const t = v as [number, number]; next.ret1yMin = t[0]; next.ret1yMax = t[1]; }
      else if (k === 'ret3y') { const t = v as [number, number]; next.ret3yMin = t[0]; next.ret3yMax = t[1]; }
      else next[k] = v;
    }
    setParams(next as any);
  };

  const handleReset = () => {
    setParams({
      category: [], amc: [], expenseMax: 2, aumMin: 0, indexTracked: '', prem: '',
      ret1yMin: RET1Y_BOUNDS[0], ret1yMax: RET1Y_BOUNDS[1],
      ret3yMin: RET3Y_BOUNDS[0], ret3yMax: RET3Y_BOUNDS[1],
      sort: 'aum_cr', sortDir: 'desc', page: 1, q: '',
    });
  };

  const quotes = quotesData?.quotes ?? {};
  const inavMap = inavData?.inav ?? {};
  const q = params.q;
  const filtered = data?.data ?? [];

  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / (data?.pageSize ?? 25));

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">ETF Screener</h1>
        <p className="text-gray-500 text-sm mt-1">
          {total > 0 ? `${total} NSE-listed ETFs` : 'Loading…'}
        </p>
      </div>

      <div className="flex gap-6">
        <aside className="w-56 shrink-0 hidden lg:block">
          <FilterSidebar filters={filters} onChange={handleFilterChange} onReset={handleReset} />
        </aside>

        <div className="flex-1 min-w-0">
          <div className="mb-4">
            <SearchBar value={q} onChange={v => setParams({ q: v, page: 1 })} />
          </div>

          {apiError && (
            <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {apiError}
            </div>
          )}

          <div className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-[#0d1117]">
            <ETFTable
              etfs={filtered}
              quotes={quotes}
              inavMap={inavMap}
              loading={isLoading}
              sort={params.sort}
              sortDir={params.sortDir}
              onSort={handleSort}
            />
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 text-sm">
              <span className="text-gray-600 dark:text-gray-400">
                Page {params.page} of {totalPages} · {total} ETFs
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setParams({ page: Math.max(1, params.page - 1) })}
                  disabled={params.page === 1}
                  className="px-3 py-1 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  Prev
                </button>
                <button
                  onClick={() => setParams({ page: Math.min(totalPages, params.page + 1) })}
                  disabled={params.page === totalPages}
                  className="px-3 py-1 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 disabled:opacity-40 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ScreenerPageWrapper() {
  return (
    <Suspense>
      <ScreenerPage />
    </Suspense>
  );
}

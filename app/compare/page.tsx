'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CompareChart } from '@/components/Compare/CompareChart';
import { CompareChartToolbar } from '@/components/Compare/CompareChartToolbar';
import { TickerSelector } from '@/components/Compare/TickerSelector';
import { MetricsTable } from '@/components/Compare/MetricsTable';
import { ChartSkeleton } from '@/components/Chart/ChartSkeleton';
import { ChartError } from '@/components/Chart/ChartError';

interface OHLCVBar {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function alignTimeSeries(seriesMap: Map<string, { time: string | number; value: number }[]>) {
  const dateSets = Array.from(seriesMap.values()).map(bars => new Set(bars.map(b => String(b.time))));
  if (!dateSets.length) return seriesMap;

  const commonDates = Array.from(dateSets[0]).filter(date => dateSets.every(set => set.has(date))).sort();

  const result = new Map<string, { time: string | number; value: number }[]>();
  Array.from(seriesMap.entries()).forEach(([ticker, bars]) => {
    result.set(ticker, bars.filter((b: { time: string | number; value: number }) => commonDates.includes(String(b.time))));
  });
  return result;
}

function ComparePage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialTickers = (searchParams.get('tickers') ?? '').split(',').filter(Boolean).slice(0, 4);
  const [tickers, setTickers] = useState<string[]>(initialTickers);
  const [range, setRange] = useState('1y');
  const [chartData, setChartData] = useState<Map<string, { time: string | number; value: number }[]>>(new Map());
  const [metricsData, setMetricsData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateUrl = useCallback((newTickers: string[]) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newTickers.length) params.set('tickers', newTickers.join(','));
    else params.delete('tickers');
    router.replace(`/compare?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const handleTickersChange = (newTickers: string[]) => {
    setTickers(newTickers);
    updateUrl(newTickers);
  };

  useEffect(() => {
    if (!tickers.length) { setChartData(new Map()); return; }

    setLoading(true);
    setError(null);

    Promise.all([
      ...tickers.map(ticker =>
        fetch(`/api/etfs/${ticker}/history?range=${range}`)
          .then(r => r.json())
          .then(d => ({ ticker, bars: d.data ?? [], stale: d.stale }))
          .catch(() => ({ ticker, bars: [], stale: false }))
      ),
      ...tickers.map(ticker =>
        fetch(`/api/etfs/${ticker}`)
          .then(r => r.json())
          .catch(() => ({}))
      ),
    ]).then(results => {
      const historyResults = results.slice(0, tickers.length) as Array<{ ticker: string; bars: OHLCVBar[] }>;
      const metaResults = results.slice(tickers.length);

      const rawMap = new Map<string, { time: string | number; value: number }[]>();
      historyResults.forEach(({ ticker, bars }) => {
        rawMap.set(ticker, bars.map((b: OHLCVBar) => ({ time: b.time, value: b.close })));
      });

      const isIntraday = range === '1d';
      const aligned = isIntraday ? rawMap : alignTimeSeries(rawMap);
      setChartData(aligned);

      setMetricsData(tickers.map((ticker, i) => ({
        ticker,
        price: metaResults[i]?.price,
        changePct: metaResults[i]?.changePct,
        expenseRatio: metaResults[i]?.expenseRatio,
        aumCr: metaResults[i]?.aumCr,
        returns: metaResults[i]?.returns,
      })));
    }).catch(() => setError('Failed to load chart data'))
      .finally(() => setLoading(false));
  }, [tickers, range]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Compare ETFs</h1>
        <p className="text-gray-600 dark:text-gray-400 text-sm">Compare up to 4 ETFs · Normalized to base 100</p>
      </div>

      <div className="bg-white dark:bg-[#0f1117] border border-gray-200 dark:border-gray-800 rounded-lg p-4 space-y-4">
        <TickerSelector selected={tickers} onChange={handleTickersChange} />

        <CompareChartToolbar range={range} onChange={r => setRange(r)} />

        {!tickers.length ? (
          <div className="h-[400px] flex items-center justify-center text-gray-500 dark:text-gray-500">
            Add ETFs above to start comparing
          </div>
        ) : loading ? (
          <ChartSkeleton />
        ) : error ? (
          <ChartError message={error} />
        ) : (
          <CompareChart
            data={chartData}
            tickers={tickers}
            isIntraday={range === '1d'}
          />
        )}
      </div>

      {metricsData.length > 0 && !loading && (
        <div className="bg-white dark:bg-[#0f1117] border border-gray-200 dark:border-gray-800 rounded-lg p-4">
          <MetricsTable metrics={metricsData} />
        </div>
      )}
    </div>
  );
}

export default function ComparePageWrapper() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <ComparePage />
    </Suspense>
  );
}

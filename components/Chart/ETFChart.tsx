'use client';

import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, CrosshairMode, CandlestickSeries, AreaSeries } from 'lightweight-charts';
import useSWR from 'swr';
import { useTheme } from 'next-themes';

const RANGES = ['1d', '1w', '1m', '3m', '6m', '1y', '3y', '5y', 'max'] as const;
type Range = (typeof RANGES)[number];
type Timeframe = 'D' | 'W' | 'M';

const fetcher = (url: string) => fetch(url).then(r => r.json());

function getChartColors(isDark: boolean) {
  return isDark
    ? { bg: '#0f1117', text: '#9ca3af', grid: '#1f2937', border: '#1f2937' }
    : { bg: '#ffffff', text: '#6b7280', grid: '#f3f4f6', border: '#e5e7eb' };
}

interface Bar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

function getMondayKey(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d.toLocaleDateString('en-CA');
}

function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7) + '-01';
}

function resampleBars(bars: Bar[], timeframe: 'W' | 'M'): Bar[] {
  if (!bars.length) return [];
  const getKey = timeframe === 'W' ? getMondayKey : getMonthKey;
  const grouped = new Map<string, Bar[]>();
  for (const bar of bars) {
    const key = getKey(bar.time);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(bar);
  }
  return Array.from(grouped.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => ({
      time: key,
      open: group[0].open,
      high: Math.max(...group.map(b => b.high)),
      low: Math.min(...group.map(b => b.low)),
      close: group[group.length - 1].close,
      volume: group.reduce((sum, b) => sum + (b.volume ?? 0), 0),
    }));
}

export function ETFChart({ ticker }: { ticker: string }) {
  const [range, setRange] = useState<Range>('1y');
  const [timeframe, setTimeframe] = useState<Timeframe>('D');
  const containerRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== 'light';

  const { data, isLoading } = useSWR(
    `/api/etfs/${ticker}/history?range=${range}`,
    fetcher,
    { revalidateOnFocus: false }
  );

  useEffect(() => {
    if (!containerRef.current || !data?.data?.length) return;

    const colors = getChartColors(isDark);

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.text,
        fontSize: 12,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: colors.border },
      timeScale: {
        borderColor: colors.border,
        timeVisible: !!data.isIntraday,
        secondsVisible: false,
      },
      width: containerRef.current.clientWidth,
      height: 420,
      attributionLogo: false,
    } as any);

    const resizeObserver = new ResizeObserver(entries => {
      chart.applyOptions({ width: entries[0].contentRect.width });
    });
    resizeObserver.observe(containerRef.current);

    const rawBars: Bar[] = data.data;

    if (data.isIntraday) {
      const series = chart.addSeries(AreaSeries, {
        lineColor: '#3b82f6',
        topColor: '#3b82f633',
        bottomColor: '#3b82f600',
        lineWidth: 2,
        priceLineVisible: false,
      });
      series.setData(rawBars.map(b => ({ time: b.time as any, value: b.close })));
    } else {
      const bars = timeframe === 'D' ? rawBars : resampleBars(rawBars, timeframe);
      if (bars[0]?.open != null) {
        const series = chart.addSeries(CandlestickSeries, {
          upColor: '#22c55e',
          downColor: '#ef4444',
          borderVisible: false,
          wickUpColor: '#22c55e',
          wickDownColor: '#ef4444',
        });
        series.setData(bars.map(b => ({
          time: b.time as any,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })));
      } else {
        const series = chart.addSeries(AreaSeries, {
          lineColor: '#3b82f6',
          topColor: '#3b82f633',
          bottomColor: '#3b82f600',
          lineWidth: 2,
        });
        series.setData(bars.map(b => ({ time: b.time as any, value: b.close })));
      }
    }

    chart.timeScale().fitContent();

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [data, isDark, timeframe]);

  const btnBase = 'px-2 py-1 text-xs rounded font-medium transition-colors';
  const btnActive = 'bg-blue-600 text-white';
  const btnInactive = 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800';

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-[#0f1117] p-4">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        {!data?.isIntraday && (
          <div className="flex items-center gap-1">
            {(['D', 'W', 'M'] as Timeframe[]).map(tf => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`${btnBase} ${timeframe === tf ? btnActive : btnInactive}`}
              >
                {tf}
              </button>
            ))}
          </div>
        )}
        <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 hidden sm:block" />
        <div className="flex flex-wrap gap-1">
          {RANGES.map(r => (
            <button
              key={r}
              onClick={() => {
                setRange(r);
                if (r === '1d') setTimeframe('D');
              }}
              className={`${btnBase} ${range === r ? btnActive : btnInactive}`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="relative h-[420px]">
        <div ref={containerRef} className="w-full h-full" />
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-[#0f1117]/80 text-gray-500 text-sm">
            Loading...
          </div>
        )}
        {!isLoading && !data?.data?.length && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-500 text-sm">
            No chart data available
          </div>
        )}
      </div>

      {data?.stale && (
        <p className="text-xs text-yellow-600 mt-2">
          Showing cached data — live data temporarily unavailable.
        </p>
      )}
    </div>
  );
}

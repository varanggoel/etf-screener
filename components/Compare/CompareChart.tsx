'use client';

import { useEffect, useRef } from 'react';
import {
  createChart,
  ColorType,
  CrosshairMode,
  IChartApi,
  AreaSeries,
} from 'lightweight-charts';
import { useTheme } from 'next-themes';

const COMPARE_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899'];

interface DataPoint {
  time: string | number;
  value: number;
}

interface CompareChartProps {
  data: Map<string, DataPoint[]>;
  tickers: string[];
  isIntraday?: boolean;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function normalizeToBase100(bars: DataPoint[]): DataPoint[] {
  if (!bars.length) return [];
  const baseValue = bars[0].value;
  return bars.map(b => ({ time: b.time, value: parseFloat(((b.value / baseValue) * 100).toFixed(4)) }));
}

function getChartColors(isDark: boolean) {
  return isDark
    ? { bg: '#0f1117', text: '#9ca3af', grid: '#1f2937', border: '#1f2937' }
    : { bg: '#ffffff', text: '#6b7280', grid: '#f3f4f6', border: '#e5e7eb' };
}

export function CompareChart({ data, tickers, isIntraday = false }: CompareChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const toolTipRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRefs = useRef<Record<string, any>>({});
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== 'light';

  useEffect(() => {
    if (!containerRef.current) return;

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
        timeVisible: true,
        secondsVisible: false,
        ...(isIntraday && {
          tickMarkFormatter: (time: number) =>
            new Date(time * 1000).toLocaleTimeString('en-IN', {
              timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
            }),
        }),
      },
      width: containerRef.current.clientWidth,
      height: 400,
      attributionLogo: false,
    } as any);

    const resizeObserver = new ResizeObserver(entries => {
      chart.applyOptions({ width: entries[0].contentRect.width });
    });
    resizeObserver.observe(containerRef.current);
    chartRef.current = chart;

    const dateMap = new Map<string, Map<string, number>>();
    tickers.forEach(ticker => {
      const points = data.get(ticker) ?? [];
      points.forEach(p => {
        const key = String(p.time);
        if (!dateMap.has(key)) dateMap.set(key, new Map());
        dateMap.get(key)!.set(ticker, p.value);
      });
    });

    tickers.forEach((ticker, i) => {
      const points = data.get(ticker) ?? [];
      const normalized = normalizeToBase100(points);
      const series = chart.addSeries(AreaSeries, {
        lineColor: COMPARE_COLORS[i],
        topColor: `${COMPARE_COLORS[i]}33`,
        bottomColor: `${COMPARE_COLORS[i]}00`,
        lineWidth: 2,
        title: ticker,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      series.setData(normalized as any);
      seriesRefs.current[ticker] = series;
    });

    chart.subscribeCrosshairMove((param) => {
      const toolTipEl = toolTipRef.current;
      if (!toolTipEl) return;

      if (!param.point || !param.time) {
        toolTipEl.style.display = 'none';
        return;
      }

      const date = isIntraday
        ? new Date((param.time as number) * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })
        : String(param.time);

      let html = `<div class="font-medium text-gray-500 mb-1 text-xs">${escapeHtml(date)}</div>`;

      tickers.forEach((ticker, i) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const seriesData = param.seriesData.get(seriesRefs.current[ticker]) as any;
        if (seriesData) {
          const value = seriesData.value ?? seriesData.close ?? 100;
          const returnPct = value - 100;
          const colorClass = returnPct >= 0 ? 'text-green-600' : 'text-red-600';
          html += `<div class="flex items-center gap-2 text-xs">
            <span style="color:${COMPARE_COLORS[i]}">${escapeHtml(ticker)}</span>
            <span class="${colorClass}">
              ${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%
            </span>
          </div>`;
        }
      });

      toolTipEl.innerHTML = html;
      toolTipEl.style.display = 'block';

      const containerWidth = containerRef.current!.clientWidth;
      const x = param.point.x;
      toolTipEl.style.left = x > containerWidth / 2 ? `${x - 160}px` : `${x + 15}px`;
      toolTipEl.style.top = '10px';
    });

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      seriesRefs.current = {};
    };
  }, [data, tickers, isIntraday, isDark]);

  return (
    <div>
      <div className="relative">
        <div ref={containerRef} className="w-full" />
        <div
          ref={toolTipRef}
          className="absolute hidden z-10 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded p-2 pointer-events-none min-w-[120px] shadow-md"
        />
      </div>
      <p className="text-xs text-gray-500 mt-1">
        Charts powered by{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline">
          TradingView
        </a>
      </p>
    </div>
  );
}

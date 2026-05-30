import YahooFinance from 'yahoo-finance2';

// v3 ships a class that must be instantiated (v2 exported a ready singleton).
// suppressNotices silences the one-time survey banner from the server logs.
const yahooFinance = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'application/json',
};

export interface OHLCVBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IntradayBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface YahooQuote {
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  volume: number;
  dayHigh: number;
  dayLow: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
}

export interface YahooMetadata {
  longName?: string;
  shortName?: string;
  currency?: string;
  trailingPE?: number | null;
  trailingAnnualDividendYield?: number | null;
  fiftyTwoWeekHigh?: number | null;
  fiftyTwoWeekLow?: number | null;
  netAssets?: number | null;
}

// Days back / chart interval for each supported range. period1 is derived from
// `days` at call time; intraday (1d) is handled separately.
const RANGE_CONFIG: Record<string, { days: number; interval: '1d' | '1wk' | '1mo' }> = {
  '1w': { days: 7, interval: '1d' },
  '1m': { days: 31, interval: '1d' },
  '3m': { days: 92, interval: '1d' },
  '6m': { days: 183, interval: '1d' },
  'ytd': { days: 366, interval: '1d' },
  '1y': { days: 366, interval: '1d' },
  '3y': { days: 1100, interval: '1wk' },
  '5y': { days: 1830, interval: '1wk' },
  'max': { days: 9999, interval: '1mo' },
};

function assertINR(currency: string | undefined, ticker: string): void {
  if (currency && currency !== 'INR') {
    throw new Error(`Unexpected currency ${currency} for ${ticker} — expected INR`);
  }
}

/**
 * Retained for backward compatibility (still imported by the Inngest job and
 * available as an escape hatch). Performs a raw fetch with exponential backoff.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchWithBackoff(url: string, retries = 3): Promise<any> {
  const delays = [5000, 15000, 60000];
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (res.status === 429) throw new Error('Rate limited');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i === retries) throw e;
      await new Promise(r => setTimeout(r, delays[i]));
    }
  }
}

export async function fetchYahooQuote(yahooTicker: string): Promise<YahooQuote> {
  const q = await yahooFinance.quote(yahooTicker);
  if (!q || q.regularMarketPrice == null) {
    throw new Error(`No quote returned for ${yahooTicker}`);
  }
  assertINR(q.currency, yahooTicker);

  const price = q.regularMarketPrice as number;
  const previousClose = (q.regularMarketPreviousClose ?? price) as number;
  const change = (q.regularMarketChange ?? price - previousClose) as number;
  const changePct = (q.regularMarketChangePercent
    ?? (previousClose ? (change / previousClose) * 100 : 0)) as number;

  return {
    price,
    previousClose,
    change,
    changePct,
    volume: (q.regularMarketVolume ?? 0) as number,
    dayHigh: (q.regularMarketDayHigh ?? price) as number,
    dayLow: (q.regularMarketDayLow ?? price) as number,
    fiftyTwoWeekHigh: (q.fiftyTwoWeekHigh ?? price) as number,
    fiftyTwoWeekLow: (q.fiftyTwoWeekLow ?? price) as number,
  };
}

/**
 * Fetch fund metadata via quoteSummary. Returns null on failure so callers can
 * fall back gracefully.
 */
export async function fetchYahooMetadata(yahooTicker: string): Promise<YahooMetadata | null> {
  try {
    const summary = await yahooFinance.quoteSummary(yahooTicker, {
      modules: ['price', 'summaryDetail', 'defaultKeyStatistics'],
    });
    const currency = summary.price?.currency ?? summary.summaryDetail?.currency;
    assertINR(currency, yahooTicker);
    return {
      longName: summary.price?.longName ?? undefined,
      shortName: summary.price?.shortName ?? undefined,
      currency,
      trailingPE: summary.summaryDetail?.trailingPE ?? null,
      trailingAnnualDividendYield: summary.summaryDetail?.trailingAnnualDividendYield ?? null,
      fiftyTwoWeekHigh: summary.summaryDetail?.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: summary.summaryDetail?.fiftyTwoWeekLow ?? null,
      netAssets: summary.defaultKeyStatistics?.totalAssets ?? null,
    };
  } catch (e) {
    console.error('quoteSummary failed:', yahooTicker, e);
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ChartQuoteRow = { date: Date; open: number | null; high: number | null; low: number | null; close: number | null; volume: number | null };

function toDateIST(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Retained for backward compatibility with code that fetched a raw Yahoo chart
 * JSON payload and parsed it. Accepts either a raw chart payload OR a
 * yahoo-finance2 chart result and normalizes to OHLCVBar[].
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseYahooHistory(data: any): OHLCVBar[] {
  // yahoo-finance2 chart() result shape
  if (data?.quotes && Array.isArray(data.quotes)) {
    return (data.quotes as ChartQuoteRow[])
      .filter(r => r.close != null && !isNaN(r.close as number))
      .map(r => ({
        time: toDateIST(new Date(r.date)),
        open: (r.open ?? r.close) as number,
        high: (r.high ?? r.close) as number,
        low: (r.low ?? r.close) as number,
        close: r.close as number,
        volume: (r.volume ?? 0) as number,
      }));
  }

  // Raw v8 chart JSON shape
  const result = data.chart.result[0];
  const timestamps: number[] = result.timestamp ?? [];
  const quote = result.indicators.quote[0];
  const { open, high, low, close, volume } = quote;

  return timestamps
    .map((ts, i) => ({
      time: new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      open: open[i] ?? close[i],
      high: high[i] ?? close[i],
      low: low[i] ?? close[i],
      close: close[i],
      volume: volume[i] ?? 0,
    }))
    .filter(bar => bar.close !== null && bar.close !== undefined && !isNaN(bar.close));
}

export async function fetchYahooHistory(
  yahooTicker: string,
  range: string
): Promise<{ bars: OHLCVBar[]; isIntraday: boolean }> {
  if (range === '1d') {
    const period1 = new Date();
    period1.setDate(period1.getDate() - 1);
    const chart = await yahooFinance.chart(yahooTicker, {
      period1,
      interval: '5m',
    });
    assertINR(chart.meta?.currency, yahooTicker);
    const bars: IntradayBar[] = (chart.quotes as ChartQuoteRow[])
      .filter(r => r.close != null && !isNaN(r.close as number))
      .map(r => ({
        time: Math.floor(new Date(r.date).getTime() / 1000),
        open: (r.open ?? r.close) as number,
        high: (r.high ?? r.close) as number,
        low: (r.low ?? r.close) as number,
        close: r.close as number,
        volume: (r.volume ?? 0) as number,
      }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { bars: bars as any, isIntraday: true };
  }

  const cfg = RANGE_CONFIG[range] ?? RANGE_CONFIG['1y'];
  const period1 = new Date();
  period1.setDate(period1.getDate() - cfg.days);

  const chart = await yahooFinance.chart(yahooTicker, {
    period1,
    interval: cfg.interval,
  });
  assertINR(chart.meta?.currency, yahooTicker);

  return { bars: parseYahooHistory(chart), isIntraday: false };
}

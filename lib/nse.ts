import { getCached, setCached } from '@/lib/cache';
import { getQuoteTTL } from '@/lib/market';

export interface NSEEtfRecord {
  symbol: string;
  assets: string;   // ETF description/index tracked
  nav: string;      // iNAV value (Indicative NAV)
  ltP: string;      // last traded price
  chn: string;      // change
  per: string;      // percent change
  qty: string;      // volume
  wkhi: string;     // 52-week high
  wklo: string;     // 52-week low
  prevClose: string;
  series: string;
  perChange365d?: number; // NSE-provided 1-year price return %
}

export interface InavInfo {
  inav: number;
  ltp: number | null;
  premiumDiscountPct: number | null;
  oneYearReturn: number | null;
}

const INAV_CACHE_KEY = 'nse:inav-map';
const NSE_COOKIES_KEY = 'nse:cookies';

function toNum(v: string | number | undefined | null): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isNaN(n) ? null : n;
}

/**
 * Returns a map of upper-cased ticker -> live iNAV info from NSE, cached in
 * Redis (60s during market hours, 3600s when closed). Premium/discount is
 * computed from NSE's own last-traded price vs the indicative NAV. Never
 * throws — returns an empty map if NSE is unreachable.
 */
export async function getInavMap(): Promise<Record<string, InavInfo>> {
  const cached = await getCached<Record<string, InavInfo>>(INAV_CACHE_KEY);
  if (cached) return cached;

  try {
    const records = await fetchNSEEtfsWithInav();
    const map: Record<string, InavInfo> = {};
    for (const r of records) {
      const inav = toNum(r.nav);
      if (!r.symbol || inav == null || inav <= 0) continue;
      const ltp = toNum(r.ltP);
      map[r.symbol.toUpperCase()] = {
        inav,
        ltp,
        premiumDiscountPct: ltp != null ? ((ltp - inav) / inav) * 100 : null,
        oneYearReturn: toNum(r.perChange365d),
      };
    }
    await setCached(INAV_CACHE_KEY, map, getQuoteTTL());
    return map;
  } catch (e) {
    console.error('getInavMap failed:', e);
    return {};
  }
}

async function getNSECookies(): Promise<string> {
  const cached = await getCached<string>(NSE_COOKIES_KEY);
  if (cached) return cached;

  const res = await fetch('https://www.nseindia.com/market-data/exchange-traded-funds-etf', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Accept-Encoding': 'gzip, deflate, br',
      'Connection': 'keep-alive',
    },
  });
  const raw = res.headers.getSetCookie?.() ?? [];
  const cookies = raw.length
    ? raw.map(c => c.split(';')[0]).join('; ')
    : (res.headers.get('set-cookie') ?? '').split(',').map((c: string) => c.split(';')[0].trim()).join('; ');

  if (cookies) await setCached(NSE_COOKIES_KEY, cookies, 600); // reuse for 10 minutes
  return cookies;
}

export async function fetchNSEEtfsWithInav(): Promise<NSEEtfRecord[]> {
  const cookies = await getNSECookies();
  const res = await fetch('https://www.nseindia.com/api/etf', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.5',
      'Referer': 'https://www.nseindia.com/market-data/exchange-traded-funds-etf',
      'Cookie': cookies,
      'Connection': 'keep-alive',
    },
  });
  if (!res.ok) throw new Error(`NSE API returned ${res.status}`);
  const data = await res.json();
  return (data?.data ?? []) as NSEEtfRecord[];
}

export async function fetchNSEEtfCsv(): Promise<Array<{ symbol: string; isin: string; name: string }>> {
  const res = await fetch('https://archives.nseindia.com/content/equities/eq_etfseclist.csv', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Referer': 'https://www.nseindia.com/',
    },
  });
  if (!res.ok) throw new Error(`NSE CSV returned ${res.status}`);
  const text = await res.text();
  const lines = text.split('\n').filter(l => l.trim());
  if (!lines.length) return [];

  const headers = lines[0].split(',').map(h => h.replace(/"/g, '').trim().toLowerCase());
  const symbolIdx = headers.findIndex(h => h === 'symbol');
  const nameIdx = headers.findIndex(h => h.includes('name'));
  const isinIdx = headers.findIndex(h => h.includes('isin'));

  if (symbolIdx === -1) throw new Error('Could not find Symbol column in NSE CSV');

  return lines.slice(1).map(line => {
    const cols = line.split(',').map(c => c.replace(/"/g, '').trim());
    return {
      symbol: cols[symbolIdx] ?? '',
      name: nameIdx !== -1 ? cols[nameIdx] ?? '' : '',
      isin: isinIdx !== -1 ? cols[isinIdx] ?? '' : '',
    };
  }).filter(r => r.symbol);
}

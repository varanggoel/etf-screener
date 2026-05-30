/**
 * Fixes the indexTracked field in etfs.json and the database.
 *
 * The NSE live API's `assets` field and NSE CSV's `Underlying` column often contain
 * the fund's own scheme name instead of the underlying index. This script normalises
 * everything to a clean, human-readable index name by:
 *   1. Splitting CamelCase concatenated strings
 *   2. Stripping AMC/fund-house prefixes
 *   3. Removing " ETF" / "Exchange Traded Fund" suffixes
 *   4. Applying per-value overrides for edge cases
 *   5. Deduplicating Gold / Silver commodity references
 */
import { config } from 'dotenv';
config({ path: '.env.local' });

import fs from 'fs';
import path from 'path';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { eq } from 'drizzle-orm';

const db = drizzle(neon(process.env.DATABASE_URL!));

// ── Hard overrides for values the algorithm can't handle cleanly ──────────────
const OVERRIDES: Record<string, string | null> = {
  'SENSEX': 'S&P BSE Sensex',
  'BSESENSEXIndex': 'S&P BSE Sensex',
  'GovernmentSecurities': 'Government Securities',
  'Nifty1Drateindex': 'Nifty 1D Rate Index',
  'Nifty1DRateIndex': 'Nifty 1D Rate Index',
  'GSEC10NSEIndex': 'G-Sec 10 NSE Index',
  'NiftyGS813Yr': 'Nifty 8-13 Yr G-Sec Index',
  'NiftyDivOpps50': 'Nifty Dividend Opportunities 50 Index',
  'NiftyCPSE': 'Nifty CPSE Index',
  'NiftyConsumption': 'Nifty India Consumption Index',
  'NiftyBHARATBond': 'Nifty BHARAT Bond Index',
  'BHARATBondETF-April2033': 'BHARAT Bond Index - April 2033',
  'NiftyBHARATBondIndex April2031': 'BHARAT Bond Index - April 2031',
  'NiftyBHARATBondIndex-April2032': 'BHARAT Bond Index - April 2032',
  'NASDAQ-100Index': 'Nasdaq 100 Index',
  'NasdaqQ-50TotalReturnIndex': 'Nasdaq Q-50 Total Return Index',
  'NYSEFANG+TotalReturnIndex': 'NYSE FANG+ Total Return Index',
  'S&PBSE500index': 'S&P BSE 500 Index',
  'S&PBSEBHARAT22index': 'S&P BSE BHARAT 22 Index',
  'S&PBSELiquidRateIndex.': 'S&P BSE Liquid Rate Index',
  'S&PBSEMidcapSelectIndex': 'S&P BSE Midcap Select Index',
  'S&P500Top50TotalReturnIndex': 'S&P 500 Top 50 Total Return Index',
  'MSCIIndiaIndex': 'MSCI India Index',
  'HangSengIndex': 'Hang Seng Index',
  'HangSengTECHTotalReturnIndex': 'Hang Seng Tech Total Return Index',
  'NiftyITTRIIndex': 'Nifty IT Total Return Index',
  'NiftyHealthcareTRIIndex': 'Nifty Healthcare Total Return Index',
  'PhysicalpriceofSilver': 'Silver Price (Domestic)',
  'DomesticpriceofSilver': 'Silver Price (Domestic)',
  'DomesticPriceofSilver': 'Silver Price (Domestic)',
  // Junk / too generic → drop
  'Shariah': null,
  'Equity Index': null,
  'Index': null,
  'Liquid': null,
  'Commodity': null,
  'CPSE ETF': 'Nifty CPSE Index',
};

// ── Gold / Silver commodity normalisations ───────────────────────────────────
const GOLD_RAW = new Set([
  'Gold', 'gold',
  'Commodity - Gold', 'Commodity Gold', 'Commodity-Gold', 'Commodity   Gold',
  'CommodityGold', 'Commodity  Gold',
  'Domestic price of Gold', 'Domestic Price of Physical Gold',
  'DomesticPriceofGold',
]);
const SILVER_RAW = new Set([
  'Silver', 'silver',
  'Commodity - Silver', 'Commodity-Silver', 'CommoditySilver',
  'Domestic price of Silver', 'Domestic Price of Physical Silver',
  'Physical price of Silver',
  'PhysicalpriceofSilver', 'DomesticPriceofSilver', 'DomesticpriceofSilver',
]);

// ── AMC prefixes to strip (longest first so "Mirae Asset Mutual Fund…" beats "Mirae Asset") ──
const AMC_PREFIXES = [
  'Mirae Asset Mutual Fund - Mirae Asset',
  'Aditya Birla Sun Life',
  'Baroda BNP Paribas',
  'ICICI Prudential',
  'Bajaj Finserv',
  'Motilal Oswal',
  'Canara Robeco',
  'Nippon India',
  'Zerodha',
  'Edelweiss',
  'Mirae Asset',
  'WhiteOak',
  'LIC MF',
  'Kotak',
  'HDFC',
  'UTI',
  'DSP',
  'SBI',
  'Tata',
  'Axis',
  'Navi',
  'Groww',
  'Bandhan',
  'Samco',
  'Quantum',
  'Invesco',
  'Helios',
  'PGIM',
  'Franklin',
  'Shriram',
  '360 One',
];

function splitCamel(s: string): string {
  return s
    .replace(/([A-Z]{2,})([A-Z][a-z])/g, '$1 $2')   // ICICIPrudential → ICICI Prudential
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')            // niftyBank → nifty Bank
    .replace(/([A-Za-z])(\d)/g, '$1 $2')              // Nifty50 → Nifty 50
    .replace(/(\d)([A-Za-z])/g, '$1 $2')              // 50ETF → 50 ETF
    .replace(/\s+/g, ' ')
    .trim();
}

function normalize(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ');

  // Hard overrides first
  if (Object.prototype.hasOwnProperty.call(OVERRIDES, trimmed)) return OVERRIDES[trimmed];

  // Commodity gold / silver
  if (GOLD_RAW.has(trimmed)) return 'Gold Price (Domestic)';
  if (SILVER_RAW.has(trimmed)) return 'Silver Price (Domestic)';

  // Generic junk
  const lower = trimmed.toLowerCase();
  if (['index', 'liquid', 'shariah', 'equity index', 'commodity'].includes(lower)) return null;

  // CamelCase split
  let s = splitCamel(trimmed);

  // Strip AMC prefix
  for (const prefix of AMC_PREFIXES) {
    if (s.startsWith(prefix + ' ')) {
      s = s.slice(prefix.length).trim();
      break;
    }
    // Case-insensitive fallback for ALL-CAPS entries like "HDFC NIFTY 100 ETF"
    if (s.toLowerCase().startsWith(prefix.toLowerCase() + ' ')) {
      s = s.slice(prefix.length).trim();
      break;
    }
  }

  // Strip trailing " ETF" and "Exchange Traded Fund" variants
  s = s.replace(/\s+ETF\s*$/i, '').trim();
  s = s.replace(/\s+Exchange Traded Fund(\s*\(ETF\))?\s*$/i, '').trim();
  s = s.replace(/\.$/, '').trim();

  // Normalise ALL-CAPS "NIFTY" → "Nifty"
  s = s.replace(/\bNIFTY\b/g, 'Nifty');

  // If the result STILL starts with an AMC name, it's a fund name we couldn't strip — drop it
  const sLower = s.toLowerCase();
  if (AMC_PREFIXES.some(p => sLower.startsWith(p.toLowerCase() + ' '))) return null;

  if (!s || ['index', 'liquid', 'shariah', 'equity index', 'commodity'].includes(sLower)) return null;

  return s;
}

// ── Fetch NSE ETF CSV ─────────────────────────────────────────────────────────
async function fetchNSECsv(): Promise<Map<string, string>> {
  console.log('Fetching NSE ETF security list CSV…');
  const res = await fetch('https://archives.nseindia.com/content/equities/eq_etfseclist.csv', {
    headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.nseindia.com/' },
  });
  if (!res.ok) throw new Error(`NSE CSV returned ${res.status}`);
  const text = await res.text();
  const lines = text.split('\n').filter(l => l.trim());
  // header: Symbol,Underlying,SecurityName,DateofListing,MarketLot,ISINNumber,FaceValue
  const map = new Map<string, string>();
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const symbol = cols[0]?.trim();
    const underlying = cols[1]?.trim();
    if (symbol && underlying) map.set(symbol.toUpperCase(), underlying);
  }
  console.log(`  → ${map.size} entries`);
  return map;
}

// ── Main ──────────────────────────────────────────────────────────────────────
(async () => {
  const csvMap = await fetchNSECsv();

  // Load etfs.json
  const etfsJsonPath = path.join(__dirname, '../data/etfs.json');
  const etfData: any[] = JSON.parse(fs.readFileSync(etfsJsonPath, 'utf-8'));

  let updated = 0, unchanged = 0, dropped = 0;

  for (const etf of etfData) {
    const csvUnderlying = csvMap.get(etf.ticker?.toUpperCase());
    // Prefer CSV Underlying; fall back to current index_tracked
    const raw = csvUnderlying ?? etf.index_tracked ?? null;
    const cleaned = normalize(raw);

    if (cleaned === etf.index_tracked) { unchanged++; continue; }

    if (cleaned) {
      etf.index_tracked = cleaned;
      updated++;
    } else {
      // Keep the old value if we couldn't produce a clean one
      // (better than setting null for ETFs that already had something reasonable)
      const fallback = normalize(etf.index_tracked ?? '');
      if (fallback) { etf.index_tracked = fallback; updated++; }
      else { dropped++; }
    }
  }

  // Write back to etfs.json
  fs.writeFileSync(etfsJsonPath, JSON.stringify(etfData, null, 2));
  console.log(`\netfs.json updated — ${updated} changed, ${unchanged} unchanged, ${dropped} left as-is`);

  // Update the database
  console.log('\nUpdating database…');
  let dbUpdated = 0;
  for (const etf of etfData) {
    if (etf.index_tracked !== undefined) {
      await db.update(etfs)
        .set({ indexTracked: etf.index_tracked })
        .where(eq(etfs.ticker, etf.ticker));
      dbUpdated++;
    }
  }
  console.log(`Database updated — ${dbUpdated} rows`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

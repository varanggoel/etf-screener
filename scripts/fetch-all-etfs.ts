/**
 * Fetches all ~326 Indian ETFs from NSE + AMFI, merges with existing data,
 * writes data/etfs.json, then re-seeds the database.
 *
 * Matching strategy: NSE symbol → AMFI scheme by ISIN (from AMFI NAVAll.txt parts[1])
 * Fallback: fuzzy match on cleaned scheme name vs NSE assets field.
 */
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { fetchNSEEtfsWithInav, fetchNSEEtfCsv } from '../lib/nse';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

interface EtfEntry {
  ticker: string;
  yahoo_ticker: string;
  amfi_code: string | null;
  name: string;
  short_name: string | null;
  amc: string | null;
  category: string | null;
  index_tracked: string | null;
}

// --- AMC extraction from scheme name ---
const AMC_PREFIXES: [RegExp, string][] = [
  [/^nippon india/i, 'Nippon India'],
  [/^sbi/i, 'SBI'],
  [/^icici prudential/i, 'ICICI Prudential'],
  [/^kotak/i, 'Kotak'],
  [/^mirae asset/i, 'Mirae Asset'],
  [/^hdfc/i, 'HDFC'],
  [/^uti/i, 'UTI'],
  [/^axis/i, 'Axis'],
  [/^dsp/i, 'DSP'],
  [/^edelweiss/i, 'Edelweiss'],
  [/^motilal oswal/i, 'Motilal Oswal'],
  [/^aditya birla/i, 'Aditya Birla'],
  [/^franklin/i, 'Franklin Templeton'],
  [/^tata/i, 'Tata'],
  [/^whiteoak/i, 'WhiteOak'],
  [/^navi/i, 'Navi'],
  [/^zerodha/i, 'Zerodha'],
  [/^groww/i, 'Groww'],
  [/^quantum/i, 'Quantum'],
  [/^invesco/i, 'Invesco'],
  [/^pgim/i, 'PGIM'],
  [/^bandhan/i, 'Bandhan'],
  [/^baroda/i, 'Baroda BNP Paribas'],
  [/^canara robeco/i, 'Canara Robeco'],
  [/^l&t/i, 'L&T'],
  [/^360 one/i, '360 One'],
  [/^trust/i, 'Trust MF'],
  [/^bajaj finserv/i, 'Bajaj Finserv'],
  [/^helios/i, 'Helios'],
  [/^samco/i, 'Samco'],
];

function extractAmc(schemeName: string): string | null {
  for (const [re, amc] of AMC_PREFIXES) {
    if (re.test(schemeName)) return amc;
  }
  return null;
}

// --- Category from index name ---
function deriveCategory(indexOrName: string): string | null {
  const s = indexOrName.toLowerCase();
  if (s.includes('gold')) return 'Commodity';
  if (s.includes('silver')) return 'Commodity';
  if (s.includes('bharat bond') || s.includes('liquid') || s.includes('debt') || s.includes('g-sec') || s.includes('gilt') || s.includes('sdl')) return 'Debt';
  if (s.includes('nasdaq') || s.includes('s&p 500') || s.includes('us ') || s.includes('global') || s.includes('hang seng') || s.includes('china') || s.includes('japan')) return 'International';
  if (s.includes('bank') || s.includes('financial')) return 'Sectoral - Banking & Finance';
  if (s.includes('it ') || s.includes('technology') || s.includes(' it')) return 'Sectoral - Technology';
  if (s.includes('pharma') || s.includes('healthcare') || s.includes('health care')) return 'Sectoral - Healthcare';
  if (s.includes('auto')) return 'Sectoral - Auto';
  if (s.includes('fmcg') || s.includes('consumption')) return 'Sectoral - FMCG';
  if (s.includes('energy') || s.includes('power')) return 'Sectoral - Energy';
  if (s.includes('infra')) return 'Sectoral - Infrastructure';
  if (s.includes('realty') || s.includes('real estate')) return 'Sectoral - Realty';
  if (s.includes('media')) return 'Sectoral - Media';
  if (s.includes('metal') || s.includes('steel')) return 'Sectoral - Metals';
  if (s.includes('psu') || s.includes('cpse') || s.includes('public sector')) return 'Thematic - PSU';
  if (s.includes('esg')) return 'Thematic - ESG';
  if (s.includes('momentum')) return 'Smart Beta - Momentum';
  if (s.includes('low vol') || s.includes('lowvol')) return 'Smart Beta - Low Volatility';
  if (s.includes('alpha') && !s.includes('kotak')) return 'Smart Beta - Alpha';
  if (s.includes('quality')) return 'Smart Beta - Quality';
  if (s.includes('value')) return 'Smart Beta - Value';
  if (s.includes('dividend') || s.includes('div ')) return 'Smart Beta - Dividend';
  if (s.includes('midcap') || s.includes('mid cap') || s.includes('midsmallcap')) return 'Equity - Midcap';
  if (s.includes('smallcap') || s.includes('small cap')) return 'Equity - Smallcap';
  if (s.includes('nifty') || s.includes('sensex') || s.includes('nifty 50') || s.includes('bse')) return 'Equity - Broad Market';
  return 'Equity - Broad Market';
}

// --- AMFI NAV file parser that also captures ISIN ---
async function fetchAMFIWithIsin(): Promise<Map<string, { amfiCode: string; schemeName: string; nav: number }>> {
  console.log('Fetching AMFI NAV data...');
  const res = await fetch('https://www.amfiindia.com/spages/NAVAll.txt');
  const text = await res.text();
  const lines = text.split('\n');

  const isinMap = new Map<string, { amfiCode: string; schemeName: string; nav: number }>();

  for (const line of lines) {
    const parts = line.split(';');
    // ETF lines have 6 parts: code;isin;isin2;name;nav;date
    // Non-ETF fund lines have 8 parts: code;isin;isin2;name;nav;repurchase;sale;date
    if (parts.length < 6) continue;
    const nav = parseFloat(parts[4]);
    if (isNaN(nav)) continue;
    const isin = parts[1]?.trim();
    const amfiCode = parts[0]?.trim();
    const schemeName = parts[3]?.trim();
    if (isin && isin.startsWith('INF') && isin.length === 12 && amfiCode) {
      isinMap.set(isin, { amfiCode, schemeName, nav });
    }
  }

  console.log(`AMFI: parsed ${isinMap.size} ISIN entries`);
  return isinMap;
}

async function main() {
  // 1. Fetch NSE ETF list (symbol + ISIN)
  console.log('Fetching NSE ETF CSV...');
  let nseByIsin = new Map<string, { symbol: string; name: string }>();
  let nseSymbols: string[] = [];
  try {
    const csvRows = await fetchNSEEtfCsv();
    nseSymbols = csvRows.map(r => r.symbol);
    for (const r of csvRows) {
      if (r.isin) nseByIsin.set(r.isin, { symbol: r.symbol, name: r.name });
    }
    console.log(`NSE CSV: ${csvRows.length} ETFs`);
  } catch (e) {
    console.warn('NSE CSV failed, falling back to NSE API symbols:', (e as Error).message);
  }

  // 2. Fetch NSE live data (includes iNAV and index tracked via assets field)
  console.log('Fetching NSE live ETF data...');
  const nseRecords = await fetchNSEEtfsWithInav();
  const nseAssetsMap = new Map(nseRecords.map(r => [r.symbol, r.assets]));
  // Merge symbols from live data too
  for (const r of nseRecords) {
    if (!nseSymbols.includes(r.symbol)) nseSymbols.push(r.symbol);
  }
  console.log(`Total unique NSE symbols: ${nseSymbols.length}`);

  // 3. Fetch AMFI data with ISINs
  const amfiByIsin = await fetchAMFIWithIsin();

  // 4. Load existing etfs.json to preserve hand-curated fields
  const etfsJsonPath = path.join(__dirname, '../data/etfs.json');
  const existing: EtfEntry[] = JSON.parse(fs.readFileSync(etfsJsonPath, 'utf-8'));
  const existingByTicker = new Map(existing.map(e => [e.ticker, e]));

  // 5. Build comprehensive list
  const result: EtfEntry[] = [];
  let matched = 0, unmatched = 0;

  for (const symbol of nseSymbols) {
    if (!symbol) continue;

    const existing_ = existingByTicker.get(symbol);
    const assetsField = nseAssetsMap.get(symbol) ?? '';

    // Try to find AMFI match via ISIN from CSV
    const csvEntry = [...nseByIsin.entries()].find(([, v]) => v.symbol === symbol);
    const amfiEntry = csvEntry ? amfiByIsin.get(csvEntry[0]) : undefined;

    const schemeName = amfiEntry?.schemeName ?? existing_?.name ?? assetsField ?? symbol;
    const amfiCode = amfiEntry?.amfiCode ?? existing_?.amfi_code ?? null;
    const indexTracked = assetsField || existing_?.index_tracked || null;
    const amc = existing_?.amc ?? extractAmc(schemeName);
    const category = existing_?.category ?? deriveCategory(indexTracked ?? schemeName);

    if (amfiEntry) matched++; else unmatched++;

    result.push({
      ticker: symbol,
      yahoo_ticker: existing_?.yahoo_ticker ?? `${symbol}.NS`,
      amfi_code: amfiCode,
      name: schemeName,
      short_name: existing_?.short_name ?? symbol,
      amc,
      category,
      index_tracked: indexTracked,
    });
  }

  console.log(`Built ${result.length} ETFs (${matched} with AMFI match, ${unmatched} without)`);

  // 6. Write back to data/etfs.json
  fs.writeFileSync(etfsJsonPath, JSON.stringify(result, null, 2));
  console.log(`Written to data/etfs.json`);

  // 7. Seed into database
  console.log('Seeding database...');
  let seeded = 0;
  for (const etf of result) {
    await db.insert(etfs).values({
      ticker: etf.ticker,
      yahooTicker: etf.yahoo_ticker,
      amfiCode: etf.amfi_code ?? null,
      name: etf.name,
      shortName: etf.short_name ?? null,
      amc: etf.amc ?? null,
      category: etf.category ?? null,
      indexTracked: etf.index_tracked ?? null,
    }).onConflictDoUpdate({
      target: [etfs.ticker],
      set: {
        yahooTicker: etf.yahoo_ticker,
        amfiCode: etf.amfi_code ?? null,
        name: etf.name,
        shortName: etf.short_name ?? null,
        amc: etf.amc ?? null,
        category: etf.category ?? null,
        indexTracked: etf.index_tracked ?? null,
      },
    });
    seeded++;
  }

  console.log(`Seeded ${seeded} ETFs into database`);
  process.exit(0);
}

main().catch(console.error);

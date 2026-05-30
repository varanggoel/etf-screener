import { sql } from 'drizzle-orm';

export interface AMFIRecord {
  amfiCode: string;
  schemeName: string;
  nav: number;
  date: string;
}

/**
 * Writes `aum_cr` for many ETFs in a single bulk UPDATE (one DB round-trip),
 * which is far more reliable over neon-http than issuing one UPDATE per row.
 * Returns the number of rows written. The `db` is passed in so this works from
 * both standalone scripts and the Inngest runtime.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function applyAumUpdates(db: any, updates: { ticker: string; aumCr: number }[]): Promise<number> {
  if (!updates.length) return 0;
  const values = sql.join(
    updates.map(u => sql`(${u.ticker}, ${u.aumCr.toFixed(2)}::numeric)`),
    sql`, `,
  );
  await db.execute(sql`
    update etfs as e
    set aum_cr = v.aum, metadata_updated_at = now()
    from (values ${values}) as v(ticker, aum)
    where e.ticker = v.ticker
  `);
  return updates.length;
}

const AAUM_BASE = 'https://www.amfiindia.com/api/average-aum-schemewise';
const AAUM_HEADERS = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };

interface AaumScheme {
  SchemeNAVName: string;
  AMFI_Code: number;
  AverageAumForTheMonth: {
    ExcludingFundOfFundsDomesticButIncludingFundOfFundsOverseas?: number | null;
    FundOfFundsDomestic?: number | null;
  };
}
interface AaumGroup { Mfname: string; schemes: AaumScheme[] }

/**
 * Fetches AMFI's scheme-wise quarterly Average AUM and returns a map of
 * `amfiCode -> AUM in ₹ crore` for the most recent published quarter. AMFI
 * reports values in ₹ lakhs (1 crore = 100 lakhs). This is the only official
 * free source of per-scheme AUM for Indian ETFs; Yahoo/NSE do not expose it.
 *
 * The endpoint is a 3-step chain: list financial years → list that year's
 * quarters (periods) → fetch the scheme rows for a (fyId, periodId) pair. We
 * always resolve the latest available year + quarter.
 */
export async function fetchAmfiAaumMap(): Promise<Map<string, number>> {
  const get = async (qs: string) => {
    const res = await fetch(`${AAUM_BASE}?${qs}`, { headers: AAUM_HEADERS });
    if (!res.ok) throw new Error(`AMFI AAUM ${res.status} for ${qs}`);
    return res.json();
  };

  // Latest financial year (the list is returned newest-first; id 1 = current FY).
  const fyResp = await get('strType=Typewise&MF_ID=0');
  const fyId = fyResp?.data?.[0]?.id;
  if (fyId == null) throw new Error('AMFI AAUM: no financial years returned');

  // Latest published quarter within that FY (periods[0] = most recent).
  const periodResp = await get(`strType=Typewise&MF_ID=0&fyId=${fyId}`);
  const periodId = periodResp?.data?.periods?.[0]?.id;
  if (periodId == null) throw new Error('AMFI AAUM: no periods returned');

  const data = await get(`strType=Typewise&MF_ID=0&fyId=${fyId}&periodId=${periodId}`);
  const groups: AaumGroup[] = Array.isArray(data?.data) ? data.data : [];

  const map = new Map<string, number>();
  for (const g of groups) {
    for (const s of g.schemes ?? []) {
      const lakhs =
        (s.AverageAumForTheMonth?.ExcludingFundOfFundsDomesticButIncludingFundOfFundsOverseas ?? 0) +
        (s.AverageAumForTheMonth?.FundOfFundsDomestic ?? 0);
      if (s.AMFI_Code != null && lakhs > 0) {
        map.set(String(s.AMFI_Code), lakhs / 100); // lakhs → crore
      }
    }
  }
  return map;
}

function parseAMFIDate(raw: string): string {
  const months: Record<string, string> = {
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
    Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
  };
  const [d, m, y] = raw.split('-');
  return `${y}-${months[m]}-${d.padStart(2, '0')}`;
}

export async function parseAMFINav(): Promise<AMFIRecord[]> {
  const res = await fetch('https://www.amfiindia.com/spages/NAVAll.txt');
  const text = await res.text();
  const lines = text.split('\n');
  const records: AMFIRecord[] = [];

  for (const line of lines) {
    const parts = line.split(';');
    // ETF lines: 6 parts (code;isin;isin2;name;nav;date)
    // Regular fund lines: 8 parts (code;isin;isin2;name;nav;repurchase;sale;date)
    if (parts.length < 6) continue;
    const nav = parseFloat(parts[4]);
    if (isNaN(nav)) continue;

    const rawDate = (parts.length >= 8 ? parts[7] : parts[5]).trim();
    const date = parseAMFIDate(rawDate);

    records.push({
      amfiCode: parts[0].trim(),
      schemeName: parts[3].trim(),
      nav,
      date,
    });
  }

  return records;
}

export async function fetchAMFIHistory(amfiCode: string, fromDate: string, toDate: string): Promise<AMFIRecord[]> {
  const url = `http://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx?tp=1&frmdt=${fromDate}&todt=${toDate}&SchemeCode=${amfiCode}`;
  const res = await fetch(url);
  const text = await res.text();
  const lines = text.split('\n');
  const records: AMFIRecord[] = [];

  for (const line of lines) {
    const parts = line.split(';');
    if (parts.length < 8) continue;
    const nav = parseFloat(parts[4]);
    if (isNaN(nav)) continue;

    const rawDate = parts[7].trim();
    try {
      const date = parseAMFIDate(rawDate);
      records.push({ amfiCode, schemeName: parts[3].trim(), nav, date });
    } catch {
      continue;
    }
  }

  return records;
}

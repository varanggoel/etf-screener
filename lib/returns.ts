import { db } from './db';
import { priceHistory } from '@/drizzle/schema';
import { eq, and, lte, desc, sql } from 'drizzle-orm';

export function calcReturn(current: number | null, base: number | null): number | null {
  if (!current || !base) return null;
  return ((current - base) / base) * 100;
}

export interface BatchReturn {
  oneYear: number | null;
  threeYear: number | null;
}

/**
 * Computes 1Y and 3Y price returns for every ticker that has price history, in
 * a single query (DISTINCT ON picks the latest close and the close on/before
 * the 1y / 3y anchor dates). Tickers with no history are simply absent.
 */
export async function getBatchReturns(): Promise<Record<string, BatchReturn>> {
  const rows = await db.execute(sql`
    WITH latest AS (
      SELECT DISTINCT ON (ticker) ticker, close::float8 AS close
      FROM price_history ORDER BY ticker, date DESC
    ),
    y1 AS (
      SELECT DISTINCT ON (ticker) ticker, close::float8 AS close
      FROM price_history WHERE date <= (CURRENT_DATE - INTERVAL '1 year')
      ORDER BY ticker, date DESC
    ),
    y3 AS (
      SELECT DISTINCT ON (ticker) ticker, close::float8 AS close
      FROM price_history WHERE date <= (CURRENT_DATE - INTERVAL '3 years')
      ORDER BY ticker, date DESC
    )
    SELECT l.ticker AS ticker, l.close AS latest, y1.close AS y1, y3.close AS y3
    FROM latest l
    LEFT JOIN y1 ON y1.ticker = l.ticker
    LEFT JOIN y3 ON y3.ticker = l.ticker
  `);

  // neon-http returns either an array of rows or { rows: [...] }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: any[] = Array.isArray(rows) ? rows : ((rows as any).rows ?? []);
  const out: Record<string, BatchReturn> = {};
  for (const r of list) {
    const latest = r.latest != null ? Number(r.latest) : null;
    const y1 = r.y1 != null ? Number(r.y1) : null;
    const y3 = r.y3 != null ? Number(r.y3) : null;
    out[String(r.ticker).toUpperCase()] = {
      oneYear: calcReturn(latest, y1),
      threeYear: calcReturn(latest, y3),
    };
  }
  return out;
}

async function getCloseOnOrBefore(ticker: string, targetDate: string): Promise<number | null> {
  const rows = await db.select({ close: priceHistory.close, date: priceHistory.date })
    .from(priceHistory)
    .where(and(eq(priceHistory.ticker, ticker), lte(priceHistory.date, targetDate)))
    .orderBy(desc(priceHistory.date))
    .limit(1);
  return rows.length ? parseFloat(rows[0].close as string) : null;
}

export async function calculateReturns(ticker: string) {
  const latest = await db.select({ close: priceHistory.close, date: priceHistory.date })
    .from(priceHistory)
    .where(eq(priceHistory.ticker, ticker))
    .orderBy(desc(priceHistory.date))
    .limit(1);

  if (!latest.length) return { ytd: null, oneYear: null, threeYear: null, fiveYear: null };

  const todayClose = parseFloat(latest[0].close as string);
  const latestDate = latest[0].date as string;

  const year = new Date(latestDate).getFullYear();
  const ytdDate = `${year}-01-01`;

  const oneYearDate = new Date(latestDate);
  oneYearDate.setFullYear(oneYearDate.getFullYear() - 1);

  const threeYearDate = new Date(latestDate);
  threeYearDate.setFullYear(threeYearDate.getFullYear() - 3);

  const fiveYearDate = new Date(latestDate);
  fiveYearDate.setFullYear(fiveYearDate.getFullYear() - 5);

  const [ytdBase, oneYearBase, threeYearBase, fiveYearBase] = await Promise.all([
    getCloseOnOrBefore(ticker, ytdDate),
    getCloseOnOrBefore(ticker, oneYearDate.toISOString().split('T')[0]),
    getCloseOnOrBefore(ticker, threeYearDate.toISOString().split('T')[0]),
    getCloseOnOrBefore(ticker, fiveYearDate.toISOString().split('T')[0]),
  ]);

  return {
    ytd: calcReturn(todayClose, ytdBase),
    oneYear: calcReturn(todayClose, oneYearBase),
    threeYear: calcReturn(todayClose, threeYearBase),
    fiveYear: calcReturn(todayClose, fiveYearBase),
  };
}

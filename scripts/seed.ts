import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import etfData from '../data/etfs.json';
import 'dotenv/config';

const sql = neon(process.env.DATABASE_URL!);
const db = drizzle(sql);

async function seed() {
  console.log(`Seeding ${etfData.length} ETFs...`);

  // Deduplicate by ticker
  const seen = new Set<string>();
  const unique = etfData.filter(e => {
    if (seen.has(e.ticker)) return false;
    seen.add(e.ticker);
    return true;
  });

  for (const etf of unique) {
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
  }

  console.log(`Seeded ${unique.length} ETFs successfully.`);
}

seed().catch(console.error);

/**
 * Sets all ETFs in the database to delisted = false.
 * Run this when mark-delisted has incorrectly hidden ETFs that are still
 * listed on NSE (e.g. because the NSE live API returned fewer symbols than
 * the official NSE security list CSV).
 */
import { config } from 'dotenv';
config({ path: '.env.local' });
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { sql } from 'drizzle-orm';

const db = drizzle(neon(process.env.DATABASE_URL!));

(async () => {
  await db.update(etfs).set({ delisted: false });

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(etfs)
    .where(sql`delisted = false`);

  console.log(`Done — ${count} ETFs now active (delisted = false).`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

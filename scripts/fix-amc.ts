import './_env';
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { etfs } from '../drizzle/schema';
import { eq } from 'drizzle-orm';

const db = drizzle(neon(process.env.DATABASE_URL!));

// Ordered rules — first match wins. Brand exceptions (Bharat Bond = Edelweiss,
// Bharat 22 = ICICI) come first so they aren't mis-derived. Short tokens use
// word boundaries to avoid matching inside other words.
const RULES: Array<[RegExp, string]> = [
  [/bharat\s*bond/i, 'Edelweiss'],
  [/bharat\s*22/i, 'ICICI Prudential'],
  [/aditya birla|\babsl\b/i, 'Aditya Birla'],
  [/nippon/i, 'Nippon India'],
  [/icici/i, 'ICICI Prudential'],
  [/motilal/i, 'Motilal Oswal'],
  [/mirae/i, 'Mirae Asset'],
  [/edelweiss/i, 'Edelweiss'],
  [/kotak/i, 'Kotak'],
  [/\bhdfc\b/i, 'HDFC'],
  [/\bsbi\b/i, 'SBI'],
  [/\bdsp\b/i, 'DSP'],
  [/\buti\b/i, 'UTI'],
  [/\baxis\b/i, 'Axis'],
  [/\btata\b/i, 'Tata'],
  [/bandhan/i, 'Bandhan'],
  [/zerodha/i, 'Zerodha'],
  [/groww/i, 'Groww'],
  [/bajaj/i, 'Bajaj Finserv'],
  [/shriram/i, 'Shriram'],
  [/angel one/i, 'Angel One'],
  [/quantum/i, 'Quantum'],
  [/invesco/i, 'Invesco'],
  [/\bnavi\b/i, 'Navi'],
  [/mahindra/i, 'Mahindra Manulife'],
  [/\bquant\b/i, 'Quant'],
  [/jio\s*black ?rock/i, 'Jio BlackRock'],
  [/whiteoak/i, 'WhiteOak'],
  [/\blic\b/i, 'LIC'],
  [/\bitietf\b|\biti\b/i, 'ITI'],
  [/helios/i, 'Helios'],
  [/\btrust\b/i, 'Trust'],
  [/samco/i, 'Samco'],
];

function deriveAmc(name: string): string | null {
  for (const [re, amc] of RULES) if (re.test(name)) return amc;
  return null;
}

(async () => {
  const rows = await db.select({ ticker: etfs.ticker, amc: etfs.amc, name: etfs.name }).from(etfs);
  let changed = 0, unmatched = 0;
  const changes: string[] = [];
  for (const r of rows) {
    const derived = deriveAmc(r.name ?? '');
    if (!derived) { if (!r.amc) unmatched++; continue; }
    if (derived !== r.amc) {
      await db.update(etfs).set({ amc: derived }).where(eq(etfs.ticker, r.ticker));
      changes.push(`${r.ticker.padEnd(12)} "${r.amc}" -> "${derived}"`);
      changed++;
    }
  }
  console.log(`Updated ${changed} AMCs, ${unmatched} names with no derivable house.`);
  changes.forEach(c => console.log(c));

  const distinct = await db.selectDistinct({ amc: etfs.amc }).from(etfs);
  console.log('\nDistinct AMCs now:', distinct.map(d => d.amc).filter(Boolean).sort().join(', '));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

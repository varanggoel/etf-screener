import { fetchNSEEtfsWithInav } from '../lib/nse';
import 'dotenv/config';

async function main() {
  const records = await fetchNSEEtfsWithInav();
  console.log(`Total records: ${records.length}`);
  if (records.length > 0) {
    console.log('Keys on first record:', Object.keys(records[0] as object));
    console.log('First record raw:', JSON.stringify(records[0], null, 2));
  }
}

main().then(() => process.exit(0)).catch(console.error);

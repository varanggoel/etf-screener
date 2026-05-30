import 'dotenv/config';

async function main() {
  const res = await fetch('https://www.amfiindia.com/spages/NAVAll.txt');
  const text = await res.text();
  const lines = text.split('\n').filter(l => l.trim());
  const etfIdx = lines.findIndex(l => l.toLowerCase().includes('exchange traded'));
  console.log('ETF section header:', lines[etfIdx]);
  console.log('Sample lines after header:');
  lines.slice(etfIdx + 1, etfIdx + 6).forEach(l => {
    const parts = l.split(';');
    console.log(`  parts=${parts.length} | [0]=${parts[0]} | [1]=${parts[1]} | [3]=${parts[3]}`);
  });
}

main().then(() => process.exit(0)).catch(console.error);

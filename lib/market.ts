export function isMarketOpen(): boolean {
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const day = ist.getDay();
  if (day === 0 || day === 6) return false;
  const totalMinutes = ist.getHours() * 60 + ist.getMinutes();
  return totalMinutes >= 555 && totalMinutes <= 930; // 9:15=555, 15:30=930
}

export function getQuoteTTL(): number {
  return isMarketOpen() ? 60 : 3600;
}

export function getIntradayTTL(): number {
  return isMarketOpen() ? 300 : 86400;
}

export function getLastTradingDay(): string {
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const d = new Date(ist);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() - 1);
  }
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function getNextMarketOpenIST(): string {
  const now = new Date();
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const d = new Date(ist);
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  d.setHours(9, 15, 0, 0);
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false });
}

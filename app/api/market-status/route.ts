import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { isMarketOpen, getNextMarketOpenIST } from '@/lib/market';
import holidays from '@/data/nse-holidays-2026.json';

export async function GET() {
  const open = isMarketOpen();
  const now = new Date();
  const currentTimeIST = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false });

  const todayIST = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
    .toLocaleDateString('en-CA');

  const holiday = holidays.holidays.find(h => h.date === todayIST);

  return NextResponse.json({
    isOpen: open && !holiday,
    currentTimeIST,
    nextOpenIST: getNextMarketOpenIST(),
    isHoliday: !!holiday,
    holidayName: holiday?.name,
  });
}

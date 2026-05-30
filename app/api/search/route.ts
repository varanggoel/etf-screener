import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { or, ilike } from 'drizzle-orm';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') ?? '';

  if (q.length < 2) return NextResponse.json({ results: [] });

  const results = await db.select({
    ticker: etfs.ticker,
    name: etfs.name,
    amc: etfs.amc,
    category: etfs.category,
    shortName: etfs.shortName,
  }).from(etfs)
    .where(or(ilike(etfs.ticker, `%${q}%`), ilike(etfs.name, `%${q}%`)))
    .limit(10);

  return NextResponse.json({ results });
}

import Link from 'next/link';
import { db } from '@/lib/db';
import { etfs } from '@/drizzle/schema';
import { eq, and, ne } from 'drizzle-orm';

interface RelatedETFsProps {
  ticker: string;
  category: string | null;
}

export async function RelatedETFs({ ticker, category }: RelatedETFsProps) {
  if (!category) return null;

  const related = await db.select({
    ticker: etfs.ticker,
    name: etfs.name,
    shortName: etfs.shortName,
    amc: etfs.amc,
  }).from(etfs)
    .where(and(eq(etfs.category, category), ne(etfs.ticker, ticker)))
    .limit(5);

  if (!related.length) return null;

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">Related ETFs — {category}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {related.map(etf => (
          <Link key={etf.ticker} href={`/etf/${etf.ticker}`}
            className="p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 transition-colors"
          >
            <div className="font-medium text-blue-600 dark:text-blue-400">{etf.ticker}</div>
            <div className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{etf.shortName ?? etf.name}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}

import { pgTable, text, decimal, integer, bigint, boolean, date, timestamp, index, primaryKey } from 'drizzle-orm/pg-core';

export const etfs = pgTable('etfs', {
  ticker: text('ticker').primaryKey(),
  delisted: boolean('delisted').notNull().default(false),
  yahooTicker: text('yahoo_ticker').notNull(),
  amfiCode: text('amfi_code'),
  name: text('name').notNull(),
  shortName: text('short_name'),
  amc: text('amc'),
  category: text('category'),
  indexTracked: text('index_tracked'),
  inceptionDate: date('inception_date'),
  expenseRatio: decimal('expense_ratio', { precision: 6, scale: 4 }),
  aumCr: decimal('aum_cr', { precision: 12, scale: 2 }),
  divYield: decimal('div_yield', { precision: 6, scale: 4 }),
  trackingError: decimal('tracking_error', { precision: 6, scale: 4 }),
  peRatio: decimal('pe_ratio', { precision: 8, scale: 2 }),
  fiftyTwoWeekHigh: decimal('fifty_two_week_high', { precision: 10, scale: 2 }),
  fiftyTwoWeekLow: decimal('fifty_two_week_low', { precision: 10, scale: 2 }),
  holdingsCount: integer('holdings_count'),
  inavValue: decimal('inav_value', { precision: 10, scale: 4 }),
  inavUpdatedAt: timestamp('inav_updated_at', { withTimezone: true }),
  metadataUpdatedAt: timestamp('metadata_updated_at', { withTimezone: true }),
});

export const priceHistory = pgTable('price_history', {
  ticker: text('ticker').notNull().references(() => etfs.ticker),
  date: date('date').notNull(),
  open: decimal('open', { precision: 10, scale: 2 }),
  high: decimal('high', { precision: 10, scale: 2 }),
  low: decimal('low', { precision: 10, scale: 2 }),
  close: decimal('close', { precision: 10, scale: 2 }).notNull(),
  volume: bigint('volume', { mode: 'number' }),
}, (table) => [
  primaryKey({ columns: [table.ticker, table.date] }),
  index('idx_price_history_ticker_date').on(table.ticker, table.date),
]);

export const navHistory = pgTable('nav_history', {
  ticker: text('ticker').notNull().references(() => etfs.ticker),
  date: date('date').notNull(),
  nav: decimal('nav', { precision: 10, scale: 4 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.ticker, table.date] }),
  index('idx_nav_history_ticker_date').on(table.ticker, table.date),
]);

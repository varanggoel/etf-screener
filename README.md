# India ETF Screener

A full-stack web app to screen, compare, and analyze **NSE-listed Indian ETFs** — live quotes, premium/discount to iNAV, expense ratios, AUM, returns, and interactive price charts.

Built with Next.js 14 (App Router), TypeScript, Postgres (Neon), and Redis (Upstash), with a nightly background job that keeps market data fresh.

## Features

- **Screener** — filter ~400+ NSE-listed ETFs by category, AMC, expense ratio, AUM, dividend yield, premium/discount, and 1Y/3Y returns. Filter state is synced to the URL, so any view is shareable and bookmarkable.
- **Live data** — quotes and indicative NAV (iNAV) refresh every 60s while the market is open; premium/discount is computed as market price vs iNAV.
- **ETF detail pages** — interactive price/candlestick charts (1D intraday through max), key stats, and related ETFs.
- **Compare view** — put multiple ETFs side by side on one normalized chart with a metrics table.
- **Dark / light mode.**

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Database | Neon (serverless Postgres) via Drizzle ORM |
| Cache | Upstash Redis (REST) |
| Background jobs | Inngest (scheduled nightly refresh) |
| Data sources | Yahoo Finance (`.NS`), NSE, AMFI India |
| Charts | TradingView lightweight-charts |
| UI | Tailwind CSS + shadcn/ui |
| Client data | SWR (fetching/polling), nuqs (URL state) |

## Getting Started

### Prerequisites

- Node.js 18+
- A [Neon](https://neon.tech) Postgres database
- An [Upstash](https://upstash.com) Redis instance
- An [Inngest](https://www.inngest.com) account (for the nightly data refresh)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local   # then fill in your credentials

# 3. Set up the database
npm run db:migrate           # apply the schema
npm run db:seed              # load the ETF universe from data/etfs.json
npm run db:load-all          # fetch metadata, AUM, NAV, iNAV, and prices

# 4. Run the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables

See `.env.example`. Required:

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `INNGEST_EVENT_KEY` | Inngest event key |
| `INNGEST_SIGNING_KEY` | Inngest signing key |

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | Lint with ESLint |
| `npm run db:generate` | Generate a Drizzle migration from the schema |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Seed the ETF universe from `data/etfs.json` |
| `npm run db:load-all` | Load metadata → AUM → NAV → iNAV → prices |

## Data Model

Three Postgres tables, defined in `drizzle/schema.ts`:

- **`etfs`** — one row per ETF: identity (ticker, Yahoo ticker, AMFI code), descriptive fields (name, AMC, category, index tracked), and the latest metric snapshot (expense ratio, AUM, dividend yield, PE, iNAV).
- **`price_history`** — daily OHLCV (composite PK `(ticker, date)`), sourced from Yahoo Finance.
- **`nav_history`** — daily fund NAV (composite PK `(ticker, date)`), sourced from AMFI.

Three distinct value concepts: **price** (traded market price), **NAV** (end-of-day fund value), and **iNAV** (intraday indicative NAV used to derive premium/discount).

## Architecture

- **API routes** (`app/api/*`) serve the screener, ETF detail/history, batch quotes, and live iNAV. The screener runs cheap filters in Postgres, enriches rows with live iNAV and batched returns, then sorts and paginates.
- **Caching** (`lib/cache.ts`) is fail-soft and market-aware: short TTLs while the market is open, long TTLs when closed.
- **Nightly refresh** (`inngest/functions/nightly-refresh.ts`) runs at 01:30 IST as independently-retried steps: reconcile listings, refresh prices, metadata, AUM, NAV, and iNAV.

```
app/        Pages + API route handlers
components/  Feature + UI components
lib/         DB, cache, data-source adapters, helpers
drizzle/     Schema + migrations
inngest/     Scheduled background jobs
scripts/     Data-loading / maintenance scripts
data/        ETF universe + holiday calendar
```

## Deployment

Designed for [Vercel](https://vercel.com). Connect the repo, set the environment variables above, and deploy. Neon, Upstash, and Inngest all work out of the box in a serverless environment. Register the Inngest endpoint (`/api/inngest`) in the Inngest dashboard to enable the nightly refresh.

## Disclaimer

This project is for informational and educational purposes only and is not investment advice. Market data is sourced from public endpoints (Yahoo Finance, NSE, AMFI) and may be delayed or inaccurate.

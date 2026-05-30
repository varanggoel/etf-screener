CREATE TABLE "etfs" (
	"ticker" text PRIMARY KEY NOT NULL,
	"yahoo_ticker" text NOT NULL,
	"amfi_code" text,
	"name" text NOT NULL,
	"short_name" text,
	"amc" text,
	"category" text,
	"index_tracked" text,
	"inception_date" date,
	"expense_ratio" numeric(6, 4),
	"aum_cr" numeric(12, 2),
	"div_yield" numeric(6, 4),
	"pe_ratio" numeric(8, 2),
	"fifty_two_week_high" numeric(10, 2),
	"fifty_two_week_low" numeric(10, 2),
	"holdings_count" integer,
	"metadata_updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "nav_history" (
	"ticker" text NOT NULL,
	"date" date NOT NULL,
	"nav" numeric(10, 4) NOT NULL,
	CONSTRAINT "nav_history_ticker_date_pk" PRIMARY KEY("ticker","date")
);
--> statement-breakpoint
CREATE TABLE "price_history" (
	"ticker" text NOT NULL,
	"date" date NOT NULL,
	"open" numeric(10, 2),
	"high" numeric(10, 2),
	"low" numeric(10, 2),
	"close" numeric(10, 2) NOT NULL,
	"volume" bigint,
	CONSTRAINT "price_history_ticker_date_pk" PRIMARY KEY("ticker","date")
);
--> statement-breakpoint
ALTER TABLE "nav_history" ADD CONSTRAINT "nav_history_ticker_etfs_ticker_fk" FOREIGN KEY ("ticker") REFERENCES "public"."etfs"("ticker") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_ticker_etfs_ticker_fk" FOREIGN KEY ("ticker") REFERENCES "public"."etfs"("ticker") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_nav_history_ticker_date" ON "nav_history" USING btree ("ticker","date");--> statement-breakpoint
CREATE INDEX "idx_price_history_ticker_date" ON "price_history" USING btree ("ticker","date");
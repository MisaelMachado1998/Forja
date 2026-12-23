CREATE TABLE "gelabox_feeds" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"snapshot" jsonb,
	"synced_at" timestamp with time zone,
	"attempted_at" timestamp with time zone,
	"failed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gelabox_feeds" ADD CONSTRAINT "gelabox_feeds_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
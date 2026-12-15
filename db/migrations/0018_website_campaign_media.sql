CREATE TABLE "campaign_media" (
	"campaign_id" uuid NOT NULL,
	"card" text NOT NULL,
	"kind" text NOT NULL,
	"prompt" text NOT NULL,
	"status" text NOT NULL,
	"token" uuid NOT NULL,
	"attempts" integer NOT NULL,
	"job_id" text,
	"url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "website_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"website" text NOT NULL,
	"scan" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_media" ADD CONSTRAINT "campaign_media_campaign_id_website_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."website_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_campaigns" ADD CONSTRAINT "website_campaigns_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_media_campaign_id_card_index" ON "campaign_media" USING btree ("campaign_id","card");--> statement-breakpoint
CREATE INDEX "website_campaigns_user_id_updated_at_index" ON "website_campaigns" USING btree ("user_id","updated_at");
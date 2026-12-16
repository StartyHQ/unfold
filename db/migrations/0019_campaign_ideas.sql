CREATE TABLE "campaign_idea_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idea_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"pool_id" uuid NOT NULL,
	"month" text NOT NULL,
	"cost" integer NOT NULL,
	"kind" text NOT NULL,
	"slot" integer NOT NULL,
	"prompt" text NOT NULL,
	"status" text NOT NULL,
	"job_id" text,
	"url" text,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_idea_usage" (
	"user_id" uuid NOT NULL,
	"day" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "campaign_idea_usage_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "campaign_ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"idea" jsonb NOT NULL,
	"dismissed" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "website_campaigns" ADD COLUMN "idea_board" jsonb;--> statement-breakpoint
ALTER TABLE "campaign_idea_media" ADD CONSTRAINT "campaign_idea_media_idea_id_campaign_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "public"."campaign_ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_idea_media" ADD CONSTRAINT "campaign_idea_media_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_idea_media" ADD CONSTRAINT "campaign_idea_media_pool_id_user_id_fk" FOREIGN KEY ("pool_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_idea_usage" ADD CONSTRAINT "campaign_idea_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_ideas" ADD CONSTRAINT "campaign_ideas_campaign_id_website_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."website_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_idea_media_idea_id_created_at_index" ON "campaign_idea_media" USING btree ("idea_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_idea_media_user_id_kind_slot_index" ON "campaign_idea_media" USING btree ("user_id","kind","slot") WHERE status in ('starting','running');--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_idea_media_idea_id_index" ON "campaign_idea_media" USING btree ("idea_id") WHERE status in ('starting','running');--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_ideas_campaign_id_position_index" ON "campaign_ideas" USING btree ("campaign_id","position");
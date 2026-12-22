CREATE TABLE "campaign_instagram_publications" (
	"idea_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"username" text NOT NULL,
	"status" text NOT NULL,
	"container_id" text,
	"media_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaign_instagram_publications" ADD CONSTRAINT "campaign_instagram_publications_idea_id_campaign_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "public"."campaign_ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_instagram_publications" ADD CONSTRAINT "campaign_instagram_publications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_instagram_publications_user_id_index" ON "campaign_instagram_publications" USING btree ("user_id");
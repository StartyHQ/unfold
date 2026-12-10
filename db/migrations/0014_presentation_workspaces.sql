ALTER TABLE "design_projects" ADD COLUMN "outline" jsonb;--> statement-breakpoint
ALTER TABLE "design_projects" ADD COLUMN "outline_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "design_projects" ADD COLUMN "deck_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "design_shares" ADD COLUMN "allow_download" boolean DEFAULT true NOT NULL;
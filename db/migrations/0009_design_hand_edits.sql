CREATE TABLE "design_edit_image_jobs" (
	"job_id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"description" text NOT NULL,
	"url" text
);
--> statement-breakpoint
ALTER TABLE "design_scheme_versions" ADD COLUMN "manual_html" text;--> statement-breakpoint
ALTER TABLE "design_scheme_versions" ADD COLUMN "manual_summary" text;--> statement-breakpoint
ALTER TABLE "design_scheme_versions" ADD COLUMN "manual_images" jsonb;--> statement-breakpoint
ALTER TABLE "design_edit_image_jobs" ADD CONSTRAINT "design_edit_image_jobs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_edit_image_jobs_user_id_chat_id_index" ON "design_edit_image_jobs" USING btree ("user_id","chat_id");
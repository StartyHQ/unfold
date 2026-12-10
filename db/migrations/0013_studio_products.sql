CREATE TABLE "studio_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"last_product" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_projects" ADD COLUMN "kind" text DEFAULT 'design' NOT NULL;--> statement-breakpoint
ALTER TABLE "studio_preferences" ADD CONSTRAINT "studio_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
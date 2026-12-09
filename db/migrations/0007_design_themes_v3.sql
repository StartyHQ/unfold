CREATE TABLE "design_project_themes" (
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"scheme" text NOT NULL,
	"fonts" boolean NOT NULL,
	"surfaces" boolean NOT NULL,
	"since" integer NOT NULL,
	CONSTRAINT "design_project_themes_user_id_chat_id_pk" PRIMARY KEY("user_id","chat_id")
);
--> statement-breakpoint
ALTER TABLE "design_scheme_versions" ADD COLUMN "surfaces" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "design_project_themes" ADD CONSTRAINT "design_project_themes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "design_projects" (
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "design_projects_user_id_chat_id_pk" PRIMARY KEY("user_id","chat_id")
);
--> statement-breakpoint
ALTER TABLE "design_projects" ADD CONSTRAINT "design_projects_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
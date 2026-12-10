CREATE TABLE "design_sites" (
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"noindex" boolean NOT NULL,
	"html" text,
	"version" text NOT NULL,
	"images" jsonb NOT NULL,
	"revision" uuid NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "design_sites_user_id_chat_id_pk" PRIMARY KEY("user_id","chat_id"),
	CONSTRAINT "design_sites_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "design_sites" ADD CONSTRAINT "design_sites_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
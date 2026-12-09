CREATE TABLE "design_scheme_versions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "design_scheme_versions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"anchor" integer NOT NULL,
	"base" text NOT NULL,
	"scheme" text NOT NULL,
	"fixes_css" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_scheme_versions" ADD CONSTRAINT "design_scheme_versions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_scheme_versions_user_id_chat_id_id_index" ON "design_scheme_versions" USING btree ("user_id","chat_id","id");
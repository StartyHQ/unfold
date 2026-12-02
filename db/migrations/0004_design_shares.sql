CREATE TABLE "design_shares" (
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"share_key" uuid DEFAULT gen_random_uuid() NOT NULL,
	CONSTRAINT "design_shares_user_id_chat_id_pk" PRIMARY KEY("user_id","chat_id"),
	CONSTRAINT "design_shares_shareKey_unique" UNIQUE("share_key")
);
--> statement-breakpoint
ALTER TABLE "design_shares" ADD CONSTRAINT "design_shares_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
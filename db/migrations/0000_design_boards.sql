CREATE TABLE "design_boards" (
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"placements" jsonb NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "design_boards_user_id_chat_id_pk" PRIMARY KEY("user_id","chat_id")
);
--> statement-breakpoint
ALTER TABLE "design_boards" ADD CONSTRAINT "design_boards_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;
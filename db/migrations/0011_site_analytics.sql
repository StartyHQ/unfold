CREATE TABLE "site_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"kind" text NOT NULL,
	"surface" text NOT NULL,
	"day" date NOT NULL,
	"visitor" text NOT NULL,
	"referrer" text NOT NULL,
	"device" text NOT NULL,
	"sequence" integer NOT NULL,
	"seconds" integer NOT NULL,
	"depth" integer NOT NULL,
	"section" integer NOT NULL,
	"clicks" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_events" ADD CONSTRAINT "site_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "neon_auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_events_user_id_chat_id_kind_day_index" ON "site_events" USING btree ("user_id","chat_id","kind","day");--> statement-breakpoint
CREATE INDEX "site_events_day_index" ON "site_events" USING btree ("day");
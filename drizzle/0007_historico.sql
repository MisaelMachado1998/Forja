CREATE TABLE "task_moves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"moved_by" text,
	"from_status" "task_status" NOT NULL,
	"to_status" "task_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "task_moves" ADD CONSTRAINT "task_moves_moved_by_user_id_fk" FOREIGN KEY ("moved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_moves" ADD CONSTRAINT "task_moves_task_fk" FOREIGN KEY ("task_id","company_id") REFERENCES "public"."tasks"("id","company_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_moves_task_idx" ON "task_moves" USING btree ("task_id");
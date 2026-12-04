ALTER TABLE "plan_racks" ADD COLUMN "front_door" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "front_hinge" text DEFAULT 'right' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "back_door" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "back_hinge" text DEFAULT 'right' NOT NULL;
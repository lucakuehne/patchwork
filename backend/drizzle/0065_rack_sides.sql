ALTER TABLE "plan_racks" ADD COLUMN "mounting" text DEFAULT 'floor' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "front_side" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "back_side" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "left_side" text DEFAULT 'wall' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "left_hinge" text DEFAULT 'right' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "right_side" text DEFAULT 'wall' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "right_hinge" text DEFAULT 'right' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "mounting" text DEFAULT 'floor' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "front_side" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "back_side" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "left_side" text DEFAULT 'wall' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "left_hinge" text DEFAULT 'right' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "right_side" text DEFAULT 'wall' NOT NULL;--> statement-breakpoint
ALTER TABLE "rack_models" ADD COLUMN "right_hinge" text DEFAULT 'right' NOT NULL;--> statement-breakpoint
-- Bestehende Racks und Modelle umstellen (Entscheid vom 08.12.2026): Wandschrank wird Wandmontage, sonst Boden;
-- vorne und hinten bleiben die Türen, «keine» wird «offen»; links und rechts offene Racks offen, sonst Wand
UPDATE "plan_racks" SET
  "mounting" = CASE WHEN "kind" = 'wall' THEN 'wall' ELSE 'floor' END,
  "front_side" = CASE WHEN "front_door" = 'none' THEN 'open' ELSE "front_door" END,
  "back_side" = CASE WHEN "back_door" = 'none' THEN 'open' ELSE "back_door" END,
  "left_side" = CASE WHEN "kind" IN ('open2', 'open4') THEN 'open' ELSE 'wall' END,
  "right_side" = CASE WHEN "kind" IN ('open2', 'open4') THEN 'open' ELSE 'wall' END;--> statement-breakpoint
UPDATE "rack_models" SET
  "mounting" = CASE WHEN "kind" = 'wall' THEN 'wall' ELSE 'floor' END,
  "front_side" = CASE WHEN "front_door" = 'none' THEN 'open' ELSE "front_door" END,
  "back_side" = CASE WHEN "back_door" = 'none' THEN 'open' ELSE "back_door" END,
  "left_side" = CASE WHEN "kind" IN ('open2', 'open4') THEN 'open' ELSE 'wall' END,
  "right_side" = CASE WHEN "kind" IN ('open2', 'open4') THEN 'open' ELSE 'wall' END;
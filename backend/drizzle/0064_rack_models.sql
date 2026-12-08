CREATE TABLE "manufacturers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rack_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"manufacturer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"article_number" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'server' NOT NULL,
	"units" integer DEFAULT 42 NOT NULL,
	"numbering" text DEFAULT 'bottom' NOT NULL,
	"outer_width" integer NOT NULL,
	"outer_depth" integer NOT NULL,
	"outer_height" integer NOT NULL,
	"inner_width" integer,
	"inner_depth" integer,
	"inner_height" integer,
	"weight" double precision,
	"max_weight" double precision,
	"airflow" text DEFAULT 'frontToBack' NOT NULL,
	"front_door" text DEFAULT 'none' NOT NULL,
	"front_hinge" text DEFAULT 'right' NOT NULL,
	"back_door" text DEFAULT 'none' NOT NULL,
	"back_hinge" text DEFAULT 'right' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_racks" ADD COLUMN "model_id" uuid;--> statement-breakpoint
ALTER TABLE "rack_models" ADD CONSTRAINT "rack_models_manufacturer_id_manufacturers_id_fk" FOREIGN KEY ("manufacturer_id") REFERENCES "public"."manufacturers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "manufacturers_name_uq" ON "manufacturers" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "rack_models_manufacturer_idx" ON "rack_models" USING btree ("manufacturer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rack_models_manufacturer_name_uq" ON "rack_models" USING btree ("manufacturer_id",lower("name"));--> statement-breakpoint
ALTER TABLE "plan_racks" ADD CONSTRAINT "plan_racks_model_id_rack_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."rack_models"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_racks_model_idx" ON "plan_racks" USING btree ("model_id");
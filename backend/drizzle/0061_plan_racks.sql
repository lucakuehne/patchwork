CREATE TABLE "plan_racks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"floor_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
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
	"x" double precision,
	"y" double precision,
	"rotation" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_racks" ADD CONSTRAINT "plan_racks_floor_id_plan_floors_id_fk" FOREIGN KEY ("floor_id") REFERENCES "public"."plan_floors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plan_racks_floor_idx" ON "plan_racks" USING btree ("floor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_racks_floor_name_uq" ON "plan_racks" USING btree ("floor_id",lower("name"));
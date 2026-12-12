-- SGIT "AutoServicio Total" — Migración Inicial 0000
-- PostgreSQL 16 (Neon / Local)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
  CREATE TYPE "user_role" AS ENUM ('ADMIN', 'RECEPCION', 'TECNICO', 'CLIENTE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "work_order_status" AS ENUM (
    'RECEPCION',
    'DIAGNOSTICO',
    'PENDIENTE_APROBACION',
    'EN_REPARACION',
    'LISTO_PARA_ENTREGA',
    'ENTREGADO',
    'CANCELADA_SIN_REPARACION'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "movement_type" AS ENUM ('IN', 'OUT');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "roadside_status" AS ENUM (
    'SOLICITADO',
    'ASIGNADO',
    'EN_CAMINO',
    'TRASLADADO_A_TALLER'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" varchar(255) NOT NULL,
  "password_hash" text NOT NULL,
  "full_name" varchar(120) NOT NULL,
  "role" "user_role" NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_users_email" ON "users" USING btree ("email");
CREATE INDEX IF NOT EXISTS "idx_users_role_active" ON "users" USING btree ("role", "is_active");

CREATE TABLE IF NOT EXISTS "customers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "full_name" varchar(120) NOT NULL,
  "phone" varchar(30) NOT NULL,
  "email" varchar(255) NOT NULL,
  "document_number" varchar(30) NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_customers_document" ON "customers" USING btree ("document_number");
CREATE UNIQUE INDEX IF NOT EXISTS "idx_customers_user_id" ON "customers" USING btree ("user_id");

CREATE TABLE IF NOT EXISTS "vehicles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT,
  "plate" varchar(20) NOT NULL,
  "brand" varchar(60) NOT NULL,
  "model" varchar(60) NOT NULL,
  "year" integer NOT NULL,
  CONSTRAINT "chk_vehicles_year" CHECK ("year" BETWEEN 1950 AND 2100)
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_vehicles_plate" ON "vehicles" USING btree ("plate");
CREATE INDEX IF NOT EXISTS "idx_vehicles_customer" ON "vehicles" USING btree ("customer_id");

CREATE TABLE IF NOT EXISTS "work_orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(32) NOT NULL,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE RESTRICT,
  "technician_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "status" "work_order_status" DEFAULT 'RECEPCION' NOT NULL,
  "problem_description" text NOT NULL,
  "diagnosis_notes" text,
  "quote_total" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "quote_approved" boolean DEFAULT false NOT NULL,
  "photos" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "closed_at" timestamp with time zone,
  CONSTRAINT "chk_work_orders_quote_total" CHECK ("quote_total" >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_work_orders_code" ON "work_orders" USING btree ("code");
CREATE INDEX IF NOT EXISTS "idx_work_orders_status_tech" ON "work_orders" USING btree ("status", "technician_id");
CREATE INDEX IF NOT EXISTS "idx_work_orders_vehicle_created" ON "work_orders" USING btree ("vehicle_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_work_orders_created_closed" ON "work_orders" USING btree ("created_at", "closed_at");

CREATE TABLE IF NOT EXISTS "parts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "sku" varchar(64) NOT NULL,
  "name" varchar(160) NOT NULL,
  "brand" varchar(80) NOT NULL,
  "stock_current" integer DEFAULT 0 NOT NULL,
  "stock_min" integer DEFAULT 0 NOT NULL,
  "unit_price" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "supplier" varchar(120) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chk_parts_stock_current" CHECK ("stock_current" >= 0),
  CONSTRAINT "chk_parts_stock_min" CHECK ("stock_min" >= 0),
  CONSTRAINT "chk_parts_unit_price" CHECK ("unit_price" >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_parts_sku" ON "parts" USING btree ("sku");
CREATE INDEX IF NOT EXISTS "idx_parts_low_stock" ON "parts" USING btree ("stock_current") WHERE "stock_current" <= "stock_min";

CREATE TABLE IF NOT EXISTS "order_parts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "work_orders"("id") ON DELETE CASCADE,
  "part_id" uuid NOT NULL REFERENCES "parts"("id") ON DELETE RESTRICT,
  "quantity" integer NOT NULL,
  "unit_price_snapshot" numeric(12, 2) NOT NULL,
  CONSTRAINT "chk_order_parts_quantity" CHECK ("quantity" > 0),
  CONSTRAINT "chk_order_parts_price" CHECK ("unit_price_snapshot" >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_order_parts_order_part" ON "order_parts" USING btree ("order_id", "part_id");

CREATE TABLE IF NOT EXISTS "inventory_movements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "part_id" uuid NOT NULL REFERENCES "parts"("id") ON DELETE RESTRICT,
  "order_id" uuid REFERENCES "work_orders"("id") ON DELETE SET NULL,
  "type" "movement_type" NOT NULL,
  "quantity" integer NOT NULL,
  "reason" text NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chk_inv_mov_quantity" CHECK ("quantity" > 0)
);

CREATE INDEX IF NOT EXISTS "idx_inv_mov_part_created" ON "inventory_movements" USING btree ("part_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_inv_mov_order" ON "inventory_movements" USING btree ("order_id");

CREATE TABLE IF NOT EXISTS "roadside_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "customer_id" uuid NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT,
  "vehicle_id" uuid NOT NULL REFERENCES "vehicles"("id") ON DELETE RESTRICT,
  "technician_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "lat" double precision NOT NULL,
  "lng" double precision NOT NULL,
  "address_ref" text NOT NULL,
  "status" "roadside_status" DEFAULT 'SOLICITADO' NOT NULL,
  "work_order_id" uuid REFERENCES "work_orders"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "chk_roadside_lat" CHECK ("lat" BETWEEN -90 AND 90),
  CONSTRAINT "chk_roadside_lng" CHECK ("lng" BETWEEN -180 AND 180)
);

CREATE INDEX IF NOT EXISTS "idx_roadside_status_created" ON "roadside_requests" USING btree ("status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_roadside_tech_status" ON "roadside_requests" USING btree ("technician_id", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "idx_roadside_work_order" ON "roadside_requests" USING btree ("work_order_id");

CREATE TABLE IF NOT EXISTS "order_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "work_orders"("id") ON DELETE CASCADE,
  "previous_status" "work_order_status",
  "new_status" "work_order_status" NOT NULL,
  "changed_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "notes" text,
  "changed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_order_history_order_changed" ON "order_status_history" USING btree ("order_id", "changed_at" ASC);

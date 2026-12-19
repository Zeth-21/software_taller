-- SGIT "AutoServicio Total" — Migración Aditiva 0001 (Índices de Auditoría AUD-009)
-- Idempotente y segura sin bloqueo destructivo

CREATE INDEX IF NOT EXISTS "idx_customers_email"
  ON "customers" USING btree ("email");

CREATE INDEX IF NOT EXISTS "idx_roadside_customer_created"
  ON "roadside_requests" USING btree ("customer_id", "created_at");

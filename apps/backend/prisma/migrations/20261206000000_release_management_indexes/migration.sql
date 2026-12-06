BEGIN;
-- Stable pagination of the operational audit trail.
CREATE INDEX "audit_logs_createdAt_id_idx" ON "audit_logs"("createdAt", "id");
COMMIT;

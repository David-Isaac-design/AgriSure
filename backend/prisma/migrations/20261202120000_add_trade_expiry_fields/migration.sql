ALTER TABLE "Trade"
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "expiredAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Trade_status_expiresAt_expiredAt_idx"
  ON "Trade"("status", "expiresAt", "expiredAt");

-- Destructive rollback: export any audit rows that must be retained before running.
DROP TABLE IF EXISTS "trade_audit_log";
DROP FUNCTION IF EXISTS trade_audit_log_reject_mutation();

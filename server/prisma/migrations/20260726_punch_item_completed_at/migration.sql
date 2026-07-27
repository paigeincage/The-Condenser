-- Record real punch-item closure transitions for dashboard reporting.
-- Existing rows intentionally remain NULL; historical closure time is unknown.
ALTER TABLE "punch_items" ADD COLUMN "completed_at" TIMESTAMP(3);

-- Additive migration: Organizations, Team Memberships, Communication Logs,
-- Template kinds, and PunchItem ETA tracking.
-- Safe to run against existing production databases (nullable columns & new tables only).

CREATE TABLE IF NOT EXISTS "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "organization_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_members_organization_id_user_id_key"
    ON "organization_members"("organization_id", "user_id");
CREATE INDEX IF NOT EXISTS "organization_members_user_id_idx"
    ON "organization_members"("user_id");

DO $$ BEGIN
    ALTER TABLE "organization_members"
        ADD CONSTRAINT "organization_members_organization_id_fkey"
        FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "organization_members"
        ADD CONSTRAINT "organization_members_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Additive organization_id on existing tenant tables
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
CREATE INDEX IF NOT EXISTS "projects_organization_id_idx" ON "projects"("organization_id");
DO $$ BEGIN
    ALTER TABLE "projects"
        ADD CONSTRAINT "projects_organization_id_fkey"
        FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
CREATE INDEX IF NOT EXISTS "contacts_organization_id_idx" ON "contacts"("organization_id");
DO $$ BEGIN
    ALTER TABLE "contacts"
        ADD CONSTRAINT "contacts_organization_id_fkey"
        FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "templates" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
ALTER TABLE "templates" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'scope';
CREATE INDEX IF NOT EXISTS "templates_organization_id_idx" ON "templates"("organization_id");
DO $$ BEGIN
    ALTER TABLE "templates"
        ADD CONSTRAINT "templates_organization_id_fkey"
        FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- PunchItem ETA tracking columns
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "eta_requested_at" TIMESTAMP(3);
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "eta_date" TEXT;
ALTER TABLE "punch_items" ADD COLUMN IF NOT EXISTS "eta_status" TEXT NOT NULL DEFAULT 'none';

-- Communication Logs
CREATE TABLE IF NOT EXISTS "communication_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "organization_id" UUID,
    "project_id" UUID,
    "trade" TEXT NOT NULL DEFAULT '',
    "recipient_name" TEXT NOT NULL DEFAULT '',
    "recipient_address" TEXT NOT NULL DEFAULT '',
    "channel" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'scope',
    "subject" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "item_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "photo_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "communication_logs_user_id_sent_at_idx" ON "communication_logs"("user_id", "sent_at");
CREATE INDEX IF NOT EXISTS "communication_logs_organization_id_sent_at_idx" ON "communication_logs"("organization_id", "sent_at");
CREATE INDEX IF NOT EXISTS "communication_logs_project_id_sent_at_idx" ON "communication_logs"("project_id", "sent_at");

DO $$ BEGIN
    ALTER TABLE "communication_logs"
        ADD CONSTRAINT "communication_logs_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "communication_logs"
        ADD CONSTRAINT "communication_logs_organization_id_fkey"
        FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "communication_logs"
        ADD CONSTRAINT "communication_logs_project_id_fkey"
        FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

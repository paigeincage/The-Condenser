-- Add project playbooks as new, isolated tables. Existing project and task data is unchanged.
CREATE TABLE "project_playbooks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "template_key" TEXT NOT NULL,
    "template_version" INTEGER NOT NULL,
    "schedule_mode" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "target_date" DATE NOT NULL,
    "options" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_playbooks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_playbooks_schedule_mode_check"
      CHECK ("schedule_mode" IN ('calendar', 'weekdays'))
);

CREATE TABLE "project_playbook_tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "playbook_id" UUID NOT NULL,
    "template_task_key" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "planned_date" DATE NOT NULL,
    "phase_key" TEXT NOT NULL,
    "phase_name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "trade" TEXT NOT NULL,
    "task_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "critical" BOOLEAN NOT NULL DEFAULT false,
    "requires_evidence" BOOLEAN NOT NULL DEFAULT false,
    "prerequisites" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT NOT NULL DEFAULT '',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_playbook_tasks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_playbook_tasks_status_check"
      CHECK ("status" IN ('pending', 'in_progress', 'complete', 'skipped'))
);

CREATE TABLE "playbook_task_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "task_id" UUID NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "note" TEXT,
    "original_name" TEXT,
    "mime_type" TEXT,
    "storage_path" TEXT,
    "size_bytes" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "playbook_task_evidence_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "playbook_task_evidence_source_check"
      CHECK ("source" IN ('manual', 'camera', 'voice')),
    CONSTRAINT "playbook_task_evidence_content_check"
      CHECK (NULLIF(BTRIM("note"), '') IS NOT NULL OR "storage_path" IS NOT NULL),
    CONSTRAINT "playbook_task_evidence_file_check"
      CHECK (
        ("storage_path" IS NULL AND "original_name" IS NULL AND "mime_type" IS NULL AND "size_bytes" IS NULL)
        OR
        ("storage_path" IS NOT NULL AND "original_name" IS NOT NULL AND "mime_type" IS NOT NULL AND "size_bytes" IS NOT NULL)
      )
);

CREATE UNIQUE INDEX "project_playbooks_project_id_key" ON "project_playbooks"("project_id");
CREATE UNIQUE INDEX "project_playbook_tasks_playbook_id_template_task_key_key"
  ON "project_playbook_tasks"("playbook_id", "template_task_key");
CREATE INDEX "project_playbook_tasks_playbook_id_day_idx" ON "project_playbook_tasks"("playbook_id", "day");
CREATE INDEX "project_playbook_tasks_playbook_id_planned_date_idx" ON "project_playbook_tasks"("playbook_id", "planned_date");
CREATE INDEX "project_playbook_tasks_playbook_id_status_idx" ON "project_playbook_tasks"("playbook_id", "status");
CREATE INDEX "playbook_task_evidence_task_id_created_at_idx" ON "playbook_task_evidence"("task_id", "created_at");

ALTER TABLE "project_playbooks"
  ADD CONSTRAINT "project_playbooks_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "project_playbook_tasks"
  ADD CONSTRAINT "project_playbook_tasks_playbook_id_fkey"
  FOREIGN KEY ("playbook_id") REFERENCES "project_playbooks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "playbook_task_evidence"
  ADD CONSTRAINT "playbook_task_evidence_task_id_fkey"
  FOREIGN KEY ("task_id") REFERENCES "project_playbook_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

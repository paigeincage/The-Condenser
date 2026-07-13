-- CreateTable
CREATE TABLE "walk_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "dispatch_enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'active',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "walk_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "punch_item_id" UUID NOT NULL,
    "walk_session_id" UUID,
    "client_capture_id" UUID,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "capture_source" TEXT NOT NULL DEFAULT 'phone',
    "confidence" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "item_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "walk_sessions_project_id_created_at_idx" ON "walk_sessions"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "item_photos_punch_item_id_created_at_idx" ON "item_photos"("punch_item_id", "created_at");

-- CreateIndex
CREATE INDEX "item_photos_walk_session_id_idx" ON "item_photos"("walk_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "item_photos_client_capture_id_key" ON "item_photos"("client_capture_id");

-- AddForeignKey
ALTER TABLE "walk_sessions" ADD CONSTRAINT "walk_sessions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_punch_item_id_fkey" FOREIGN KEY ("punch_item_id") REFERENCES "punch_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_walk_session_id_fkey" FOREIGN KEY ("walk_session_id") REFERENCES "walk_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

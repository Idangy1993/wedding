-- AlterTable
ALTER TABLE "planning_tasks" ADD COLUMN "owner" "GuestSide" NOT NULL DEFAULT 'SHARED';
ALTER TABLE "planning_tasks" ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "planning_tasks" ADD COLUMN "notes" TEXT;
ALTER TABLE "planning_tasks" ADD COLUMN "category" TEXT;

-- DropIndex
DROP INDEX "planning_tasks_wedding_id_idx";

-- CreateIndex
CREATE INDEX "planning_tasks_wedding_id_status_sort_order_idx" ON "planning_tasks"("wedding_id", "status", "sort_order");

import {
  GuestSide,
  type PrismaClient,
  TaskStatus,
} from "@prisma/client";
import {
  isTaskCategory,
  isTaskOwner,
  type TaskCategory,
  type TaskOwner,
} from "@/lib/planning/constants";

export type PlanningTaskRecord = {
  id: string;
  weddingId: string;
  title: string;
  status: TaskStatus;
  owner: GuestSide;
  sortOrder: number;
  notes: string | null;
  category: string | null;
  dueAt: Date | null;
};

function assertTaskOwner(owner: GuestSide): TaskOwner {
  if (!isTaskOwner(owner)) {
    throw new Error("Pick who owns this task.");
  }
  return owner;
}

export async function createPlanningTask(
  db: PrismaClient,
  input: {
    weddingId: string;
    title: string;
    owner?: TaskOwner;
    category?: TaskCategory | null;
  },
): Promise<PlanningTaskRecord> {
  const title = input.title.trim();
  if (!title) {
    throw new Error("Write a task title.");
  }

  const last = await db.planningTask.findFirst({
    where: {
      weddingId: input.weddingId,
      status: TaskStatus.TODO,
    },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  return db.planningTask.create({
    data: {
      weddingId: input.weddingId,
      title,
      status: TaskStatus.TODO,
      owner: input.owner ?? GuestSide.SHARED,
      sortOrder: (last?.sortOrder ?? -1) + 1,
      category: input.category ?? null,
    },
  });
}

export async function updatePlanningTask(
  db: PrismaClient,
  input: {
    id: string;
    weddingId: string;
    title?: string;
    notes?: string | null;
    dueAt?: Date | null;
    owner?: TaskOwner;
    category?: TaskCategory | null;
  },
): Promise<PlanningTaskRecord> {
  const existing = await db.planningTask.findFirst({
    where: { id: input.id, weddingId: input.weddingId },
  });
  if (!existing) {
    throw new Error("Task not found.");
  }

  const title = input.title !== undefined ? input.title.trim() : existing.title;
  if (!title) {
    throw new Error("Write a task title.");
  }

  if (input.owner) {
    assertTaskOwner(input.owner);
  }
  if (input.category != null && !isTaskCategory(input.category)) {
    throw new Error("Pick a category, or none.");
  }

  return db.planningTask.update({
    where: { id: existing.id },
    data: {
      title,
      notes: input.notes !== undefined ? input.notes : undefined,
      dueAt: input.dueAt !== undefined ? input.dueAt : undefined,
      owner: input.owner,
      category: input.category !== undefined ? input.category : undefined,
    },
  });
}

export async function deletePlanningTask(
  db: PrismaClient,
  input: { id: string; weddingId: string },
): Promise<void> {
  const existing = await db.planningTask.findFirst({
    where: { id: input.id, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!existing) {
    throw new Error("Task not found.");
  }
  await db.planningTask.delete({ where: { id: existing.id } });
}

export async function applyBoardMove(
  db: PrismaClient,
  input: {
    weddingId: string;
    taskId: string;
    toStatus: TaskStatus;
    destinationOrderedIds: string[];
    sourceStatus?: TaskStatus;
    sourceOrderedIds?: string[];
  },
): Promise<void> {
  const task = await db.planningTask.findFirst({
    where: { id: input.taskId, weddingId: input.weddingId },
  });
  if (!task) {
    throw new Error("Task not found.");
  }
  if (!input.destinationOrderedIds.includes(input.taskId)) {
    throw new Error("Moved task must stay in the destination column.");
  }

  const allIds = [
    ...input.destinationOrderedIds,
    ...(input.sourceOrderedIds ?? []),
  ];
  const owned = await db.planningTask.findMany({
    where: { weddingId: input.weddingId, id: { in: allIds } },
    select: { id: true },
  });
  if (owned.length !== new Set(allIds).size) {
    throw new Error("Task not found.");
  }

  const updates: Array<{ id: string; status: TaskStatus; sortOrder: number }> =
    input.destinationOrderedIds.map((id, index) => ({
      id,
      status: input.toStatus,
      sortOrder: index,
    }));

  if (
    input.sourceStatus &&
    input.sourceOrderedIds &&
    input.sourceStatus !== input.toStatus
  ) {
    for (const [index, id] of input.sourceOrderedIds.entries()) {
      updates.push({
        id,
        status: input.sourceStatus,
        sortOrder: index,
      });
    }
  }

  await db.$transaction(
    updates.map((row) =>
      db.planningTask.update({
        where: { id: row.id },
        data: { status: row.status, sortOrder: row.sortOrder },
      }),
    ),
  );
}

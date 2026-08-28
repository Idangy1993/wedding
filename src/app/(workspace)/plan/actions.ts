"use server";

import { TaskStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  isTaskCategory,
  isTaskOwner,
  type TaskCategory,
  type TaskOwner,
} from "@/lib/planning/constants";
import {
  googleDocParseMessage,
  parseGoogleDocUrl,
} from "@/lib/planning/google-doc";
import {
  applyBoardMove,
  createPlanningTask,
  deletePlanningTask,
  updatePlanningTask,
} from "@/lib/planning/tasks";
import { prisma } from "@/lib/db";
import { requireCurrentWedding } from "@/lib/wedding";

export type PlanActionResult =
  | { ok: true }
  | { ok: false; message: string };

const STATUSES = new Set<TaskStatus>([
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.DONE,
]);

function fail(error: unknown): PlanActionResult {
  const message =
    error instanceof Error ? error.message : "Could not update this task.";
  return { ok: false, message };
}

export async function createTaskAction(
  title: string,
): Promise<PlanActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    await createPlanningTask(prisma, { weddingId: wedding.id, title });
    revalidatePath("/plan");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updateTaskAction(input: {
  id: string;
  title: string;
  notes: string;
  dueAt: string;
  owner: TaskOwner;
  category: TaskCategory | "";
}): Promise<PlanActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    if (!isTaskOwner(input.owner)) {
      return { ok: false, message: "Pick who owns this task." };
    }
    const category =
      input.category === ""
        ? null
        : isTaskCategory(input.category)
          ? input.category
          : null;
    if (input.category !== "" && category == null) {
      return { ok: false, message: "Pick a category, or none." };
    }
    await updatePlanningTask(prisma, {
      id: input.id,
      weddingId: wedding.id,
      title: input.title,
      notes: input.notes.trim() === "" ? null : input.notes.trim(),
      dueAt: input.dueAt ? new Date(`${input.dueAt}T12:00:00`) : null,
      owner: input.owner,
      category,
    });
    revalidatePath("/plan");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function moveTaskAction(input: {
  taskId: string;
  toStatus: TaskStatus;
  destinationOrderedIds: string[];
  sourceStatus?: TaskStatus;
  sourceOrderedIds?: string[];
}): Promise<PlanActionResult> {
  if (!STATUSES.has(input.toStatus)) {
    return { ok: false, message: "Pick To do, Doing, or Done." };
  }
  if (input.sourceStatus && !STATUSES.has(input.sourceStatus)) {
    return { ok: false, message: "Pick To do, Doing, or Done." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await applyBoardMove(prisma, {
      weddingId: wedding.id,
      ...input,
    });
    revalidatePath("/plan");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteTaskAction(id: string): Promise<PlanActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    await deletePlanningTask(prisma, { id, weddingId: wedding.id });
    revalidatePath("/plan");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function savePlanDocUrlAction(
  rawUrl: string,
): Promise<PlanActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    const trimmed = rawUrl.trim();
    if (trimmed === "") {
      await prisma.wedding.update({
        where: { id: wedding.id },
        data: { planDocUrl: null },
      });
      revalidatePath("/plan");
      return { ok: true };
    }

    const parsed = parseGoogleDocUrl(trimmed);
    if (!parsed) {
      return { ok: false, message: googleDocParseMessage(trimmed) };
    }

    await prisma.wedding.update({
      where: { id: wedding.id },
      data: { planDocUrl: parsed.editUrl },
    });
    revalidatePath("/plan");
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not save that document. Try again." };
  }
}

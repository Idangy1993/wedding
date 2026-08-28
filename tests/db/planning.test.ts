import { GuestSide, TaskStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  applyBoardMove,
  createPlanningTask,
  updatePlanningTask,
} from "@/lib/planning/tasks";
import { prisma } from "../setup";

async function seedWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Plan Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
}

test("createPlanningTask lands in To do with Both and next sort order", async () => {
  const wedding = await seedWedding();
  const first = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "Book florist",
  });
  const second = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "Taste menu",
  });

  expect(first.status).toBe(TaskStatus.TODO);
  expect(first.owner).toBe(GuestSide.SHARED);
  expect(first.sortOrder).toBe(0);
  expect(second.sortOrder).toBe(1);
});

test("updatePlanningTask saves owner, notes, and due date", async () => {
  const wedding = await seedWedding();
  const created = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "Call venue",
  });

  const updated = await updatePlanningTask(prisma, {
    id: created.id,
    weddingId: wedding.id,
    title: "Confirm venue deposit",
    notes: "Ask about rain plan",
    owner: GuestSide.PARTNER_A,
    dueAt: new Date("2026-09-01T12:00:00Z"),
    category: "Venue",
  });

  expect(updated.title).toBe("Confirm venue deposit");
  expect(updated.notes).toBe("Ask about rain plan");
  expect(updated.owner).toBe(GuestSide.PARTNER_A);
  expect(updated.category).toBe("Venue");
  expect(updated.dueAt).toEqual(new Date("2026-09-01T12:00:00Z"));
});

test("applyBoardMove changes status and persists order after a refresh", async () => {
  const wedding = await seedWedding();
  const a = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "A",
  });
  const b = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "B",
  });
  const c = await createPlanningTask(prisma, {
    weddingId: wedding.id,
    title: "C",
  });

  await applyBoardMove(prisma, {
    weddingId: wedding.id,
    taskId: b.id,
    toStatus: TaskStatus.IN_PROGRESS,
    destinationOrderedIds: [b.id],
    sourceStatus: TaskStatus.TODO,
    sourceOrderedIds: [a.id, c.id],
  });

  const afterMove = await prisma.planningTask.findMany({
    where: { weddingId: wedding.id },
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }],
  });
  const doing = afterMove.filter((row) => row.status === TaskStatus.IN_PROGRESS);
  const todo = afterMove.filter((row) => row.status === TaskStatus.TODO);

  expect(doing.map((row) => row.title)).toEqual(["B"]);
  expect(todo.map((row) => row.title)).toEqual(["A", "C"]);

  await applyBoardMove(prisma, {
    weddingId: wedding.id,
    taskId: c.id,
    toStatus: TaskStatus.TODO,
    destinationOrderedIds: [c.id, a.id],
  });

  const reordered = await prisma.planningTask.findMany({
    where: { weddingId: wedding.id, status: TaskStatus.TODO },
    orderBy: { sortOrder: "asc" },
  });
  expect(reordered.map((row) => row.title)).toEqual(["C", "A"]);
});

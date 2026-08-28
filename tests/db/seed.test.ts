import {
  PipelineStatus,
  RsvpStatus,
} from "@prisma/client";
import { expect, test } from "vitest";
import { seedWedding, SEED_WEDDING_ID } from "@/db/seed";
import { prisma } from "../setup";

test("seed creates the expected graph", async () => {
  const result = await seedWedding(prisma);

  expect(result.weddingId).toBe(SEED_WEDDING_ID);
  expect(result.contactCount).toBe(24);
  expect(result.guestCount).toBe(12);
  expect(result.tagCount).toBe(4);
  expect(result.mealOptionCount).toBe(4);
  expect(result.householdCount).toBe(2);
  expect(result.tableCount).toBe(1);

  const wedding = await prisma.wedding.findUniqueOrThrow({
    where: { id: SEED_WEDDING_ID },
    include: {
      contacts: true,
      guests: true,
      tags: true,
      mealOptions: true,
      households: true,
      tables: { include: { assignments: true } },
      templates: true,
      tasks: true,
    },
  });

  expect(wedding.title).toBe("Idan & Noam");
  expect(wedding.contacts).toHaveLength(24);
  expect(wedding.guests).toHaveLength(12);
  expect(wedding.tags.map((tag) => tag.slug).sort()).toEqual(
    ["army", "family", "vendor", "work"].sort(),
  );
  expect(wedding.templates).toHaveLength(1);
  expect(wedding.tasks).toHaveLength(8);
  expect(wedding.tables[0]?.assignments).toHaveLength(2);

  const statuses = new Set(wedding.contacts.map((c) => c.pipelineStatus));
  expect(statuses.has(PipelineStatus.INBOX)).toBe(true);
  expect(statuses.has(PipelineStatus.INVITE)).toBe(true);
  expect(statuses.has(PipelineStatus.MAYBE)).toBe(true);
  expect(statuses.has(PipelineStatus.EXCLUDE)).toBe(true);

  const rsvps = new Set(wedding.guests.map((g) => g.rsvpStatus));
  expect(rsvps.has(RsvpStatus.ATTENDING)).toBe(true);
  expect(rsvps.has(RsvpStatus.DECLINED)).toBe(true);
  expect(rsvps.has(RsvpStatus.PENDING)).toBe(true);

  const dana = wedding.guests.find((g) => g.rsvpToken === "seed-token-dana-levi");
  expect(dana?.allocatedSeats).toBe(2);

  const meals = await prisma.mealSelection.count({
    where: { rsvpResponse: { guestId: dana?.id } },
  });
  expect(meals).toBe(2);
});

test("seed is idempotent when run twice", async () => {
  await seedWedding(prisma);
  const second = await seedWedding(prisma);

  expect(second.contactCount).toBe(24);
  expect(await prisma.wedding.count()).toBe(1);
  expect(await prisma.guest.count()).toBe(12);
  expect(await prisma.contact.count()).toBe(24);
});

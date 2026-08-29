import {
  GuestSide,
  MealKind,
  PipelineStatus,
  RsvpStatus,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { googleCalendarUrl, toIcsUtc } from "@/lib/rsvp/calendar";
import { submitRsvp } from "@/lib/rsvp/submit";
import { markRsvpSent } from "@/lib/people/rsvp";
import { prisma } from "../setup";

async function seedGuest(allocatedSeats = 2) {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "RSVP Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const meat = await prisma.mealOption.create({
    data: { weddingId: wedding.id, name: "Meat", kind: MealKind.MEAT, sortOrder: 1 },
  });
  const veg = await prisma.mealOption.create({
    data: {
      weddingId: wedding.id,
      name: "Vegetarian",
      kind: MealKind.VEGETARIAN,
      sortOrder: 2,
    },
  });
  const guest = await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      displayName: "Dana Levi",
      allocatedSeats,
      side: GuestSide.PARTNER_A,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpStatus: RsvpStatus.NOT_SENT,
      rsvpToken: `rsvp-${randomUUID()}`,
    },
  });
  const other = await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      displayName: "Secret Guest",
      allocatedSeats: 1,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpToken: `rsvp-${randomUUID()}`,
    },
  });
  return { wedding, meat, veg, guest, other };
}

test("submitRsvp records attendance and meals within allocation", async () => {
  const { guest, meat, veg } = await seedGuest(2);
  const result = await submitRsvp(prisma, {
    token: guest.rsvpToken,
    choice: "yes",
    headcount: 2,
    meals: [
      { mealOptionId: meat.id, quantity: 1, guestLabel: "Dana" },
      { mealOptionId: veg.id, quantity: 1, guestLabel: "plus one" },
    ],
  });

  expect(result.rsvpStatus).toBe(RsvpStatus.ATTENDING);
  const stored = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(stored?.rsvpStatus).toBe(RsvpStatus.ATTENDING);
  const meals = await prisma.mealSelection.findMany({
    where: { rsvpResponseId: result.responseId },
  });
  expect(meals).toHaveLength(2);
});

test("submitRsvp rejects meals over allocated seats", async () => {
  const { guest, meat } = await seedGuest(1);
  await expect(
    submitRsvp(prisma, {
      token: guest.rsvpToken,
      choice: "yes",
      headcount: 1,
      meals: [{ mealOptionId: meat.id, quantity: 2 }],
    }),
  ).rejects.toThrow("Meal choices cannot exceed your seats.");
});

test("submitRsvp does not expose other guests by token", async () => {
  const { guest, other } = await seedGuest();
  await submitRsvp(prisma, {
    token: guest.rsvpToken,
    choice: "no",
    headcount: 0,
    meals: [],
  });
  const byToken = await prisma.guest.findUnique({
    where: { rsvpToken: guest.rsvpToken },
    select: { id: true, displayName: true },
  });
  expect(byToken?.id).toBe(guest.id);
  expect(byToken?.id).not.toBe(other.id);
});

test("markRsvpSent flips not-sent to awaiting and leaves answers alone", async () => {
  const { wedding, guest } = await seedGuest();
  const first = await markRsvpSent(prisma, {
    weddingId: wedding.id,
    guestId: guest.id,
  });
  expect(first.changed).toBe(true);
  expect(first.rsvpStatus).toBe(RsvpStatus.PENDING);

  const second = await markRsvpSent(prisma, {
    weddingId: wedding.id,
    guestId: guest.id,
  });
  expect(second.changed).toBe(false);
  expect(second.rsvpStatus).toBe(RsvpStatus.PENDING);

  await prisma.guest.update({
    where: { id: guest.id },
    data: { rsvpStatus: RsvpStatus.ATTENDING },
  });
  const afterYes = await markRsvpSent(prisma, {
    weddingId: wedding.id,
    guestId: guest.id,
  });
  expect(afterYes.changed).toBe(false);
  expect(afterYes.rsvpStatus).toBe(RsvpStatus.ATTENDING);
});

test("googleCalendarUrl uses UTC ICS-style dates", () => {
  const start = new Date("2026-10-15T15:00:00.000Z");
  const end = new Date("2026-10-15T20:00:00.000Z");
  const url = googleCalendarUrl({
    title: "Maya & Noam",
    start,
    end,
    details: "Join us",
    location: "The Jaffa Grove",
  });
  expect(url).toContain(toIcsUtc(start));
  expect(url).toContain("The+Jaffa+Grove");
});

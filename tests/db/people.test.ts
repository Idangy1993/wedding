import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  assignContactToSide,
  bulkUpdateGuests,
  changeGuestSide,
  setGuestPipeline,
  setPeopleListOwner,
  togetherCount,
  toggleContactTag,
  updateGuestAllocation,
} from "@/lib/people/assign";
import { prisma } from "../setup";

async function seedContact() {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "People Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const contact = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Hila Bar",
      givenName: "Hila",
      familyName: "Bar",
      emails: ["hila.b@example.com"],
      phonesOriginal: ["054-303-4040"],
      phonesE164: ["+972543034040"],
      fingerprint: `people-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
  return { wedding, contact };
}

test("assignContactToSide promotes and sets the side", async () => {
  const { wedding, contact } = await seedContact();
  const result = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_B,
  });

  expect(result.createdGuestId).toBeTruthy();
  const guest = await prisma.guest.findUnique({
    where: { id: result.createdGuestId! },
  });
  expect(guest?.side).toBe(GuestSide.PARTNER_B);
  expect(guest?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(guest?.weddingId).toBe(wedding.id);
});

test("changeGuestSide moves a person between lists", async () => {
  const { wedding, contact } = await seedContact();
  const result = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });

  await changeGuestSide(prisma, {
    guestId: result.createdGuestId!,
    weddingId: wedding.id,
    side: GuestSide.SHARED,
  });

  const guest = await prisma.guest.findUnique({
    where: { id: result.createdGuestId! },
  });
  expect(guest?.side).toBe(GuestSide.SHARED);
});

test("updateGuestAllocation and bulkUpdateGuests persist seats and side", async () => {
  const { wedding, contact } = await seedContact();
  const first = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });
  const other = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Gilad Noy",
      fingerprint: `people-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
  const second = await assignContactToSide(prisma, {
    contactId: other.id,
    side: GuestSide.PARTNER_A,
  });

  await updateGuestAllocation(prisma, {
    guestId: first.createdGuestId!,
    weddingId: wedding.id,
    allocatedSeats: 3,
    plusOnesAllowed: 2,
  });

  await bulkUpdateGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [first.createdGuestId!, second.createdGuestId!],
    side: GuestSide.PARTNER_B,
    allocatedSeats: 2,
  });

  const guests = await prisma.guest.findMany({
    where: { weddingId: wedding.id },
    orderBy: { displayName: "asc" },
  });
  expect(guests.every((row) => row.side === GuestSide.PARTNER_B)).toBe(true);
  expect(guests.every((row) => row.allocatedSeats === 2)).toBe(true);
  expect(new Set(guests.map((row) => row.rsvpToken)).size).toBe(2);

  const hila = guests.find((row) => row.displayName === "Hila Bar");
  expect(hila?.plusOnesAllowed).toBe(2);
});

test("togetherCount is A + B + Shared", async () => {
  expect(
    togetherCount([
      { side: GuestSide.PARTNER_A },
      { side: GuestSide.PARTNER_A },
      { side: GuestSide.PARTNER_B },
      { side: GuestSide.SHARED },
      { side: GuestSide.VENDOR },
    ]),
  ).toEqual({
    partnerA: 2,
    partnerB: 1,
    shared: 1,
    together: 4,
  });
});

test("toggleContactTag adds and removes Family", async () => {
  const { wedding, contact } = await seedContact();
  const once = await toggleContactTag(prisma, {
    contactId: contact.id,
    weddingId: wedding.id,
    tag: "Family",
  });
  expect(once).toContain("Family");
  const twice = await toggleContactTag(prisma, {
    contactId: contact.id,
    weddingId: wedding.id,
    tag: "Family",
  });
  expect(twice).not.toContain("Family");
});

test("setPeopleListOwner stamps the list tag and guest side", async () => {
  const { wedding, contact } = await seedContact();
  const extras = await Promise.all(
    ["Amit", "Noa"].map((fullName) =>
      prisma.contact.create({
        data: {
          weddingId: wedding.id,
          fullName,
          emails: [],
          phonesOriginal: [],
          phonesE164: [],
          fingerprint: `people-${randomUUID()}`,
          pipelineStatus: PipelineStatus.INBOX,
          heuristicTags: ["Family", "list:partner_b"],
        },
      }),
    ),
  );
  const batchIds = [contact.id, extras[0]!.id, extras[1]!.id];
  await setPeopleListOwner(prisma, {
    weddingId: wedding.id,
    contactIds: batchIds,
    guestIds: [],
    side: GuestSide.PARTNER_A,
  });
  const tagged = await prisma.contact.findMany({
    where: { id: { in: batchIds } },
  });
  expect(tagged).toHaveLength(3);
  for (const row of tagged) {
    expect(row.heuristicTags).toContain("list:partner_a");
    expect(row.heuristicTags).not.toContain("list:partner_b");
  }
  expect(
    tagged.find((row) => row.id === extras[0]!.id)?.heuristicTags,
  ).toContain("Family");

  const promoted = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });
  await setPeopleListOwner(prisma, {
    weddingId: wedding.id,
    contactIds: [],
    guestIds: [promoted.createdGuestId!],
    side: GuestSide.PARTNER_B,
  });
  const guest = await prisma.guest.findUnique({
    where: { id: promoted.createdGuestId! },
    include: { contact: { select: { heuristicTags: true } } },
  });
  expect(guest?.side).toBe(GuestSide.PARTNER_B);
  expect(guest?.contact?.heuristicTags).toContain("list:partner_b");
});

test("setGuestPipeline switches Invite and Maybe", async () => {
  const { wedding, contact } = await seedContact();
  const result = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.SHARED,
  });
  await setGuestPipeline(prisma, {
    guestId: result.createdGuestId!,
    weddingId: wedding.id,
    pipeline: PipelineStatus.MAYBE,
  });
  const guest = await prisma.guest.findUnique({
    where: { id: result.createdGuestId! },
  });
  expect(guest?.pipelineStatus).toBe(PipelineStatus.MAYBE);
});


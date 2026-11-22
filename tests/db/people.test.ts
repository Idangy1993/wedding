import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  assignContactToSide,
  bulkUpdateGuests,
  changeGuestSide,
  createGuestFromName,
  setGuestPipeline,
  setPeopleListOwner,
  togetherCount,
  toggleContactTag,
  updateGuestAllocation,
  updatePersonDetails,
} from "@/lib/people/assign";
import { contactFingerprint } from "@/lib/contacts/fingerprint";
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

test("updatePersonDetails renames a review contact and stamps fingerprint", async () => {
  const { wedding, contact } = await seedContact();
  await updatePersonDetails(prisma, {
    weddingId: wedding.id,
    contactId: contact.id,
    guestId: null,
    displayName: "Hila Barak",
  });
  const updated = await prisma.contact.findUnique({ where: { id: contact.id } });
  expect(updated?.fullName).toBe("Hila Barak");
  expect(updated?.givenName).toBe("Hila");
  expect(updated?.familyName).toBe("Barak");
  expect(updated?.fingerprint).toBe(
    contactFingerprint({
      fullName: "Hila Barak",
      givenName: "Hila",
      familyName: "Barak",
      phonesE164: contact.phonesE164,
      emails: contact.emails,
    }),
  );
});

test("updatePersonDetails writes guest and contact names plus seats", async () => {
  const { wedding, contact } = await seedContact();
  const assigned = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });
  await updatePersonDetails(prisma, {
    weddingId: wedding.id,
    contactId: contact.id,
    guestId: assigned.createdGuestId,
    displayName: "Hila Barak",
    allocatedSeats: 3,
  });
  const guest = await prisma.guest.findUnique({
    where: { id: assigned.createdGuestId! },
  });
  const updated = await prisma.contact.findUnique({ where: { id: contact.id } });
  expect(guest?.displayName).toBe("Hila Barak");
  expect(guest?.givenName).toBe("Hila");
  expect(guest?.familyName).toBe("Barak");
  expect(guest?.allocatedSeats).toBe(3);
  expect(updated?.fullName).toBe("Hila Barak");
});

test("updatePersonDetails writes a phone and restamps the fingerprint", async () => {
  const { wedding, contact } = await seedContact();
  const assigned = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });
  await updatePersonDetails(prisma, {
    weddingId: wedding.id,
    contactId: contact.id,
    guestId: assigned.createdGuestId,
    displayName: "Hila Bar",
    phone: "052-999-8877",
  });
  const guest = await prisma.guest.findUnique({
    where: { id: assigned.createdGuestId! },
  });
  const updated = await prisma.contact.findUnique({ where: { id: contact.id } });
  expect(guest?.phoneE164).toBe("+972529998877");
  expect(updated?.phonesE164).toEqual(["+972529998877"]);
  expect(updated?.fingerprint).toBe(
    contactFingerprint({
      fullName: "Hila Bar",
      givenName: "Hila",
      familyName: "Bar",
      phonesE164: ["+972529998877"],
      emails: contact.emails,
    }),
  );
});

test("updatePersonDetails can add a phone to a guest with no contact", async () => {
  const { wedding } = await seedContact();
  const guest = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });
  await updatePersonDetails(prisma, {
    weddingId: wedding.id,
    contactId: null,
    guestId: guest.id,
    displayName: "Aunt Shira",
    phone: "054-111-2233",
  });
  const updated = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(updated?.phoneE164).toBe("+972541112233");
});

test("updatePersonDetails can rename a guest with no contact", async () => {
  const { wedding } = await seedContact();
  const guest = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });
  await updatePersonDetails(prisma, {
    weddingId: wedding.id,
    contactId: null,
    guestId: guest.id,
    displayName: "Shira Levi",
    allocatedSeats: 2,
  });
  const updated = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(updated?.displayName).toBe("Shira Levi");
  expect(updated?.givenName).toBe("Shira");
  expect(updated?.familyName).toBe("Levi");
  expect(updated?.allocatedSeats).toBe(2);
  expect(updated?.contactId).toBeNull();
});

test("updatePersonDetails rejects a blank name, bad seats, and a fingerprint clash", async () => {
  const { wedding, contact } = await seedContact();
  await expect(
    updatePersonDetails(prisma, {
      weddingId: wedding.id,
      contactId: contact.id,
      guestId: null,
      displayName: "   ",
    }),
  ).rejects.toThrow("Add a name.");

  const assigned = await assignContactToSide(prisma, {
    contactId: contact.id,
    side: GuestSide.PARTNER_A,
  });
  await expect(
    updatePersonDetails(prisma, {
      weddingId: wedding.id,
      contactId: contact.id,
      guestId: assigned.createdGuestId,
      displayName: "Hila Bar",
      allocatedSeats: 0,
    }),
  ).rejects.toThrow("Seats must be at least 1.");

  await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Gilad Noy",
      givenName: "Gilad",
      familyName: "Noy",
      emails: [],
      phonesOriginal: ["054-303-4040"],
      phonesE164: ["+972543034040"],
      fingerprint: contactFingerprint({
        fullName: "Gilad Noy",
        givenName: "Gilad",
        familyName: "Noy",
        phonesE164: ["+972543034040"],
        emails: [],
      }),
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
  await expect(
    updatePersonDetails(prisma, {
      weddingId: wedding.id,
      contactId: contact.id,
      guestId: assigned.createdGuestId,
      displayName: "Gilad Noy",
    }),
  ).rejects.toThrow("Someone else already has this name and number.");
});


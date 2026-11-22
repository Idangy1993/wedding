import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { confirmNameList, createGuestFromName } from "@/lib/people/assign";
import { prisma } from "../setup";

async function seedWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Name List Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
}

test("createGuestFromName invites without a contact", async () => {
  const wedding = await seedWedding();
  const guest = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });
  expect(guest.contactId).toBeNull();
  expect(guest.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(guest.side).toBe(GuestSide.PARTNER_A);
  expect(guest.rsvpToken).toBeTruthy();
});

test("confirmNameList invites matches, adds names, and skips the rest", async () => {
  const wedding = await seedWedding();
  const matched = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Hila Bar",
      givenName: "Hila",
      familyName: "Bar",
      emails: ["hila.b@example.com"],
      phonesOriginal: ["054-303-4040"],
      phonesE164: ["+972543034040"],
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
  const already = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INVITE,
    },
  });
  await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      contactId: already.id,
      displayName: "Dana Levi",
      pipelineStatus: PipelineStatus.INVITE,
      side: GuestSide.SHARED,
      rsvpToken: randomUUID(),
    },
  });

  const result = await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_B,
    nickname: "Mom’s list",
    decisions: [
      { kind: "match", contactId: matched.id },
      {
        kind: "add",
        displayName: "Aunt Shira",
        givenName: "Shira",
        familyName: null,
        allocatedSeats: 1,
      },
      { kind: "skip" },
      { kind: "already_invited" },
    ],
  });

  expect(result.invitedCount).toBe(1);
  expect(result.addedCount).toBe(1);
  expect(result.skippedCount).toBe(1);
  expect(result.alreadyInvitedCount).toBe(1);
  expect(result.importId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  );

  const hila = await prisma.guest.findFirst({
    where: { contactId: matched.id },
  });
  expect(hila?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(hila?.side).toBe(GuestSide.PARTNER_B);

  const added = await prisma.guest.findFirst({
    where: { weddingId: wedding.id, displayName: "Aunt Shira" },
  });
  expect(added?.contactId).toBeTruthy();
  expect(added?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(added?.side).toBe(GuestSide.PARTNER_B);

  expect(
    await prisma.guest.count({ where: { weddingId: wedding.id } }),
  ).toBe(3);
});

test("confirmNameList can land matches and new names on Maybe", async () => {
  const wedding = await seedWedding();
  const matched = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Hila Bar",
      givenName: "Hila",
      familyName: "Bar",
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });

  await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_A,
    nickname: "Mom’s maybe",
    nextStatus: PipelineStatus.MAYBE,
    decisions: [
      { kind: "match", contactId: matched.id },
      {
        kind: "add",
        displayName: "Aunt Shira",
        givenName: "Shira",
        familyName: null,
        allocatedSeats: 2,
      },
    ],
  });

  const hila = await prisma.guest.findFirst({
    where: { contactId: matched.id },
  });
  expect(hila?.pipelineStatus).toBe(PipelineStatus.MAYBE);
  expect(hila?.side).toBe(GuestSide.PARTNER_A);

  const added = await prisma.guest.findFirst({
    where: { weddingId: wedding.id, displayName: "Aunt Shira" },
  });
  expect(added?.pipelineStatus).toBe(PipelineStatus.MAYBE);
  expect(added?.allocatedSeats).toBe(2);
});

test("confirmNameList does not demote Invite when the list lands on Maybe", async () => {
  const wedding = await seedWedding();
  const invited = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INVITE,
    },
  });
  await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      contactId: invited.id,
      displayName: "Dana Levi",
      pipelineStatus: PipelineStatus.INVITE,
      side: GuestSide.SHARED,
      rsvpToken: randomUUID(),
    },
  });

  await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_A,
    nickname: "Mom’s maybe",
    nextStatus: PipelineStatus.MAYBE,
    decisions: [{ kind: "match", contactId: invited.id }],
  });

  const dana = await prisma.guest.findFirst({
    where: { contactId: invited.id },
  });
  expect(dana?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(dana?.side).toBe(GuestSide.SHARED);
});

test("confirmNameList promotes Maybe to Invite", async () => {
  const wedding = await seedWedding();
  const maybe = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Hila Bar",
      givenName: "Hila",
      familyName: "Bar",
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.MAYBE,
    },
  });
  await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      contactId: maybe.id,
      displayName: "Hila Bar",
      pipelineStatus: PipelineStatus.MAYBE,
      side: GuestSide.PARTNER_B,
      rsvpToken: randomUUID(),
    },
  });

  await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_A,
    nickname: "Mom’s invite",
    nextStatus: PipelineStatus.INVITE,
    decisions: [{ kind: "match", contactId: maybe.id }],
  });

  const hila = await prisma.guest.findFirst({
    where: { contactId: maybe.id },
  });
  expect(hila?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(hila?.side).toBe(GuestSide.PARTNER_A);
});

test("confirmNameList stores a phone on a new name", async () => {
  const wedding = await seedWedding();
  await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_A,
    nickname: "Mom’s list",
    decisions: [
      {
        kind: "add",
        displayName: "Aunt Shira",
        givenName: "Shira",
        familyName: null,
        allocatedSeats: 1,
        phoneOriginal: "054-303-4040",
      },
    ],
  });

  const added = await prisma.contact.findFirst({
    where: { weddingId: wedding.id, fullName: "Aunt Shira" },
  });
  expect(added?.phonesE164).toEqual(["+972543034040"]);
  const guest = await prisma.guest.findFirst({
    where: { contactId: added?.id },
  });
  expect(guest?.phoneE164).toBe("+972543034040");
});

test("confirmNameList merges a new name onto the contact with that phone", async () => {
  const wedding = await seedWedding();
  const existing = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      phonesOriginal: ["054-303-4040"],
      phonesE164: ["+972543034040"],
      fingerprint: `names-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });

  await confirmNameList(prisma, {
    weddingId: wedding.id,
    side: GuestSide.PARTNER_B,
    nickname: "Mom’s list",
    decisions: [
      {
        kind: "add",
        displayName: "Dana from mom",
        givenName: "Dana",
        familyName: null,
        allocatedSeats: 1,
        phoneOriginal: "054-303-4040",
      },
    ],
  });

  expect(
    await prisma.contact.count({ where: { weddingId: wedding.id } }),
  ).toBe(1);
  const guest = await prisma.guest.findFirst({
    where: { contactId: existing.id },
  });
  expect(guest?.pipelineStatus).toBe(PipelineStatus.INVITE);
});

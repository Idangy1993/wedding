import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  applyPipelineDecision,
  undoPipelineDecision,
} from "@/lib/contacts/triage";
import { prisma } from "../setup";

async function seedContact() {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Triage Test",
      partnerAName: "A",
      partnerBName: "B",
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
      fingerprint: `triage-${randomUUID()}`,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
  return { wedding, contact };
}

test("invite without a side defaults to Shared", async () => {
  const { contact } = await seedContact();

  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.INVITE,
  });

  expect(result.createdGuestId).toBeTruthy();
  const stored = await prisma.guest.findUnique({
    where: { id: result.createdGuestId! },
  });
  expect(stored?.side).toBe(GuestSide.SHARED);
});

test("invite uses the list tag when no side is passed", async () => {
  const { contact } = await seedContact();
  await prisma.contact.update({
    where: { id: contact.id },
    data: { heuristicTags: ["list:partner_b", "Family"] },
  });

  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.MAYBE,
  });

  const stored = await prisma.guest.findUnique({
    where: { id: result.createdGuestId! },
  });
  expect(stored?.side).toBe(GuestSide.PARTNER_B);
  expect(stored?.pipelineStatus).toBe(PipelineStatus.MAYBE);
});

test("overlap without an explicit side becomes Both", async () => {
  const { contact } = await seedContact();
  await prisma.contact.update({
    where: { id: contact.id },
    data: {
      heuristicTags: ["list:partner_a", "list:partner_b", "list:overlap"],
    },
  });

  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.INVITE,
  });

  const stored = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: { guest: true },
  });
  expect(stored?.guest?.side).toBe(GuestSide.SHARED);
  expect(stored?.heuristicTags).toEqual(["list:shared"]);
});

test("invite from one partner claims an overlap contact", async () => {
  const { contact } = await seedContact();
  await prisma.contact.update({
    where: { id: contact.id },
    data: {
      heuristicTags: ["list:partner_a", "list:partner_b", "list:overlap"],
    },
  });

  await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.INVITE,
    side: GuestSide.PARTNER_A,
  });

  const stored = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: { guest: true },
  });
  expect(stored?.guest?.side).toBe(GuestSide.PARTNER_A);
  expect(stored?.heuristicTags).toEqual(["list:partner_a"]);
});

test("invite promotes a contact to a guest", async () => {
  const { wedding, contact } = await seedContact();

  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.INVITE,
    side: GuestSide.PARTNER_A,
  });

  expect(result.createdGuestId).toBeTruthy();
  const stored = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: { guest: true },
  });
  expect(stored?.pipelineStatus).toBe(PipelineStatus.INVITE);
  expect(stored?.guest?.displayName).toBe("Hila Bar");
  expect(stored?.guest?.weddingId).toBe(wedding.id);
  expect(stored?.guest?.rsvpToken).toBeTruthy();
  expect(stored?.guest?.side).toBe(GuestSide.PARTNER_A);
});

test("undo restores inbox and removes the guest created by invite", async () => {
  const { contact } = await seedContact();
  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.INVITE,
    side: GuestSide.PARTNER_A,
  });

  await undoPipelineDecision(prisma, {
    contactId: result.contactId,
    previousStatus: result.previousStatus,
    createdGuestId: result.createdGuestId,
  });

  const stored = await prisma.contact.findUnique({
    where: { id: contact.id },
    include: { guest: true },
  });
  expect(stored?.pipelineStatus).toBe(PipelineStatus.INBOX);
  expect(stored?.guest).toBeNull();
});

test("exclude does not create a guest", async () => {
  const { contact } = await seedContact();
  const result = await applyPipelineDecision(prisma, {
    contactId: contact.id,
    nextStatus: PipelineStatus.EXCLUDE,
  });

  expect(result.createdGuestId).toBeNull();
  expect(
    await prisma.guest.count({ where: { contactId: contact.id } }),
  ).toBe(0);
});

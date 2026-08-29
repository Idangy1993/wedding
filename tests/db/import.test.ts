import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { hasImportTag, LIST_TAG } from "@/lib/contacts/import-label";
import { deleteImportedList } from "@/lib/contacts/imported-lists";
import { saveContactImport } from "@/lib/contacts/save-import";
import { prisma } from "../setup";

async function weddingId() {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Import Test",
      partnerAName: "A",
      partnerBName: "B",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  return wedding.id;
}

const VCF = `BEGIN:VCARD
VERSION:3.0
FN:Noa Shapiro
N:Shapiro;Noa;;;
TEL:054-200-1001
ORG:IDF Reserve
END:VCARD
`;

test("persists new contacts and counts duplicates on reimport", async () => {
  const id = await weddingId();

  const first = await saveContactImport(prisma, {
    weddingId: id,
    filename: "iphone.vcf",
    text: VCF,
  });
  expect(first.createdCount).toBe(1);
  expect(first.duplicateCount).toBe(0);

  const stored = await prisma.contact.findMany({ where: { weddingId: id } });
  expect(stored).toHaveLength(1);
  expect(stored[0]?.phonesE164).toEqual(["+972542001001"]);
  expect(stored[0]?.heuristicTags).toContain("Army");

  const second = await saveContactImport(prisma, {
    weddingId: id,
    filename: "iphone-again.vcf",
    text: VCF,
  });
  expect(second.createdCount).toBe(0);
  expect(second.duplicateCount).toBe(1);
  expect(await prisma.contact.count({ where: { weddingId: id } })).toBe(1);
});

test("stamps whose-list tag on new contacts", async () => {
  const id = await weddingId();
  await saveContactImport(prisma, {
    weddingId: id,
    filename: "maya.vcf",
    text: VCF,
    nickname: "Idan’s iPhone",
    listSide: GuestSide.PARTNER_A,
  });
  const stored = await prisma.contact.findMany({ where: { weddingId: id } });
  expect(stored[0]?.heuristicTags).toContain(LIST_TAG.PARTNER_A);
  expect(stored[0]?.pipelineStatus).toBe(PipelineStatus.INBOX);
});

test("merges a person already on the other list without duplicating", async () => {
  const id = await weddingId();
  await saveContactImport(prisma, {
    weddingId: id,
    filename: "idan.vcf",
    text: VCF,
    nickname: "Idan’s iPhone",
    listSide: GuestSide.PARTNER_A,
  });
  const second = await saveContactImport(prisma, {
    weddingId: id,
    filename: "noam.vcf",
    text: VCF,
    nickname: "Noam’s Google",
    listSide: GuestSide.PARTNER_B,
  });
  expect(second.createdCount).toBe(0);
  expect(second.mergedCount).toBe(1);
  expect(second.duplicateCount).toBe(0);
  const stored = await prisma.contact.findMany({ where: { weddingId: id } });
  expect(stored).toHaveLength(1);
  expect(stored[0]?.heuristicTags).toContain(LIST_TAG.PARTNER_A);
  expect(stored[0]?.heuristicTags).toContain(LIST_TAG.PARTNER_B);
  expect(stored[0]?.heuristicTags).toContain(LIST_TAG.OVERLAP);

  const third = await saveContactImport(prisma, {
    weddingId: id,
    filename: "noam-again.vcf",
    text: VCF,
    nickname: "Noam’s Google",
    listSide: GuestSide.PARTNER_B,
  });
  expect(third.createdCount).toBe(0);
  expect(third.mergedCount).toBe(0);
  expect(third.duplicateCount).toBe(1);
  expect(await prisma.contact.count({ where: { weddingId: id } })).toBe(1);
});

test("deleteImportedList removes contacts and guests from that list", async () => {
  const id = await weddingId();
  const saved = await saveContactImport(prisma, {
    weddingId: id,
    filename: "iphone.vcf",
    text: VCF,
  });
  const contact = await prisma.contact.findFirst({
    where: { weddingId: id },
    select: { id: true },
  });
  expect(contact).toBeTruthy();
  await prisma.guest.create({
    data: {
      weddingId: id,
      contactId: contact?.id,
      displayName: "Noa Shapiro",
      pipelineStatus: PipelineStatus.INVITE,
      side: GuestSide.PARTNER_A,
      rsvpToken: randomUUID(),
    },
  });

  await deleteImportedList(prisma, {
    weddingId: id,
    importId: saved.importId,
  });

  expect(await prisma.contact.count({ where: { weddingId: id } })).toBe(0);
  expect(await prisma.guest.count({ where: { weddingId: id } })).toBe(0);
  expect(await prisma.contactImport.count({ where: { weddingId: id } })).toBe(
    0,
  );
});

test("deleteImportedList keeps a person who is also on another list", async () => {
  const id = await weddingId();
  const first = await saveContactImport(prisma, {
    weddingId: id,
    filename: "idan.vcf",
    text: VCF,
    nickname: "Idan’s iPhone",
    listSide: GuestSide.PARTNER_A,
  });
  const second = await saveContactImport(prisma, {
    weddingId: id,
    filename: "noam.vcf",
    text: VCF,
    nickname: "Noam’s Google",
    listSide: GuestSide.PARTNER_B,
  });

  await deleteImportedList(prisma, {
    weddingId: id,
    importId: second.importId,
  });

  const stored = await prisma.contact.findMany({ where: { weddingId: id } });
  expect(stored).toHaveLength(1);
  expect(stored[0]?.heuristicTags).toContain(LIST_TAG.PARTNER_A);
  expect(hasImportTag(stored[0]?.heuristicTags ?? [], first.importId)).toBe(
    true,
  );
  expect(hasImportTag(stored[0]?.heuristicTags ?? [], second.importId)).toBe(
    false,
  );
  expect(
    await prisma.contactImport.count({ where: { weddingId: id } }),
  ).toBe(1);
});

import { GuestSide, ImportSource, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { importTag, LIST_TAG } from "@/lib/contacts/import-label";
import { createManualContact } from "@/lib/people/create-contact";
import { prisma } from "../setup";

async function seedWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Manual Contact Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
}

test("createManualContact adds a Review contact with phone and list", async () => {
  const wedding = await seedWedding();
  const created = await createManualContact(prisma, {
    weddingId: wedding.id,
    fullName: "Aunt Shira",
    phone: "054-111-2222",
    email: "shira@example.com",
    side: GuestSide.PARTNER_A,
  });

  const contact = await prisma.contact.findUnique({
    where: { id: created.id },
  });
  expect(contact?.fullName).toBe("Aunt Shira");
  expect(contact?.pipelineStatus).toBe(PipelineStatus.INBOX);
  expect(contact?.importId).toBeNull();
  expect(contact?.phonesE164).toEqual(["+972541112222"]);
  expect(contact?.emails).toEqual(["shira@example.com"]);
  expect(contact?.heuristicTags).toContain(LIST_TAG.PARTNER_A);
});

test("createManualContact attaches an existing person instead of duplicating them", async () => {
  const wedding = await seedWedding();
  const first = await createManualContact(prisma, {
    weddingId: wedding.id,
    fullName: "Dana Levi",
    phone: "050-123-4567",
    side: GuestSide.PARTNER_A,
  });
  const second = await createManualContact(prisma, {
    weddingId: wedding.id,
    fullName: "Dana Levi",
    phone: "050-123-4567",
    side: GuestSide.PARTNER_B,
  });
  expect(second.id).toBe(first.id);

  const list = await prisma.contactImport.create({
    data: {
      weddingId: wedding.id,
      source: ImportSource.MANUAL,
      filename: "name-list",
      nickname: "Orna",
      fileHash: randomUUID(),
      rowCount: 0,
      createdCount: 0,
      duplicateCount: 0,
      errorCount: 0,
    },
  });
  const third = await createManualContact(prisma, {
    weddingId: wedding.id,
    fullName: "Dana",
    phone: "050-123-4567",
    importId: list.id,
  });
  expect(third.id).toBe(first.id);

  const contact = await prisma.contact.findUnique({ where: { id: first.id } });
  expect(contact?.heuristicTags).toEqual(
    expect.arrayContaining([
      LIST_TAG.PARTNER_A,
      LIST_TAG.PARTNER_B,
      importTag(list.id),
    ]),
  );
  expect(await prisma.contact.count({ where: { weddingId: wedding.id } })).toBe(
    1,
  );

  await expect(
    createManualContact(prisma, {
      weddingId: wedding.id,
      fullName: "Dana Levi",
      phone: "050-123-4567",
      side: GuestSide.PARTNER_B,
    }),
  ).rejects.toThrow("That person is already on the list.");
});

test("createManualContact requires a real name", async () => {
  const wedding = await seedWedding();
  await expect(
    createManualContact(prisma, {
      weddingId: wedding.id,
      fullName: "   ",
      side: GuestSide.SHARED,
    }),
  ).rejects.toThrow("Add a name first.");
});

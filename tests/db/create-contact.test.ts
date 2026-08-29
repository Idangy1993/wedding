import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { LIST_TAG } from "@/lib/contacts/import-label";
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

test("createManualContact rejects a duplicate name and phone", async () => {
  const wedding = await seedWedding();
  await createManualContact(prisma, {
    weddingId: wedding.id,
    fullName: "Dana Levi",
    phone: "050-123-4567",
    side: GuestSide.SHARED,
  });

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

import {
  GuestSide,
  ImportSource,
  MealKind,
  PipelineStatus,
  Prisma,
  RsvpStatus,
  TableShape,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { prisma } from "../setup";

async function createWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Test Wedding",
      partnerAName: "A",
      partnerBName: "B",
      eventAt: new Date("2026-10-15T18:00:00Z"),
      venueCapacity: 100,
      budgetPerGuest: "300.00",
    },
  });
}

test("connects to postgres", async () => {
  const rows = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
  expect(rows[0]?.ok).toBe(1);
});

test("creates wedding, import, contact, and guest with unique token", async () => {
  const wedding = await createWedding();

  const imported = await prisma.contactImport.create({
    data: {
      weddingId: wedding.id,
      source: ImportSource.VCF,
      filename: "iphone.vcf",
      fileHash: "abc",
      rowCount: 1,
      createdCount: 1,
    },
  });

  const contact = await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      importId: imported.id,
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      emails: ["dana@example.com"],
      phonesOriginal: ["052-111-2233"],
      fingerprint: "levi|dana|052-111-2233",
      pipelineStatus: PipelineStatus.INBOX,
    },
  });

  const guest = await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      contactId: contact.id,
      displayName: "Dana Levi",
      allocatedSeats: 2,
      side: GuestSide.PARTNER_A,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpStatus: RsvpStatus.PENDING,
      rsvpToken: "token-dana",
    },
  });

  expect(guest.allocatedSeats).toBe(2);
  expect(guest.rsvpToken).toBe("token-dana");
  expect(guest.contactId).toBe(contact.id);
});

test("rejects duplicate contact fingerprints in the same wedding", async () => {
  const wedding = await createWedding();
  const fingerprint = "cohen|yael|050";

  await prisma.contact.create({
    data: {
      weddingId: wedding.id,
      fullName: "Yael Cohen",
      fingerprint,
    },
  });

  await expect(
    prisma.contact.create({
      data: {
        weddingId: wedding.id,
        fullName: "Yael Cohen Duplicate",
        fingerprint,
      },
    }),
  ).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
});

test("stores rsvp response with meal selections tied to allocated seats", async () => {
  const wedding = await createWedding();
  const guest = await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      displayName: "Noa Shapiro",
      allocatedSeats: 2,
      rsvpToken: "token-noa",
    },
  });
  const meat = await prisma.mealOption.create({
    data: {
      weddingId: wedding.id,
      name: "Meat",
      kind: MealKind.MEAT,
    },
  });

  const response = await prisma.rsvpResponse.create({
    data: {
      guestId: guest.id,
      attending: true,
      headcount: 2,
      meals: {
        create: [
          { mealOptionId: meat.id, quantity: 2, guestLabel: "party" },
        ],
      },
    },
    include: { meals: true },
  });

  expect(response.headcount).toBe(guest.allocatedSeats);
  expect(response.meals).toHaveLength(1);
  expect(response.meals[0]?.quantity).toBe(2);
});

test("assigns guests to a table via seat assignment", async () => {
  const wedding = await createWedding();
  const table = await prisma.table.create({
    data: {
      weddingId: wedding.id,
      name: "Grove 1",
      capacity: 8,
      shape: TableShape.ROUND,
    },
  });
  const guest = await prisma.guest.create({
    data: {
      weddingId: wedding.id,
      displayName: "Amit Levi",
      tableId: table.id,
      rsvpToken: "token-amit",
    },
  });

  const seat = await prisma.seatAssignment.create({
    data: {
      tableId: table.id,
      guestId: guest.id,
      seatIndex: 1,
    },
  });

  expect(seat.guestId).toBe(guest.id);
  expect(seat.tableId).toBe(table.id);
});

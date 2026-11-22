import { GuestSide } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createGuestFromName } from "@/lib/people/assign";
import { loadRsvpExport } from "@/lib/people/export-rsvp";
import { addSeatToHousehold, groupGuests } from "@/lib/people/household";
import { prisma } from "../setup";

test("exports invite guests with an RSVP link", async () => {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Export Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const guest = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });

  const { rows, filename } = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: "http://localhost:3000",
    partnerAName: "Maya",
    partnerBName: "Noam",
    side: "invite",
  });

  expect(filename).toBe("invite-rsvp.csv");
  expect(rows).toHaveLength(1);
  expect(rows[0]?.name).toBe("Aunt Shira");
  expect(rows[0]?.side).toBe("Maya");
  expect(rows[0]?.seats).toBe("1");
  expect(rows[0]?.headcount).toBe("");
  expect(rows[0]?.rsvp_link).toBe(
    `http://localhost:3000/rsvp/${guest.rsvpToken}`,
  );
  expect(rows[0]?.rsvp_status).toBe("not_sent");
});

test("export can keep only not-sent guests and uses attending headcount", async () => {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Export Filter Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const waiting = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Waiting Guest",
    givenName: "Waiting",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });
  const coming = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Coming Guest",
    givenName: "Coming",
    familyName: null,
    side: GuestSide.PARTNER_A,
    allocatedSeats: 2,
  });
  await prisma.guest.update({
    where: { id: coming.id },
    data: { rsvpStatus: "ATTENDING" },
  });
  await prisma.rsvpResponse.create({
    data: {
      guestId: coming.id,
      attending: true,
      headcount: 2,
    },
  });

  const notSent = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: "http://localhost:3000",
    partnerAName: "Maya",
    partnerBName: "Noam",
    side: "invite",
    rsvp: "not_sent",
  });
  expect(notSent.filename).toBe("invite-not_sent-rsvp.csv");
  expect(notSent.rows.map((row) => row.name)).toEqual(["Waiting Guest"]);
  expect(notSent.rows[0]?.rsvp_link).toContain(waiting.rsvpToken);

  const yes = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: "http://localhost:3000",
    partnerAName: "Maya",
    partnerBName: "Noam",
    side: "invite",
    rsvp: "attending",
  });
  expect(yes.rows).toHaveLength(1);
  expect(yes.rows[0]?.name).toBe("Coming Guest");
  expect(yes.rows[0]?.seats).toBe("2");
  expect(yes.rows[0]?.headcount).toBe("2");
});

test("exports a household as one row with the main number", async () => {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Export Household Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "052-111-2233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "052-111-2234",
  });
  const kid = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Noa Levi",
    givenName: "Noa",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  const household = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id, kid.id],
  });
  await addSeatToHousehold(prisma, {
    weddingId: wedding.id,
    householdId: household.id,
  });
  const loner = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_B,
  });

  const { rows } = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: "http://localhost:3000",
    partnerAName: "Maya",
    partnerBName: "Noam",
    side: "invite",
  });

  const group = rows.find((row) => row.name === "Levi");
  const other = rows.find((row) => row.name === "Aunt Shira");
  expect(rows).toHaveLength(2);
  expect(group?.phone).toBe("+972521112233");
  expect(group?.seats).toBe("4");
  expect(group?.rsvp_link).toBe(
    `http://localhost:3000/rsvp/${dana.rsvpToken}`,
  );
  expect(other?.phone).toBe("");
  expect(other?.seats).toBe("1");
  expect(other?.rsvp_link).toContain(loner.rsvpToken);
});

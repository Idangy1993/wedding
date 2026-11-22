import { GuestSide, PipelineStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createGuestFromName } from "@/lib/people/assign";
import {
  addGuestToHousehold,
  addSeatToHousehold,
  groupGuests,
  householdDisplayName,
  joinGuestToGuest,
  setGuestSeats,
  setHouseholdPrimary,
  ungroupGuests,
} from "@/lib/people/household";
import { prisma } from "../setup";

async function seedWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Household Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
}

test("names a group from a shared family name", () => {
  expect(
    householdDisplayName([
      { familyName: "Levi", givenName: "Dana", displayName: "Dana Levi" },
      { familyName: "Levi", givenName: "Amit", displayName: "Amit Levi" },
      { familyName: "Levi", givenName: "Noa", displayName: "Noa Levi" },
    ]),
  ).toBe("Levi");
});

test("names a group from given names when surnames differ", () => {
  expect(
    householdDisplayName([
      { familyName: "Levi", givenName: "Dana", displayName: "Dana Levi" },
      { familyName: "Cohen", givenName: "Amit", displayName: "Amit Cohen" },
    ]),
  ).toBe("Dana and Amit");
});

test("groups three guests, sums seats, and picks the first phone as main", async () => {
  const wedding = await seedWedding();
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

  expect(household.name).toBe("Levi");
  expect(household.allocatedSeats).toBe(3);
  expect(household.primaryGuestId).toBe(dana.id);

  const members = await prisma.guest.findMany({
    where: { householdId: household.id },
  });
  expect(members).toHaveLength(3);
  expect(members.every((guest) => guest.pipelineStatus === PipelineStatus.INVITE)).toBe(
    true,
  );
});

test("merges into an existing household and keeps extra seats", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  const household = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });
  await addSeatToHousehold(prisma, {
    weddingId: wedding.id,
    householdId: household.id,
  });
  const cousin = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Tamar Levi",
    givenName: "Tamar",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });

  const merged = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id, cousin.id],
  });

  expect(merged.id).toBe(household.id);
  expect(merged.allocatedSeats).toBe(4);
  expect(merged.primaryGuestId).toBe(dana.id);
  expect(await prisma.household.count({ where: { weddingId: wedding.id } })).toBe(
    1,
  );
});

test("ungroup clears membership and deletes an empty household", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  const household = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });

  await ungroupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });

  expect(
    await prisma.guest.count({ where: { householdId: household.id } }),
  ).toBe(0);
  expect(
    await prisma.household.findUnique({ where: { id: household.id } }),
  ).toBeNull();
});

test("adds a named guest without a phone and an unnamed extra seat", async () => {
  const wedding = await seedWedding();
  const parent = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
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
    guestIds: [parent.id, kid.id],
  });

  const added = await addGuestToHousehold(prisma, {
    weddingId: wedding.id,
    householdId: household.id,
    displayName: "Ido",
  });
  expect(added.phoneE164).toBeNull();
  expect(added.householdId).toBe(household.id);
  expect(added.familyName).toBe("Levi");
  expect(added.pipelineStatus).toBe(PipelineStatus.INVITE);

  const withSeat = await addSeatToHousehold(prisma, {
    weddingId: wedding.id,
    householdId: household.id,
  });
  expect(withSeat.allocatedSeats).toBe(4);
  expect(
    await prisma.guest.count({ where: { householdId: household.id } }),
  ).toBe(3);
});

test("joining a person to someone already grouped uses that group", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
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
    guestIds: [dana.id, amit.id],
  });

  const joined = await joinGuestToGuest(prisma, {
    weddingId: wedding.id,
    guestId: kid.id,
    otherGuestId: dana.id,
  });

  expect(joined.id).toBe(household.id);
  const members = await prisma.guest.findMany({
    where: { householdId: household.id },
    select: { id: true },
  });
  expect(members.map((member) => member.id).sort()).toEqual(
    [amit.id, dana.id, kid.id].sort(),
  );
});

test("grouping two existing groups merges into the chosen person's group", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  const noa = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Noa Cohen",
    givenName: "Noa",
    familyName: "Cohen",
    side: GuestSide.PARTNER_B,
    phone: "0521112299",
  });
  const ido = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Ido Cohen",
    givenName: "Ido",
    familyName: "Cohen",
    side: GuestSide.PARTNER_B,
  });
  const levi = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });
  const cohen = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [noa.id, ido.id],
  });

  const merged = await joinGuestToGuest(prisma, {
    weddingId: wedding.id,
    guestId: dana.id,
    otherGuestId: noa.id,
  });

  expect(merged.id).toBe(cohen.id);
  expect(merged.id).not.toBe(levi.id);
  expect(
    await prisma.guest.count({ where: { householdId: cohen.id } }),
  ).toBe(4);
  expect(
    await prisma.household.findUnique({ where: { id: levi.id } }),
  ).toBeNull();
});

test("set primary rejects a member with no phone", async () => {
  const wedding = await seedWedding();
  const parent = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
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
    guestIds: [parent.id, kid.id],
  });

  await expect(
    setHouseholdPrimary(prisma, {
      weddingId: wedding.id,
      householdId: household.id,
      guestId: kid.id,
    }),
  ).rejects.toThrow("Pick someone with a phone as the main number.");

  await setHouseholdPrimary(prisma, {
    weddingId: wedding.id,
    householdId: household.id,
    guestId: parent.id,
  });
  const updated = await prisma.household.findUniqueOrThrow({
    where: { id: household.id },
  });
  expect(updated.primaryGuestId).toBe(parent.id);
});

test("sets seats on an ungrouped guest", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });

  await setGuestSeats(prisma, {
    weddingId: wedding.id,
    guestId: dana.id,
    allocatedSeats: 3,
  });

  const updated = await prisma.guest.findUniqueOrThrow({
    where: { id: dana.id },
  });
  expect(updated.allocatedSeats).toBe(3);
});

test("sets extra seats on a group without changing named people", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  const household = await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });

  const updated = await setGuestSeats(prisma, {
    weddingId: wedding.id,
    guestId: dana.id,
    allocatedSeats: 4,
  });

  expect(updated).toMatchObject({ id: household.id, allocatedSeats: 4 });
  expect(
    await prisma.guest.findUniqueOrThrow({
      where: { id: dana.id },
      select: { allocatedSeats: true },
    }),
  ).toEqual({ allocatedSeats: 1 });
  expect(
    await prisma.guest.findUniqueOrThrow({
      where: { id: amit.id },
      select: { allocatedSeats: true },
    }),
  ).toEqual({ allocatedSeats: 1 });
});

test("rejects group seats below the named people", async () => {
  const wedding = await seedWedding();
  const dana = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
    phone: "0521112233",
  });
  const amit = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Amit Levi",
    givenName: "Amit",
    familyName: "Levi",
    side: GuestSide.PARTNER_A,
  });
  await groupGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [dana.id, amit.id],
  });

  await expect(
    setGuestSeats(prisma, {
      weddingId: wedding.id,
      guestId: dana.id,
      allocatedSeats: 1,
    }),
  ).rejects.toThrow("A group cannot have fewer seats than the people in it.");
});

import { GuestSide, type PrismaClient } from "@prisma/client";
import { createGuestFromName } from "@/lib/people/assign";
import { isAssignableSide, type AssignableSide } from "@/lib/people/sides";

const guestPhoneSelect = {
  id: true,
  displayName: true,
  givenName: true,
  familyName: true,
  phoneE164: true,
  allocatedSeats: true,
  householdId: true,
  side: true,
  contact: { select: { phonesE164: true } },
} as const;

type GuestPhoneRow = {
  id: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  phoneE164: string | null;
  allocatedSeats: number;
  householdId: string | null;
  side: GuestSide;
  contact: { phonesE164: string[] } | null;
};

export function guestPhone(guest: {
  phoneE164: string | null;
  contact: { phonesE164: string[] } | null;
}): string | null {
  return guest.contact?.phonesE164[0] ?? guest.phoneE164 ?? null;
}

export function householdDisplayName(
  guests: Array<{
    familyName: string | null;
    givenName: string | null;
    displayName: string;
  }>,
): string {
  const families = guests
    .map((guest) => guest.familyName?.trim() ?? "")
    .filter(Boolean);
  const shared = families[0];
  if (
    shared &&
    families.length === guests.length &&
    families.every((name) => name === shared)
  ) {
    return shared;
  }
  const names = guests.map(
    (guest) => guest.givenName?.trim() || guest.displayName.trim(),
  );
  if (names.length <= 1) {
    return names[0] || "Group";
  }
  if (names.length === 2) {
    return `${names[0]} and ${names[1]}`;
  }
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function extraSeats(allocatedSeats: number, memberSum: number): number {
  return Math.max(0, allocatedSeats - memberSum);
}

function pickPrimaryId(
  guests: GuestPhoneRow[],
  preferredId: string | null,
  orderedIds: string[],
): string | null {
  if (preferredId) {
    const preferred = guests.find((guest) => guest.id === preferredId);
    if (preferred && guestPhone(preferred)) {
      return preferred.id;
    }
  }
  for (const id of orderedIds) {
    const guest = guests.find((row) => row.id === id);
    if (guest && guestPhone(guest)) {
      return guest.id;
    }
  }
  const fallback = guests.find((guest) => guestPhone(guest));
  return fallback?.id ?? null;
}

async function loadGuests(
  db: PrismaClient,
  weddingId: string,
  guestIds: string[],
): Promise<GuestPhoneRow[]> {
  if (guestIds.length === 0) {
    return [];
  }
  const guests = await db.guest.findMany({
    where: { weddingId, id: { in: guestIds } },
    select: guestPhoneSelect,
  });
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  return guestIds
    .map((id) => byId.get(id))
    .filter((guest): guest is GuestPhoneRow => Boolean(guest));
}

async function householdMemberSum(
  db: PrismaClient,
  householdId: string,
): Promise<number> {
  const members = await db.guest.findMany({
    where: { householdId },
    select: { allocatedSeats: true },
  });
  return members.reduce((sum, member) => sum + member.allocatedSeats, 0);
}

async function syncHousehold(
  db: PrismaClient,
  householdId: string,
  extra: number,
  orderedIds: string[],
  preferredPrimaryId: string | null,
) {
  const members = await db.guest.findMany({
    where: { householdId },
    select: guestPhoneSelect,
  });
  if (members.length === 0) {
    await db.household.delete({ where: { id: householdId } });
    return;
  }
  const memberSum = members.reduce(
    (sum, member) => sum + member.allocatedSeats,
    0,
  );
  await db.household.update({
    where: { id: householdId },
    data: {
      name: householdDisplayName(members),
      allocatedSeats: memberSum + extra,
      primaryGuestId: pickPrimaryId(members, preferredPrimaryId, orderedIds),
    },
  });
}

export async function joinGuestToGuest(
  db: PrismaClient,
  input: { weddingId: string; guestId: string; otherGuestId: string },
) {
  if (input.guestId === input.otherGuestId) {
    throw new Error("Pick someone else to group with.");
  }
  const pair = await loadGuests(db, input.weddingId, [
    input.guestId,
    input.otherGuestId,
  ]);
  if (pair.length !== 2) {
    throw new Error("Those people are not on this wedding.");
  }
  const current = pair.find((guest) => guest.id === input.guestId);
  const other = pair.find((guest) => guest.id === input.otherGuestId);
  if (!current || !other) {
    throw new Error("Those people are not on this wedding.");
  }
  const householdIds = [
    ...new Set(
      [current.householdId, other.householdId].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  const members =
    householdIds.length > 0
      ? await db.guest.findMany({
          where: { weddingId: input.weddingId, householdId: { in: householdIds } },
          select: { id: true },
        })
      : [];
  const guestIds = [
    ...new Set([
      input.guestId,
      input.otherGuestId,
      ...members.map((member) => member.id),
    ]),
  ];
  return groupGuests(db, {
    weddingId: input.weddingId,
    guestIds,
    preferredHouseholdId: other.householdId ?? current.householdId,
  });
}

export async function groupGuests(
  db: PrismaClient,
  input: {
    weddingId: string;
    guestIds: string[];
    preferredHouseholdId?: string | null;
  },
) {
  const uniqueIds = [...new Set(input.guestIds)];
  if (uniqueIds.length < 2) {
    throw new Error("Select at least two people to group.");
  }
  const guests = await loadGuests(db, input.weddingId, uniqueIds);
  if (guests.length !== uniqueIds.length) {
    throw new Error("Those people are not on this wedding.");
  }

  const householdIds = [
    ...new Set(
      guests
        .map((guest) => guest.householdId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const households =
    householdIds.length > 0
      ? await db.household.findMany({
          where: { id: { in: householdIds }, weddingId: input.weddingId },
          include: { guests: { select: { id: true, allocatedSeats: true } } },
        })
      : [];

  const byHousehold = new Map(
    households.map((household) => [household.id, household]),
  );
  let extra = 0;
  const leftovers: Array<{ id: string; extra: number; remainingIds: string[] }> =
    [];
  for (const household of households) {
    const memberSum = household.guests.reduce(
      (sum, guest) => sum + guest.allocatedSeats,
      0,
    );
    const extraHere = extraSeats(household.allocatedSeats, memberSum);
    const remaining = household.guests.filter(
      (guest) => !uniqueIds.includes(guest.id),
    );
    if (remaining.length === 0) {
      extra += extraHere;
    } else {
      leftovers.push({
        id: household.id,
        extra: extraHere,
        remainingIds: remaining.map((guest) => guest.id),
      });
    }
  }

  const fullHouseholds = households.filter((household) =>
    household.guests.every((guest) => uniqueIds.includes(guest.id)),
  );
  const preferred = input.preferredHouseholdId
    ? (households.find((household) => household.id === input.preferredHouseholdId) ??
      null)
    : null;
  const target =
    preferred ??
    fullHouseholds.slice().sort((a, b) => b.guests.length - a.guests.length)[0] ??
    households
      .slice()
      .sort((a, b) => b.guests.length - a.guests.length)[0] ??
    null;

  const household =
    target ??
    (await db.household.create({
      data: {
        weddingId: input.weddingId,
        name: householdDisplayName(guests),
        allocatedSeats: 1,
      },
    }));

  await db.guest.updateMany({
    where: { id: { in: uniqueIds }, weddingId: input.weddingId },
    data: { householdId: household.id },
  });

  let targetExtra = extra;
  if (target) {
    const current = byHousehold.get(target.id);
    if (current) {
      const remaining = current.guests.filter(
        (guest) => !uniqueIds.includes(guest.id),
      );
      if (remaining.length > 0) {
        const memberSum = current.guests.reduce(
          (sum, guest) => sum + guest.allocatedSeats,
          0,
        );
        targetExtra += extraSeats(current.allocatedSeats, memberSum);
      }
    }
  }

  const preferredPrimary =
    target && byHousehold.has(target.id)
      ? (target.primaryGuestId ?? null)
      : null;
  await syncHousehold(db, household.id, targetExtra, uniqueIds, preferredPrimary);

  for (const leftover of leftovers) {
    if (leftover.id === household.id) {
      continue;
    }
    await syncHousehold(
      db,
      leftover.id,
      leftover.extra,
      leftover.remainingIds,
      byHousehold.get(leftover.id)?.primaryGuestId ?? null,
    );
  }

  const emptied = householdIds.filter((id) => id !== household.id);
  if (emptied.length > 0) {
    await db.household.deleteMany({
      where: { id: { in: emptied }, guests: { none: {} } },
    });
  }

  return db.household.findUniqueOrThrow({
    where: { id: household.id },
  });
}

export async function ungroupGuests(
  db: PrismaClient,
  input: { weddingId: string; guestIds: string[] },
) {
  const uniqueIds = [...new Set(input.guestIds)];
  if (uniqueIds.length === 0) {
    throw new Error("Select people to ungroup.");
  }
  const guests = await loadGuests(db, input.weddingId, uniqueIds);
  const householdIds = [
    ...new Set(
      guests
        .map((guest) => guest.householdId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  if (householdIds.length === 0) {
    throw new Error("Those people are not in a group.");
  }

  const households = await db.household.findMany({
    where: { id: { in: householdIds }, weddingId: input.weddingId },
    include: { guests: { select: { id: true, allocatedSeats: true } } },
  });

  await db.guest.updateMany({
    where: { id: { in: uniqueIds }, weddingId: input.weddingId },
    data: { householdId: null },
  });

  for (const household of households) {
    const memberSum = household.guests.reduce(
      (sum, guest) => sum + guest.allocatedSeats,
      0,
    );
    const extra = extraSeats(household.allocatedSeats, memberSum);
    const remainingIds = household.guests
      .map((guest) => guest.id)
      .filter((id) => !uniqueIds.includes(id));
    await syncHousehold(
      db,
      household.id,
      extra,
      remainingIds,
      household.primaryGuestId,
    );
  }
}

export async function addGuestToHousehold(
  db: PrismaClient,
  input: {
    weddingId: string;
    householdId: string;
    displayName: string;
    phone?: string;
  },
) {
  const household = await db.household.findFirst({
    where: { id: input.householdId, weddingId: input.weddingId },
    include: {
      guests: { select: guestPhoneSelect },
    },
  });
  if (!household) {
    throw new Error("That group is gone.");
  }
  const members = household.guests;
  const memberSum = members.reduce(
    (sum, member) => sum + member.allocatedSeats,
    0,
  );
  const extra = extraSeats(household.allocatedSeats, memberSum);
  const firstSide = members[0]?.side;
  const side: AssignableSide = isAssignableSide(firstSide)
    ? firstSide
    : GuestSide.SHARED;
  const sharedFamily =
    members.length > 0 &&
    members.every(
      (member) =>
        (member.familyName?.trim() ?? "") ===
        (members[0]?.familyName?.trim() ?? ""),
    )
      ? members[0]?.familyName?.trim() || null
      : null;
  const tokens = input.displayName.trim().split(/\s+/).filter(Boolean);
  const givenName = tokens[0] ?? null;
  const familyName =
    tokens.length > 1 ? tokens.slice(1).join(" ") : sharedFamily;

  const created = await createGuestFromName(db, {
    weddingId: input.weddingId,
    displayName: input.displayName,
    givenName,
    familyName,
    side,
    householdId: household.id,
    phone: input.phone,
  });
  const ordered = [...members.map((member) => member.id), created.id];
  await syncHousehold(
    db,
    household.id,
    extra,
    ordered,
    household.primaryGuestId,
  );
  return created;
}

export async function setHouseholdAllocatedSeats(
  db: PrismaClient,
  input: {
    weddingId: string;
    householdId: string;
    allocatedSeats: number;
  },
) {
  if (!Number.isInteger(input.allocatedSeats) || input.allocatedSeats < 1) {
    throw new Error("Seats must be at least 1.");
  }
  const household = await db.household.findFirst({
    where: { id: input.householdId, weddingId: input.weddingId },
    select: { id: true, primaryGuestId: true },
  });
  if (!household) {
    throw new Error("That group is gone.");
  }
  const members = await db.guest.findMany({
    where: { householdId: household.id },
    select: { id: true, allocatedSeats: true },
  });
  const memberSum = members.reduce(
    (sum, member) => sum + member.allocatedSeats,
    0,
  );
  if (input.allocatedSeats < memberSum) {
    throw new Error(
      "A group cannot have fewer seats than the people in it.",
    );
  }
  await syncHousehold(
    db,
    household.id,
    input.allocatedSeats - memberSum,
    members.map((member) => member.id),
    household.primaryGuestId,
  );
  return db.household.findUniqueOrThrow({ where: { id: household.id } });
}

export async function setGuestSeats(
  db: PrismaClient,
  input: { weddingId: string; guestId: string; allocatedSeats: number },
) {
  if (!Number.isInteger(input.allocatedSeats) || input.allocatedSeats < 1) {
    throw new Error("Seats must be at least 1.");
  }
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true, householdId: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  if (guest.householdId) {
    return setHouseholdAllocatedSeats(db, {
      weddingId: input.weddingId,
      householdId: guest.householdId,
      allocatedSeats: input.allocatedSeats,
    });
  }
  return db.guest.update({
    where: { id: guest.id },
    data: { allocatedSeats: input.allocatedSeats },
  });
}

export async function addSeatToHousehold(
  db: PrismaClient,
  input: { weddingId: string; householdId: string },
) {
  const household = await db.household.findFirst({
    where: { id: input.householdId, weddingId: input.weddingId },
    select: { id: true, allocatedSeats: true },
  });
  if (!household) {
    throw new Error("That group is gone.");
  }
  const memberSum = await householdMemberSum(db, household.id);
  const extra = extraSeats(household.allocatedSeats, memberSum) + 1;
  const members = await db.guest.findMany({
    where: { householdId: household.id },
    select: { id: true },
  });
  const current = await db.household.findUniqueOrThrow({
    where: { id: household.id },
    select: { primaryGuestId: true },
  });
  await syncHousehold(
    db,
    household.id,
    extra,
    members.map((member) => member.id),
    current.primaryGuestId,
  );
  return db.household.findUniqueOrThrow({ where: { id: household.id } });
}

export async function setHouseholdPrimary(
  db: PrismaClient,
  input: { weddingId: string; householdId: string; guestId: string },
) {
  const guest = await db.guest.findFirst({
    where: {
      id: input.guestId,
      weddingId: input.weddingId,
      householdId: input.householdId,
    },
    select: guestPhoneSelect,
  });
  if (!guest) {
    throw new Error("That person is not in this group.");
  }
  if (!guestPhone(guest)) {
    throw new Error("Pick someone with a phone as the main number.");
  }
  return db.household.update({
    where: { id: input.householdId },
    data: { primaryGuestId: guest.id },
  });
}

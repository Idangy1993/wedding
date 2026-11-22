import { GuestSide, RsvpStatus, type PrismaClient } from "@prisma/client";

export const RSVP_FILTERS = [
  "all",
  "not_sent",
  "pending",
  "attending",
  "declined",
  "maybe",
] as const;

export type RsvpFilter = (typeof RSVP_FILTERS)[number];

export const RSVP_FILTER_TABS: { id: RsvpFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "not_sent", label: "Not sent" },
  { id: "pending", label: "Awaiting" },
  { id: "attending", label: "Yes" },
  { id: "declined", label: "No" },
  { id: "maybe", label: "Maybe" },
];

export type RsvpCounts = Record<RsvpFilter, number>;

export type RsvpMealRow = {
  name: string;
  quantity: number;
  guestLabel: string | null;
};

export type PersonRsvp = {
  rsvpStatus: RsvpStatus | null;
  rsvpHeadcount: number | null;
  rsvpMeals: RsvpMealRow[];
  rsvpMessage: string | null;
};

export const EMPTY_PERSON_RSVP: PersonRsvp = {
  rsvpStatus: null,
  rsvpHeadcount: null,
  rsvpMeals: [],
  rsvpMessage: null,
};

export function parseRsvpFilter(value: string | undefined): RsvpFilter {
  if (value && RSVP_FILTERS.includes(value as RsvpFilter)) {
    return value as RsvpFilter;
  }
  return "all";
}

export function rsvpFilterToQuery(filter: RsvpFilter): string | null {
  if (filter === "all") {
    return null;
  }
  return filter;
}

export function rsvpStatusToFilter(
  status: RsvpStatus,
): Exclude<RsvpFilter, "all"> {
  switch (status) {
    case RsvpStatus.NOT_SENT:
      return "not_sent";
    case RsvpStatus.PENDING:
      return "pending";
    case RsvpStatus.ATTENDING:
      return "attending";
    case RsvpStatus.DECLINED:
      return "declined";
    case RsvpStatus.MAYBE:
      return "maybe";
  }
}

export function rsvpStatusMatches(
  status: RsvpStatus | null,
  filter: RsvpFilter,
): boolean {
  if (filter === "all") {
    return true;
  }
  if (status === null) {
    return false;
  }
  return rsvpStatusToFilter(status) === filter;
}

export function coupleRsvpLabel(status: RsvpStatus | null): string | null {
  if (!status) {
    return null;
  }
  switch (status) {
    case RsvpStatus.NOT_SENT:
      return "Not sent";
    case RsvpStatus.PENDING:
      return "Awaiting";
    case RsvpStatus.ATTENDING:
      return "Yes";
    case RsvpStatus.DECLINED:
      return "No";
    case RsvpStatus.MAYBE:
      return "Maybe";
  }
}

export function countRsvpStatuses(
  rows: Array<{ rsvpStatus: RsvpStatus | null }>,
): RsvpCounts {
  const counts: RsvpCounts = {
    all: rows.length,
    not_sent: 0,
    pending: 0,
    attending: 0,
    declined: 0,
    maybe: 0,
  };
  for (const row of rows) {
    if (row.rsvpStatus === null) {
      continue;
    }
    counts[rsvpStatusToFilter(row.rsvpStatus)] += 1;
  }
  return counts;
}

export function personRsvpFromGuest(input: {
  rsvpStatus: RsvpStatus;
  rsvpResponses: Array<{
    headcount: number;
    message: string | null;
    meals: Array<{
      quantity: number;
      guestLabel: string | null;
      mealOption: { name: string };
    }>;
  }>;
}): PersonRsvp {
  const latest = input.rsvpResponses[0];
  if (!latest) {
    return {
      rsvpStatus: input.rsvpStatus,
      rsvpHeadcount: null,
      rsvpMeals: [],
      rsvpMessage: null,
    };
  }
  return {
    rsvpStatus: input.rsvpStatus,
    rsvpHeadcount: latest.headcount,
    rsvpMeals: latest.meals.map((meal) => ({
      name: meal.mealOption.name,
      quantity: meal.quantity,
      guestLabel: meal.guestLabel,
    })),
    rsvpMessage: latest.message,
  };
}

export function inviteSeatTotals(
  rows: Array<{
    rsvpStatus: RsvpStatus | null;
    rsvpHeadcount: number | null;
    allocatedSeats: number | null;
    side: GuestSide | null;
    householdId?: string | null;
    householdSeats?: number | null;
  }>,
): { attending: number; invited: number } {
  let attending = 0;
  let invited = 0;
  const countedHouseholds = new Set<string>();
  for (const row of rows) {
    if (row.side === GuestSide.VENDOR) {
      continue;
    }
    if (row.rsvpStatus === RsvpStatus.ATTENDING) {
      attending += row.rsvpHeadcount ?? row.allocatedSeats ?? 0;
    }
    const householdId = row.householdId;
    if (householdId) {
      if (countedHouseholds.has(householdId)) {
        continue;
      }
      countedHouseholds.add(householdId);
      invited += row.householdSeats ?? row.allocatedSeats ?? 0;
      continue;
    }
    invited += row.allocatedSeats ?? 0;
  }
  return { attending, invited };
}

export function sumAllocatedSeats(
  rows: Array<{
    allocatedSeats: number | null;
    side?: GuestSide | null;
    householdId?: string | null;
    householdSeats?: number | null;
  }>,
): number {
  let total = 0;
  const countedHouseholds = new Set<string>();
  for (const row of rows) {
    if (row.side === GuestSide.VENDOR) {
      continue;
    }
    const householdId = row.householdId;
    if (householdId) {
      if (countedHouseholds.has(householdId)) {
        continue;
      }
      countedHouseholds.add(householdId);
      total += row.householdSeats ?? row.allocatedSeats ?? 0;
      continue;
    }
    total += row.allocatedSeats ?? 0;
  }
  return total;
}

export function rsvpInviteSummary(input: {
  attending: number;
  invited: number;
  hall: number | null;
}): string {
  const base = `${input.attending} attending · ${input.invited} seats`;
  if (input.hall == null) {
    return base;
  }
  return `${base} · ${input.hall} hall`;
}

export const DEFAULT_WHATSAPP_RSVP =
  "Hi {{name}} — we would love you with us. RSVP: {{rsvp_link}}";

export function fillRsvpMessage(
  body: string,
  vars: { name: string; rsvp_link: string },
): string {
  return body
    .replaceAll("{{name}}", vars.name)
    .replaceAll("{{rsvp_link}}", vars.rsvp_link);
}

export function exportAttendingHeadcount(input: {
  rsvpStatus: RsvpStatus | null;
  rsvpHeadcount: number | null;
  allocatedSeats: number | null;
}): string {
  if (input.rsvpStatus !== RsvpStatus.ATTENDING) {
    return "";
  }
  const value = input.rsvpHeadcount ?? input.allocatedSeats;
  return value != null ? String(value) : "";
}

export async function markRsvpSent(
  db: PrismaClient,
  input: { weddingId: string; guestId: string },
): Promise<{ guestId: string; rsvpStatus: RsvpStatus; changed: boolean }> {
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true, rsvpStatus: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  if (guest.rsvpStatus !== RsvpStatus.NOT_SENT) {
    return {
      guestId: guest.id,
      rsvpStatus: guest.rsvpStatus,
      changed: false,
    };
  }
  await db.guest.update({
    where: { id: guest.id },
    data: { rsvpStatus: RsvpStatus.PENDING },
  });
  return {
    guestId: guest.id,
    rsvpStatus: RsvpStatus.PENDING,
    changed: true,
  };
}

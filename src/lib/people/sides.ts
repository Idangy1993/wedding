import { GuestSide } from "@prisma/client";

export const PEOPLE_FILTERS = [
  "unassigned",
  "invite",
  "maybe",
  "trash",
] as const;

export type PeopleFilter = (typeof PEOPLE_FILTERS)[number];

export const SIDE_FILTERS = [
  ...PEOPLE_FILTERS,
  "partner_a",
  "partner_b",
  "together",
] as const;

export type SideFilter = (typeof SIDE_FILTERS)[number];

export const ASSIGNABLE_SIDES = [
  GuestSide.PARTNER_A,
  GuestSide.PARTNER_B,
  GuestSide.SHARED,
] as const;

export type AssignableSide = (typeof ASSIGNABLE_SIDES)[number];

export function isAssignableSide(value: string): value is AssignableSide {
  return (ASSIGNABLE_SIDES as readonly string[]).includes(value);
}

export function parseSideFilter(
  side: string | undefined,
  status: string | undefined,
): SideFilter {
  if (side && SIDE_FILTERS.includes(side as SideFilter)) {
    return side as SideFilter;
  }
  if (status === "inbox") {
    return "unassigned";
  }
  return "unassigned";
}

export function sideToQuery(filter: SideFilter): string | null {
  if (filter === "unassigned") {
    return null;
  }
  return filter;
}

export function filterToGuestSide(filter: SideFilter): GuestSide | null {
  switch (filter) {
    case "partner_a":
      return GuestSide.PARTNER_A;
    case "partner_b":
      return GuestSide.PARTNER_B;
    default:
      return null;
  }
}

export function sideLabel(
  side: GuestSide,
  partnerAName: string,
  partnerBName: string,
): string {
  switch (side) {
    case GuestSide.PARTNER_A:
      return partnerAName;
    case GuestSide.PARTNER_B:
      return partnerBName;
    case GuestSide.SHARED:
      return "Both";
    case GuestSide.VENDOR:
      return "Vendor";
  }
}

export function peopleFilterLabel(filter: PeopleFilter): string {
  switch (filter) {
    case "unassigned":
      return "Review";
    case "invite":
      return "Invite";
    case "maybe":
      return "Maybe";
    case "trash":
      return "Trash";
  }
}

import type { GuestSide, PipelineStatus, RsvpStatus } from "@prisma/client";
import type { RsvpMealRow } from "@/lib/people/rsvp";

export type PersonRow = {
  kind: "contact" | "guest";
  id: string;
  contactId: string | null;
  guestId: string | null;
  displayName: string;
  phonesE164: string[];
  phonesOriginal: string[];
  emails: string[];
  organization: string | null;
  note: string | null;
  heuristicTags: string[];
  pipelineStatus: PipelineStatus;
  side: GuestSide | null;
  importId: string | null;
  allocatedSeats: number | null;
  plusOnesAllowed: number | null;
  householdId: string | null;
  householdName: string | null;
  householdSeats: number | null;
  householdPrimaryGuestId: string | null;
  rsvpToken: string | null;
  rsvpStatus: RsvpStatus | null;
  rsvpHeadcount: number | null;
  rsvpMeals: RsvpMealRow[];
  rsvpMessage: string | null;
};

export type CountWithSeats = {
  people: number;
  seats: number;
};

export type PeopleCounts = {
  unassigned: number;
  invite: number;
  maybe: number;
  trash: number;
  partnerA: number;
  partnerB: number;
  together: number;
  headcount: number;
  attendingHeadcount: number;
  invitedSeats: number;
  maybeSeats: number;
  trashSeats: number;
  venueCapacity: number | null;
};

export type OwnerCounts = {
  all: CountWithSeats;
  partnerA: CountWithSeats;
  partnerB: CountWithSeats;
  shared: CountWithSeats;
};

export type NamedPeopleList = {
  id: string;
  nickname: string;
  count: CountWithSeats;
};

import type { GuestSide, PipelineStatus } from "@prisma/client";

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
};

export type OwnerCounts = {
  all: number;
  partnerA: number;
  partnerB: number;
  shared: number;
};

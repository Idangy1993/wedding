export type ParsedName = {
  raw: string;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  allocatedSeats: number;
  phoneOriginal: string | null;
  phoneE164: string | null;
};

export type SkippedNameLine = {
  raw: string;
  reason: "heading" | "note";
};

export type ParsedNameList = {
  names: ParsedName[];
  skipped: SkippedNameLine[];
};

export type NameListConfidence = "exact" | "unique_given" | "ambiguous" | "none";

export type NameListCandidate = {
  key: string;
  contactId: string | null;
  guestId: string | null;
  displayName: string;
  phone: string;
  alreadyInvited: boolean;
};

export type NameListPerson = {
  contactId: string | null;
  guestId: string | null;
  displayName: string;
  givenName: string | null;
  familyName: string | null;
  phonesE164: string[];
  phonesOriginal: string[];
  alreadyInvited: boolean;
};

export type NameListMatchRow = {
  index: number;
  name: ParsedName;
  confidence: NameListConfidence;
  suggested: NameListCandidate | null;
  alternatives: NameListCandidate[];
};

export type NameListDecision =
  | { kind: "match"; contactId: string }
  | { kind: "match_guest"; guestId: string }
  | {
      kind: "add";
      displayName: string;
      givenName: string | null;
      familyName: string | null;
      allocatedSeats: number;
      phoneOriginal?: string | null;
    }
  | { kind: "skip" }
  | { kind: "already_invited"; contactId?: string };

export type ParsedContact = {
  fullName: string;
  givenName: string | null;
  familyName: string | null;
  organization: string | null;
  note: string | null;
  emails: string[];
  phonesOriginal: string[];
  phonesE164: string[];
  heuristicTags: string[];
  fingerprint: string;
  raw: Record<string, unknown>;
};

export type ParseIssue = {
  index: number;
  message: string;
};

export type ParseResult = {
  contacts: ParsedContact[];
  errors: ParseIssue[];
};

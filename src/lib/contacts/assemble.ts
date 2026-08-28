import { contactFingerprint } from "@/lib/contacts/fingerprint";
import { heuristicTags } from "@/lib/contacts/heuristics";
import { looksLikePhoneName, normalizePhones } from "@/lib/contacts/phone";
import type { ParsedContact } from "@/lib/contacts/types";

function usableName(value: string | null | undefined): string | null {
  const trimmed = value?.trim() || "";
  if (!trimmed || looksLikePhoneName(trimmed)) {
    return null;
  }
  return trimmed;
}

export function personDisplayName(input: {
  fullName?: string | null;
  givenName?: string | null;
  familyName?: string | null;
  organization?: string | null;
  emails?: string[];
}): string {
  const givenName = usableName(input.givenName);
  const familyName = usableName(input.familyName);
  const composed = [givenName, familyName].filter(Boolean).join(" ");
  return (
    usableName(input.fullName) ||
    usableName(composed) ||
    input.emails?.[0]?.trim() ||
    usableName(input.organization) ||
    "No name"
  );
}

export function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function assembleContact(input: {
  fullName?: string | null;
  givenName?: string | null;
  familyName?: string | null;
  organization?: string | null;
  note?: string | null;
  emails?: string[];
  phones?: string[];
  extra?: string | null;
  raw: Record<string, unknown>;
}): ParsedContact | null {
  const givenName = usableName(input.givenName);
  const familyName = usableName(input.familyName);
  const composed = [givenName, familyName].filter(Boolean).join(" ");
  const emails = uniqueStrings(input.emails ?? []).map((email) =>
    email.toLowerCase(),
  );
  const { original, e164 } = normalizePhones(input.phones ?? []);
  const fullName = personDisplayName({
    fullName: input.fullName,
    givenName,
    familyName,
    organization: input.organization,
    emails,
  });
  const hasSignal =
    Boolean(usableName(input.fullName)) ||
    Boolean(composed) ||
    emails.length > 0 ||
    original.length > 0 ||
    Boolean(usableName(input.organization));
  if (!hasSignal) {
    return null;
  }

  const organization = input.organization?.trim() || null;
  const note = input.note?.trim() || null;
  const tags = heuristicTags({
    fullName,
    organization,
    note,
    extra: input.extra,
  });

  return {
    fullName,
    givenName,
    familyName,
    organization,
    note,
    emails,
    phonesOriginal: original,
    phonesE164: e164,
    heuristicTags: tags,
    fingerprint: contactFingerprint({
      fullName:
        input.fullName?.trim() || composed || emails[0] || original[0] || fullName,
      givenName,
      familyName,
      phonesE164: e164,
      emails,
    }),
    raw: input.raw,
  };
}

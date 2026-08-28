import { assembleContact } from "@/lib/contacts/assemble";
import {
  cell,
  cellsMatching,
  headerIndex,
  parseCsv,
} from "@/lib/contacts/csv";
import type { ParseIssue, ParsedContact } from "@/lib/contacts/types";

function isGoogleHeaders(headers: Map<string, number>): boolean {
  return (
    headers.has("given name") ||
    headers.has("e-mail 1 - value") ||
    headers.has("phone 1 - value")
  );
}

function isOutlookHeaders(headers: Map<string, number>): boolean {
  return (
    headers.has("first name") ||
    headers.has("e-mail address") ||
    headers.has("mobile phone")
  );
}

export function detectCsvKind(
  headers: Map<string, number>,
): "GOOGLE_CSV" | "OUTLOOK_CSV" {
  if (isGoogleHeaders(headers)) {
    return "GOOGLE_CSV";
  }
  if (isOutlookHeaders(headers)) {
    return "OUTLOOK_CSV";
  }
  return "GOOGLE_CSV";
}

function fromGoogleRow(
  row: string[],
  headers: Map<string, number>,
  index: number,
): { contact: ParsedContact | null; error?: ParseIssue } {
  const givenName = cell(row, headers, "given name");
  const familyName = cell(row, headers, "family name");
  const fullName = cell(row, headers, "name");
  const organization =
    cell(row, headers, "organization 1 - name") ||
    cell(row, headers, "organization");
  const note = cell(row, headers, "notes");
  const emails = cellsMatching(row, headers, /^e-mail \d+ - value$/);
  const phones = cellsMatching(row, headers, /^phone \d+ - value$/);
  const groups = cell(row, headers, "group membership");

  const contact = assembleContact({
    fullName,
    givenName,
    familyName,
    organization,
    note,
    emails,
    phones,
    extra: groups,
    raw: { format: "google_csv", row, index },
  });

  if (!contact) {
    return {
      contact: null,
      error: { index, message: "Empty Google CSV row" },
    };
  }
  return { contact };
}

function fromOutlookRow(
  row: string[],
  headers: Map<string, number>,
  index: number,
): { contact: ParsedContact | null; error?: ParseIssue } {
  const givenName = cell(row, headers, "first name");
  const familyName = cell(row, headers, "last name");
  const emails = [
    cell(row, headers, "e-mail address"),
    cell(row, headers, "e-mail 2 address"),
    cell(row, headers, "e-mail 3 address"),
  ];
  const phones = [
    cell(row, headers, "mobile phone"),
    cell(row, headers, "home phone"),
    cell(row, headers, "business phone"),
    cell(row, headers, "primary phone"),
  ];
  const organization =
    cell(row, headers, "company") || cell(row, headers, "job title");
  const note = cell(row, headers, "notes") || cell(row, headers, "note");

  const contact = assembleContact({
    givenName,
    familyName,
    organization,
    note,
    emails,
    phones,
    raw: { format: "outlook_csv", row, index },
  });

  if (!contact) {
    return {
      contact: null,
      error: { index, message: "Empty Outlook CSV row" },
    };
  }
  return { contact };
}

export function parseContactsCsv(text: string): {
  kind: "GOOGLE_CSV" | "OUTLOOK_CSV";
  contacts: ParsedContact[];
  errors: ParseIssue[];
} {
  const rows = parseCsv(text);
  const headerRow = rows[0];
  if (!headerRow) {
    return { kind: "GOOGLE_CSV", contacts: [], errors: [{ index: 0, message: "CSV has no header row" }] };
  }

  const headers = headerIndex(headerRow);
  const kind = detectCsvKind(headers);
  const contacts: ParsedContact[] = [];
  const errors: ParseIssue[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row) {
      continue;
    }
    const parsed =
      kind === "OUTLOOK_CSV"
        ? fromOutlookRow(row, headers, i)
        : fromGoogleRow(row, headers, i);
    if (parsed.error) {
      errors.push(parsed.error);
    }
    if (parsed.contact) {
      contacts.push(parsed.contact);
    }
  }

  return { kind, contacts, errors };
}

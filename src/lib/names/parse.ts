import { looksLikePhoneName } from "@/lib/contacts/phone";
import { parseCsv, headerIndex } from "@/lib/contacts/csv";
import type { ParsedName } from "@/lib/names/types";

const MAX_SEATS = 50;
const FAMILY_PREFIX = /^(?:the)\s+(.+)$/i;
const FAMILY_SUFFIX = /^(.+)\s+family$/i;
const HEBREW_FAMILY = /^משפחת\s+(.+)$/;
const TIMESTAMP_BRACKET =
  /^\[(?:\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?,?\s*)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*,\s*\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?)?\]\s*/;
const TIMESTAMP_LOOSE = /^\d{1,2}:\d{2}(?::\d{2})?\s+/;
const BULLET = /^(?:\d+[.)]\s+|[-*•]\s+)/;
const NAME_HEADERS = ["name", "full name", "full_name", "display name"];
const FIRST_HEADERS = ["first name", "given name", "first", "given"];
const LAST_HEADERS = ["last name", "family name", "last", "family"];

function usable(value: string | null | undefined): string | null {
  const trimmed = value?.trim() || "";
  if (!trimmed || looksLikePhoneName(trimmed)) {
    return null;
  }
  return trimmed;
}

function stripLine(line: string): string {
  return line
    .replace(/^\uFEFF/, "")
    .replace(TIMESTAMP_BRACKET, "")
    .replace(TIMESTAMP_LOOSE, "")
    .replace(BULLET, "")
    .trim();
}

function splitSeats(line: string): { name: string; allocatedSeats: number } {
  const paren = line.match(/^(.*?)\s*\((\d{1,2})\)\s*$/);
  if (paren) {
    const name = paren[1]?.trim() ?? "";
    const seats = Number(paren[2]);
    if (name && seats >= 1 && seats <= MAX_SEATS) {
      return { name, allocatedSeats: seats };
    }
  }
  const trailing = line.match(/^(.*?)\s+(\d{1,2})\s*$/);
  if (trailing) {
    const name = trailing[1]?.trim() ?? "";
    const seats = Number(trailing[2]);
    if (name && seats >= 1 && seats <= MAX_SEATS) {
      return { name, allocatedSeats: seats };
    }
  }
  return { name: line, allocatedSeats: 1 };
}

function shareFamily(left: string, right: string): [string, string] {
  const leftTokens = left.split(/\s+/).filter(Boolean);
  const rightTokens = right.split(/\s+/).filter(Boolean);
  if (leftTokens.length === 1 && rightTokens.length >= 2) {
    const family = rightTokens[rightTokens.length - 1] ?? "";
    return [`${leftTokens[0]} ${family}`, right];
  }
  return [left, right];
}

function splitCouple(line: string): string[] {
  const hebrew = line.match(/^(.+?)\s+ו-?\s*(.+)$/u);
  if (hebrew?.[1] && hebrew[2]) {
    return shareFamily(hebrew[1].trim(), hebrew[2].trim());
  }
  const english = line.match(/^(.+?)\s+(?:and|&)\s+(.+)$/i);
  if (english?.[1] && english[2]) {
    return shareFamily(english[1].trim(), english[2].trim());
  }
  return [line];
}

export function splitGivenFamily(displayName: string): {
  givenName: string | null;
  familyName: string | null;
} {
  const hebrewFamily = displayName.match(HEBREW_FAMILY);
  if (hebrewFamily?.[1]) {
    return { givenName: null, familyName: hebrewFamily[1].trim() };
  }
  const prefix = displayName.match(FAMILY_PREFIX);
  if (prefix?.[1]) {
    return { givenName: null, familyName: prefix[1].trim() };
  }
  const suffix = displayName.match(FAMILY_SUFFIX);
  if (suffix?.[1]) {
    return { givenName: null, familyName: suffix[1].trim() };
  }
  const tokens = displayName.split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) {
    return { givenName: displayName, familyName: null };
  }
  return {
    givenName: tokens.slice(0, -1).join(" "),
    familyName: tokens[tokens.length - 1] ?? null,
  };
}

function toParsedName(raw: string, displayName: string, allocatedSeats: number): ParsedName {
  const parts = splitGivenFamily(displayName);
  return {
    raw,
    displayName,
    givenName: parts.givenName,
    familyName: parts.familyName,
    allocatedSeats,
  };
}

function headerValue(
  headers: Map<string, number>,
  names: string[],
): number | undefined {
  for (const name of names) {
    const index = headers.get(name);
    if (index !== undefined) {
      return index;
    }
  }
  return undefined;
}

function namesFromCsv(text: string): string[] {
  const rows = parseCsv(text);
  if (rows.length === 0) {
    return [];
  }
  const headers = headerIndex(rows[0] ?? []);
  const nameIdx = headerValue(headers, NAME_HEADERS);
  const firstIdx = headerValue(headers, FIRST_HEADERS);
  const lastIdx = headerValue(headers, LAST_HEADERS);
  const hasHeader =
    nameIdx !== undefined ||
    (firstIdx !== undefined && lastIdx !== undefined);
  const body = hasHeader ? rows.slice(1) : rows;
  const result: string[] = [];
  for (const row of body) {
    if (hasHeader && firstIdx !== undefined && lastIdx !== undefined) {
      const composed = [row[firstIdx], row[lastIdx]]
        .map((cell) => cell?.trim() ?? "")
        .filter(Boolean)
        .join(" ");
      const named =
        nameIdx !== undefined ? row[nameIdx]?.trim() || composed : composed;
      if (named) {
        result.push(named);
      }
      continue;
    }
    if (hasHeader && nameIdx !== undefined) {
      const named = row[nameIdx]?.trim() ?? "";
      if (named) {
        result.push(named);
      }
      continue;
    }
    const first = row[0]?.trim() ?? "";
    if (first) {
      result.push(first);
    }
  }
  return result;
}

function looksLikeNameHeader(line: string): boolean {
  const header = line.trim().toLowerCase();
  if (NAME_HEADERS.includes(header)) {
    return true;
  }
  if (!line.includes(",")) {
    return false;
  }
  return (
    NAME_HEADERS.some((name) => header.includes(name)) ||
    (FIRST_HEADERS.some((name) => header.includes(name)) &&
      LAST_HEADERS.some((name) => header.includes(name)))
  );
}

function sourceLines(text: string): string[] {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return [];
  }
  if (looksLikeNameHeader(trimmed.split(/\r?\n/, 1)[0] ?? "")) {
    return namesFromCsv(trimmed);
  }
  const lines = trimmed.split(/\r?\n/);
  if (lines.length === 1 && trimmed.includes(",")) {
    return trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  }
  return lines;
}

export function parseNameList(text: string): ParsedName[] {
  const parsed: ParsedName[] = [];
  for (const line of sourceLines(text)) {
    const stripped = stripLine(line);
    if (!usable(stripped)) {
      continue;
    }
    const { name, allocatedSeats } = splitSeats(stripped);
    if (!usable(name)) {
      continue;
    }
    for (const piece of splitCouple(name)) {
      const displayName = usable(piece);
      if (!displayName) {
        continue;
      }
      parsed.push(toParsedName(line, displayName, allocatedSeats));
    }
  }
  return parsed;
}

import { foldName } from "@/lib/contacts/fingerprint";
import { looksLikePhoneName, normalizePhone } from "@/lib/contacts/phone";
import { parseCsv, headerIndex } from "@/lib/contacts/csv";
import type { ParsedName, ParsedNameList, SkippedNameLine } from "@/lib/names/types";

const MAX_SEATS = 50;
const MAX_NOTE_CHARS = 80;
const MAX_NAME_WORDS = 6;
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
const PHONE_HEADERS = [
  "phone",
  "mobile",
  "cell",
  "tel",
  "telephone",
  "number",
  "טלפון",
];
const HEADING_SUFFIX =
  /(?:^|[\s'’])(?:side|list|friends|friend|guests|guest|notes|note|rsvp)\s*$/i;
const HEBREW_HEADING_SUFFIX = /(?:צד(?:\s+ה?(?:כלה|חתן))?|רשימ[הת]|חברים|אורחים)\s*$/;
const SEPARATOR = /^[-–—*=_~]{2,}$/;
const URL_LIKE = /https?:\/\/|www\./i;

const HEADING_PHRASES = [
  "family",
  "friends",
  "friend",
  "work",
  "army",
  "idf",
  "guests",
  "guest",
  "bride",
  "groom",
  "couple",
  "together",
  "both",
  "shared",
  "rsvp",
  "table",
  "notes",
  "note",
  "wedding",
  "invite",
  "invited",
  "maybe",
  "yes",
  "no",
  "adults",
  "kids",
  "children",
  "vip",
  "staff",
  "vendors",
  "untitled",
  "list",
  "name",
  "names",
  "contacts",
  "people",
  "side",
  "his",
  "hers",
  "ours",
  "others",
  "misc",
  "plus one",
  "plus ones",
  "family and friends",
  "friends and family",
  "mom's side",
  "dad's side",
  "his side",
  "her side",
  "bride's side",
  "groom's side",
  "משפחה",
  "חברים",
  "עבודה",
  "אורחים",
  "רשימה",
  "הערות",
  "כלה",
  "חתן",
  "צד כלה",
  "צד חתן",
];

const HEADING_FOLDED = new Set(HEADING_PHRASES.map((phrase) => foldName(phrase)));
const TITLE_FAMILY_HEADS = new Set(
  ["the", "our", "my", "his", "her", "their", "your", "family", "friends", "friend", "חברים", "משפחה"].map(
    (word) => foldName(word),
  ),
);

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

function headingFold(value: string): string {
  return foldName(value.replace(/[:：]+$/u, "").replace(/^#+\s*/, "").trim());
}

function isTitleFamilyHead(value: string): boolean {
  return TITLE_FAMILY_HEADS.has(foldName(value));
}

function isFamilyUnitHead(head: string): boolean {
  if (isTitleFamilyHead(head)) {
    return false;
  }
  if (/\b(?:and|&)\b/i.test(head) || /\sו-?\s/u.test(` ${head} `)) {
    return false;
  }
  return true;
}

function isFamilyUnit(line: string): boolean {
  const hebrew = line.match(HEBREW_FAMILY);
  if (hebrew?.[1] && isFamilyUnitHead(hebrew[1])) {
    return true;
  }
  const prefix = line.match(FAMILY_PREFIX);
  if (prefix?.[1] && isFamilyUnitHead(prefix[1])) {
    return true;
  }
  const suffix = line.match(FAMILY_SUFFIX);
  if (suffix?.[1] && isFamilyUnitHead(suffix[1])) {
    return true;
  }
  return false;
}

export function classifySkippedLine(line: string): SkippedNameLine["reason"] | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }
  if (SEPARATOR.test(trimmed) || /^#+\s+/.test(trimmed)) {
    return "heading";
  }
  if (URL_LIKE.test(trimmed) || trimmed.includes("@")) {
    return "note";
  }
  if (trimmed.length > MAX_NOTE_CHARS) {
    return "note";
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length > MAX_NAME_WORDS) {
    return "note";
  }
  if (isFamilyUnit(trimmed.replace(/[:：]+$/u, ""))) {
    return null;
  }
  if (/[:：]\s*$/u.test(trimmed)) {
    return "heading";
  }
  const folded = headingFold(trimmed);
  if (HEADING_FOLDED.has(folded)) {
    return "heading";
  }
  if (HEADING_SUFFIX.test(trimmed) || HEBREW_HEADING_SUFFIX.test(trimmed)) {
    return "heading";
  }
  return null;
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
    const left = hebrew[1].trim();
    const right = hebrew[2].trim();
    if (classifySkippedLine(left) || classifySkippedLine(right)) {
      return [line];
    }
    return shareFamily(left, right);
  }
  const english = line.match(/^(.+?)\s+(?:and|&)\s+(.+)$/i);
  if (english?.[1] && english[2]) {
    const left = english[1].trim();
    const right = english[2].trim();
    if (classifySkippedLine(left) || classifySkippedLine(right)) {
      return [line];
    }
    return shareFamily(left, right);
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

function extractPhone(line: string): {
  rest: string;
  phoneOriginal: string | null;
} {
  const matches = line.match(/(?:\+?\d[\d\s().\-]{6,}\d)/g) ?? [];
  for (const chunk of matches) {
    const trimmed = chunk.trim();
    if (!normalizePhone(trimmed)) {
      continue;
    }
    const rest = line
      .replace(chunk, " ")
      .replace(/[\s,;:：\-–—]+/g, " ")
      .trim();
    return { rest, phoneOriginal: trimmed };
  }
  return { rest: line, phoneOriginal: null };
}

function applyPhone(
  name: ParsedName,
  phoneOriginal: string | null,
): ParsedName {
  if (!phoneOriginal || name.phoneOriginal) {
    return name;
  }
  return {
    ...name,
    phoneOriginal,
    phoneE164: normalizePhone(phoneOriginal),
  };
}

function toParsedName(
  raw: string,
  displayName: string,
  allocatedSeats: number,
  phoneOriginal: string | null = null,
): ParsedName {
  const parts = splitGivenFamily(displayName);
  return {
    raw,
    displayName,
    givenName: parts.givenName,
    familyName: parts.familyName,
    allocatedSeats,
    phoneOriginal,
    phoneE164: phoneOriginal ? normalizePhone(phoneOriginal) : null,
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
  const phoneIdx = headerValue(headers, PHONE_HEADERS);
  const hasHeader =
    nameIdx !== undefined ||
    (firstIdx !== undefined && lastIdx !== undefined);
  const body = hasHeader ? rows.slice(1) : rows;
  const result: string[] = [];
  for (const row of body) {
    const phone = phoneIdx !== undefined ? row[phoneIdx]?.trim() ?? "" : "";
    const withPhone = (named: string) =>
      phone && looksLikePhoneName(phone) ? `${named}\t${phone}` : named;
    if (hasHeader && firstIdx !== undefined && lastIdx !== undefined) {
      const composed = [row[firstIdx], row[lastIdx]]
        .map((cell) => cell?.trim() ?? "")
        .filter(Boolean)
        .join(" ");
      const named =
        nameIdx !== undefined ? row[nameIdx]?.trim() || composed : composed;
      if (named) {
        result.push(withPhone(named));
      }
      continue;
    }
    if (hasHeader && nameIdx !== undefined) {
      const named = row[nameIdx]?.trim() ?? "";
      if (named) {
        result.push(withPhone(named));
      }
      continue;
    }
    const first = row[0]?.trim() ?? "";
    if (!first) {
      continue;
    }
    const second = row[1]?.trim() ?? "";
    if (second && looksLikePhoneName(second)) {
      result.push(`${first}\t${second}`);
      continue;
    }
    result.push(first);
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
    PHONE_HEADERS.some((name) => header.includes(name)) ||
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
    const parts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
    const grouped: string[] = [];
    for (const part of parts) {
      if (looksLikePhoneName(part) && grouped.length > 0) {
        grouped[grouped.length - 1] = `${grouped[grouped.length - 1]}\t${part}`;
      } else {
        grouped.push(part);
      }
    }
    return grouped;
  }
  return lines;
}

export function parseNameListDetailed(text: string): ParsedNameList {
  const names: ParsedName[] = [];
  const skipped: SkippedNameLine[] = [];
  for (const line of sourceLines(text)) {
    const stripped = stripLine(line);
    if (!stripped) {
      continue;
    }
    if (looksLikePhoneName(stripped)) {
      const last = names[names.length - 1];
      if (last) {
        names[names.length - 1] = applyPhone(last, stripped);
      }
      continue;
    }
    const extracted = extractPhone(stripped);
    const working = extracted.rest || stripped;
    if (!usable(working)) {
      continue;
    }
    const skipWhole = classifySkippedLine(working);
    if (skipWhole) {
      skipped.push({ raw: working, reason: skipWhole });
      continue;
    }
    const { name, allocatedSeats } = splitSeats(working);
    if (!usable(name)) {
      continue;
    }
    const skipName = classifySkippedLine(name);
    if (skipName) {
      skipped.push({ raw: name, reason: skipName });
      continue;
    }
    const pieces = splitCouple(name);
    pieces.forEach((piece, pieceIndex) => {
      const displayName = usable(piece);
      if (!displayName) {
        return;
      }
      const skipPiece = classifySkippedLine(displayName);
      if (skipPiece) {
        skipped.push({ raw: displayName, reason: skipPiece });
        return;
      }
      names.push(
        toParsedName(
          line,
          displayName,
          allocatedSeats,
          pieceIndex === 0 ? extracted.phoneOriginal : null,
        ),
      );
    });
  }
  return { names, skipped };
}

export function parseNameList(text: string): ParsedName[] {
  return parseNameListDetailed(text).names;
}

import { GuestSide } from "@prisma/client";
import { ingestContactFile } from "@/lib/contacts/ingest";
import type { IngestFileResult } from "@/lib/contacts/ingest";
import { classifyImportMatch } from "@/lib/contacts/import-label";
import type { ParsedContact } from "@/lib/contacts/types";
import { MAX_FILE_BYTES } from "@/lib/contacts/save-import";

export type PreviewKind = "new" | "duplicate" | "other_list" | "skipped";

export type PreviewRow = {
  kind: PreviewKind;
  fingerprint: string;
  fullName: string;
  phone: string;
  tags: string[];
  existingTags: string[] | null;
  inFileDuplicate: boolean;
  message?: string;
};

export type PreviewImportResult = {
  source: string;
  rows: PreviewRow[];
  newCount: number;
  duplicateCount: number;
  otherListCount: number;
  skippedCount: number;
  rowCount: number;
};

function phoneOf(contact: ParsedContact): string {
  return contact.phonesE164[0] ?? contact.phonesOriginal[0] ?? "No number";
}

function existingMap(
  existing: Map<string, string[]> | Set<string>,
): Map<string, string[]> {
  if (existing instanceof Map) {
    return existing;
  }
  const map = new Map<string, string[]>();
  for (const fingerprint of existing) {
    map.set(fingerprint, []);
  }
  return map;
}

export function classifyPreviewRows(
  parsed: IngestFileResult,
  existing: Map<string, string[]> | Set<string>,
  listSide: GuestSide | null = null,
): PreviewImportResult {
  const known = existingMap(existing);
  const seen = new Set<string>();
  const rows: PreviewRow[] = [];
  let newCount = 0;
  let duplicateCount = 0;
  let otherListCount = 0;

  for (const contact of parsed.contacts) {
    const inFileDuplicate = seen.has(contact.fingerprint);
    const existingTags = known.has(contact.fingerprint)
      ? (known.get(contact.fingerprint) ?? [])
      : null;
    seen.add(contact.fingerprint);
    const kind = classifyImportMatch(existingTags, inFileDuplicate, listSide);
    if (kind === "new") {
      newCount += 1;
    } else if (kind === "other_list") {
      otherListCount += 1;
    } else {
      duplicateCount += 1;
    }
    rows.push({
      kind,
      fingerprint: contact.fingerprint,
      fullName: contact.fullName,
      phone: phoneOf(contact),
      tags: contact.heuristicTags,
      existingTags,
      inFileDuplicate,
      message:
        kind === "duplicate"
          ? "Already on the list"
          : kind === "other_list"
            ? "On the other list"
            : undefined,
    });
  }

  for (const error of parsed.errors) {
    rows.push({
      kind: "skipped",
      fingerprint: "",
      fullName: `Row ${error.index + 1}`,
      phone: "",
      tags: [],
      existingTags: null,
      inFileDuplicate: false,
      message: error.message,
    });
  }

  return {
    source: parsed.source,
    rows,
    newCount,
    duplicateCount,
    otherListCount,
    skippedCount: parsed.errors.length,
    rowCount: parsed.contacts.length,
  };
}

export function previewContactFile(
  filename: string,
  text: string,
  existing: Map<string, string[]> | Set<string>,
  listSide: GuestSide | null = null,
): PreviewImportResult {
  if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) {
    throw new Error("File is larger than 5 MB.");
  }
  const parsed = ingestContactFile(filename, text);
  return classifyPreviewRows(parsed, existing, listSide);
}

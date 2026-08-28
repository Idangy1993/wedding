import { ImportSource } from "@prisma/client";
import { parseContactsCsv } from "@/lib/contacts/parse-csv";
import { parseVcard } from "@/lib/contacts/parse-vcf";
import type { ParseIssue, ParsedContact } from "@/lib/contacts/types";

export type IngestFileResult = {
  source: ImportSource;
  contacts: ParsedContact[];
  errors: ParseIssue[];
};

export function detectImportSource(filename: string, text: string): ImportSource {
  const lower = filename.toLowerCase();
  const head = text.slice(0, 4000);
  if (lower.endsWith(".vcf") || /BEGIN:VCARD/i.test(head)) {
    return ImportSource.VCF;
  }

  const firstLine = head.split(/\r?\n/)[0] ?? "";
  const header = firstLine.toLowerCase();
  if (
    header.includes("first name") ||
    header.includes("e-mail address") ||
    header.includes("mobile phone")
  ) {
    return ImportSource.OUTLOOK_CSV;
  }
  if (lower.endsWith(".csv") || header.includes(",")) {
    return ImportSource.GOOGLE_CSV;
  }

  throw new Error("Unsupported file. Use a .vcf or .csv export.");
}

export function ingestContactFile(
  filename: string,
  text: string,
): IngestFileResult {
  const source = detectImportSource(filename, text);

  if (source === ImportSource.VCF) {
    const parsed = parseVcard(text);
    return { source, contacts: parsed.contacts, errors: parsed.errors };
  }

  const parsed = parseContactsCsv(text);
  return {
    source:
      parsed.kind === "OUTLOOK_CSV"
        ? ImportSource.OUTLOOK_CSV
        : ImportSource.GOOGLE_CSV,
    contacts: parsed.contacts,
    errors: parsed.errors,
  };
}

export function dedupeParsedContacts(
  contacts: ParsedContact[],
  existingFingerprints: Set<string>,
): {
  unique: ParsedContact[];
  duplicateCount: number;
} {
  const seen = new Set(existingFingerprints);
  const unique: ParsedContact[] = [];
  let duplicateCount = 0;

  for (const contact of contacts) {
    if (seen.has(contact.fingerprint)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(contact.fingerprint);
    unique.push(contact);
  }

  return { unique, duplicateCount };
}

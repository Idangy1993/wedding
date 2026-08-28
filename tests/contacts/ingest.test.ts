import { ImportSource } from "@prisma/client";
import { expect, test } from "vitest";
import {
  dedupeParsedContacts,
  detectImportSource,
  ingestContactFile,
} from "@/lib/contacts/ingest";

test("detects vCard vs Google vs Outlook", () => {
  expect(detectImportSource("iphone.vcf", "BEGIN:VCARD\nFN:A")).toBe(
    ImportSource.VCF,
  );
  expect(
    detectImportSource(
      "google.csv",
      "Name,Given Name,Family Name,Phone 1 - Value\n",
    ),
  ).toBe(ImportSource.GOOGLE_CSV);
  expect(
    detectImportSource(
      "outlook.csv",
      "First Name,Last Name,E-mail Address,Mobile Phone\n",
    ),
  ).toBe(ImportSource.OUTLOOK_CSV);
});

test("dedupes within a file by fingerprint", () => {
  const { contacts } = ingestContactFile(
    "dupes.vcf",
    `BEGIN:VCARD
FN:Dana Levi
N:Levi;Dana;;;
TEL:052-111-2233
END:VCARD
BEGIN:VCARD
FN:Dana Levi
N:Levi;Dana;;;
TEL:0521112233
END:VCARD
`,
  );
  expect(contacts).toHaveLength(2);
  expect(contacts[0]?.fingerprint).toBe(contacts[1]?.fingerprint);

  const { unique, duplicateCount } = dedupeParsedContacts(
    contacts,
    new Set(),
  );
  expect(unique).toHaveLength(1);
  expect(duplicateCount).toBe(1);
});

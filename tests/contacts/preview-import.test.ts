import { GuestSide } from "@prisma/client";
import { expect, test } from "vitest";
import { LIST_TAG } from "@/lib/contacts/import-label";
import { ingestContactFile } from "@/lib/contacts/ingest";
import { classifyPreviewRows } from "@/lib/contacts/preview-import";

const VCF = `BEGIN:VCARD
VERSION:3.0
FN:Noa Shapiro
N:Shapiro;Noa;;;
TEL:054-200-1001
ORG:IDF Reserve
END:VCARD
BEGIN:VCARD
VERSION:3.0
FN:Dana Levi
N:Levi;Dana;;;
TEL:052-111-2233
END:VCARD
`;

test("classifies new vs already-on-list rows without writing", () => {
  const parsed = ingestContactFile("iphone.vcf", VCF);
  expect(parsed.contacts).toHaveLength(2);

  const existing = new Set([parsed.contacts[0]?.fingerprint ?? ""]);
  const preview = classifyPreviewRows(parsed, existing);

  expect(preview.newCount).toBe(1);
  expect(preview.duplicateCount).toBe(1);
  expect(preview.rows.filter((row) => row.kind === "new")).toHaveLength(1);
  expect(preview.rows.find((row) => row.kind === "duplicate")?.fullName).toBe(
    "Noa Shapiro",
  );
});

test("marks a person on the other list instead of duplicating", () => {
  const parsed = ingestContactFile("iphone.vcf", VCF);
  const noa = parsed.contacts[0];
  expect(noa).toBeTruthy();
  const existing = new Map([
    [noa!.fingerprint, [LIST_TAG.PARTNER_A]],
  ]);
  const preview = classifyPreviewRows(
    parsed,
    existing,
    GuestSide.PARTNER_B,
  );

  expect(preview.newCount).toBe(1);
  expect(preview.otherListCount).toBe(1);
  expect(preview.duplicateCount).toBe(0);
  expect(preview.rows.find((row) => row.kind === "other_list")?.fullName).toBe(
    "Noa Shapiro",
  );
});

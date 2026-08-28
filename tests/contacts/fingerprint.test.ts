import { expect, test } from "vitest";
import { contactFingerprint } from "@/lib/contacts/fingerprint";

test("uses family, given, and first e164 phone", () => {
  expect(
    contactFingerprint({
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      phonesE164: ["+972521112233"],
      emails: ["dana@example.com"],
    }),
  ).toBe("levi|dana|+972521112233");
});

test("falls back to email when there is no phone", () => {
  expect(
    contactFingerprint({
      fullName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      phonesE164: [],
      emails: ["Dana@Example.com"],
    }),
  ).toBe("levi|dana|dana@example.com");
});

test("treats accented names as equivalent", () => {
  const a = contactFingerprint({
    fullName: "Noé",
    givenName: "Noé",
    familyName: "Cohen",
    phonesE164: ["+972501111111"],
    emails: [],
  });
  const b = contactFingerprint({
    fullName: "Noe",
    givenName: "Noe",
    familyName: "Cohen",
    phonesE164: ["+972501111111"],
    emails: [],
  });
  expect(a).toBe(b);
});

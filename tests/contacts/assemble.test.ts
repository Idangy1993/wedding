import { expect, test } from "vitest";
import { assembleContact, personDisplayName } from "@/lib/contacts/assemble";

test("does not use a phone number as the display name", () => {
  const contact = assembleContact({
    fullName: "052-999-1111",
    phones: ["052-999-1111"],
    raw: { format: "vcard", index: 0 },
  });
  expect(contact).not.toBeNull();
  expect(contact?.fullName).toBe("No name");
  expect(contact?.phonesE164).toEqual(["+972529991111"]);
  expect(contact?.fingerprint).toBe("0529991111|+972529991111");
});

test("prefers email when the name is a phone number", () => {
  const contact = assembleContact({
    fullName: "+972501234567",
    emails: ["sam@example.com"],
    phones: ["050-123-4567"],
    raw: { format: "vcard", index: 1 },
  });
  expect(contact?.fullName).toBe("sam@example.com");
});

test("prefers organization when name and email are missing", () => {
  const contact = assembleContact({
    fullName: "0501234567",
    organization: "Studio Light",
    phones: ["0501234567"],
    raw: { format: "vcard", index: 2 },
  });
  expect(contact?.fullName).toBe("Studio Light");
});

test("keeps a real name", () => {
  const contact = assembleContact({
    fullName: "Dana Levi",
    givenName: "Dana",
    familyName: "Levi",
    phones: ["052-111-2233"],
    raw: { format: "vcard", index: 3 },
  });
  expect(contact?.fullName).toBe("Dana Levi");
});

test("drops empty cards with no identity", () => {
  expect(
    assembleContact({
      raw: { format: "vcard", index: 4 },
    }),
  ).toBeNull();
});

test("personDisplayName sanitizes already-imported phone names", () => {
  expect(
    personDisplayName({
      fullName: "0521234567",
      emails: ["ada@example.com"],
    }),
  ).toBe("ada@example.com");
  expect(
    personDisplayName({
      fullName: "+1 415 555 0100",
      organization: "Google",
    }),
  ).toBe("Google");
  expect(personDisplayName({ fullName: "0521234567" })).toBe("No name");
  expect(personDisplayName({ fullName: "Hila Bar" })).toBe("Hila Bar");
});

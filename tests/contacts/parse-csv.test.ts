import { expect, test } from "vitest";
import { parseContactsCsv } from "@/lib/contacts/parse-csv";

const GOOGLE = `Name,Given Name,Family Name,E-mail 1 - Value,Phone 1 - Value,Organization 1 - Name,Notes,Group Membership
Dana Levi,Dana,Levi,dana.levi@example.com,052-111-2233,,Family,* My Contacts
Tom Berger,Tom,Berger,tom.b@wix.com,053-444-1212,Wix,Work colleague,
Sarah Klein,Sarah,Klein,sarah.k@google.com,+1-415-555-0100,Google,,
`;

const OUTLOOK = `First Name,Last Name,E-mail Address,Mobile Phone,Company,Notes
Omar,Haddad,omar.h@example.com,+972-50-555-0101,,
Lior,Azulay,lior.a@example.com,058-777-8888,Unit 8200,Army reserve
`;

test("parses Google Contacts CSV", () => {
  const { kind, contacts, errors } = parseContactsCsv(GOOGLE);
  expect(kind).toBe("GOOGLE_CSV");
  expect(errors).toEqual([]);
  expect(contacts).toHaveLength(3);
  expect(contacts[0]?.phonesE164).toEqual(["+972521112233"]);
  expect(contacts[0]?.heuristicTags).toContain("Family");
  expect(contacts[2]?.phonesE164).toEqual(["+14155550100"]);
});

test("parses Outlook CSV", () => {
  const { kind, contacts } = parseContactsCsv(OUTLOOK);
  expect(kind).toBe("OUTLOOK_CSV");
  expect(contacts).toHaveLength(2);
  expect(contacts[0]?.phonesE164).toEqual(["+972505550101"]);
  expect(contacts[1]?.heuristicTags).toContain("Army");
});

import { expect, test } from "vitest";
import { parseVcard } from "@/lib/contacts/parse-vcf";

const SAMPLE = `BEGIN:VCARD
VERSION:3.0
FN:Dana Levi
N:Levi;Dana;;;
TEL;TYPE=CELL:052-111-2233
EMAIL:dana.levi@example.com
NOTE:Family
END:VCARD
BEGIN:VCARD
VERSION:3.0
FN:Yael Cohen
N:Cohen;Yael;;;
TEL:050-300-4000
ORG:Studio Light Photographer
EMAIL:yael@studiolight.co.il
END:VCARD
`;

test("parses multiple vCards and normalizes Israeli phones", () => {
  const { contacts, errors } = parseVcard(SAMPLE);
  expect(errors).toEqual([]);
  expect(contacts).toHaveLength(2);

  const dana = contacts[0];
  expect(dana?.fullName).toBe("Dana Levi");
  expect(dana?.givenName).toBe("Dana");
  expect(dana?.familyName).toBe("Levi");
  expect(dana?.phonesE164).toEqual(["+972521112233"]);
  expect(dana?.heuristicTags).toContain("Family");

  const yael = contacts[1];
  expect(yael?.phonesE164).toEqual(["+972503004000"]);
  expect(yael?.heuristicTags).toEqual(
    expect.arrayContaining(["Photographer", "Vendor"]),
  );
});

test("unfolds continued vCard lines", () => {
  const folded = `BEGIN:VCARD
VERSION:3.0
FN:Tom Berger
NOTE:Work colleague from
  the Tel Aviv office
TEL:053-444-1212
END:VCARD
`;
  const { contacts } = parseVcard(folded);
  expect(contacts[0]?.note).toContain("Tel Aviv office");
  expect(contacts[0]?.heuristicTags).toContain("Work");
});

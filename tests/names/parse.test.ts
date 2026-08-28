import { expect, test } from "vitest";
import { parseNameList, parseNameListDetailed } from "@/lib/names/parse";

test("splits names on newlines", () => {
  const parsed = parseNameList("Dana Levi\nAmit\nYossi Cohen");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Dana Levi",
    "Amit",
    "Yossi Cohen",
  ]);
});

test("splits a single comma-separated line", () => {
  const parsed = parseNameList("Dana, Yossi, Shira");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Dana",
    "Yossi",
    "Shira",
  ]);
});

test("strips bullets and numbering", () => {
  const parsed = parseNameList("1. Dana Levi\n- Yossi\n* Shira");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Dana Levi",
    "Yossi",
    "Shira",
  ]);
});

test("strips WhatsApp timestamps", () => {
  const parsed = parseNameList("[10:22] Dana Levi\n12:34 Amit");
  expect(parsed.map((row) => row.displayName)).toEqual(["Dana Levi", "Amit"]);
});

test("splits English couples and shares the family name", () => {
  const parsed = parseNameList("Dana and Amit Levi");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Dana Levi",
    "Amit Levi",
  ]);
});

test("splits ampersand couples without a family name", () => {
  const parsed = parseNameList("Dana & Amit");
  expect(parsed.map((row) => row.displayName)).toEqual(["Dana", "Amit"]);
});

test("splits Hebrew couples and shares the family name", () => {
  const parsed = parseNameList("דנה ועמית לוי");
  expect(parsed.map((row) => row.displayName)).toEqual(["דנה לוי", "עמית לוי"]);
});

test("reads a trailing headcount as seats", () => {
  const parsed = parseNameList("Cohen family 4\nמשפחת לוי 4");
  expect(parsed).toHaveLength(2);
  expect(parsed[0]?.displayName).toBe("Cohen family");
  expect(parsed[0]?.familyName).toBe("Cohen");
  expect(parsed[0]?.allocatedSeats).toBe(4);
  expect(parsed[1]?.displayName).toBe("משפחת לוי");
  expect(parsed[1]?.familyName).toBe("לוי");
  expect(parsed[1]?.allocatedSeats).toBe(4);
});

test("keeps Hebrew given and family names", () => {
  const parsed = parseNameList("דנה לוי");
  expect(parsed[0]?.givenName).toBe("דנה");
  expect(parsed[0]?.familyName).toBe("לוי");
});

test("reads a name-column CSV", () => {
  const parsed = parseNameList("Name\nDana Levi\nAmit Levi");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Dana Levi",
    "Amit Levi",
  ]);
});

test("skips empty lines and phone-like names", () => {
  const parsed = parseNameList("Dana Levi\n\n052-111-2233\nAmit");
  expect(parsed.map((row) => row.displayName)).toEqual(["Dana Levi", "Amit"]);
});

test("skips section titles that are not names", () => {
  const parsed = parseNameListDetailed(
    "Family\nDana Levi\nMom's side:\nAmit\nFriends\nYossi Cohen\nצד כלה\nדנה לוי",
  );
  expect(parsed.names.map((row) => row.displayName)).toEqual([
    "Dana Levi",
    "Amit",
    "Yossi Cohen",
    "דנה לוי",
  ]);
  expect(parsed.skipped.map((row) => row.raw)).toEqual([
    "Family",
    "Mom's side:",
    "Friends",
    "צד כלה",
  ]);
});

test("skips family-and-friends headings without splitting them into people", () => {
  const parsed = parseNameListDetailed("Friends and family\nDana Levi");
  expect(parsed.names.map((row) => row.displayName)).toEqual(["Dana Levi"]);
  expect(parsed.skipped[0]?.reason).toBe("heading");
});

test("keeps a named family group as a person row", () => {
  const parsed = parseNameList("Cohen family\nמשפחת לוי");
  expect(parsed.map((row) => row.displayName)).toEqual([
    "Cohen family",
    "משפחת לוי",
  ]);
});

test("skips note sentences that are not names", () => {
  const parsed = parseNameListDetailed(
    "Please add anyone from the office who might come\nDana Levi",
  );
  expect(parsed.names.map((row) => row.displayName)).toEqual(["Dana Levi"]);
  expect(parsed.skipped[0]?.reason).toBe("note");
});

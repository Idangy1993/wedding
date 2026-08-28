import { expect, test } from "vitest";
import { parseNameList } from "@/lib/names/parse";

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

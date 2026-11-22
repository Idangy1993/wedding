import { expect, test } from "vitest";
import { matchNameList } from "@/lib/names/match";
import { parseNameList } from "@/lib/names/parse";
import type { NameListPerson } from "@/lib/names/types";

function person(
  input: Partial<NameListPerson> & { displayName: string },
): NameListPerson {
  return {
    contactId: input.contactId ?? input.displayName,
    guestId: input.guestId ?? null,
    displayName: input.displayName,
    givenName: input.givenName ?? null,
    familyName: input.familyName ?? null,
    phonesE164: input.phonesE164 ?? [],
    phonesOriginal: input.phonesOriginal ?? [],
    alreadyInvited: input.alreadyInvited ?? false,
  };
}

test("matches a unique folded full name as exact", () => {
  const names = parseNameList("Dana Levi");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("exact");
  expect(rows[0]?.suggested?.displayName).toBe("Dana Levi");
});

test("matches given and family in either order", () => {
  const names = parseNameList("Levi Dana");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("exact");
});

test("suggests a unique given name without calling it exact", () => {
  const names = parseNameList("Dana");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
    person({ displayName: "Amit Levi", givenName: "Amit", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("unique_given");
  expect(rows[0]?.suggested?.displayName).toBe("Dana Levi");
});

test("marks several people with the same given name as ambiguous", () => {
  const names = parseNameList("Dana");
  const rows = matchNameList(names, [
    person({
      contactId: "a",
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
    }),
    person({
      contactId: "b",
      displayName: "Dana Cohen",
      givenName: "Dana",
      familyName: "Cohen",
    }),
  ]);
  expect(rows[0]?.confidence).toBe("ambiguous");
  expect(rows[0]?.alternatives).toHaveLength(2);
  expect(rows[0]?.suggested).toBeNull();
});

test("marks a family-only name with several hits as ambiguous", () => {
  const names = parseNameList("Cohen family");
  const rows = matchNameList(names, [
    person({
      contactId: "a",
      displayName: "Yael Cohen",
      givenName: "Yael",
      familyName: "Cohen",
    }),
    person({
      contactId: "b",
      displayName: "Tom Cohen",
      givenName: "Tom",
      familyName: "Cohen",
    }),
  ]);
  expect(rows[0]?.confidence).toBe("ambiguous");
});

test("leaves unknown names unmatched", () => {
  const names = parseNameList("Nobody Here");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("none");
  expect(rows[0]?.suggested).toBeNull();
});

test("matches an existing person by phone even when the name differs", () => {
  const names = parseNameList("Mom’s Dana 054-303-4040");
  const rows = matchNameList(names, [
    person({
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      phonesE164: ["+972543034040"],
    }),
  ]);
  expect(rows[0]?.confidence).toBe("exact");
  expect(rows[0]?.suggested?.displayName).toBe("Dana Levi");
});

test("flags an exact hit that is already invited", () => {
  const names = parseNameList("Dana Levi");
  const rows = matchNameList(names, [
    person({
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      alreadyInvited: true,
      guestId: "g1",
    }),
  ]);
  expect(rows[0]?.confidence).toBe("exact");
  expect(rows[0]?.suggested?.alreadyInvited).toBe(true);
});

test("claims a contact for only one row", () => {
  const names = parseNameList("Dana Levi\nDana Levi");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("exact");
  expect(rows[1]?.confidence).toBe("none");
});

test("gives exact matches priority over unique given names", () => {
  const names = parseNameList("Dana\nDana Levi");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  const danaLevi = rows.find((row) => row.name.displayName === "Dana Levi");
  const dana = rows.find((row) => row.name.displayName === "Dana");
  expect(danaLevi?.confidence).toBe("exact");
  expect(dana?.confidence).toBe("none");
});

test("keeps a leftover given name ambiguous when several people share it", () => {
  const names = parseNameList("Dana Levi\nDana");
  const rows = matchNameList(names, [
    person({
      contactId: "a",
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
    }),
    person({
      contactId: "b",
      displayName: "Dana Cohen",
      givenName: "Dana",
      familyName: "Cohen",
    }),
  ]);
  const leftover = rows.find((row) => row.name.displayName === "Dana");
  expect(leftover?.confidence).toBe("ambiguous");
  expect(leftover?.suggested).toBeNull();
  expect(leftover?.alternatives.map((item) => item.displayName)).toEqual([
    "Dana Cohen",
  ]);
});

test("does not prefix-match a short name onto a longer one", () => {
  const names = parseNameList("Dan");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("none");
  expect(rows[0]?.suggested).toBeNull();
});

test("marks two contacts with the same full name as ambiguous", () => {
  const names = parseNameList("Dana Levi");
  const rows = matchNameList(names, [
    person({
      contactId: "a",
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
    }),
    person({
      contactId: "b",
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
    }),
  ]);
  expect(rows[0]?.confidence).toBe("ambiguous");
  expect(rows[0]?.suggested).toBeNull();
  expect(rows[0]?.alternatives).toHaveLength(2);
});

test("does not reuse a unique given-name suggestion on a second row", () => {
  const names = parseNameList("Dana\nDana");
  const rows = matchNameList(names, [
    person({ displayName: "Dana Levi", givenName: "Dana", familyName: "Levi" }),
  ]);
  expect(rows[0]?.confidence).toBe("unique_given");
  expect(rows[1]?.confidence).toBe("none");
});

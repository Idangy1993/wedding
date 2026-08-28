import { GuestSide } from "@prisma/client";
import { expect, test } from "vitest";
import {
  addListTag,
  classifyImportMatch,
  LIST_TAG,
  listOwnerMatches,
  parseListOwner,
  parseNickname,
  setListTag,
  sideFromListTags,
} from "@/lib/contacts/import-label";

test("setListTag replaces other list tags and keeps Family", () => {
  const next = setListTag(["Family", LIST_TAG.SHARED], GuestSide.PARTNER_A);
  expect(next).toEqual(["Family", LIST_TAG.PARTNER_A]);
});

test("addListTag keeps the other partner and stamps Both lists", () => {
  const next = addListTag(
    ["Family", LIST_TAG.PARTNER_A],
    GuestSide.PARTNER_B,
  );
  expect(next).toContain("Family");
  expect(next).toContain(LIST_TAG.PARTNER_A);
  expect(next).toContain(LIST_TAG.PARTNER_B);
  expect(next).toContain(LIST_TAG.OVERLAP);
});

test("sideFromListTags reads the reserved list tag", () => {
  expect(sideFromListTags(["Work", LIST_TAG.PARTNER_B])).toBe(
    GuestSide.PARTNER_B,
  );
  expect(sideFromListTags(["Family"])).toBeNull();
});

test("parseListOwner and listOwnerMatches", () => {
  expect(parseListOwner("partner_a")).toBe("partner_a");
  expect(parseListOwner("nope")).toBe("all");
  expect(listOwnerMatches([LIST_TAG.PARTNER_A], "partner_a")).toBe(true);
  expect(listOwnerMatches([LIST_TAG.PARTNER_A], "partner_b")).toBe(false);
  expect(listOwnerMatches([], "all")).toBe(true);
  expect(listOwnerMatches([], "partner_a")).toBe(false);
  expect(
    listOwnerMatches(
      [LIST_TAG.PARTNER_A, LIST_TAG.PARTNER_B, LIST_TAG.OVERLAP],
      "partner_b",
    ),
  ).toBe(true);
});

test("classifyImportMatch splits same-list skip from other-list merge", () => {
  expect(classifyImportMatch(null, false, GuestSide.PARTNER_A)).toBe("new");
  expect(
    classifyImportMatch([LIST_TAG.PARTNER_A], false, GuestSide.PARTNER_A),
  ).toBe("duplicate");
  expect(
    classifyImportMatch([LIST_TAG.PARTNER_A], false, GuestSide.PARTNER_B),
  ).toBe("other_list");
  expect(
    classifyImportMatch([LIST_TAG.PARTNER_A], true, GuestSide.PARTNER_B),
  ).toBe("duplicate");
});

test("parseNickname requires a short name", () => {
  expect(parseNickname("  Idan’s iPhone  ")).toBe("Idan’s iPhone");
  expect(parseNickname("")).toBeNull();
  expect(parseNickname("x".repeat(41))).toBeNull();
});

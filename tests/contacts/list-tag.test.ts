import { GuestSide } from "@prisma/client";
import { expect, test } from "vitest";
import {
  addListTag,
  classifyImportMatch,
  importTag,
  inviteSideFromContext,
  LIST_TAG,
  listOwnerMatches,
  parseListOwner,
  parseNickname,
  personListOwner,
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
  expect(listOwnerMatches([LIST_TAG.PARTNER_A], "all")).toBe(true);
  expect(listOwnerMatches([], "all", null, "leftover")).toBe(true);
  expect(
    listOwnerMatches([LIST_TAG.PARTNER_A], "all", null, "leftover"),
  ).toBe(false);
  expect(
    listOwnerMatches([], "all", GuestSide.PARTNER_A, "leftover"),
  ).toBe(false);
  expect(listOwnerMatches([], "partner_a")).toBe(false);
  expect(
    listOwnerMatches(
      [LIST_TAG.PARTNER_A, LIST_TAG.PARTNER_B, LIST_TAG.OVERLAP],
      "partner_b",
    ),
  ).toBe(false);
  expect(
    listOwnerMatches(
      [LIST_TAG.PARTNER_A, LIST_TAG.PARTNER_B, LIST_TAG.OVERLAP],
      "shared",
    ),
  ).toBe(true);
});

test("personListOwner treats dual lists as Both unless one partner claimed them", () => {
  const overlap = [LIST_TAG.PARTNER_A, LIST_TAG.PARTNER_B, LIST_TAG.OVERLAP];
  expect(personListOwner(overlap, GuestSide.PARTNER_A)).toBe("shared");
  expect(personListOwner([LIST_TAG.PARTNER_A], GuestSide.PARTNER_A)).toBe(
    "partner_a",
  );
  expect(personListOwner([LIST_TAG.SHARED], GuestSide.SHARED)).toBe("shared");
  expect(personListOwner([], GuestSide.PARTNER_B)).toBe("partner_b");
});

test("personListOwner counts every named list toward Both", () => {
  const merav = "11111111-1111-4111-8111-111111111111";
  const orna = "22222222-2222-4222-8222-222222222222";
  const named = new Set([merav, orna]);
  const onIdanAndMerav = [LIST_TAG.PARTNER_A, importTag(merav)];
  expect(personListOwner(onIdanAndMerav, GuestSide.PARTNER_A, named)).toBe(
    "shared",
  );
  expect(personListOwner(onIdanAndMerav, GuestSide.PARTNER_A)).toBe(
    "partner_a",
  );
  expect(personListOwner([importTag(merav)], null, named)).toBeNull();
  expect(
    personListOwner([importTag(merav), importTag(orna)], null, named),
  ).toBe("shared");
  expect(
    listOwnerMatches([importTag(merav)], "all", null, "leftover", named),
  ).toBe(false);
  expect(
    listOwnerMatches([importTag(merav)], "partner_a", null, "union", named),
  ).toBe(false);
});

test("classifyImportMatch attaches someone already saved onto the chosen list", () => {
  const orna = "22222222-2222-4222-8222-222222222222";
  expect(
    classifyImportMatch([LIST_TAG.PARTNER_A], false, null, orna),
  ).toBe("other_list");
  expect(
    classifyImportMatch([LIST_TAG.PARTNER_A, importTag(orna)], false, null, orna),
  ).toBe("duplicate");
});

test("inviteSideFromContext follows the active list, else overlap is Both", () => {
  const overlap = [LIST_TAG.PARTNER_A, LIST_TAG.PARTNER_B, LIST_TAG.OVERLAP];
  expect(inviteSideFromContext("partner_a", overlap)).toBe(GuestSide.PARTNER_A);
  expect(inviteSideFromContext("partner_b", overlap)).toBe(GuestSide.PARTNER_B);
  expect(inviteSideFromContext("shared", overlap)).toBe(GuestSide.SHARED);
  expect(inviteSideFromContext("all", overlap)).toBe(GuestSide.SHARED);
  expect(inviteSideFromContext("all", [LIST_TAG.PARTNER_A])).toBe(
    GuestSide.PARTNER_A,
  );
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

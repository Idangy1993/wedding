import { expect, test } from "vitest";
import { heuristicTags } from "@/lib/contacts/heuristics";

test("detects family, work, and army", () => {
  expect(heuristicTags({ note: "Family dinner" })).toContain("Family");
  expect(heuristicTags({ organization: "Work — Wix" })).toContain("Work");
  expect(heuristicTags({ organization: "IDF Reserve / miluim" })).toContain(
    "Army",
  );
});

test("detects Hebrew family", () => {
  expect(heuristicTags({ note: "משפחה מצד אמא" })).toContain("Family");
});

test("tags photographers and DJs as vendors", () => {
  const photo = heuristicTags({ organization: "Studio photographer" });
  expect(photo).toEqual(expect.arrayContaining(["Photographer", "Vendor"]));

  const dj = heuristicTags({ organization: "Wedding DJ" });
  expect(dj).toEqual(expect.arrayContaining(["DJ", "Vendor"]));
});

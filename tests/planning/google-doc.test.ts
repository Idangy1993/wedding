import { expect, test } from "vitest";
import { googleDocParseMessage, parseGoogleDocUrl } from "@/lib/planning/google-doc";

const ID = "abcdefghijklmnopqrstuvwxyz0123456789ABCD";

test("parses a Google Doc edit link", () => {
  const parsed = parseGoogleDocUrl(
    `https://docs.google.com/document/d/${ID}/edit?usp=sharing`,
  );
  expect(parsed?.id).toBe(ID);
  expect(parsed?.kind).toBe("document");
  expect(parsed?.published).toBe(false);
  expect(parsed?.editUrl).toBe(`https://docs.google.com/document/d/${ID}/edit`);
  expect(parsed?.embedUrl).toContain("rm=minimal");
});

test("parses a docs path with a user segment", () => {
  const parsed = parseGoogleDocUrl(
    `https://docs.google.com/document/u/0/d/${ID}/edit`,
  );
  expect(parsed?.id).toBe(ID);
});

test("parses view-only and preview Doc links", () => {
  expect(
    parseGoogleDocUrl(`https://docs.google.com/document/d/${ID}/view`)?.id,
  ).toBe(ID);
  expect(
    parseGoogleDocUrl(`https://docs.google.com/document/d/${ID}/preview`)?.id,
  ).toBe(ID);
});

test("parses a Google Sheet share link", () => {
  const parsed = parseGoogleDocUrl(
    `https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`,
  );
  expect(parsed?.id).toBe(ID);
  expect(parsed?.kind).toBe("spreadsheet");
  expect(parsed?.editUrl).toBe(
    `https://docs.google.com/spreadsheets/d/${ID}/edit`,
  );
});

test("parses a published-to-web Doc link", () => {
  const raw = `https://docs.google.com/document/d/e/2PACX-${ID}/pub`;
  const parsed = parseGoogleDocUrl(raw);
  expect(parsed?.published).toBe(true);
  expect(parsed?.kind).toBe("document");
  expect(parsed?.embedUrl).toContain("embedded=true");
  expect(googleDocParseMessage(raw)).toBe("");
});

test("parses a published-to-web Sheet link", () => {
  const parsed = parseGoogleDocUrl(
    `https://docs.google.com/spreadsheets/d/e/2PACX-${ID}/pubhtml`,
  );
  expect(parsed?.published).toBe(true);
  expect(parsed?.kind).toBe("spreadsheet");
});

test("parses a Drive open link", () => {
  const parsed = parseGoogleDocUrl(`https://drive.google.com/open?id=${ID}`);
  expect(parsed?.id).toBe(ID);
});

test("rejects non-Google URLs", () => {
  expect(parseGoogleDocUrl("https://example.com/doc")).toBeNull();
  expect(parseGoogleDocUrl("javascript:alert(1)")).toBeNull();
});

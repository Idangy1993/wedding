import { expect, test } from "vitest";
import { normalizePhone, normalizePhones, looksLikePhoneName } from "@/lib/contacts/phone";

test("normalizes Israeli mobiles with dashes and leading zero", () => {
  expect(normalizePhone("052-123-4567")).toBe("+972521234567");
  expect(normalizePhone("0521234567")).toBe("+972521234567");
  expect(normalizePhone("054-200-1001")).toBe("+972542001001");
});

test("normalizes 972 prefixes", () => {
  expect(normalizePhone("+972-50-555-0101")).toBe("+972505550101");
  expect(normalizePhone("972501234567")).toBe("+972501234567");
  expect(normalizePhone("00972501234567")).toBe("+972501234567");
});

test("normalizes Israeli landlines", () => {
  expect(normalizePhone("03-555-0000")).toBe("+97235550000");
  expect(normalizePhone("02-123-4567")).toBe("+97221234567");
});

test("keeps international numbers", () => {
  expect(normalizePhone("+1-415-555-0100")).toBe("+14155550100");
  expect(normalizePhone("+39 347 123 4567")).toBe("+393471234567");
});

test("returns null for empty or junk", () => {
  expect(normalizePhone("")).toBeNull();
  expect(normalizePhone("abc")).toBeNull();
  expect(normalizePhone("123")).toBeNull();
});

test("treats digit-only labels as phone names", () => {
  expect(looksLikePhoneName("052-123-4567")).toBe(true);
  expect(looksLikePhoneName("+972501234567")).toBe(true);
  expect(looksLikePhoneName("0501234567")).toBe(true);
  expect(looksLikePhoneName("Dana Levi")).toBe(false);
  expect(looksLikePhoneName("Studio 54")).toBe(false);
  expect(looksLikePhoneName("Dana Levi 054-303-4040")).toBe(false);
});

test("dedupes e164 while keeping original forms", () => {
  const result = normalizePhones(["052-111-2233", "0521112233", ""]);
  expect(result.original).toEqual(["052-111-2233", "0521112233"]);
  expect(result.e164).toEqual(["+972521112233"]);
});

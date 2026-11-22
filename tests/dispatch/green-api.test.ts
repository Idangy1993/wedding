import { expect, test } from "vitest";
import {
  e164ToChatId,
  instanceStateMessage,
} from "@/lib/dispatch/green-api";
import { resolveGuestPhone } from "@/lib/dispatch/send";

test("turns E.164 into a Green API chat id", () => {
  expect(e164ToChatId("+972501234567")).toBe("972501234567@c.us");
  expect(e164ToChatId("972501234567")).toBe("972501234567@c.us");
});

test("refuses a number that is not a phone", () => {
  expect(() => e164ToChatId("+1")).toThrow("Add a phone first.");
});

test("resolves contact phone before guest.phoneE164", () => {
  expect(
    resolveGuestPhone({
      phoneE164: "+972500000001",
      contactPhonesE164: ["+972501111111"],
    }),
  ).toBe("+972501111111");
  expect(
    resolveGuestPhone({
      phoneE164: "+972500000001",
      contactPhonesE164: [],
    }),
  ).toBe("+972500000001");
  expect(
    resolveGuestPhone({
      phoneE164: null,
      contactPhonesE164: [],
    }),
  ).toBeNull();
});

test("names each unauthorized instance state", () => {
  expect(instanceStateMessage("notAuthorized")).toBe(
    "WhatsApp is not connected. Scan the Green API QR.",
  );
  expect(instanceStateMessage("sleepMode")).toBe(
    "Turn the prepaid phone on. WhatsApp is asleep.",
  );
  expect(instanceStateMessage("blocked")).toBe(
    "This WhatsApp number is in trouble. Check Green API.",
  );
  expect(instanceStateMessage("starting")).toBe(
    "WhatsApp is starting. Wait a minute and retry.",
  );
});

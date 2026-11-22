import { GuestSide, RsvpStatus } from "@prisma/client";
import { expect, test } from "vitest";
import {
  coupleRsvpLabel,
  countRsvpStatuses,
  exportAttendingHeadcount,
  fillRsvpMessage,
  inviteSeatTotals,
  parseRsvpFilter,
  sumAllocatedSeats,
  personRsvpFromGuest,
  rsvpFilterToQuery,
  rsvpInviteSummary,
  rsvpStatusMatches,
} from "@/lib/people/rsvp";

test("parses RSVP query values and ignores junk", () => {
  expect(parseRsvpFilter(undefined)).toBe("all");
  expect(parseRsvpFilter("pending")).toBe("pending");
  expect(parseRsvpFilter("not_sent")).toBe("not_sent");
  expect(parseRsvpFilter("invite")).toBe("all");
  expect(rsvpFilterToQuery("all")).toBeNull();
  expect(rsvpFilterToQuery("attending")).toBe("attending");
});

test("matches a guest to the RSVP filter", () => {
  expect(rsvpStatusMatches(RsvpStatus.PENDING, "all")).toBe(true);
  expect(rsvpStatusMatches(RsvpStatus.PENDING, "pending")).toBe(true);
  expect(rsvpStatusMatches(RsvpStatus.PENDING, "attending")).toBe(false);
  expect(rsvpStatusMatches(null, "all")).toBe(true);
  expect(rsvpStatusMatches(null, "not_sent")).toBe(false);
});

test("labels statuses for the couple, not the CSV", () => {
  expect(coupleRsvpLabel(null)).toBeNull();
  expect(coupleRsvpLabel(RsvpStatus.NOT_SENT)).toBe("Not sent");
  expect(coupleRsvpLabel(RsvpStatus.PENDING)).toBe("Awaiting");
  expect(coupleRsvpLabel(RsvpStatus.ATTENDING)).toBe("Yes");
  expect(coupleRsvpLabel(RsvpStatus.DECLINED)).toBe("No");
  expect(coupleRsvpLabel(RsvpStatus.MAYBE)).toBe("Maybe");
});

test("counts RSVP chips from the current Invite list", () => {
  const counts = countRsvpStatuses([
    { rsvpStatus: RsvpStatus.NOT_SENT },
    { rsvpStatus: RsvpStatus.NOT_SENT },
    { rsvpStatus: RsvpStatus.PENDING },
    { rsvpStatus: RsvpStatus.ATTENDING },
    { rsvpStatus: null },
  ]);
  expect(counts.all).toBe(5);
  expect(counts.not_sent).toBe(2);
  expect(counts.pending).toBe(1);
  expect(counts.attending).toBe(1);
  expect(counts.declined).toBe(0);
});

test("uses the first (latest) RSVP response for meals and headcount", () => {
  const rsvp = personRsvpFromGuest({
    rsvpStatus: RsvpStatus.ATTENDING,
    rsvpResponses: [
      {
        headcount: 2,
        message: "Can't wait",
        meals: [
          {
            quantity: 1,
            guestLabel: "Dana",
            mealOption: { name: "Meat" },
          },
          {
            quantity: 1,
            guestLabel: "plus one",
            mealOption: { name: "Vegetarian" },
          },
        ],
      },
    ],
  });
  expect(rsvp.rsvpHeadcount).toBe(2);
  expect(rsvp.rsvpMessage).toBe("Can't wait");
  expect(rsvp.rsvpMeals).toEqual([
    { name: "Meat", quantity: 1, guestLabel: "Dana" },
    { name: "Vegetarian", quantity: 1, guestLabel: "plus one" },
  ]);
});

test("attending seats use latest headcount, invited seats use allocation", () => {
  const totals = inviteSeatTotals([
    {
      rsvpStatus: RsvpStatus.ATTENDING,
      rsvpHeadcount: 2,
      allocatedSeats: 2,
      side: GuestSide.PARTNER_A,
    },
    {
      rsvpStatus: RsvpStatus.PENDING,
      rsvpHeadcount: null,
      allocatedSeats: 4,
      side: GuestSide.PARTNER_B,
    },
    {
      rsvpStatus: RsvpStatus.ATTENDING,
      rsvpHeadcount: 1,
      allocatedSeats: 1,
      side: GuestSide.VENDOR,
    },
  ]);
  expect(totals.attending).toBe(2);
  expect(totals.invited).toBe(6);
});

test("household extras count once toward invited seats", () => {
  const totals = inviteSeatTotals([
    {
      rsvpStatus: RsvpStatus.PENDING,
      rsvpHeadcount: null,
      allocatedSeats: 1,
      side: GuestSide.PARTNER_A,
      householdId: "hh-1",
      householdSeats: 4,
    },
    {
      rsvpStatus: RsvpStatus.PENDING,
      rsvpHeadcount: null,
      allocatedSeats: 1,
      side: GuestSide.PARTNER_A,
      householdId: "hh-1",
      householdSeats: 4,
    },
    {
      rsvpStatus: RsvpStatus.PENDING,
      rsvpHeadcount: null,
      allocatedSeats: 1,
      side: GuestSide.PARTNER_B,
    },
  ]);
  expect(totals.invited).toBe(5);
});

test("formats the Invite header", () => {
  expect(
    rsvpInviteSummary({ attending: 12, invited: 48, hall: 180 }),
  ).toBe("12 attending · 48 seats · 180 hall");
  expect(
    rsvpInviteSummary({ attending: 12, invited: 48, hall: null }),
  ).toBe("12 attending · 48 seats");
});

test("sums allocated seats and skips vendors", () => {
  expect(
    sumAllocatedSeats([
      { allocatedSeats: 2, side: GuestSide.PARTNER_A },
      { allocatedSeats: 1, side: GuestSide.SHARED },
      { allocatedSeats: 4, side: GuestSide.VENDOR },
      { allocatedSeats: null, side: GuestSide.PARTNER_B },
    ]),
  ).toBe(3);
});

test("fills WhatsApp merge fields", () => {
  expect(
    fillRsvpMessage("Hi {{name}} — RSVP: {{rsvp_link}}", {
      name: "Dana Levi",
      rsvp_link: "http://localhost:3000/rsvp/abc",
    }),
  ).toBe("Hi Dana Levi — RSVP: http://localhost:3000/rsvp/abc");
});

test("export headcount is attending only", () => {
  expect(
    exportAttendingHeadcount({
      rsvpStatus: RsvpStatus.ATTENDING,
      rsvpHeadcount: 2,
      allocatedSeats: 3,
    }),
  ).toBe("2");
  expect(
    exportAttendingHeadcount({
      rsvpStatus: RsvpStatus.NOT_SENT,
      rsvpHeadcount: null,
      allocatedSeats: 2,
    }),
  ).toBe("");
});

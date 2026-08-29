import { RsvpStatus } from "@prisma/client";
import { expect, test } from "vitest";
import {
  rsvpExportFilename,
  rsvpLink,
  rsvpStatusLabel,
  toRsvpCsv,
} from "@/lib/people/export-rsvp";

test("builds an RSVP CSV the dispatcher can mail-merge", () => {
  const csv = toRsvpCsv([
    {
      name: "Dana Levi",
      phone: "+972521112233",
      email: "dana@example.com",
      seats: "2",
      headcount: "",
      side: "Maya",
      rsvp_link: "http://localhost:3000/rsvp/seed-token-dana-levi",
      rsvp_status: "not_sent",
    },
  ]);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain(
    "name,phone,email,seats,headcount,side,rsvp_link,rsvp_status",
  );
  expect(csv).toContain("Dana Levi");
  expect(csv).toContain("http://localhost:3000/rsvp/seed-token-dana-levi");
});

test("quotes commas and quotes in names", () => {
  const csv = toRsvpCsv([
    {
      name: 'Levi, "Dana"',
      phone: "",
      email: "",
      seats: "1",
      headcount: "",
      side: "",
      rsvp_link: "",
      rsvp_status: "",
    },
  ]);
  expect(csv).toContain('"Levi, ""Dana"""');
});

test("builds the public RSVP URL from the token", () => {
  expect(rsvpLink("http://localhost:3000/", "abc")).toBe(
    "http://localhost:3000/rsvp/abc",
  );
  expect(rsvpLink("http://localhost:3000", null)).toBe("");
});

test("maps RSVP status to the ceremony values", () => {
  expect(rsvpStatusLabel(RsvpStatus.ATTENDING)).toBe("attending");
  expect(rsvpStatusLabel(RsvpStatus.DECLINED)).toBe("declined");
  expect(rsvpStatusLabel(RsvpStatus.MAYBE)).toBe("maybe");
  expect(rsvpStatusLabel(null)).toBe("");
});

test("slugs a list name into a download filename", () => {
  expect(rsvpExportFilename("Mom’s list")).toBe("mom-s-list-rsvp.csv");
  expect(rsvpExportFilename("invite")).toBe("invite-rsvp.csv");
});

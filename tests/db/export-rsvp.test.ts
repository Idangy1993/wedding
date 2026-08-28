import { GuestSide } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createGuestFromName } from "@/lib/people/assign";
import { loadRsvpExport } from "@/lib/people/export-rsvp";
import { prisma } from "../setup";

test("exports invite guests with an RSVP link", async () => {
  const wedding = await prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Export Test",
      partnerAName: "Maya",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
  const guest = await createGuestFromName(prisma, {
    weddingId: wedding.id,
    displayName: "Aunt Shira",
    givenName: "Shira",
    familyName: null,
    side: GuestSide.PARTNER_A,
  });

  const { rows, filename } = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: "http://localhost:3000",
    partnerAName: "Maya",
    partnerBName: "Noam",
    side: "invite",
  });

  expect(filename).toBe("invite-rsvp.csv");
  expect(rows).toHaveLength(1);
  expect(rows[0]?.name).toBe("Aunt Shira");
  expect(rows[0]?.side).toBe("Maya");
  expect(rows[0]?.seats).toBe("1");
  expect(rows[0]?.rsvp_link).toBe(
    `http://localhost:3000/rsvp/${guest.rsvpToken}`,
  );
  expect(rows[0]?.rsvp_status).toBe("not_sent");
});

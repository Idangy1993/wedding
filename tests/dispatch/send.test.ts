import {
  DispatchStatus,
  GuestSide,
  MessageChannel,
  PipelineStatus,
  RsvpStatus,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { GreenApiClient } from "@/lib/dispatch/green-api";
import {
  BULK_SEND_LIMIT,
  sendWhatsAppToGuest,
  sendWhatsAppToGuests,
} from "@/lib/dispatch/send";
import { prisma } from "../setup";

process.env.APP_URL = "http://localhost:3000";

function fakeClient(
  input: {
    state?: string;
    fail?: boolean;
    sent?: string[];
  } = {},
): GreenApiClient {
  return {
    async getStateInstance() {
      return input.state ?? "authorized";
    },
    async sendMessage(message) {
      if (input.fail) {
        throw new Error("Green API is down.");
      }
      input.sent?.push(message.chatId);
      return { idMessage: `id-${input.sent?.length ?? 1}` };
    },
  };
}

async function seedWedding() {
  return prisma.wedding.create({
    data: {
      ownerId: randomUUID(),
      title: "Dispatch Test",
      partnerAName: "Idan",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00Z"),
    },
  });
}

async function seedGuest(
  weddingId: string,
  input: {
    name?: string;
    phone?: string | null;
    contactPhone?: string | null;
    status?: RsvpStatus;
  } = {},
) {
  const contact = input.contactPhone
    ? await prisma.contact.create({
        data: {
          weddingId,
          fullName: input.name ?? "Dana Levi",
          phonesE164: [input.contactPhone],
          phonesOriginal: [input.contactPhone],
          fingerprint: `dispatch-${randomUUID()}`,
        },
      })
    : null;
  return prisma.guest.create({
    data: {
      weddingId,
      contactId: contact?.id ?? null,
      displayName: input.name ?? "Dana Levi",
      phoneE164: input.phone === undefined ? "+972501111111" : input.phone,
      side: GuestSide.PARTNER_A,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpStatus: input.status ?? RsvpStatus.NOT_SENT,
      rsvpToken: randomUUID(),
    },
  });
}

test("queues WhatsApp and marks NOT_SENT as PENDING", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id);
  await prisma.messageTemplate.create({
    data: {
      weddingId: wedding.id,
      name: "RSVP invite",
      channel: MessageChannel.WHATSAPP,
      body: "Hi {{name}} — RSVP: {{rsvp_link}}",
      isDefault: true,
    },
  });

  const result = await sendWhatsAppToGuest(prisma, {
    weddingId: wedding.id,
    guestId: guest.id,
    client: fakeClient(),
  });

  expect(result.status).toBe(DispatchStatus.SENT);
  expect(result.rsvpStatus).toBe(RsvpStatus.PENDING);
  const stored = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(stored?.rsvpStatus).toBe(RsvpStatus.PENDING);
  const log = await prisma.dispatchLog.findFirst({
    where: { guestId: guest.id },
  });
  expect(log?.status).toBe(DispatchStatus.SENT);
  expect(log?.toAddress).toBe("+972501111111");
  expect(log?.bodyRendered).toBe(
    `Hi Dana Levi — RSVP: http://localhost:3000/rsvp/${guest.rsvpToken}`,
  );
  expect(log?.providerMessageId).toBeTruthy();
  expect(log?.sentAt).toBeTruthy();
});

test("uses the contact phone when guest.phoneE164 is empty", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id, {
    phone: null,
    contactPhone: "+972502222222",
  });
  const sent: string[] = [];
  await sendWhatsAppToGuest(prisma, {
    weddingId: wedding.id,
    guestId: guest.id,
    client: fakeClient({ sent }),
  });
  expect(sent).toEqual(["972502222222@c.us"]);
  const log = await prisma.dispatchLog.findFirst({
    where: { guestId: guest.id },
  });
  expect(log?.toAddress).toBe("+972502222222");
});

test("skips a guest with no phone and does not write a log", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id, { phone: null });
  await expect(
    sendWhatsAppToGuest(prisma, {
      weddingId: wedding.id,
      guestId: guest.id,
      client: fakeClient(),
    }),
  ).rejects.toThrow("Add a phone first.");
  expect(await prisma.dispatchLog.count({ where: { guestId: guest.id } })).toBe(
    0,
  );
  const stored = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(stored?.rsvpStatus).toBe(RsvpStatus.NOT_SENT);
});

test("refuses send when the instance is not authorized", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id);
  await expect(
    sendWhatsAppToGuest(prisma, {
      weddingId: wedding.id,
      guestId: guest.id,
      client: fakeClient({ state: "notAuthorized" }),
    }),
  ).rejects.toThrow("WhatsApp is not connected. Scan the Green API QR.");
  expect(await prisma.dispatchLog.count({ where: { guestId: guest.id } })).toBe(
    0,
  );
});

test("failed send stays NOT_SENT and logs FAILED", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id);
  await expect(
    sendWhatsAppToGuest(prisma, {
      weddingId: wedding.id,
      guestId: guest.id,
      client: fakeClient({ fail: true }),
    }),
  ).rejects.toThrow("Green API is down.");
  const stored = await prisma.guest.findUnique({ where: { id: guest.id } });
  expect(stored?.rsvpStatus).toBe(RsvpStatus.NOT_SENT);
  const log = await prisma.dispatchLog.findFirst({
    where: { guestId: guest.id },
  });
  expect(log?.status).toBe(DispatchStatus.FAILED);
  expect(log?.error).toBe("Green API is down.");
});

test("does not re-send ATTENDING without sendAgain", async () => {
  const wedding = await seedWedding();
  const guest = await seedGuest(wedding.id, {
    status: RsvpStatus.ATTENDING,
  });
  await expect(
    sendWhatsAppToGuest(prisma, {
      weddingId: wedding.id,
      guestId: guest.id,
      client: fakeClient(),
    }),
  ).rejects.toThrow("This person was already sent. Use Send again.");
});

test("bulk send caps at 25 and leaves the rest", async () => {
  const wedding = await seedWedding();
  const guests = [];
  for (let i = 0; i < BULK_SEND_LIMIT + 2; i += 1) {
    guests.push(
      await seedGuest(wedding.id, {
        name: `Guest ${i}`,
        phone: `+97250111${String(i).padStart(4, "0")}`,
      }),
    );
  }
  const noPhone = await seedGuest(wedding.id, {
    name: "No Phone",
    phone: null,
  });
  const result = await sendWhatsAppToGuests(prisma, {
    weddingId: wedding.id,
    guestIds: [...guests.map((row) => row.id), noPhone.id],
    client: fakeClient(),
  });
  expect(result.sent).toHaveLength(BULK_SEND_LIMIT);
  expect(result.remaining).toBe(2);
  expect(result.skipped).toBe(1);
  expect(
    await prisma.guest.count({
      where: { weddingId: wedding.id, rsvpStatus: RsvpStatus.PENDING },
    }),
  ).toBe(BULK_SEND_LIMIT);
});

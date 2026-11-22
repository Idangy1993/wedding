import {
  DispatchStatus,
  MessageChannel,
  PipelineStatus,
  RsvpStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  assertInstanceAuthorized,
  createGreenApiClient,
  e164ToChatId,
  type GreenApiClient,
} from "@/lib/dispatch/green-api";
import { getEnv, isWhatsAppConfigured, requireAppUrl } from "@/lib/env";
import { rsvpLink } from "@/lib/people/export-rsvp";
import {
  DEFAULT_WHATSAPP_RSVP,
  fillRsvpMessage,
  markRsvpSent,
} from "@/lib/people/rsvp";

export const BULK_SEND_LIMIT = 25;

export function resolveGuestPhone(input: {
  phoneE164: string | null;
  contactPhonesE164: string[];
}): string | null {
  return input.contactPhonesE164[0] ?? input.phoneE164;
}

export type SendWhatsAppResult = {
  guestId: string;
  displayName: string;
  status: DispatchStatus;
  rsvpStatus: RsvpStatus;
  error: string | null;
};

export type BulkWhatsAppResult = {
  sent: SendWhatsAppResult[];
  failed: SendWhatsAppResult[];
  skipped: number;
  remaining: number;
};

function requireWhatsAppClient(client?: GreenApiClient): GreenApiClient {
  if (client) {
    return client;
  }
  if (!isWhatsAppConfigured()) {
    throw new Error("WhatsApp send is not configured.");
  }
  return createGreenApiClient();
}

async function loadWhatsAppTemplate(
  db: PrismaClient,
  weddingId: string,
  body?: string,
) {
  const existing = await db.messageTemplate.findFirst({
    where: { weddingId, channel: MessageChannel.WHATSAPP },
    orderBy: { isDefault: "desc" },
    select: { id: true, body: true },
  });
  if (body !== undefined) {
    const nextBody = body.trim() || DEFAULT_WHATSAPP_RSVP;
    if (existing) {
      return db.messageTemplate.update({
        where: { id: existing.id },
        data: { body: nextBody },
        select: { id: true, body: true },
      });
    }
    return db.messageTemplate.create({
      data: {
        weddingId,
        name: "RSVP invite",
        channel: MessageChannel.WHATSAPP,
        body: nextBody,
        isDefault: true,
      },
      select: { id: true, body: true },
    });
  }
  return existing;
}

export async function saveWhatsAppTemplate(
  db: PrismaClient,
  input: { weddingId: string; body: string },
) {
  return loadWhatsAppTemplate(db, input.weddingId, input.body);
}

async function sendOne(
  db: PrismaClient,
  input: {
    weddingId: string;
    guestId: string;
    origin: string;
    template: { id: string; body: string } | null;
    sendAgain: boolean;
    client: GreenApiClient;
  },
): Promise<SendWhatsAppResult> {
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: {
      id: true,
      displayName: true,
      phoneE164: true,
      rsvpToken: true,
      rsvpStatus: true,
      pipelineStatus: true,
      contact: { select: { phonesE164: true } },
    },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }

  const phone = resolveGuestPhone({
    phoneE164: guest.phoneE164,
    contactPhonesE164: guest.contact?.phonesE164 ?? [],
  });
  if (!phone) {
    throw new Error("Add a phone first.");
  }
  if (!guest.rsvpToken) {
    throw new Error("This person has no RSVP link.");
  }
  if (
    !input.sendAgain &&
    guest.rsvpStatus !== RsvpStatus.NOT_SENT
  ) {
    throw new Error("This person was already sent. Use Send again.");
  }

  const bodyRendered = fillRsvpMessage(
    input.template?.body ?? DEFAULT_WHATSAPP_RSVP,
    {
      name: guest.displayName,
      rsvp_link: rsvpLink(input.origin, guest.rsvpToken),
    },
  );

  const log = await db.dispatchLog.create({
    data: {
      weddingId: input.weddingId,
      guestId: guest.id,
      templateId: input.template?.id ?? null,
      channel: MessageChannel.WHATSAPP,
      toAddress: phone,
      bodyRendered,
      status: DispatchStatus.QUEUED,
    },
    select: { id: true },
  });

  try {
    const sent = await input.client.sendMessage({
      chatId: e164ToChatId(phone),
      message: bodyRendered,
    });
    await db.dispatchLog.update({
      where: { id: log.id },
      data: {
        status: DispatchStatus.SENT,
        providerMessageId: sent.idMessage,
        sentAt: new Date(),
      },
    });
    const marked = await markRsvpSent(db, {
      weddingId: input.weddingId,
      guestId: guest.id,
    });
    return {
      guestId: guest.id,
      displayName: guest.displayName,
      status: DispatchStatus.SENT,
      rsvpStatus: marked.rsvpStatus,
      error: null,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not send WhatsApp.";
    await db.dispatchLog.update({
      where: { id: log.id },
      data: {
        status: DispatchStatus.FAILED,
        error: message,
      },
    });
    return {
      guestId: guest.id,
      displayName: guest.displayName,
      status: DispatchStatus.FAILED,
      rsvpStatus: guest.rsvpStatus,
      error: message,
    };
  }
}

export async function sendWhatsAppToGuest(
  db: PrismaClient,
  input: {
    weddingId: string;
    guestId: string;
    sendAgain?: boolean;
    templateBody?: string;
    client?: GreenApiClient;
  },
): Promise<SendWhatsAppResult> {
  const client = requireWhatsAppClient(input.client);
  await assertInstanceAuthorized(client);
  const origin = requireAppUrl(getEnv());
  const template = await loadWhatsAppTemplate(
    db,
    input.weddingId,
    input.templateBody,
  );
  const result = await sendOne(db, {
    weddingId: input.weddingId,
    guestId: input.guestId,
    origin,
    template,
    sendAgain: input.sendAgain ?? false,
    client,
  });
  if (result.status === DispatchStatus.FAILED) {
    throw new Error(result.error ?? "Could not send WhatsApp.");
  }
  return result;
}

export async function sendWhatsAppToGuests(
  db: PrismaClient,
  input: {
    weddingId: string;
    guestIds: string[];
    templateBody?: string;
    client?: GreenApiClient;
  },
): Promise<BulkWhatsAppResult> {
  if (input.guestIds.length === 0) {
    throw new Error("Select at least one person.");
  }

  const client = requireWhatsAppClient(input.client);
  await assertInstanceAuthorized(client);
  const origin = requireAppUrl(getEnv());
  const template = await loadWhatsAppTemplate(
    db,
    input.weddingId,
    input.templateBody,
  );

  const uniqueIds = [...new Set(input.guestIds)];
  const guests = await db.guest.findMany({
    where: {
      weddingId: input.weddingId,
      id: { in: uniqueIds },
      pipelineStatus: PipelineStatus.INVITE,
    },
    select: {
      id: true,
      displayName: true,
      phoneE164: true,
      rsvpToken: true,
      rsvpStatus: true,
      contact: { select: { phonesE164: true } },
    },
  });
  const byId = new Map(guests.map((guest) => [guest.id, guest]));

  const ready: string[] = [];
  let skipped = 0;
  for (const id of uniqueIds) {
    const guest = byId.get(id);
    if (!guest || guest.rsvpStatus !== RsvpStatus.NOT_SENT) {
      skipped += 1;
      continue;
    }
    const phone = resolveGuestPhone({
      phoneE164: guest.phoneE164,
      contactPhonesE164: guest.contact?.phonesE164 ?? [],
    });
    if (!phone || !guest.rsvpToken) {
      skipped += 1;
      continue;
    }
    ready.push(guest.id);
  }

  const batch = ready.slice(0, BULK_SEND_LIMIT);
  const remaining = ready.length - batch.length;
  const sent: SendWhatsAppResult[] = [];
  const failed: SendWhatsAppResult[] = [];

  for (const guestId of batch) {
    const result = await sendOne(db, {
      weddingId: input.weddingId,
      guestId,
      origin,
      template,
      sendAgain: false,
      client,
    });
    if (result.status === DispatchStatus.SENT) {
      sent.push(result);
    } else {
      failed.push(result);
    }
  }

  return { sent, failed, skipped, remaining };
}

import {
  GuestSide,
  PipelineStatus,
  type PrismaClient,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import {
  LIST_TAG,
  setListTag,
  sideFromListTags,
} from "@/lib/contacts/import-label";

export type TriageResult = {
  contactId: string;
  previousStatus: PipelineStatus;
  createdGuestId: string | null;
  nextStatus: PipelineStatus;
};

function shouldPromote(status: PipelineStatus): boolean {
  return status === PipelineStatus.INVITE || status === PipelineStatus.MAYBE;
}

function isAssignableSide(
  side: GuestSide | null | undefined,
): side is GuestSide {
  return (
    side === GuestSide.PARTNER_A ||
    side === GuestSide.PARTNER_B ||
    side === GuestSide.SHARED
  );
}

export async function applyPipelineDecision(
  db: PrismaClient,
  input: {
    contactId: string;
    nextStatus: PipelineStatus;
    side?: GuestSide;
    keepListTags?: boolean;
  },
): Promise<TriageResult> {
  const contact = await db.contact.findUnique({
    where: { id: input.contactId },
    include: { guest: { select: { id: true, side: true } } },
  });
  if (!contact) {
    throw new Error("Contact not found.");
  }

  const previousStatus = contact.pipelineStatus;
  let createdGuestId: string | null = null;
  const taggedSide = sideFromListTags(contact.heuristicTags);
  const overlap =
    contact.heuristicTags.includes(LIST_TAG.PARTNER_A) &&
    contact.heuristicTags.includes(LIST_TAG.PARTNER_B);
  const nextSide =
    (isAssignableSide(input.side) ? input.side : null) ??
    (overlap ? GuestSide.SHARED : taggedSide) ??
    (contact.guest && isAssignableSide(contact.guest.side)
      ? contact.guest.side
      : GuestSide.SHARED);

  await db.contact.update({
    where: { id: contact.id },
    data: {
      pipelineStatus: input.nextStatus,
      ...(shouldPromote(input.nextStatus) && !input.keepListTags
        ? { heuristicTags: setListTag(contact.heuristicTags, nextSide) }
        : {}),
    },
  });

  if (shouldPromote(input.nextStatus)) {
    if (!contact.guest) {
      const guest = await db.guest.create({
        data: {
          weddingId: contact.weddingId,
          contactId: contact.id,
          displayName: contact.fullName,
          givenName: contact.givenName,
          familyName: contact.familyName,
          phoneE164: contact.phonesE164[0] ?? null,
          email: contact.emails[0] ?? null,
          pipelineStatus: input.nextStatus,
          side: nextSide,
          rsvpToken: randomUUID(),
        },
        select: { id: true },
      });
      createdGuestId = guest.id;
    } else {
      await db.guest.update({
        where: { id: contact.guest.id },
        data: {
          pipelineStatus: input.nextStatus,
          ...(!input.keepListTags && nextSide ? { side: nextSide } : {}),
        },
      });
    }
  } else if (contact.guest) {
    await db.guest.update({
      where: { id: contact.guest.id },
      data: { pipelineStatus: input.nextStatus },
    });
  }

  return {
    contactId: contact.id,
    previousStatus,
    createdGuestId,
    nextStatus: input.nextStatus,
  };
}

export async function undoPipelineDecision(
  db: PrismaClient,
  input: {
    contactId: string;
    previousStatus: PipelineStatus;
    createdGuestId: string | null;
  },
): Promise<void> {
  await db.contact.update({
    where: { id: input.contactId },
    data: { pipelineStatus: input.previousStatus },
  });

  if (input.createdGuestId) {
    await db.guest.delete({ where: { id: input.createdGuestId } });
    return;
  }

  const contact = await db.contact.findUnique({
    where: { id: input.contactId },
    include: { guest: { select: { id: true } } },
  });
  if (contact?.guest) {
    await db.guest.update({
      where: { id: contact.guest.id },
      data: { pipelineStatus: input.previousStatus },
    });
  }
}

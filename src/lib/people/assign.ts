import { GuestSide, PipelineStatus, Prisma, type PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { applyPipelineDecision } from "@/lib/contacts/triage";
import { personDisplayName } from "@/lib/contacts/assemble";
import {
  isQuickTag,
  listTagFromSide,
  LIST_TAG_VALUES,
  toggleTag,
  type QuickTag,
} from "@/lib/contacts/import-label";
import {
  isAssignableSide,
  type AssignableSide,
} from "@/lib/people/sides";
import type { NameListDecision } from "@/lib/names/types";

export async function assignContactToSide(
  db: PrismaClient,
  input: { contactId: string; side: AssignableSide },
) {
  if (!isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }
  return applyPipelineDecision(db, {
    contactId: input.contactId,
    nextStatus: PipelineStatus.INVITE,
    side: input.side,
  });
}

export async function createGuestFromName(
  db: PrismaClient,
  input: {
    weddingId: string;
    displayName: string;
    givenName?: string | null;
    familyName?: string | null;
    side: AssignableSide;
    allocatedSeats?: number;
  },
) {
  if (!isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }
  const displayName = personDisplayName({
    fullName: input.displayName,
    givenName: input.givenName,
    familyName: input.familyName,
  });
  if (displayName === "No name") {
    throw new Error("Add a name before inviting.");
  }
  const allocatedSeats = input.allocatedSeats ?? 1;
  if (!Number.isInteger(allocatedSeats) || allocatedSeats < 1) {
    throw new Error("Seats must be at least 1.");
  }

  return db.guest.create({
    data: {
      weddingId: input.weddingId,
      contactId: null,
      displayName,
      givenName: input.givenName?.trim() || null,
      familyName: input.familyName?.trim() || null,
      pipelineStatus: PipelineStatus.INVITE,
      side: input.side,
      allocatedSeats,
      rsvpToken: randomUUID(),
    },
  });
}

export async function confirmNameList(
  db: PrismaClient,
  input: {
    weddingId: string;
    side: AssignableSide;
    decisions: NameListDecision[];
  },
) {
  if (!isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }

  const claimedContacts = new Set<string>();
  const claimedGuests = new Set<string>();
  let invitedCount = 0;
  let addedCount = 0;
  let skippedCount = 0;
  let alreadyInvitedCount = 0;

  for (const decision of input.decisions) {
    if (decision.kind === "skip") {
      skippedCount += 1;
      continue;
    }
    if (decision.kind === "already_invited") {
      alreadyInvitedCount += 1;
      continue;
    }
    if (decision.kind === "add") {
      await createGuestFromName(db, {
        weddingId: input.weddingId,
        displayName: decision.displayName,
        givenName: decision.givenName,
        familyName: decision.familyName,
        side: input.side,
        allocatedSeats: decision.allocatedSeats,
      });
      addedCount += 1;
      continue;
    }
    if (decision.kind === "match") {
      if (claimedContacts.has(decision.contactId)) {
        throw new Error("That person is already matched on this list.");
      }
      const owned = await db.contact.findFirst({
        where: { id: decision.contactId, weddingId: input.weddingId },
        select: { id: true },
      });
      if (!owned) {
        throw new Error("Contact not found.");
      }
      claimedContacts.add(decision.contactId);
      await applyPipelineDecision(db, {
        contactId: decision.contactId,
        nextStatus: PipelineStatus.INVITE,
        side: input.side,
      });
      invitedCount += 1;
      continue;
    }

    if (claimedGuests.has(decision.guestId)) {
      throw new Error("That person is already matched on this list.");
    }
    const guest = await db.guest.findFirst({
      where: { id: decision.guestId, weddingId: input.weddingId },
      select: { id: true, contactId: true },
    });
    if (!guest) {
      throw new Error("Guest not found.");
    }
    claimedGuests.add(decision.guestId);
    await db.guest.update({
      where: { id: guest.id },
      data: {
        pipelineStatus: PipelineStatus.INVITE,
        side: input.side,
      },
    });
    if (guest.contactId) {
      claimedContacts.add(guest.contactId);
      await db.contact.update({
        where: { id: guest.contactId },
        data: { pipelineStatus: PipelineStatus.INVITE },
      });
    }
    invitedCount += 1;
  }

  return { invitedCount, addedCount, skippedCount, alreadyInvitedCount };
}

export async function triageContact(
  db: PrismaClient,
  input: {
    contactId: string;
    nextStatus: typeof PipelineStatus.INVITE | typeof PipelineStatus.MAYBE;
    side?: AssignableSide;
  },
) {
  return applyPipelineDecision(db, {
    contactId: input.contactId,
    nextStatus: input.nextStatus,
    side: input.side,
  });
}

export async function excludeContact(
  db: PrismaClient,
  input: { contactId: string },
) {
  return applyPipelineDecision(db, {
    contactId: input.contactId,
    nextStatus: PipelineStatus.EXCLUDE,
  });
}

export async function excludeGuest(
  db: PrismaClient,
  input: { guestId: string; weddingId: string },
) {
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true, contactId: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  await db.guest.update({
    where: { id: guest.id },
    data: { pipelineStatus: PipelineStatus.EXCLUDE },
  });
  if (guest.contactId) {
    await db.contact.update({
      where: { id: guest.contactId },
      data: { pipelineStatus: PipelineStatus.EXCLUDE },
    });
  }
}

export async function changeGuestSide(
  db: PrismaClient,
  input: { guestId: string; weddingId: string; side: AssignableSide },
) {
  if (!isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  return db.guest.update({
    where: { id: guest.id },
    data: { side: input.side },
  });
}

export async function updateGuestAllocation(
  db: PrismaClient,
  input: {
    guestId: string;
    weddingId: string;
    allocatedSeats: number;
    plusOnesAllowed: number;
  },
) {
  if (!Number.isInteger(input.allocatedSeats) || input.allocatedSeats < 1) {
    throw new Error("Seats must be at least 1.");
  }
  if (!Number.isInteger(input.plusOnesAllowed) || input.plusOnesAllowed < 0) {
    throw new Error("Plus-ones cannot be negative.");
  }
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  return db.guest.update({
    where: { id: guest.id },
    data: {
      allocatedSeats: input.allocatedSeats,
      plusOnesAllowed: input.plusOnesAllowed,
    },
  });
}

export async function bulkUpdateGuests(
  db: PrismaClient,
  input: {
    weddingId: string;
    guestIds: string[];
    side?: AssignableSide;
    allocatedSeats?: number;
  },
) {
  if (input.guestIds.length === 0) {
    throw new Error("Select at least one person.");
  }
  if (input.side && !isAssignableSide(input.side)) {
    throw new Error("Pick who these people belong with.");
  }
  if (
    input.allocatedSeats !== undefined &&
    (!Number.isInteger(input.allocatedSeats) || input.allocatedSeats < 1)
  ) {
    throw new Error("Seats must be at least 1.");
  }

  const owned = await db.guest.findMany({
    where: { weddingId: input.weddingId, id: { in: input.guestIds } },
    select: { id: true, rsvpToken: true },
  });
  if (owned.length !== input.guestIds.length) {
    throw new Error("Guest not found.");
  }

  const tokens = owned.map((row) => row.rsvpToken);
  if (new Set(tokens).size !== tokens.length) {
    throw new Error("RSVP tokens must stay unique.");
  }

  return db.guest.updateMany({
    where: { weddingId: input.weddingId, id: { in: input.guestIds } },
    data: {
      ...(input.side ? { side: input.side } : {}),
      ...(input.allocatedSeats !== undefined
        ? { allocatedSeats: input.allocatedSeats }
        : {}),
    },
  });
}

export function togetherCount(
  sides: Array<{ side: GuestSide }>,
): { partnerA: number; partnerB: number; shared: number; together: number } {
  let partnerA = 0;
  let partnerB = 0;
  let shared = 0;
  for (const row of sides) {
    if (row.side === GuestSide.PARTNER_A) {
      partnerA += 1;
    } else if (row.side === GuestSide.PARTNER_B) {
      partnerB += 1;
    } else if (row.side === GuestSide.SHARED) {
      shared += 1;
    }
  }
  return {
    partnerA,
    partnerB,
    shared,
    together: partnerA + partnerB + shared,
  };
}

export async function setPeopleListOwner(
  db: PrismaClient,
  input: {
    weddingId: string;
    contactIds: string[];
    guestIds: string[];
    side: AssignableSide;
  },
): Promise<void> {
  if (!isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }
  const nextTag = listTagFromSide(input.side);
  if (!nextTag) {
    throw new Error("Pick who this person belongs with.");
  }
  const guestIds = [...new Set(input.guestIds)];
  const contactIds = new Set(input.contactIds);
  if (contactIds.size === 0 && guestIds.length === 0) {
    throw new Error("Select at least one person.");
  }

  const listTags = Prisma.join(
    LIST_TAG_VALUES.map((tag) => Prisma.sql`${tag}`),
  );

  await db.$transaction(async (tx) => {
    if (guestIds.length > 0) {
      const guests = await tx.guest.findMany({
        where: { weddingId: input.weddingId, id: { in: guestIds } },
        select: { id: true, contactId: true },
      });
      if (guests.length !== guestIds.length) {
        throw new Error("Guest not found.");
      }
      await tx.guest.updateMany({
        where: { weddingId: input.weddingId, id: { in: guestIds } },
        data: { side: input.side },
      });
      for (const guest of guests) {
        if (guest.contactId) {
          contactIds.add(guest.contactId);
        }
      }
    }

    if (contactIds.size === 0) {
      return;
    }

    const ids = [...contactIds];
    const updated = await tx.$executeRaw`
      UPDATE contacts
      SET heuristic_tags =
        ARRAY(
          SELECT t
          FROM unnest(heuristic_tags) AS t
          WHERE t NOT IN (${listTags})
        ) || ARRAY[${nextTag}]::text[]
      WHERE wedding_id = ${input.weddingId}::uuid
        AND id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
    `;
    if (Number(updated) !== ids.length) {
      throw new Error("Contact not found.");
    }
  });
}

export async function toggleContactTag(
  db: PrismaClient,
  input: { contactId: string; weddingId: string; tag: QuickTag },
): Promise<string[]> {
  if (!isQuickTag(input.tag)) {
    throw new Error("Pick Family, Work, or Friend.");
  }
  const contact = await db.contact.findFirst({
    where: { id: input.contactId, weddingId: input.weddingId },
    select: { heuristicTags: true },
  });
  if (!contact) {
    throw new Error("Contact not found.");
  }
  const next = toggleTag(contact.heuristicTags, input.tag);
  await db.contact.update({
    where: { id: input.contactId },
    data: { heuristicTags: next },
  });
  return next;
}

export async function setGuestPipeline(
  db: PrismaClient,
  input: {
    guestId: string;
    weddingId: string;
    pipeline: typeof PipelineStatus.INVITE | typeof PipelineStatus.MAYBE;
  },
): Promise<void> {
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId },
    select: { id: true, contactId: true },
  });
  if (!guest) {
    throw new Error("Guest not found.");
  }
  await db.guest.update({
    where: { id: guest.id },
    data: { pipelineStatus: input.pipeline },
  });
  if (guest.contactId) {
    await db.contact.update({
      where: { id: guest.contactId },
      data: { pipelineStatus: input.pipeline },
    });
  }
}

export async function bulkTriagePeople(
  db: PrismaClient,
  input: {
    weddingId: string;
    contactIds: string[];
    guestIds: string[];
    next: "INVITE" | "MAYBE" | "EXCLUDE";
  },
): Promise<void> {
  if (input.contactIds.length === 0 && input.guestIds.length === 0) {
    throw new Error("Select at least one person.");
  }

  for (const contactId of input.contactIds) {
    const owned = await db.contact.findFirst({
      where: { id: contactId, weddingId: input.weddingId },
      select: { id: true },
    });
    if (!owned) {
      throw new Error("Contact not found.");
    }
    if (input.next === "EXCLUDE") {
      await excludeContact(db, { contactId });
    } else {
      await triageContact(db, {
        contactId,
        nextStatus:
          input.next === "MAYBE"
            ? PipelineStatus.MAYBE
            : PipelineStatus.INVITE,
      });
    }
  }

  for (const guestId of input.guestIds) {
    if (input.next === "EXCLUDE") {
      await excludeGuest(db, { guestId, weddingId: input.weddingId });
    } else {
      await setGuestPipeline(db, {
        guestId,
        weddingId: input.weddingId,
        pipeline:
          input.next === "MAYBE"
            ? PipelineStatus.MAYBE
            : PipelineStatus.INVITE,
      });
    }
  }
}

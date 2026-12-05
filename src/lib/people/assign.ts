import { GuestSide, PipelineStatus, Prisma, type PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { applyPipelineDecision } from "@/lib/contacts/triage";
import { assembleContact, personDisplayName } from "@/lib/contacts/assemble";
import { contactFingerprint } from "@/lib/contacts/fingerprint";
import { normalizePhone, normalizePhones } from "@/lib/contacts/phone";
import {
  addImportTag,
  addListTag,
  hasImportTag,
  isQuickTag,
  listTagFromSide,
  LIST_TAG_VALUES,
  toggleTag,
  type QuickTag,
} from "@/lib/contacts/import-label";
import {
  createNameListImport,
  stampContactOnImport,
} from "@/lib/contacts/imported-lists";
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
    householdId?: string | null;
    phone?: string;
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
  const phoneInput = input.phone?.trim() ?? "";
  let phoneE164: string | null = null;
  if (phoneInput) {
    phoneE164 = normalizePhone(phoneInput);
    if (!phoneE164) {
      throw new Error("Could not read that phone.");
    }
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
      householdId: input.householdId ?? null,
      phoneE164,
    },
  });
}

export async function confirmNameList(
  db: PrismaClient,
  input: {
    weddingId: string;
    side: AssignableSide | null;
    nickname: string;
    decisions: NameListDecision[];
    existingImportId?: string;
    nextStatus?: typeof PipelineStatus.INVITE | typeof PipelineStatus.MAYBE;
  },
) {
  const namedOnly = !input.side;
  if (input.side && !isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }
  if (namedOnly && !input.existingImportId) {
    throw new Error("Pick who this person belongs with.");
  }
  const nextStatus = input.nextStatus ?? PipelineStatus.INVITE;

  const kept = input.decisions.filter((decision) => decision.kind !== "skip");
  const record = input.existingImportId
    ? await db.contactImport.findFirst({
        where: { id: input.existingImportId, weddingId: input.weddingId },
      })
    : await createNameListImport(db, {
        weddingId: input.weddingId,
        nickname: input.nickname,
        rowCount: kept.length,
        createdCount: input.decisions.filter((decision) => decision.kind === "add")
          .length,
        duplicateCount: input.decisions.filter(
          (decision) => decision.kind === "already_invited",
        ).length,
      });
  if (!record) {
    throw new Error("List not found.");
  }
  const listId = record.id;

  const claimedContacts = new Set<string>();
  const claimedGuests = new Set<string>();
  let invitedCount = 0;
  let addedCount = 0;
  let skippedCount = 0;
  let alreadyInvitedCount = 0;

  async function attachAndPromote(contactId: string) {
    if (claimedContacts.has(contactId)) {
      throw new Error("That person is already matched on this list.");
    }
    claimedContacts.add(contactId);
    await stampContactOnImport(db, {
      contactId,
      weddingId: input.weddingId,
      importId: listId,
      ...(input.side ? { side: input.side } : {}),
    });
    const contact = await db.contact.findUnique({
      where: { id: contactId },
      select: {
        pipelineStatus: true,
        guest: { select: { pipelineStatus: true } },
      },
    });
    if (!contact) {
      throw new Error("Contact not found.");
    }
    const current =
      contact.guest?.pipelineStatus ?? contact.pipelineStatus;
    if (current === PipelineStatus.INVITE) {
      return;
    }
    await applyPipelineDecision(db, {
      contactId,
      nextStatus,
      ...(input.side ? { side: input.side } : { keepListTags: true }),
    });
  }

  for (const decision of input.decisions) {
    if (decision.kind === "skip") {
      skippedCount += 1;
      continue;
    }
    if (decision.kind === "already_invited") {
      alreadyInvitedCount += 1;
      if (decision.contactId) {
        await stampContactOnImport(db, {
          contactId: decision.contactId,
          weddingId: input.weddingId,
          importId: listId,
          ...(input.side ? { side: input.side } : {}),
        });
      }
      continue;
    }
    if (decision.kind === "add") {
      const assembled = assembleContact({
        fullName: decision.displayName,
        givenName: decision.givenName,
        familyName: decision.familyName,
        phones: decision.phoneOriginal ? [decision.phoneOriginal] : [],
        emails: [],
        raw: { source: "name-list" },
      });
      if (!assembled) {
        throw new Error("Add a name before inviting.");
      }
      const phoneE164 = assembled.phonesE164[0] ?? null;
      const existing = await db.contact.findFirst({
        where: {
          weddingId: input.weddingId,
          OR: [
            { fingerprint: assembled.fingerprint },
            ...(phoneE164 ? [{ phonesE164: { has: phoneE164 } }] : []),
          ],
        },
        select: { id: true },
      });
      if (existing) {
        await attachAndPromote(existing.id);
      } else {
        const created = await db.contact.create({
          data: {
            weddingId: input.weddingId,
            importId: listId,
            fullName: assembled.fullName,
            givenName: assembled.givenName,
            familyName: assembled.familyName,
            emails: assembled.emails,
            phonesOriginal: assembled.phonesOriginal,
            phonesE164: assembled.phonesE164,
            heuristicTags: addImportTag(
              input.side ? addListTag([], input.side) : [],
              listId,
            ),
            fingerprint: assembled.fingerprint,
            pipelineStatus: PipelineStatus.INBOX,
            rawJson: assembled.raw as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        claimedContacts.add(created.id);
        await applyPipelineDecision(db, {
          contactId: created.id,
          nextStatus,
          ...(input.side ? { side: input.side } : { keepListTags: true }),
        });
        if (decision.allocatedSeats !== 1) {
          await db.guest.updateMany({
            where: { contactId: created.id },
            data: { allocatedSeats: decision.allocatedSeats },
          });
        }
      }
      addedCount += 1;
      continue;
    }
    if (decision.kind === "match") {
      await attachAndPromote(decision.contactId);
      invitedCount += 1;
      continue;
    }

    if (claimedGuests.has(decision.guestId)) {
      throw new Error("That person is already matched on this list.");
    }
    const guest = await db.guest.findFirst({
      where: { id: decision.guestId, weddingId: input.weddingId },
      select: { id: true, contactId: true, pipelineStatus: true },
    });
    if (!guest) {
      throw new Error("Guest not found.");
    }
    claimedGuests.add(decision.guestId);
    if (guest.contactId) {
      await attachAndPromote(guest.contactId);
    } else if (guest.pipelineStatus !== PipelineStatus.INVITE) {
      await db.guest.update({
        where: { id: guest.id },
        data: {
          pipelineStatus: nextStatus,
          ...(input.side ? { side: input.side } : {}),
        },
      });
    }
    invitedCount += 1;
  }

  return {
    importId: listId,
    invitedCount,
    addedCount,
    skippedCount,
    alreadyInvitedCount,
  };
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

function splitPersonName(raw: string): {
  displayName: string;
  givenName: string | null;
  familyName: string | null;
} {
  const displayName = personDisplayName({ fullName: raw });
  if (displayName === "No name") {
    throw new Error("Add a name.");
  }
  const parts = displayName.split(" ");
  const givenName = parts[0] ?? displayName;
  const familyName = parts.length > 1 ? parts.slice(1).join(" ") : null;
  return { displayName, givenName, familyName };
}

export async function updatePersonDetails(
  db: PrismaClient,
  input: {
    weddingId: string;
    contactId: string | null;
    guestId: string | null;
    displayName: string;
    allocatedSeats?: number;
    phone?: string;
  },
) {
  if (!input.contactId && !input.guestId) {
    throw new Error("Could not update this person.");
  }
  const names = splitPersonName(input.displayName);
  if (
    input.allocatedSeats !== undefined &&
    (!Number.isInteger(input.allocatedSeats) || input.allocatedSeats < 1)
  ) {
    throw new Error("Seats must be at least 1.");
  }

  let phones: { original: string[]; e164: string[] } | null = null;
  if (input.phone !== undefined) {
    const trimmed = input.phone.trim();
    if (trimmed) {
      phones = normalizePhones([trimmed]);
      if (phones.e164.length === 0) {
        throw new Error("Add a phone number we can send to.");
      }
    } else {
      phones = { original: [], e164: [] };
    }
  }

  let guest = input.guestId
    ? await db.guest.findFirst({
        where: { id: input.guestId, weddingId: input.weddingId },
        select: { id: true, contactId: true },
      })
    : null;
  if (input.guestId && !guest) {
    throw new Error("Guest not found.");
  }

  const contactId = input.contactId ?? guest?.contactId ?? null;
  const contact = contactId
    ? await db.contact.findFirst({
        where: { id: contactId, weddingId: input.weddingId },
        select: {
          id: true,
          phonesE164: true,
          emails: true,
        },
      })
    : null;
  if (contactId && !contact) {
    throw new Error("Person not found.");
  }

  if (!guest && contact) {
    guest = await db.guest.findFirst({
      where: { contactId: contact.id, weddingId: input.weddingId },
      select: { id: true, contactId: true },
    });
  }

  try {
    await db.$transaction(async (tx) => {
      if (guest) {
        await tx.guest.update({
          where: { id: guest.id },
          data: {
            displayName: names.displayName,
            givenName: names.givenName,
            familyName: names.familyName,
            ...(input.allocatedSeats !== undefined
              ? { allocatedSeats: input.allocatedSeats }
              : {}),
            ...(phones
              ? { phoneE164: phones.e164[0] ?? null }
              : {}),
          },
        });
      }
      if (contact) {
        const phonesE164 = phones ? phones.e164 : contact.phonesE164;
        const fingerprint = contactFingerprint({
          fullName: names.displayName,
          givenName: names.givenName,
          familyName: names.familyName,
          phonesE164,
          emails: contact.emails,
        });
        const clash = await tx.contact.findFirst({
          where: {
            weddingId: input.weddingId,
            fingerprint,
            id: { not: contact.id },
          },
          select: { id: true },
        });
        if (clash) {
          throw new Error("Someone else already has this name and number.");
        }
        await tx.contact.update({
          where: { id: contact.id },
          data: {
            fullName: names.displayName,
            givenName: names.givenName,
            familyName: names.familyName,
            fingerprint,
            ...(phones
              ? {
                  phonesE164: phones.e164,
                  phonesOriginal: phones.original,
                }
              : {}),
          },
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("Someone else already has this name and number.");
    }
    throw error;
  }

  return { displayName: names.displayName };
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

export async function addPeopleToNamedList(
  db: PrismaClient,
  input: {
    weddingId: string;
    importId: string;
    contactIds: string[];
    guestIds: string[];
  },
): Promise<void> {
  const list = await db.contactImport.findFirst({
    where: { id: input.importId, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!list) {
    throw new Error("List not found.");
  }
  const contactIds = new Set(input.contactIds);
  if (input.guestIds.length > 0) {
    const guests = await db.guest.findMany({
      where: { weddingId: input.weddingId, id: { in: input.guestIds } },
      select: { contactId: true },
    });
    for (const guest of guests) {
      if (guest.contactId) contactIds.add(guest.contactId);
    }
  }
  if (contactIds.size === 0) {
    throw new Error("Select at least one person.");
  }
  const contacts = await db.contact.findMany({
    where: { weddingId: input.weddingId, id: { in: [...contactIds] } },
    select: { id: true, heuristicTags: true },
  });
  await Promise.all(
    contacts
      .filter((contact) => !hasImportTag(contact.heuristicTags, list.id))
      .map((contact) =>
        db.contact.update({
          where: { id: contact.id },
          data: {
            heuristicTags: addImportTag(contact.heuristicTags, list.id),
          },
        }),
      ),
  );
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

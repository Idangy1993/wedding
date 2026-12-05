import { PipelineStatus, Prisma, type PrismaClient } from "@prisma/client";
import { assembleContact } from "@/lib/contacts/assemble";
import {
  addImportTag,
  addListTag,
  hasImportTag,
  hasListTag,
} from "@/lib/contacts/import-label";
import {
  isAssignableSide,
  type AssignableSide,
} from "@/lib/people/sides";

export async function createManualContact(
  db: PrismaClient,
  input: {
    weddingId: string;
    fullName: string;
    phone?: string;
    email?: string;
    side?: AssignableSide;
    importId?: string;
  },
) {
  const namedListId = input.importId?.trim() || null;
  if (namedListId) {
    const list = await db.contactImport.findFirst({
      where: { id: namedListId, weddingId: input.weddingId },
      select: { id: true },
    });
    if (!list) {
      throw new Error("List not found.");
    }
  } else if (!input.side || !isAssignableSide(input.side)) {
    throw new Error("Pick who this person belongs with.");
  }

  const phone = input.phone?.trim() ?? "";
  const email = input.email?.trim() ?? "";
  const assembled = assembleContact({
    fullName: input.fullName,
    phones: phone ? [phone] : [],
    emails: email ? [email] : [],
    raw: { source: "manual" },
  });
  if (!assembled || assembled.fullName === "No name") {
    throw new Error("Add a name first.");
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
    select: {
      id: true,
      importId: true,
      heuristicTags: true,
      pipelineStatus: true,
    },
  });
  if (existing) {
    if (namedListId) {
      const already =
        existing.importId === namedListId ||
        hasImportTag(existing.heuristicTags, namedListId);
      if (already) {
        throw new Error("That person is already on the list.");
      }
      await db.contact.update({
        where: { id: existing.id },
        data: {
          heuristicTags: addImportTag(existing.heuristicTags, namedListId),
          ...(existing.pipelineStatus === PipelineStatus.EXCLUDE
            ? { pipelineStatus: PipelineStatus.INBOX }
            : {}),
        },
      });
      return { id: existing.id };
    }
    if (input.side && hasListTag(existing.heuristicTags, input.side)) {
      throw new Error("That person is already on the list.");
    }
    if (input.side) {
      await db.contact.update({
        where: { id: existing.id },
        data: {
          heuristicTags: addListTag(existing.heuristicTags, input.side),
          ...(existing.pipelineStatus === PipelineStatus.EXCLUDE
            ? { pipelineStatus: PipelineStatus.INBOX }
            : {}),
        },
      });
      return { id: existing.id };
    }
  }

  try {
    return await db.contact.create({
      data: {
        weddingId: input.weddingId,
        importId: namedListId,
        fullName: assembled.fullName,
        givenName: assembled.givenName,
        familyName: assembled.familyName,
        emails: assembled.emails,
        phonesOriginal: assembled.phonesOriginal,
        phonesE164: assembled.phonesE164,
        heuristicTags: namedListId
          ? addImportTag(assembled.heuristicTags, namedListId)
          : addListTag(assembled.heuristicTags, input.side!),
        fingerprint: assembled.fingerprint,
        pipelineStatus: PipelineStatus.INBOX,
        rawJson: assembled.raw as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new Error("That person is already on the list.");
    }
    throw error;
  }
}

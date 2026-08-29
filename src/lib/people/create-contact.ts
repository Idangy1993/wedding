import { PipelineStatus, Prisma, type PrismaClient } from "@prisma/client";
import { assembleContact } from "@/lib/contacts/assemble";
import { addListTag } from "@/lib/contacts/import-label";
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
    side: AssignableSide;
  },
) {
  if (!isAssignableSide(input.side)) {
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

  const existing = await db.contact.findFirst({
    where: {
      weddingId: input.weddingId,
      fingerprint: assembled.fingerprint,
    },
    select: { id: true },
  });
  if (existing) {
    throw new Error("That person is already on the list.");
  }

  try {
    return await db.contact.create({
      data: {
        weddingId: input.weddingId,
        importId: null,
        fullName: assembled.fullName,
        givenName: assembled.givenName,
        familyName: assembled.familyName,
        emails: assembled.emails,
        phonesOriginal: assembled.phonesOriginal,
        phonesE164: assembled.phonesE164,
        heuristicTags: addListTag(assembled.heuristicTags, input.side),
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

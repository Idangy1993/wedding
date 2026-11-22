import { createHash } from "node:crypto";
import { ImportSource, type PrismaClient } from "@prisma/client";
import {
  addImportTag,
  addListTag,
  importTag,
  isImportTag,
  parseNickname,
  stripImportTag,
} from "@/lib/contacts/import-label";
import type { AssignableSide } from "@/lib/people/sides";

export type ImportedList = {
  id: string;
  nickname: string;
  filename: string;
  source: ImportSource;
  rowCount: number;
  createdCount: number;
  personCount: number;
  createdAt: Date;
};

export function importedListLabel(list: {
  nickname: string;
  filename: string;
}): string {
  return list.nickname.trim() || list.filename.trim() || "Untitled list";
}

export function importSourceLabel(source: ImportSource): string {
  switch (source) {
    case ImportSource.VCF:
      return "vCard";
    case ImportSource.GOOGLE_CSV:
      return "Google CSV";
    case ImportSource.OUTLOOK_CSV:
      return "Outlook";
    case ImportSource.MANUAL:
      return "Add a list";
  }
}

export async function listImportedLists(
  db: PrismaClient,
  weddingId: string,
): Promise<ImportedList[]> {
  const [imports, contacts] = await Promise.all([
    db.contactImport.findMany({
      where: { weddingId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        nickname: true,
        filename: true,
        source: true,
        rowCount: true,
        createdCount: true,
        createdAt: true,
      },
    }),
    db.contact.findMany({
      where: { weddingId },
      select: { importId: true, heuristicTags: true },
    }),
  ]);

  return imports.map((row) => {
    const tag = importTag(row.id);
    const personCount = contacts.filter(
      (contact) =>
        contact.importId === row.id || contact.heuristicTags.includes(tag),
    ).length;
    return { ...row, personCount };
  });
}

export async function stampContactOnImport(
  db: PrismaClient,
  input: {
    contactId: string;
    weddingId: string;
    importId: string;
    side?: AssignableSide;
  },
): Promise<void> {
  const contact = await db.contact.findFirst({
    where: { id: input.contactId, weddingId: input.weddingId },
    select: { heuristicTags: true },
  });
  if (!contact) {
    throw new Error("Contact not found.");
  }
  const withSide = input.side
    ? addListTag(contact.heuristicTags, input.side)
    : contact.heuristicTags;
  await db.contact.update({
    where: { id: input.contactId },
    data: { heuristicTags: addImportTag(withSide, input.importId) },
  });
}

export async function createNameListImport(
  db: PrismaClient,
  input: {
    weddingId: string;
    nickname: string;
    rowCount: number;
    createdCount: number;
    duplicateCount: number;
  },
) {
  const fileHash = createHash("sha256")
    .update(`${input.nickname}:${input.rowCount}:${Date.now()}`)
    .digest("hex");
  return db.contactImport.create({
    data: {
      weddingId: input.weddingId,
      source: ImportSource.MANUAL,
      filename: "name-list",
      nickname: input.nickname,
      fileHash,
      rowCount: input.rowCount,
      createdCount: input.createdCount,
      duplicateCount: input.duplicateCount,
      errorCount: 0,
    },
  });
}

export async function renameImportedList(
  db: PrismaClient,
  input: { weddingId: string; importId: string; nickname: string },
) {
  const nickname = parseNickname(input.nickname);
  if (!nickname) {
    throw new Error("Name this list (1–40 characters).");
  }
  const owned = await db.contactImport.findFirst({
    where: { id: input.importId, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!owned) {
    throw new Error("List not found.");
  }
  return db.contactImport.update({
    where: { id: input.importId },
    data: { nickname },
  });
}

export async function deleteImportedList(
  db: PrismaClient,
  input: { weddingId: string; importId: string },
) {
  const owned = await db.contactImport.findFirst({
    where: { id: input.importId, weddingId: input.weddingId },
    select: { id: true },
  });
  if (!owned) {
    throw new Error("List not found.");
  }
  const tag = importTag(input.importId);
  const contacts = await db.contact.findMany({
    where: {
      weddingId: input.weddingId,
      OR: [{ importId: input.importId }, { heuristicTags: { has: tag } }],
    },
    select: { id: true, importId: true, heuristicTags: true },
  });
  const keep: Array<{ id: string; importId: string | null; tags: string[] }> =
    [];
  const removeIds: string[] = [];
  for (const contact of contacts) {
    const tags = stripImportTag(contact.heuristicTags, input.importId);
    if (tags.some(isImportTag)) {
      keep.push({
        id: contact.id,
        importId:
          contact.importId === input.importId ? null : contact.importId,
        tags,
      });
    } else {
      removeIds.push(contact.id);
    }
  }

  await db.$transaction(async (tx) => {
    if (removeIds.length > 0) {
      await tx.guest.deleteMany({
        where: { contactId: { in: removeIds } },
      });
      await tx.contact.deleteMany({
        where: { id: { in: removeIds } },
      });
    }
    await Promise.all(
      keep.map((contact) =>
        tx.contact.update({
          where: { id: contact.id },
          data: { heuristicTags: contact.tags, importId: contact.importId },
        }),
      ),
    );
    await tx.contactImport.delete({ where: { id: input.importId } });
  });
}

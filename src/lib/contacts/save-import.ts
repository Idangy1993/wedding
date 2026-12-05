import { createHash, randomUUID } from "node:crypto";
import {
  GuestSide,
  PipelineStatus,
  Prisma,
  type PrismaClient,
} from "@prisma/client";
import { ingestContactFile } from "@/lib/contacts/ingest";
import {
  addImportTag,
  addListTag,
  hasImportTag,
  hasListTag,
  parseImportDecisions,
  pipelineFromImport,
  setListTag,
  type ImportPipeline,
  type ImportRowDecision,
} from "@/lib/contacts/import-label";
import type { ParsedContact } from "@/lib/contacts/types";

export const MAX_FILE_BYTES = 5_000_000;
const MERGE_CHUNK = 50;

export type SaveImportResult = {
  importId: string;
  source: string;
  rowCount: number;
  createdCount: number;
  mergedCount: number;
  duplicateCount: number;
  errorCount: number;
  inboxCount: number;
  invitedCount: number;
  maybeCount: number;
};

function countsFromPipelines(pipelines: ImportPipeline[]): {
  inboxCount: number;
  invitedCount: number;
  maybeCount: number;
} {
  let inboxCount = 0;
  let invitedCount = 0;
  let maybeCount = 0;
  for (const pipeline of pipelines) {
    if (pipeline === "INVITE") {
      invitedCount += 1;
    } else if (pipeline === "MAYBE") {
      maybeCount += 1;
    } else {
      inboxCount += 1;
    }
  }
  return { inboxCount, invitedCount, maybeCount };
}

function decisionFor(
  contact: ParsedContact,
  decisions: Record<string, ImportRowDecision>,
): ImportRowDecision {
  return (
    decisions[contact.fingerprint] ?? {
      tags: contact.heuristicTags,
      pipeline: "INBOX",
    }
  );
}

export async function saveContactImport(
  db: PrismaClient,
  input: {
    weddingId: string;
    filename: string;
    text: string;
    nickname?: string;
    listSide?: GuestSide | null;
    targetImportId?: string;
    decisions?: Record<string, ImportRowDecision>;
  },
): Promise<SaveImportResult> {
  if (Buffer.byteLength(input.text, "utf8") > MAX_FILE_BYTES) {
    throw new Error("File is larger than 5 MB.");
  }

  const parsed = ingestContactFile(input.filename, input.text);
  const existing = await db.contact.findMany({
    where: { weddingId: input.weddingId },
    select: { id: true, importId: true, fingerprint: true, heuristicTags: true },
  });
  const byFingerprint = new Map(
    existing.map((row) => [row.fingerprint, row]),
  );
  const decisions = input.decisions ?? {};
  const listSide = input.listSide ?? null;
  const target = input.targetImportId
    ? await db.contactImport.findFirst({
        where: { id: input.targetImportId, weddingId: input.weddingId },
      })
    : null;
  if (input.targetImportId && !target) {
    throw new Error("List not found.");
  }

  const unique: ParsedContact[] = [];
  const mergeIds: Array<{ id: string; tags: string[] }> = [];
  const seen = new Set<string>();
  let duplicateCount = 0;

  for (const contact of parsed.contacts) {
    if (seen.has(contact.fingerprint)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(contact.fingerprint);
    const found = byFingerprint.get(contact.fingerprint);
    if (!found) {
      unique.push(contact);
      continue;
    }
    if (target) {
      if (
        found.importId === target.id ||
        hasImportTag(found.heuristicTags, target.id)
      ) {
        duplicateCount += 1;
        continue;
      }
      mergeIds.push({
        id: found.id,
        tags: addImportTag(
          listSide ? addListTag(found.heuristicTags, listSide) : found.heuristicTags,
          target.id,
        ),
      });
      continue;
    }
    if (!listSide || hasListTag(found.heuristicTags, listSide)) {
      duplicateCount += 1;
      continue;
    }
    mergeIds.push({
      id: found.id,
      tags: addListTag(found.heuristicTags, listSide),
    });
  }

  const fileHash = createHash("sha256").update(input.text).digest("hex");
  const pipelines = unique.map(
    (contact) => decisionFor(contact, decisions).pipeline,
  );
  const pipelineCounts = countsFromPipelines(pipelines);

  const record =
    target ??
    (await db.contactImport.create({
      data: {
        weddingId: input.weddingId,
        source: parsed.source,
        filename: input.filename,
        nickname: input.nickname ?? "",
        fileHash,
        rowCount: parsed.contacts.length,
        createdCount: unique.length,
        duplicateCount,
        errorCount: parsed.errors.length,
      },
    }));
  if (target) {
    await db.contactImport.update({
      where: { id: target.id },
      data: {
        rowCount: target.rowCount + parsed.contacts.length,
        createdCount: target.createdCount + unique.length,
        duplicateCount: target.duplicateCount + duplicateCount,
      },
    });
  }

  const merges = mergeIds.map((merge) => ({
    id: merge.id,
    tags: addImportTag(merge.tags, record.id),
  }));

  if (unique.length > 0) {
    await db.contact.createMany({
      data: unique.map((contact) => {
        const decision = decisionFor(contact, decisions);
        const tags = listSide
          ? setListTag(decision.tags, listSide)
          : decision.tags;
        const promote =
          (decision.pipeline === "INVITE" || decision.pipeline === "MAYBE") &&
          listSide !== null;
        return {
          weddingId: input.weddingId,
          importId: record.id,
          fullName: contact.fullName,
          givenName: contact.givenName,
          familyName: contact.familyName,
          organization: contact.organization,
          note: contact.note,
          emails: contact.emails,
          phonesOriginal: contact.phonesOriginal,
          phonesE164: contact.phonesE164,
          heuristicTags: addImportTag(tags, record.id),
          fingerprint: contact.fingerprint,
          pipelineStatus: promote
            ? pipelineFromImport(decision.pipeline)
            : PipelineStatus.INBOX,
          rawJson: contact.raw as Prisma.InputJsonValue,
        };
      }),
    });

    if (listSide) {
      const toPromote = await db.contact.findMany({
        where: {
          importId: record.id,
          pipelineStatus: {
            in: [PipelineStatus.INVITE, PipelineStatus.MAYBE],
          },
        },
      });
      if (toPromote.length > 0) {
        await db.guest.createMany({
          data: toPromote.map((contact) => ({
            weddingId: input.weddingId,
            contactId: contact.id,
            displayName: contact.fullName,
            givenName: contact.givenName,
            familyName: contact.familyName,
            phoneE164: contact.phonesE164[0] ?? null,
            email: contact.emails[0] ?? null,
            pipelineStatus: contact.pipelineStatus,
            side: listSide,
            rsvpToken: randomUUID(),
          })),
        });
      }
    }
  }

  for (let index = 0; index < merges.length; index += MERGE_CHUNK) {
    const chunk = merges.slice(index, index + MERGE_CHUNK);
    await Promise.all(
      chunk.map((merge) =>
        db.contact.update({
          where: { id: merge.id },
          data: { heuristicTags: merge.tags },
        }),
      ),
    );
  }

  return {
    importId: record.id,
    source: parsed.source,
    rowCount: parsed.contacts.length,
    createdCount: unique.length,
    mergedCount: merges.length,
    duplicateCount,
    errorCount: parsed.errors.length,
    ...pipelineCounts,
  };
}

export { parseImportDecisions };

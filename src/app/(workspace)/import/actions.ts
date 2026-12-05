"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { parseListSide, parseNickname, parseImportId } from "@/lib/contacts/import-label";
import { previewContactFile } from "@/lib/contacts/preview-import";
import type { PreviewImportResult } from "@/lib/contacts/preview-import";
import { saveContactImport, MAX_FILE_BYTES } from "@/lib/contacts/save-import";
import {
  deleteImportedList,
  renameImportedList,
} from "@/lib/contacts/imported-lists";
import { prisma } from "@/lib/db";
import { getCurrentWedding } from "@/lib/wedding";
import { matchNameList, toCandidate } from "@/lib/names/match";
import { parseNameListDetailed } from "@/lib/names/parse";
import { confirmNameList } from "@/lib/people/assign";
import { isAssignableSide } from "@/lib/people/sides";
import { PipelineStatus } from "@prisma/client";
import type {
  NameListCandidate,
  NameListDecision,
  NameListMatchRow,
  NameListPerson,
} from "@/lib/names/types";

export type PreviewActionState =
  | ({ ok: true } & PreviewImportResult)
  | { ok: false; message: string };

export type ConfirmActionState =
  | {
      ok: true;
      createdCount: number;
      mergedCount: number;
      duplicateCount: number;
      errorCount: number;
      rowCount: number;
      source: string;
    }
  | { ok: false; message: string };

async function readImportFile(
  formData: FormData,
): Promise<{ filename: string; text: string } | { message: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { message: "Choose a .vcf or .csv file." };
  }
  if (!/\.(vcf|csv)$/i.test(file.name)) {
    return { message: "Choose a .vcf or .csv file." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { message: "File is larger than 5 MB." };
  }
  const text = await file.text();
  return { filename: file.name, text };
}

export async function previewImportAction(
  _prev: PreviewActionState | null,
  formData: FormData,
): Promise<PreviewActionState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }

  const read = await readImportFile(formData);
  if ("message" in read) {
    return { ok: false, message: read.message };
  }

  try {
    const existing = await prisma.contact.findMany({
      where: { weddingId: wedding.id },
      select: { fingerprint: true, heuristicTags: true },
    });
    const preview = previewContactFile(
      read.filename,
      read.text,
      new Map(existing.map((row) => [row.fingerprint, row.heuristicTags])),
    );
    return { ok: true, ...preview };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not read that file.";
    return { ok: false, message };
  }
}

export async function confirmImportAction(
  _prev: ConfirmActionState | null,
  formData: FormData,
): Promise<ConfirmActionState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }

  const read = await readImportFile(formData);
  if ("message" in read) {
    return { ok: false, message: read.message };
  }

  const targetImportId = parseImportId(
    String(formData.get("targetImportId") ?? ""),
  );
  const nickname = parseNickname(String(formData.get("nickname") ?? ""));
  if (!nickname) {
    return { ok: false, message: "Name this list (1–40 characters)." };
  }

  const listSide = parseListSide(String(formData.get("listSide") ?? ""));
  if (!targetImportId && !listSide) {
    return { ok: false, message: "Pick whose list this is." };
  }
  if (targetImportId) {
    const owned = await prisma.contactImport.findFirst({
      where: { id: targetImportId, weddingId: wedding.id },
      select: { id: true },
    });
    if (!owned) {
      return { ok: false, message: "List not found." };
    }
  }

  let result;
  try {
    result = await saveContactImport(prisma, {
      weddingId: wedding.id,
      filename: read.filename,
      text: read.text,
      nickname,
      listSide,
      targetImportId: targetImportId ?? undefined,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Import failed.";
    return { ok: false, message };
  }
  revalidatePath("/guests");
  revalidatePath("/import");
  revalidatePath("/", "layout");
  const listQuery =
    listSide === "PARTNER_A"
      ? "partner_a"
      : listSide === "PARTNER_B"
        ? "partner_b"
        : listSide === "SHARED"
          ? "shared"
          : null;
  const added = result.createdCount + result.mergedCount;
  redirect(
    listQuery
      ? `/guests?side=unassigned&list=${listQuery}&import=${result.importId}&added=${added}&from=import`
      : `/guests?side=unassigned&import=${result.importId}&added=${added}&from=import`,
  );
}

const MAX_NAMES = 2000;

export type NameListPreviewState =
  | {
      ok: true;
      rows: NameListMatchRow[];
      directory: NameListCandidate[];
      parsedCount: number;
      skippedCount: number;
      skippedLabels: string[];
    }
  | { ok: false; message: string };

export type NameListConfirmState = { ok: false; message: string };

function alreadyInvitedStatus(status: PipelineStatus): boolean {
  return status === PipelineStatus.INVITE;
}

async function loadNameListPeople(weddingId: string): Promise<NameListPerson[]> {
  const [contacts, orphans] = await Promise.all([
    prisma.contact.findMany({
      where: { weddingId },
      select: {
        id: true,
        fullName: true,
        givenName: true,
        familyName: true,
        phonesE164: true,
        phonesOriginal: true,
        guest: { select: { id: true, pipelineStatus: true } },
      },
    }),
    prisma.guest.findMany({
      where: { weddingId, contactId: null },
      select: {
        id: true,
        displayName: true,
        givenName: true,
        familyName: true,
        phoneE164: true,
        pipelineStatus: true,
      },
    }),
  ]);

  const fromContacts: NameListPerson[] = contacts.map((contact) => ({
    contactId: contact.id,
    guestId: contact.guest?.id ?? null,
    displayName: contact.fullName,
    givenName: contact.givenName,
    familyName: contact.familyName,
    phonesE164: contact.phonesE164,
    phonesOriginal: contact.phonesOriginal,
    alreadyInvited: contact.guest
      ? alreadyInvitedStatus(contact.guest.pipelineStatus)
      : false,
  }));

  const fromOrphans: NameListPerson[] = orphans.map((guest) => ({
    contactId: null,
    guestId: guest.id,
    displayName: guest.displayName,
    givenName: guest.givenName,
    familyName: guest.familyName,
    phonesE164: guest.phoneE164 ? [guest.phoneE164] : [],
    phonesOriginal: [],
    alreadyInvited: alreadyInvitedStatus(guest.pipelineStatus),
  }));

  return [...fromContacts, ...fromOrphans];
}

function parseNameListDecisions(raw: string): NameListDecision[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Could not read those matches.");
  }
  if (!Array.isArray(parsed) || parsed.length > MAX_NAMES) {
    throw new Error("Could not read those matches.");
  }
  const decisions: NameListDecision[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") {
      throw new Error("Could not read those matches.");
    }
    const row = item as Record<string, unknown>;
    if (row.kind === "skip") {
      decisions.push({ kind: "skip" });
      continue;
    }
    if (row.kind === "already_invited") {
      decisions.push({
        kind: "already_invited",
        contactId:
          typeof row.contactId === "string" && row.contactId
            ? row.contactId
            : undefined,
      });
      continue;
    }
    if (row.kind === "match" && typeof row.contactId === "string" && row.contactId) {
      decisions.push({ kind: "match", contactId: row.contactId });
      continue;
    }
    if (
      row.kind === "match_guest" &&
      typeof row.guestId === "string" &&
      row.guestId
    ) {
      decisions.push({ kind: "match_guest", guestId: row.guestId });
      continue;
    }
    if (row.kind === "add" && typeof row.displayName === "string") {
      const allocatedSeats =
        typeof row.allocatedSeats === "number" ? row.allocatedSeats : 1;
      decisions.push({
        kind: "add",
        displayName: row.displayName,
        givenName: typeof row.givenName === "string" ? row.givenName : null,
        familyName: typeof row.familyName === "string" ? row.familyName : null,
        allocatedSeats,
        phoneOriginal:
          typeof row.phoneOriginal === "string" && row.phoneOriginal
            ? row.phoneOriginal
            : null,
      });
      continue;
    }
    throw new Error("Could not read those matches.");
  }
  return decisions;
}

export async function previewNameListAction(
  _prev: NameListPreviewState | null,
  formData: FormData,
): Promise<NameListPreviewState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }

  const text = String(formData.get("text") ?? "");
  if (!text.trim()) {
    return { ok: false, message: "Paste a name list first." };
  }
  if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) {
    return { ok: false, message: "That list is larger than 5 MB." };
  }

  const parsed = parseNameListDetailed(text);
  const names = parsed.names;
  if (names.length === 0) {
    return {
      ok: false,
      message:
        parsed.skipped.length > 0
          ? "Those lines look like headings or notes, not names."
          : "No names in that list.",
    };
  }
  if (names.length > MAX_NAMES) {
    return { ok: false, message: `Lists can have at most ${MAX_NAMES} names.` };
  }

  const people = await loadNameListPeople(wedding.id);
  const rows = matchNameList(names, people);
  const skippedLabels = [
    ...new Set(parsed.skipped.map((line) => line.raw)),
  ].slice(0, 6);
  return {
    ok: true,
    rows,
    directory: people.map(toCandidate),
    parsedCount: names.length,
    skippedCount: parsed.skipped.length,
    skippedLabels,
  };
}

export async function confirmNameListAction(
  _prev: NameListConfirmState | null,
  formData: FormData,
): Promise<NameListConfirmState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }

  const targetImportId = parseImportId(
    String(formData.get("targetImportId") ?? ""),
  );
  const listSide = parseListSide(String(formData.get("listSide") ?? ""));
  if (!targetImportId && (!listSide || !isAssignableSide(listSide))) {
    return { ok: false, message: "Pick whose list this is." };
  }

  const nickname = parseNickname(String(formData.get("nickname") ?? ""));
  if (!nickname) {
    return { ok: false, message: "Name this list (1–40 characters)." };
  }
  if (targetImportId) {
    const owned = await prisma.contactImport.findFirst({
      where: { id: targetImportId, weddingId: wedding.id },
      select: { id: true, nickname: true },
    });
    if (!owned) {
      return { ok: false, message: "List not found." };
    }
  }

  const nextStatus =
    String(formData.get("nextStatus") ?? "") === PipelineStatus.MAYBE
      ? PipelineStatus.MAYBE
      : PipelineStatus.INVITE;

  let invited = 0;
  let importId = "";
  try {
    const decisions = parseNameListDecisions(
      String(formData.get("decisions") ?? ""),
    );
    const result = await confirmNameList(prisma, {
      weddingId: wedding.id,
      side: listSide && isAssignableSide(listSide) ? listSide : null,
      nickname,
      decisions,
      existingImportId: targetImportId ?? undefined,
      nextStatus,
    });
    invited = result.invitedCount + result.addedCount;
    importId = result.importId;
    revalidatePath("/guests");
    revalidatePath("/import");
    revalidatePath("/", "layout");
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not add those people.";
    return { ok: false, message };
  }
  const tab = nextStatus === PipelineStatus.MAYBE ? "maybe" : "invite";
  redirect(`/guests?side=${tab}&import=${importId}&added=${invited}&from=names`);
}

export type ListManageState = { ok: true } | { ok: false; message: string };

export async function renameImportedListAction(
  formData: FormData,
): Promise<ListManageState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }
  const importId = parseImportId(String(formData.get("importId") ?? ""));
  if (!importId) {
    return { ok: false, message: "List not found." };
  }
  try {
    await renameImportedList(prisma, {
      weddingId: wedding.id,
      importId,
      nickname: String(formData.get("nickname") ?? ""),
    });
    revalidatePath("/guests");
    revalidatePath("/import");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not rename that list.";
    return { ok: false, message };
  }
}

export async function deleteImportedListAction(
  formData: FormData,
): Promise<ListManageState> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return { ok: false, message: "No wedding found. Seed the database first." };
  }
  const importId = parseImportId(String(formData.get("importId") ?? ""));
  if (!importId) {
    return { ok: false, message: "List not found." };
  }
  try {
    await deleteImportedList(prisma, {
      weddingId: wedding.id,
      importId,
    });
    revalidatePath("/guests");
    revalidatePath("/import");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not remove that list.";
    return { ok: false, message };
  }
}

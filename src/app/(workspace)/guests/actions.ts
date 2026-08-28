"use server";

import { PipelineStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { isQuickTag } from "@/lib/contacts/import-label";
import { undoPipelineDecision } from "@/lib/contacts/triage";
import { prisma } from "@/lib/db";
import {
  assignContactToSide,
  bulkTriagePeople,
  bulkUpdateGuests,
  changeGuestSide,
  excludeContact,
  excludeGuest,
  setGuestPipeline,
  setPeopleListOwner,
  toggleContactTag,
  triageContact,
  updateGuestAllocation,
} from "@/lib/people/assign";
import {
  isAssignableSide,
  type AssignableSide,
} from "@/lib/people/sides";
import { requireCurrentWedding } from "@/lib/wedding";

export type PeopleActionResult =
  | {
      ok: true;
      contactId?: string;
      previousStatus?: PipelineStatus;
      createdGuestId?: string | null;
    }
  | { ok: false; message: string };

function fail(error: unknown): PeopleActionResult {
  const message =
    error instanceof Error ? error.message : "Could not update this person.";
  return { ok: false, message };
}

export async function assignContactAction(
  contactId: string,
  side: AssignableSide,
): Promise<PeopleActionResult> {
  if (!isAssignableSide(side)) {
    return { ok: false, message: "Pick who this person belongs with." };
  }
  try {
    const result = await assignContactToSide(prisma, { contactId, side });
    revalidatePath("/guests");
    return {
      ok: true,
      contactId: result.contactId,
      previousStatus: result.previousStatus,
      createdGuestId: result.createdGuestId,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function excludeContactAction(
  contactId: string,
): Promise<PeopleActionResult> {
  try {
    const result = await excludeContact(prisma, { contactId });
    revalidatePath("/guests");
    return {
      ok: true,
      contactId: result.contactId,
      previousStatus: result.previousStatus,
      createdGuestId: result.createdGuestId,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function undoPeopleAction(input: {
  contactId: string;
  previousStatus: PipelineStatus;
  createdGuestId: string | null;
}): Promise<PeopleActionResult> {
  try {
    await undoPipelineDecision(prisma, input);
    revalidatePath("/guests");
    return { ok: true, contactId: input.contactId };
  } catch (error) {
    return fail(error);
  }
}

export async function changeGuestSideAction(
  guestId: string,
  side: AssignableSide,
): Promise<PeopleActionResult> {
  if (!isAssignableSide(side)) {
    return { ok: false, message: "Pick who this person belongs with." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await changeGuestSide(prisma, {
      guestId,
      weddingId: wedding.id,
      side,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function excludeGuestAction(
  guestId: string,
): Promise<PeopleActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    await excludeGuest(prisma, { guestId, weddingId: wedding.id });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updateAllocationAction(input: {
  guestId: string;
  allocatedSeats: number;
  plusOnesAllowed: number;
}): Promise<PeopleActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    await updateGuestAllocation(prisma, {
      guestId: input.guestId,
      weddingId: wedding.id,
      allocatedSeats: input.allocatedSeats,
      plusOnesAllowed: input.plusOnesAllowed,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function bulkUpdateGuestsAction(input: {
  guestIds: string[];
  side?: AssignableSide;
  allocatedSeats?: number;
}): Promise<PeopleActionResult> {
  if (input.side && !isAssignableSide(input.side)) {
    return { ok: false, message: "Pick who these people belong with." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await bulkUpdateGuests(prisma, {
      weddingId: wedding.id,
      guestIds: input.guestIds,
      side: input.side,
      allocatedSeats: input.allocatedSeats,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function saveGuestDrawerAction(input: {
  guestId: string;
  side: AssignableSide;
  allocatedSeats: number;
  plusOnesAllowed: number;
}): Promise<PeopleActionResult> {
  if (!isAssignableSide(input.side)) {
    return { ok: false, message: "Pick who this person belongs with." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await changeGuestSide(prisma, {
      guestId: input.guestId,
      weddingId: wedding.id,
      side: input.side,
    });
    await updateGuestAllocation(prisma, {
      guestId: input.guestId,
      weddingId: wedding.id,
      allocatedSeats: input.allocatedSeats,
      plusOnesAllowed: input.plusOnesAllowed,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function setPeopleListAction(input: {
  contactIds: string[];
  guestIds: string[];
  side: AssignableSide;
}): Promise<PeopleActionResult> {
  if (!isAssignableSide(input.side)) {
    return { ok: false, message: "Pick who this person belongs with." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await setPeopleListOwner(prisma, {
      weddingId: wedding.id,
      contactIds: input.contactIds,
      guestIds: input.guestIds,
      side: input.side,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function togglePersonTagAction(
  contactId: string,
  tag: string,
): Promise<PeopleActionResult> {
  if (!isQuickTag(tag)) {
    return { ok: false, message: "Pick Family, Work, or Friend." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await toggleContactTag(prisma, {
      contactId,
      weddingId: wedding.id,
      tag,
    });
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function setPersonPipelineAction(
  guestId: string,
  pipeline: "INVITE" | "MAYBE",
): Promise<PeopleActionResult> {
  if (pipeline !== "INVITE" && pipeline !== "MAYBE") {
    return { ok: false, message: "Pick Invite or Maybe." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await setGuestPipeline(prisma, {
      guestId,
      weddingId: wedding.id,
      pipeline:
        pipeline === "MAYBE" ? PipelineStatus.MAYBE : PipelineStatus.INVITE,
    });
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function triageContactAction(
  contactId: string,
  next: "INVITE" | "MAYBE" | "EXCLUDE",
): Promise<PeopleActionResult> {
  if (next !== "INVITE" && next !== "MAYBE" && next !== "EXCLUDE") {
    return { ok: false, message: "Pick Invite, Maybe, or Trash." };
  }
  try {
    if (next === "EXCLUDE") {
      const result = await excludeContact(prisma, { contactId });
      return {
        ok: true,
        contactId: result.contactId,
        previousStatus: result.previousStatus,
        createdGuestId: result.createdGuestId,
      };
    }
    const result = await triageContact(prisma, {
      contactId,
      nextStatus:
        next === "MAYBE" ? PipelineStatus.MAYBE : PipelineStatus.INVITE,
    });
    return {
      ok: true,
      contactId: result.contactId,
      previousStatus: result.previousStatus,
      createdGuestId: result.createdGuestId,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function bulkTriageAction(input: {
  contactIds: string[];
  guestIds: string[];
  next: "INVITE" | "MAYBE" | "EXCLUDE";
}): Promise<PeopleActionResult> {
  if (input.next !== "INVITE" && input.next !== "MAYBE" && input.next !== "EXCLUDE") {
    return { ok: false, message: "Pick Invite, Maybe, or Trash." };
  }
  try {
    const wedding = await requireCurrentWedding();
    await bulkTriagePeople(prisma, {
      weddingId: wedding.id,
      contactIds: input.contactIds,
      guestIds: input.guestIds,
      next: input.next,
    });
    revalidatePath("/guests");
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

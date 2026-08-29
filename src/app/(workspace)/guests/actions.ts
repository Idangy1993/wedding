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
  updatePersonDetails,
} from "@/lib/people/assign";
import { createManualContact } from "@/lib/people/create-contact";
import {
  isAssignableSide,
  type AssignableSide,
} from "@/lib/people/sides";
import { markRsvpSent } from "@/lib/people/rsvp";
import { requireCurrentWedding } from "@/lib/wedding";

function revalidatePeopleSurfaces() {
  revalidatePath("/guests");
  revalidatePath("/", "layout");
}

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

export async function createContactAction(input: {
  fullName: string;
  phone?: string;
  email?: string;
  side: AssignableSide;
}): Promise<PeopleActionResult> {
  if (!isAssignableSide(input.side)) {
    return { ok: false, message: "Pick who this person belongs with." };
  }
  try {
    const wedding = await requireCurrentWedding();
    const created = await createManualContact(prisma, {
      weddingId: wedding.id,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      side: input.side,
    });
    revalidatePeopleSurfaces();
    return { ok: true, contactId: created.id };
  } catch (error) {
    return fail(error);
  }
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function updatePersonDetailsAction(input: {
  contactId: string | null;
  guestId: string | null;
  displayName: string;
  allocatedSeats?: number;
}): Promise<PeopleActionResult> {
  try {
    const wedding = await requireCurrentWedding();
    await updatePersonDetails(prisma, {
      weddingId: wedding.id,
      contactId: input.contactId,
      guestId: input.guestId,
      displayName: input.displayName,
      allocatedSeats: input.allocatedSeats,
    });
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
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
    revalidatePeopleSurfaces();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export type MarkRsvpSentResult =
  | { ok: true; changed: boolean }
  | { ok: false; message: string };

export async function markRsvpSentAction(
  guestId: string,
): Promise<MarkRsvpSentResult> {
  try {
    const wedding = await requireCurrentWedding();
    const result = await markRsvpSent(prisma, {
      weddingId: wedding.id,
      guestId,
    });
    if (result.changed) {
      revalidatePeopleSurfaces();
    }
    return { ok: true, changed: result.changed };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not mark this RSVP sent.";
    return { ok: false, message };
  }
}

"use server";

import { headers } from "next/headers";
import type { MealChoice, RsvpChoice } from "@/lib/rsvp/types";
import { submitRsvp } from "@/lib/rsvp/submit";
import { prisma } from "@/lib/db";

export type RsvpActionResult =
  | { ok: true; choice: RsvpChoice }
  | { ok: false; message: string };

export async function submitRsvpAction(input: {
  token: string;
  choice: RsvpChoice;
  headcount: number;
  message: string;
  meals: MealChoice[];
}): Promise<RsvpActionResult> {
  try {
    const headerList = await headers();
    await submitRsvp(prisma, {
      ...input,
      userAgent: headerList.get("user-agent"),
    });
    return { ok: true, choice: input.choice };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save your RSVP.";
    return { ok: false, message };
  }
}

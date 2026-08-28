import { RsvpStatus, type PrismaClient } from "@prisma/client";
import type { MealChoice, RsvpChoice } from "@/lib/rsvp/types";

export type { MealChoice, RsvpChoice } from "@/lib/rsvp/types";

export async function submitRsvp(
  db: PrismaClient,
  input: {
    token: string;
    choice: RsvpChoice;
    headcount: number;
    message?: string;
    meals: MealChoice[];
    userAgent?: string | null;
  },
) {
  const guest = await db.guest.findUnique({
    where: { rsvpToken: input.token },
    select: {
      id: true,
      weddingId: true,
      allocatedSeats: true,
      displayName: true,
    },
  });
  if (!guest) {
    throw new Error("This RSVP link is not valid.");
  }

  if (input.choice === "yes") {
    if (!Number.isInteger(input.headcount) || input.headcount < 1) {
      throw new Error("Tell us how many people are coming.");
    }
    if (input.headcount > guest.allocatedSeats) {
      throw new Error(
        `You can bring up to ${guest.allocatedSeats} ${guest.allocatedSeats === 1 ? "person" : "people"}.`,
      );
    }
    const mealTotal = input.meals.reduce((sum, meal) => sum + meal.quantity, 0);
    if (mealTotal > guest.allocatedSeats) {
      throw new Error("Meal choices cannot exceed your seats.");
    }
    if (mealTotal > input.headcount) {
      throw new Error("Meal choices cannot exceed the number attending.");
    }
    if (mealTotal < input.headcount) {
      throw new Error("Choose a meal for each person attending.");
    }
    for (const meal of input.meals) {
      if (!Number.isInteger(meal.quantity) || meal.quantity < 1) {
        throw new Error("Each meal needs a quantity of at least 1.");
      }
    }
    const optionIds = [...new Set(input.meals.map((meal) => meal.mealOptionId))];
    const options = await db.mealOption.findMany({
      where: {
        id: { in: optionIds },
        weddingId: guest.weddingId,
        isActive: true,
      },
      select: { id: true },
    });
    if (options.length !== optionIds.length) {
      throw new Error("Pick meals from this wedding’s menu.");
    }
  } else if (input.meals.length > 0) {
    throw new Error("Meals are only needed if you are attending.");
  }

  const attending = input.choice === "yes";
  const rsvpStatus =
    input.choice === "yes"
      ? RsvpStatus.ATTENDING
      : input.choice === "no"
        ? RsvpStatus.DECLINED
        : RsvpStatus.MAYBE;

  const response = await db.$transaction(async (tx) => {
    await tx.guest.update({
      where: { id: guest.id },
      data: { rsvpStatus },
    });
    return tx.rsvpResponse.create({
      data: {
        guestId: guest.id,
        attending,
        headcount: input.choice === "yes" ? input.headcount : 0,
        message: input.message?.trim() ? input.message.trim() : null,
        userAgent: input.userAgent ?? null,
        meals:
          input.choice === "yes"
            ? {
                create: input.meals.map((meal) => ({
                  mealOptionId: meal.mealOptionId,
                  quantity: meal.quantity,
                  guestLabel: meal.guestLabel ?? null,
                })),
              }
            : undefined,
      },
      select: { id: true, guestId: true },
    });
  });

  return {
    responseId: response.id,
    guestId: guest.id,
    rsvpStatus,
  };
}

export async function loadRsvpPage(db: PrismaClient, token: string) {
  const guest = await db.guest.findUnique({
    where: { rsvpToken: token },
    select: {
      id: true,
      displayName: true,
      givenName: true,
      allocatedSeats: true,
      rsvpStatus: true,
      wedding: {
        select: {
          title: true,
          partnerAName: true,
          partnerBName: true,
          eventAt: true,
          timezone: true,
          venueName: true,
          venueAddress: true,
          venueLat: true,
          venueLng: true,
          calendarTitle: true,
          calendarDescription: true,
          mealOptions: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              name: true,
              description: true,
              kind: true,
            },
          },
        },
      },
    },
  });
  if (!guest) {
    return null;
  }
  return guest;
}

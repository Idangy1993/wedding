export type RsvpChoice = "yes" | "no" | "maybe";

export type MealChoice = {
  mealOptionId: string;
  quantity: number;
  guestLabel?: string;
};

import { GuestSide, TaskStatus } from "@prisma/client";

export const TASK_CATEGORIES = [
  "Venue",
  "Food",
  "Attire",
  "Paper",
  "People",
] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const TASK_OWNERS = [
  GuestSide.PARTNER_A,
  GuestSide.PARTNER_B,
  GuestSide.SHARED,
] as const;

export type TaskOwner = (typeof TASK_OWNERS)[number];

export const BOARD_COLUMNS: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.DONE,
];

export function isTaskOwner(value: string): value is TaskOwner {
  return (TASK_OWNERS as readonly string[]).includes(value);
}

export function isTaskCategory(value: string): value is TaskCategory {
  return (TASK_CATEGORIES as readonly string[]).includes(value);
}

export function columnLabel(status: TaskStatus): string {
  switch (status) {
    case TaskStatus.TODO:
      return "To do";
    case TaskStatus.IN_PROGRESS:
      return "Doing";
    case TaskStatus.DONE:
      return "Done";
  }
}

export function ownerFilterLabel(
  owner: TaskOwner | "all",
  partnerAName: string,
  partnerBName: string,
): string {
  switch (owner) {
    case "all":
      return "All";
    case GuestSide.PARTNER_A:
      return partnerAName;
    case GuestSide.PARTNER_B:
      return partnerBName;
    case GuestSide.SHARED:
      return "Both";
  }
}

export function parseOwnerFilter(
  value: string | undefined,
): TaskOwner | "all" {
  if (value === "partner_a") {
    return GuestSide.PARTNER_A;
  }
  if (value === "partner_b") {
    return GuestSide.PARTNER_B;
  }
  if (value === "both") {
    return GuestSide.SHARED;
  }
  return "all";
}

export function ownerToQuery(owner: TaskOwner | "all"): string | null {
  switch (owner) {
    case "all":
      return null;
    case GuestSide.PARTNER_A:
      return "partner_a";
    case GuestSide.PARTNER_B:
      return "partner_b";
    case GuestSide.SHARED:
      return "both";
  }
}

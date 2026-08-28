import { PipelineStatus } from "@prisma/client";

export const PIPELINE_FILTERS = [
  "all",
  "inbox",
  "invite",
  "maybe",
  "exclude",
] as const;

export type PipelineFilter = (typeof PIPELINE_FILTERS)[number];

type BadgeVariant = "inbox" | "invite" | "maybe" | "exclude";

export function parsePipelineFilter(value: string | undefined): PipelineFilter {
  if (value && PIPELINE_FILTERS.includes(value as PipelineFilter)) {
    return value as PipelineFilter;
  }
  return "all";
}

export function filterToStatus(
  filter: PipelineFilter,
): PipelineStatus | undefined {
  switch (filter) {
    case "inbox":
      return PipelineStatus.INBOX;
    case "invite":
      return PipelineStatus.INVITE;
    case "maybe":
      return PipelineStatus.MAYBE;
    case "exclude":
      return PipelineStatus.EXCLUDE;
    default:
      return undefined;
  }
}

export function pipelineLabel(status: PipelineStatus): string {
  switch (status) {
    case PipelineStatus.INBOX:
      return "Review";
    case PipelineStatus.INVITE:
      return "Invite";
    case PipelineStatus.MAYBE:
      return "Maybe";
    case PipelineStatus.EXCLUDE:
      return "Trash";
  }
}

export function pipelineBadgeVariant(status: PipelineStatus): BadgeVariant {
  switch (status) {
    case PipelineStatus.INBOX:
      return "inbox";
    case PipelineStatus.INVITE:
      return "invite";
    case PipelineStatus.MAYBE:
      return "maybe";
    case PipelineStatus.EXCLUDE:
      return "exclude";
  }
}

export function displayPhone(contact: {
  phonesE164: string[];
  phonesOriginal: string[];
}): string {
  return contact.phonesE164[0] ?? contact.phonesOriginal[0] ?? "No number";
}

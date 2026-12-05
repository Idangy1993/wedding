import { GuestSide, PipelineStatus } from "@prisma/client";

export const QUICK_TAGS = ["Family", "Work", "Friend", "Other"] as const;
export type QuickTag = (typeof QUICK_TAGS)[number];

export const ALLOWED_IMPORT_TAGS = [
  "Family",
  "Work",
  "Friend",
  "Other",
  "Army",
  "Photographer",
  "DJ",
  "Vendor",
] as const;

export type ImportPipeline = "INBOX" | "INVITE" | "MAYBE";

export type ImportRowDecision = {
  tags: string[];
  pipeline: ImportPipeline;
};

export type ImportBrush = QuickTag | "invite" | "maybe";

const ALLOWED_TAG_SET = new Set<string>(ALLOWED_IMPORT_TAGS);
const PIPELINE_SET = new Set<ImportPipeline>(["INBOX", "INVITE", "MAYBE"]);

export function isQuickTag(value: string): value is QuickTag {
  return (QUICK_TAGS as readonly string[]).includes(value);
}

export function isImportBrush(value: string): value is ImportBrush {
  return isQuickTag(value) || value === "invite" || value === "maybe";
}

export function toggleTag(tags: string[], tag: string): string[] {
  if (tags.includes(tag)) {
    return tags.filter((item) => item !== tag);
  }
  return [...tags, tag];
}

export function applyBrush(
  current: ImportRowDecision,
  brush: ImportBrush,
): ImportRowDecision {
  if (brush === "invite") {
    return {
      ...current,
      pipeline: current.pipeline === "INVITE" ? "INBOX" : "INVITE",
    };
  }
  if (brush === "maybe") {
    return {
      ...current,
      pipeline: current.pipeline === "MAYBE" ? "INBOX" : "MAYBE",
    };
  }
  return { ...current, tags: toggleTag(current.tags, brush) };
}

export function stampBrush(
  current: ImportRowDecision,
  brush: ImportBrush,
): ImportRowDecision {
  if (brush === "invite") {
    return { ...current, pipeline: "INVITE" };
  }
  if (brush === "maybe") {
    return { ...current, pipeline: "MAYBE" };
  }
  if (current.tags.includes(brush)) {
    return current;
  }
  return { ...current, tags: [...current.tags, brush] };
}

export function parseListSide(raw: string | null): GuestSide | null {
  if (
    raw === GuestSide.PARTNER_A ||
    raw === GuestSide.PARTNER_B ||
    raw === GuestSide.SHARED
  ) {
    return raw;
  }
  return null;
}

export const LIST_TAG = {
  PARTNER_A: "list:partner_a",
  PARTNER_B: "list:partner_b",
  SHARED: "list:shared",
  OVERLAP: "list:overlap",
} as const;

export const LIST_TAG_VALUES = [
  LIST_TAG.PARTNER_A,
  LIST_TAG.PARTNER_B,
  LIST_TAG.SHARED,
  LIST_TAG.OVERLAP,
] as const;

export const NICKNAME_MAX = 40;
export const IMPORT_TAG_PREFIX = "import:";

export type ListTag = (typeof LIST_TAG_VALUES)[number];
export type ListOwnerFilter = "all" | "partner_a" | "partner_b" | "shared";

export function importTag(importId: string): string {
  return `${IMPORT_TAG_PREFIX}${importId}`;
}

export function isImportTag(value: string): boolean {
  return value.startsWith(IMPORT_TAG_PREFIX);
}

export function hasImportTag(tags: string[], importId: string): boolean {
  return tags.includes(importTag(importId));
}

export function addImportTag(tags: string[], importId: string): string[] {
  const tag = importTag(importId);
  return tags.includes(tag) ? tags : [...tags, tag];
}

export function stripImportTag(tags: string[], importId: string): string[] {
  const tag = importTag(importId);
  return tags.filter((item) => item !== tag);
}

export function personOnImport(
  person: { importId: string | null; heuristicTags: string[] },
  importId: string,
): boolean {
  return person.importId === importId || hasImportTag(person.heuristicTags, importId);
}

export function parseImportId(raw: string | undefined): string | null {
  if (!raw || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
    return null;
  }
  return raw;
}

export function isListTag(value: string): value is ListTag {
  return (LIST_TAG_VALUES as readonly string[]).includes(value);
}

export function listTagFromSide(side: GuestSide): ListTag | null {
  switch (side) {
    case GuestSide.PARTNER_A:
      return LIST_TAG.PARTNER_A;
    case GuestSide.PARTNER_B:
      return LIST_TAG.PARTNER_B;
    case GuestSide.SHARED:
      return LIST_TAG.SHARED;
    default:
      return null;
  }
}

export function sideFromListTag(tag: string): GuestSide | null {
  switch (tag) {
    case LIST_TAG.PARTNER_A:
      return GuestSide.PARTNER_A;
    case LIST_TAG.PARTNER_B:
      return GuestSide.PARTNER_B;
    case LIST_TAG.SHARED:
      return GuestSide.SHARED;
    default:
      return null;
  }
}

export function sideFromListTags(tags: string[]): GuestSide | null {
  for (const tag of tags) {
    const side = sideFromListTag(tag);
    if (side) {
      return side;
    }
  }
  return null;
}

export function hasListTag(tags: string[], side: GuestSide): boolean {
  const tag = listTagFromSide(side);
  return tag ? tags.includes(tag) : false;
}

function withOverlap(tags: string[]): string[] {
  const hasA = tags.includes(LIST_TAG.PARTNER_A);
  const hasB = tags.includes(LIST_TAG.PARTNER_B);
  if (hasA && hasB && !tags.includes(LIST_TAG.OVERLAP)) {
    return [...tags, LIST_TAG.OVERLAP];
  }
  return tags;
}

export function setListTag(tags: string[], side: GuestSide): string[] {
  const nextTag = listTagFromSide(side);
  const without = tags.filter((tag) => !isListTag(tag));
  if (!nextTag) {
    return without;
  }
  return withOverlap([...without, nextTag]);
}

export function addListTag(tags: string[], side: GuestSide): string[] {
  const nextTag = listTagFromSide(side);
  if (!nextTag) {
    return tags;
  }
  if (tags.includes(nextTag)) {
    return withOverlap(tags);
  }
  return withOverlap([...tags, nextTag]);
}

export function parseNickname(raw: string): string | null {
  const next = raw.trim().replace(/\s+/g, " ");
  if (!next || next.length > NICKNAME_MAX) {
    return null;
  }
  return next;
}

export type ImportRowMatch = "new" | "duplicate" | "other_list";

export function classifyImportMatch(
  existingTags: string[] | null,
  inFileDuplicate: boolean,
  listSide: GuestSide | null,
  targetImportId?: string | null,
): ImportRowMatch {
  if (inFileDuplicate) {
    return "duplicate";
  }
  if (existingTags === null) {
    return "new";
  }
  if (targetImportId) {
    return hasImportTag(existingTags, targetImportId) ? "duplicate" : "other_list";
  }
  if (listSide && !hasListTag(existingTags, listSide)) {
    return "other_list";
  }
  return "duplicate";
}

export function parseListOwner(raw: string | undefined): ListOwnerFilter {
  if (raw === "partner_a" || raw === "partner_b" || raw === "shared") {
    return raw;
  }
  return "all";
}

export function listOwnerToQuery(owner: ListOwnerFilter): string | null {
  if (owner === "all") {
    return null;
  }
  return owner;
}

export function listTagsForPerson(
  tags: string[],
  side: GuestSide | null,
): string[] {
  if (tags.some((tag) => isListTag(tag) && tag !== LIST_TAG.OVERLAP)) {
    return tags;
  }
  const fromSide = side ? listTagFromSide(side) : null;
  return fromSide ? [...tags, fromSide] : tags;
}

export function listsOnPerson(
  tags: string[],
  side: GuestSide | null = null,
  namedListIds?: ReadonlySet<string> | null,
): string[] {
  const keys: string[] = [];
  const hasA =
    tags.includes(LIST_TAG.PARTNER_A) || side === GuestSide.PARTNER_A;
  const hasB =
    tags.includes(LIST_TAG.PARTNER_B) || side === GuestSide.PARTNER_B;
  const hasShared =
    tags.includes(LIST_TAG.SHARED) || side === GuestSide.SHARED;
  if (hasShared) {
    keys.push("partner_a", "partner_b");
  } else {
    if (hasA) keys.push("partner_a");
    if (hasB) keys.push("partner_b");
  }
  if (namedListIds) {
    for (const id of namedListIds) {
      if (hasImportTag(tags, id)) keys.push(importTag(id));
    }
  }
  return keys;
}

export function ownerSideForLists(
  tags: string[],
  side: GuestSide | null,
  importId: string | null,
  namedListIds: ReadonlySet<string>,
): GuestSide | null {
  const namedHome =
    importId !== null &&
    namedListIds.has(importId) &&
    !tags.some((tag) => isListTag(tag));
  return namedHome ? null : side;
}

export function personListOwner(
  tags: string[],
  side: GuestSide | null = null,
  namedListIds?: ReadonlySet<string> | null,
): "partner_a" | "partner_b" | "shared" | null {
  const keys = listsOnPerson(tags, side, namedListIds);
  if (keys.length >= 2) {
    return "shared";
  }
  if (keys[0] === "partner_a") {
    return "partner_a";
  }
  if (keys[0] === "partner_b") {
    return "partner_b";
  }
  return null;
}

export type ListOwnerAllMode = "union" | "leftover";

export function listOwnerMatches(
  tags: string[],
  owner: ListOwnerFilter,
  side: GuestSide | null = null,
  allMode: ListOwnerAllMode = "union",
  namedListIds?: ReadonlySet<string> | null,
): boolean {
  if (owner === "all") {
    if (allMode === "leftover") {
      return listsOnPerson(tags, side, namedListIds).length === 0;
    }
    return true;
  }
  return personListOwner(tags, side, namedListIds) === owner;
}

export function inviteSideFromContext(
  owner: ListOwnerFilter,
  tags: string[],
): typeof GuestSide.PARTNER_A | typeof GuestSide.PARTNER_B | typeof GuestSide.SHARED {
  if (owner === "partner_a") {
    return GuestSide.PARTNER_A;
  }
  if (owner === "partner_b") {
    return GuestSide.PARTNER_B;
  }
  if (owner === "shared") {
    return GuestSide.SHARED;
  }
  const hasA = tags.includes(LIST_TAG.PARTNER_A);
  const hasB = tags.includes(LIST_TAG.PARTNER_B);
  if (hasA && hasB) {
    return GuestSide.SHARED;
  }
  if (hasA) {
    return GuestSide.PARTNER_A;
  }
  if (hasB) {
    return GuestSide.PARTNER_B;
  }
  return GuestSide.SHARED;
}

function parsePipeline(raw: unknown): ImportPipeline | null {
  if (typeof raw !== "string" || !PIPELINE_SET.has(raw as ImportPipeline)) {
    return null;
  }
  return raw as ImportPipeline;
}

function parseTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const tags: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !ALLOWED_TAG_SET.has(item)) {
      continue;
    }
    if (!tags.includes(item)) {
      tags.push(item);
    }
  }
  return tags;
}

export function parseImportDecisions(
  raw: string | null,
): Record<string, ImportRowDecision> {
  if (!raw) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {};
  }

  const entries = Object.entries(parsed as Record<string, unknown>);
  if (entries.length > 20_000) {
    return {};
  }

  const decisions: Record<string, ImportRowDecision> = {};
  for (const [fingerprint, value] of entries) {
    if (!fingerprint || typeof value !== "object" || value === null) {
      continue;
    }
    const record = value as { tags?: unknown; pipeline?: unknown };
    const pipeline = parsePipeline(record.pipeline);
    if (!pipeline) {
      continue;
    }
    decisions[fingerprint] = {
      tags: parseTags(record.tags),
      pipeline,
    };
  }
  return decisions;
}

export function pipelineFromImport(pipeline: ImportPipeline): PipelineStatus {
  switch (pipeline) {
    case "INVITE":
      return PipelineStatus.INVITE;
    case "MAYBE":
      return PipelineStatus.MAYBE;
    case "INBOX":
      return PipelineStatus.INBOX;
  }
}

export function sideFilterForList(side: GuestSide | null): string {
  switch (side) {
    case GuestSide.PARTNER_A:
      return "partner_a";
    case GuestSide.PARTNER_B:
      return "partner_b";
    case GuestSide.SHARED:
      return "together";
    default:
      return "unassigned";
  }
}

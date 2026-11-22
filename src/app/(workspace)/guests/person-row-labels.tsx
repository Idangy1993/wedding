"use client";

import { GuestSide, PipelineStatus } from "@prisma/client";
import { X } from "lucide-react";
import {
  LIST_TAG,
  QUICK_TAGS,
  type QuickTag,
} from "@/lib/contacts/import-label";
import { TAG_CHIP } from "@/lib/people/labels";
import { sideLabel } from "@/lib/people/sides";
import { cn } from "@/lib/utils";

const TAG_CHIP_SIZE =
  "inline-flex h-6 min-h-6 items-center rounded-full px-2 text-[11px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";

const STATUS_CHIP =
  "inline-flex h-11 min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";

export function PersonListBadge({
  tags,
  side,
  partnerAName,
  partnerBName,
}: {
  tags: string[];
  side: GuestSide | null;
  partnerAName: string;
  partnerBName: string;
}) {
  const hasA = tags.includes(LIST_TAG.PARTNER_A);
  const hasB = tags.includes(LIST_TAG.PARTNER_B);
  const hasShared = tags.includes(LIST_TAG.SHARED);
  const overlap = hasA && hasB;
  const label = overlap
    ? "Both lists"
    : hasA
      ? partnerAName
      : hasB
        ? partnerBName
        : hasShared
          ? "Both"
          : side
            ? sideLabel(side, partnerAName, partnerBName)
            : "No list";
  return (
    <span
      className={cn(
        TAG_CHIP_SIZE,
        overlap || hasA || hasB || hasShared || side
          ? "bg-secondary text-ink"
          : "bg-transparent text-ink-muted ring-1 ring-inset ring-rule",
      )}
    >
      {label}
    </span>
  );
}

export function PersonTagCapsules({
  tags,
  canTag,
  disabled,
  onToggleTag,
}: {
  tags: string[];
  canTag: boolean;
  disabled?: boolean;
  onToggleTag: (tag: QuickTag) => void;
}) {
  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1"
      aria-label="Labels"
      onClick={(event) => event.stopPropagation()}
    >
      {QUICK_TAGS.map((tag) => {
        const on = tags.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            disabled={disabled || !canTag}
            aria-pressed={on}
            className={cn(
              TAG_CHIP_SIZE,
              on ? TAG_CHIP[tag].on : TAG_CHIP[tag].off,
            )}
            onClick={() => onToggleTag(tag)}
          >
            {tag}
          </button>
        );
      })}
    </div>
  );
}

export function PersonInviteToggles({
  pipeline,
  disabled,
  onSetPipeline,
  onExclude,
}: {
  pipeline: PipelineStatus;
  disabled?: boolean;
  onSetPipeline: (pipeline: "INVITE" | "MAYBE") => void;
  onExclude?: () => void;
}) {
  return (
    <div
      className="flex shrink-0 flex-nowrap items-center gap-1.5"
      aria-label="Invite status"
      draggable={false}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        aria-pressed={pipeline === PipelineStatus.INVITE}
        className={cn(
          STATUS_CHIP,
          pipeline === PipelineStatus.INVITE
            ? "bg-oxide text-canvas"
            : "bg-oxide/15 text-oxide hover:bg-oxide/25",
        )}
        onClick={() => onSetPipeline("INVITE")}
      >
        Invite
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={pipeline === PipelineStatus.MAYBE}
        className={cn(
          STATUS_CHIP,
          pipeline === PipelineStatus.MAYBE
            ? "bg-[#C4A035] text-[#1A1408]"
            : "bg-[#F5E6C8] text-[#7A5A12] hover:bg-[#EED9A8]",
        )}
        onClick={() => onSetPipeline("MAYBE")}
      >
        Maybe
      </button>
      {onExclude ? (
        <button
          type="button"
          disabled={disabled}
          aria-pressed={pipeline === PipelineStatus.EXCLUDE}
          className={cn(
            STATUS_CHIP,
            pipeline === PipelineStatus.EXCLUDE
              ? "bg-danger text-canvas"
              : "bg-danger/10 text-danger hover:bg-danger/15",
          )}
          onClick={onExclude}
        >
          Trash
        </button>
      ) : null}
    </div>
  );
}

export function PersonRowDismiss({
  name,
  disabled,
  onExclude,
}: {
  name: string;
  disabled?: boolean;
  onExclude: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`Send ${name} to Trash`}
      onClick={(event) => {
        event.stopPropagation();
        onExclude();
      }}
      className="absolute top-0.5 end-0.5 z-10 flex size-7 items-center justify-center rounded-full text-ink-muted hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide disabled:opacity-50"
    >
      <X className="size-3.5" strokeWidth={2.25} aria-hidden />
    </button>
  );
}

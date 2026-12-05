"use client";

import { GuestSide, PipelineStatus } from "@prisma/client";
import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { PersonRow } from "@/app/(workspace)/guests/types";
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
  "inline-flex h-8 min-h-8 items-center rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";

export function PersonListBadge({
  tags,
  side,
  partnerAName,
  partnerBName,
  listNames = [],
  onSeveralLists = false,
}: {
  tags: string[];
  side: GuestSide | null;
  partnerAName: string;
  partnerBName: string;
  listNames?: string[];
  onSeveralLists?: boolean;
}) {
  const hasA = tags.includes(LIST_TAG.PARTNER_A);
  const hasB = tags.includes(LIST_TAG.PARTNER_B);
  const hasShared = tags.includes(LIST_TAG.SHARED);
  const overlap = hasA && hasB;
  const names = listNames.map((name) => name.trim()).filter(Boolean);
  const partnerLabel = onSeveralLists || overlap
    ? "Both"
    : hasA
      ? partnerAName
      : hasB
        ? partnerBName
        : hasShared
          ? "Both"
          : null;
  const label =
    partnerLabel ??
    (side ? sideLabel(side, partnerAName, partnerBName) : null) ??
    names[0] ??
    "No list";
  const extras = names.filter((name) => name !== label);
  const marked = Boolean(partnerLabel || side || names.length > 0);
  return (
    <>
      <span
        className={cn(
          TAG_CHIP_SIZE,
          marked
            ? "bg-secondary text-ink"
            : "bg-transparent text-ink-muted ring-1 ring-inset ring-rule",
        )}
      >
        {label}
      </span>
      {extras.map((name) => (
        <span key={name} className={cn(TAG_CHIP_SIZE, "bg-secondary text-ink")}>
          {name}
        </span>
      ))}
    </>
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
      className="flex shrink-0 flex-nowrap items-center gap-1"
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

function groupOptionLabel(row: PersonRow): string {
  return row.householdName
    ? `${row.displayName} · ${row.householdName}`
    : row.displayName;
}

export function PersonRowGroupControls({
  person,
  people,
  seats,
  minSeats,
  disabled,
  onJoin,
  onSeats,
}: {
  person: PersonRow;
  people: PersonRow[];
  seats: number;
  minSeats: number;
  disabled?: boolean;
  onJoin: (otherGuestId: string) => void;
  onSeats: (allocatedSeats: number) => void;
}) {
  const seatsId = useId();
  const groupId = useId();
  const [seatsText, setSeatsText] = useState(String(seats));
  const choices = people
    .filter((row) => {
      if (!row.guestId || row.id === person.id) {
        return false;
      }
      if (person.householdId && row.householdId === person.householdId) {
        return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  useEffect(() => {
    setSeatsText(String(seats));
  }, [seats]);

  function commitSeats() {
    const next = Number.parseInt(seatsText, 10);
    if (!Number.isInteger(next) || next < minSeats) {
      setSeatsText(String(seats));
      return;
    }
    if (next === seats) {
      return;
    }
    onSeats(next);
  }

  return (
    <div
      className="flex shrink-0 items-center gap-1"
      draggable={false}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <label htmlFor={seatsId} className="sr-only">
        {`Seats for ${person.displayName}`}
      </label>
      <input
        id={seatsId}
        type="number"
        min={minSeats}
        step={1}
        inputMode="numeric"
        disabled={disabled}
        value={seatsText}
        aria-label={`Seats for ${person.displayName}`}
        className="h-8 w-10 min-h-8 rounded-md border border-input bg-surface px-1 text-center text-xs tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide disabled:cursor-not-allowed disabled:opacity-50"
        onChange={(event) => setSeatsText(event.target.value)}
        onBlur={() => commitSeats()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
      />
      <label htmlFor={groupId} className="sr-only">
        {`Group ${person.displayName} with`}
      </label>
      <select
        id={groupId}
        disabled={disabled || choices.length === 0}
        defaultValue=""
        aria-label={`Group ${person.displayName} with`}
        className="h-8 w-[7.25rem] min-h-8 rounded-md border border-input bg-surface px-1.5 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide disabled:cursor-not-allowed disabled:opacity-50"
        onChange={(event) => {
          const otherGuestId = event.target.value;
          event.target.value = "";
          if (otherGuestId) {
            onJoin(otherGuestId);
          }
        }}
      >
        <option value="">
          {choices.length === 0 ? "No one else" : "Group with"}
        </option>
        {choices.map((row) => (
          <option key={row.id} value={row.guestId ?? row.id}>
            {groupOptionLabel(row)}
          </option>
        ))}
      </select>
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

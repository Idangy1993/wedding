"use client";

import { GuestSide, PipelineStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  confirmNameListAction,
  previewNameListAction,
  type NameListConfirmState,
  type NameListPreviewState,
} from "@/app/(workspace)/import/actions";
import { Sheet } from "@/components/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { filterDirectory } from "@/lib/names/match";
import { NICKNAME_MAX, parseNickname } from "@/lib/contacts/import-label";
import type {
  NameListCandidate,
  NameListConfidence,
  NameListDecision,
  NameListMatchRow,
} from "@/lib/names/types";
import { useIsMobile } from "@/lib/media";
import { cn } from "@/lib/utils";

const PREVIEW_INITIAL: NameListPreviewState | null = null;
const CONFIRM_INITIAL: NameListConfirmState | null = null;
const MAX_FILE_BYTES = 5_000_000;

type DraftDecision =
  | "matched"
  | "already_invited"
  | "add"
  | "skip"
  | "pick"
  | "none";

type DraftRow = {
  index: number;
  name: NameListMatchRow["name"];
  alternatives: NameListCandidate[];
  suggested: NameListCandidate | null;
  confidence: NameListConfidence;
  decision: DraftDecision;
  selected: NameListCandidate | null;
};

function seedDraft(row: NameListMatchRow): DraftRow {
  const shared = {
    index: row.index,
    name: row.name,
    alternatives: row.alternatives,
    suggested: row.suggested,
    confidence: row.confidence,
  };
  if (row.confidence === "exact" && row.suggested?.alreadyInvited) {
    return {
      ...shared,
      decision: "already_invited",
      selected: row.suggested,
    };
  }
  if (row.confidence === "exact" && row.suggested) {
    return { ...shared, decision: "matched", selected: row.suggested };
  }
  if (row.confidence === "ambiguous" || row.confidence === "unique_given") {
    return { ...shared, decision: "pick", selected: null };
  }
  return { ...shared, decision: "add", selected: null };
}

function toDecision(row: DraftRow): NameListDecision {
  if (row.decision === "already_invited") {
    return {
      kind: "already_invited",
      contactId: row.selected?.contactId ?? undefined,
    };
  }
  if (row.decision === "add") {
    return {
      kind: "add",
      displayName: row.name.displayName,
      givenName: row.name.givenName,
      familyName: row.name.familyName,
      allocatedSeats: row.name.allocatedSeats,
      phoneOriginal: row.name.phoneOriginal,
    };
  }
  if (row.decision === "matched" && row.selected?.contactId) {
    return { kind: "match", contactId: row.selected.contactId };
  }
  if (row.decision === "matched" && row.selected?.guestId) {
    return { kind: "match_guest", guestId: row.selected.guestId };
  }
  return { kind: "skip" };
}

function statusBadge(decision: DraftDecision): {
  label: string;
  variant: "success" | "invite" | "secondary" | "outline" | "inbox";
} {
  switch (decision) {
    case "matched":
      return { label: "Matched", variant: "success" };
    case "already_invited":
      return { label: "Already invited", variant: "secondary" };
    case "add":
      return { label: "New", variant: "inbox" };
    case "skip":
      return { label: "Skip", variant: "outline" };
    case "pick":
    case "none":
      return { label: "Pick", variant: "invite" };
  }
}

function needsAttention(row: DraftRow): boolean {
  return row.decision === "none" || row.decision === "pick";
}

function isPaired(row: DraftRow): boolean {
  return row.decision === "matched" || row.decision === "already_invited";
}

type RowFilter = "needs" | "matched" | "all";

function skippedSummary(count: number, labels: string[]): string | null {
  if (count === 0) {
    return null;
  }
  const shown = labels.slice(0, 3).join(", ");
  const noun = count === 1 ? "heading" : "headings";
  if (count <= 3) {
    return `Skipped ${count} ${noun} (${shown}).`;
  }
  return `Skipped ${count} ${noun}, including ${shown}.`;
}

function openCandidates(
  row: DraftRow,
  claimed: Set<string>,
): NameListCandidate[] {
  const pool =
    row.alternatives.length > 0
      ? row.alternatives
      : row.suggested
        ? [row.suggested]
        : [];
  return pool.filter((person) => !claimed.has(person.key));
}

function CandidateChoice({
  person,
  onPick,
}: {
  person: NameListCandidate;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-md border border-rule bg-canvas px-4 py-3 text-start hover:border-ink/40"
      onClick={onPick}
    >
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink">
          {person.displayName}
        </span>
        <span className="mt-1 block text-sm tabular-nums text-ink-muted">
          {person.phone || "No number"}
        </span>
      </span>
      {person.alreadyInvited ? (
        <Badge variant="secondary">Already invited</Badge>
      ) : null}
    </button>
  );
}

function PersonSummary({ person }: { person: NameListCandidate }) {
  return (
    <div className="rounded-md border border-rule bg-canvas px-4 py-3">
      <p className="truncate font-medium text-ink">{person.displayName}</p>
      <p className="mt-1 text-sm tabular-nums text-ink-muted">
        {person.phone || "No number"}
      </p>
      {person.alreadyInvited ? (
        <p className="mt-2 text-sm text-ink-muted">Already invited</p>
      ) : null}
    </div>
  );
}

function ReviewCard({
  row,
  remaining,
  total,
  claimed,
  onPick,
  onFind,
  onAdd,
  onSkip,
}: {
  row: DraftRow;
  remaining: number;
  total: number;
  claimed: Set<string>;
  onPick: (person: NameListCandidate) => void;
  onFind: () => void;
  onAdd: () => void;
  onSkip: () => void;
}) {
  const choices = openCandidates(row, claimed);
  const likely = choices.length === 1;
  const ambiguous = choices.length > 1;
  const checked = total - remaining + 1;

  return (
    <section
      className="flex flex-col gap-5 rounded-md border border-rule bg-surface px-4 py-5"
      aria-labelledby="review-card-title"
    >
      <p className="text-sm tabular-nums text-ink-muted">
        {checked} of {total} to check · {remaining} left
      </p>
      <div>
        <p className="text-sm text-ink-muted">From the list</p>
        <h2 id="review-card-title" className="mt-1 text-2xl font-medium">
          {row.name.displayName}
        </h2>
      </div>
      {likely && choices[0] ? (
        <>
          <p className="text-[15px] leading-6 text-ink">
            Only one contact looks like this. Confirm it is them.
          </p>
          <PersonSummary person={choices[0]} />
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={() => onPick(choices[0]!)}>
              Yes, this is them
            </Button>
            <Button type="button" variant="secondary" onClick={onFind}>
              Not them
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={onAdd}
              >
                Add as new
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="flex-1"
                onClick={onSkip}
              >
                Skip
              </Button>
            </div>
          </div>
        </>
      ) : null}
      {ambiguous ? (
        <>
          <p className="text-[15px] leading-6 text-ink">
            A few people share this name. Pick the right one.
          </p>
          <ul className="flex flex-col gap-2">
            {choices.slice(0, 6).map((person) => (
              <li key={person.key}>
                <CandidateChoice person={person} onPick={() => onPick(person)} />
              </li>
            ))}
          </ul>
          {choices.length > 6 ? (
            <Button type="button" variant="secondary" onClick={onFind}>
              See all matches
            </Button>
          ) : null}
          <div className="flex flex-col gap-2">
            <Button type="button" variant="secondary" onClick={onFind}>
              Find someone else
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                onClick={onAdd}
              >
                Add as new
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="flex-1"
                onClick={onSkip}
              >
                Skip
              </Button>
            </div>
          </div>
        </>
      ) : null}
      {!likely && !ambiguous ? (
        <>
          <p className="text-[15px] leading-6 text-ink">
            No contact matches this name.
          </p>
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={onFind}>
              Find a contact
            </Button>
            <Button type="button" variant="secondary" onClick={onAdd}>
              Add without a number
            </Button>
            <Button type="button" variant="ghost" onClick={onSkip}>
              Skip
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}

export function NameListWizard({
  partnerAName,
  partnerBName,
  namedLists,
}: {
  partnerAName: string;
  partnerBName: string;
  namedLists: Array<{ id: string; nickname: string }>;
}) {
  const pasteId = useId();
  const fileId = useId();
  const findId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [listSide, setListSide] = useState<GuestSide | null>(null);
  const [targetImportId, setTargetImportId] = useState<string | null>(null);
  const [destination, setDestination] = useState<
    typeof PipelineStatus.INVITE | typeof PipelineStatus.MAYBE
  >(PipelineStatus.INVITE);
  const [nickname, setNickname] = useState("");
  const [edits, setEdits] = useState<Record<number, Partial<DraftRow>>>({});
  const [dismissed, setDismissed] = useState(false);
  const [filter, setFilter] = useState<RowFilter>("needs");
  const [findIndex, setFindIndex] = useState<number | null>(null);
  const [findQuery, setFindQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [previewState, previewAction, previewPending] = useActionState(
    previewNameListAction,
    PREVIEW_INITIAL,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState(
    confirmNameListAction,
    CONFIRM_INITIAL,
  );

  const drafts = useMemo(() => {
    if (dismissed || previewState?.ok !== true) {
      return [];
    }
    return previewState.rows.map((row) => {
      const base = seedDraft(row);
      const edit = edits[row.index];
      return edit ? { ...base, ...edit } : base;
    });
  }, [dismissed, edits, previewState]);
  const directory = previewState?.ok === true ? previewState.directory : [];
  const reviewing = drafts.length > 0;

  function claimedKeys(exceptIndex?: number): Set<string> {
    const keys = new Set<string>();
    for (const row of drafts) {
      if (row.index === exceptIndex) {
        continue;
      }
      if (
        (row.decision === "matched" || row.decision === "already_invited") &&
        row.selected
      ) {
        keys.add(row.selected.key);
      }
    }
    return keys;
  }

  function patchRow(index: number, next: Partial<DraftRow>) {
    setEdits((current) => ({
      ...current,
      [index]: { ...current[index], ...next },
    }));
  }

  function pickCandidate(index: number, candidate: NameListCandidate) {
    patchRow(index, {
      selected: candidate,
      decision: candidate.alreadyInvited ? "already_invited" : "matched",
    });
    setFindIndex(null);
    setFindQuery("");
  }

  function assignFile(next: File | undefined) {
    if (!next) {
      return;
    }
    if (/\.vcf$/i.test(next.name)) {
      setFileError("Use Contacts for phone dumps.");
      return;
    }
    if (!/\.(txt|csv)$/i.test(next.name)) {
      setFileError("Choose a .txt or .csv.");
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      setFileError("File is larger than 5 MB.");
      return;
    }
    setFileError(null);
    void next.text().then((contents) => {
      setText(contents);
      setDismissed(false);
      setEdits({});
      setFilter("needs");
      setFindIndex(null);
      setCursor(0);
      startTransition(() => {
        const data = new FormData();
        data.set("text", contents);
        previewAction(data);
      });
    });
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    assignFile(event.dataTransfer.files[0]);
  }

  function onPreview(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) {
      textareaRef.current?.focus();
      return;
    }
    setDismissed(false);
    setEdits({});
    setFilter("needs");
    setFindIndex(null);
    setCursor(0);
    startTransition(() => {
      const data = new FormData();
      data.set("text", text);
      previewAction(data);
    });
  }

  function onConfirm(event: FormEvent) {
    event.preventDefault();
    const listName = parseNickname(nickname);
    if (!listName || (!listSide && !targetImportId)) {
      return;
    }
    startTransition(() => {
      const data = new FormData();
      if (listSide) data.set("listSide", listSide);
      if (targetImportId) data.set("targetImportId", targetImportId);
      data.set("nickname", listName);
      data.set("nextStatus", destination);
      data.set("decisions", JSON.stringify(drafts.map(toDecision)));
      confirmAction(data);
    });
  }

  function clearList() {
    setDismissed(true);
    setEdits({});
    setFindIndex(null);
    textareaRef.current?.focus();
  }

  function addRemainingAsNew() {
    const next: Record<number, Partial<DraftRow>> = { ...edits };
    for (const row of drafts) {
      if (row.decision === "none" || row.decision === "pick") {
        next[row.index] = {
          ...next[row.index],
          decision: "add",
          selected: null,
        };
      }
    }
    setEdits(next);
  }

  const attention = drafts.filter(needsAttention);
  const paired = drafts.filter(isPaired);
  const visible =
    filter === "needs" && attention.length > 0
      ? attention
      : filter === "matched"
        ? paired
        : drafts;
  const focusRow = attention[0] ?? null;
  const matchedCount = drafts.filter((row) => row.decision === "matched").length;
  const addCount = drafts.filter((row) => row.decision === "add").length;
  const alreadyCount = drafts.filter(
    (row) => row.decision === "already_invited",
  ).length;
  const leftOff = attention.length;
  const inviteCount = matchedCount + addCount;
  const listName = parseNickname(nickname);
  const landingMaybe = destination === PipelineStatus.MAYBE;
  const canInvite =
    Boolean(listSide || targetImportId) && Boolean(listName) && inviteCount > 0;
  const skippedCount =
    previewState?.ok === true ? previewState.skippedCount : 0;
  const skippedLine = skippedSummary(
    skippedCount,
    previewState?.ok === true ? previewState.skippedLabels : [],
  );
  const findRow =
    findIndex === null
      ? null
      : (drafts.find((row) => row.index === findIndex) ?? null);
  const findResults = findRow
    ? (() => {
        const filtered = filterDirectory(
          findQuery,
          directory,
          claimedKeys(findRow.index),
        );
        if (findQuery.trim()) {
          return filtered.slice(0, 20);
        }
        const preferred = findRow.alternatives.filter(
          (person) => !claimedKeys(findRow.index).has(person.key),
        );
        const seen = new Set(preferred.map((person) => person.key));
        const rest = filtered.filter((person) => !seen.has(person.key));
        return [...preferred, ...rest].slice(0, 20);
      })()
    : [];

  const attentionIndexes = attention.map((row) =>
    drafts.findIndex((item) => item.index === row.index),
  );

  useEffect(() => {
    if (isMobile || !reviewing) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const indexes =
        filter === "matched"
          ? paired.map((row) =>
              drafts.findIndex((item) => item.index === row.index),
            )
          : attentionIndexes.length > 0
            ? attentionIndexes
            : drafts.map((_, index) => index);
      if (indexes.length === 0) {
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setCursor((current) => {
          const position = Math.max(0, indexes.indexOf(current));
          const next =
            event.key === "ArrowDown"
              ? (position + 1) % indexes.length
              : (position - 1 + indexes.length) % indexes.length;
          return indexes[next] ?? 0;
        });
        return;
      }
      const row = drafts[cursor];
      if (!row) {
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        setFindIndex(row.index);
        setFindQuery("");
        return;
      }
      if (event.key === "y" || event.key === "Y") {
        const choices = openCandidates(row, claimedKeys(row.index));
        if (choices.length === 1 && choices[0]) {
          event.preventDefault();
          pickCandidate(row.index, choices[0]);
        }
        return;
      }
      if (event.key === "a" || event.key === "A") {
        event.preventDefault();
        patchRow(row.index, { decision: "add", selected: null });
        return;
      }
      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        patchRow(row.index, { decision: "skip", selected: null });
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [attentionIndexes, cursor, drafts, filter, isMobile, paired, reviewing]);

  const owners: Array<{ value: GuestSide; label: string }> = useMemo(
    () => [
      { value: GuestSide.PARTNER_A, label: partnerAName },
      { value: GuestSide.PARTNER_B, label: partnerBName },
      { value: GuestSide.SHARED, label: "Together" },
    ],
    [partnerAName, partnerBName],
  );

  const errorMessage =
    fileError ??
    (previewState?.ok === false ? previewState.message : null) ??
    (confirmState?.ok === false ? confirmState.message : null);

  const findPanel = findRow ? (
    <div className="flex flex-col gap-3">
      <Label htmlFor={findId}>Find a contact</Label>
      <Input
        id={findId}
        value={findQuery}
        onChange={(event) => setFindQuery(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        autoFocus
        placeholder="Name or phone"
      />
      {findResults.length === 0 ? (
        <p className="text-sm text-ink-muted">No one matches.</p>
      ) : (
        <ul className="divide-y divide-rule overflow-hidden rounded-md border border-rule">
          {findResults.map((person) => (
            <li key={person.key}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-start hover:bg-secondary/70"
                onClick={() => pickCandidate(findRow.index, person)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {person.displayName}
                  </span>
                  <span className="block text-sm tabular-nums text-ink-muted">
                    {person.phone}
                  </span>
                </span>
                {person.alreadyInvited ? (
                  <Badge variant="secondary">Already invited</Badge>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

  if (reviewing) {
    const nicknameFields = (
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium" htmlFor="name-list-nickname">
            List nickname
          </label>
          <Input
            id="name-list-nickname"
            name="nickname"
            value={nickname}
            maxLength={NICKNAME_MAX}
            required
            autoComplete="off"
            placeholder="Mom’s list"
            className="mt-2"
            onChange={(event) => setNickname(event.target.value)}
          />
          {!listName ? (
            <p className="mt-2 text-sm text-ink-muted">
              Required. 1–{NICKNAME_MAX} characters.
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-sm font-medium" id="name-list-side">
            Whose list is this?
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-labelledby="name-list-side"
          >
            {owners.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={
                  !targetImportId && listSide === item.value
                    ? "default"
                    : "secondary"
                }
                onClick={() => {
                  setTargetImportId(null);
                  setListSide(item.value);
                }}
              >
                {item.label}
              </Button>
            ))}
            {namedLists.map((list) => (
              <Button
                key={list.id}
                type="button"
                size="sm"
                variant={targetImportId === list.id ? "default" : "secondary"}
                onClick={() => {
                  setListSide(null);
                  setTargetImportId(list.id);
                  setNickname(list.nickname);
                }}
              >
                {list.nickname}
              </Button>
            ))}
          </div>
          {!listSide && !targetImportId ? (
            <p className="mt-2 text-sm text-ink-muted">
              Required. {partnerAName}, {partnerBName}, Both, or an existing
              list. Someone already saved stays one person and is marked Both.
            </p>
          ) : null}
        </div>
        <div className="sm:col-span-2">
          <p className="text-sm font-medium" id="name-list-destination">
            Land on
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-labelledby="name-list-destination"
          >
            <Button
              type="button"
              size="sm"
              variant={
                destination === PipelineStatus.INVITE ? "default" : "secondary"
              }
              onClick={() => setDestination(PipelineStatus.INVITE)}
            >
              Invite
            </Button>
            <Button
              type="button"
              size="sm"
              variant={
                destination === PipelineStatus.MAYBE ? "default" : "secondary"
              }
              onClick={() => setDestination(PipelineStatus.MAYBE)}
            >
              Maybe
            </Button>
          </div>
        </div>
      </div>
    );

    return (
      <form onSubmit={onConfirm} className="flex flex-col gap-6">
        <p className="text-sm tabular-nums text-ink-muted">
          {matchedCount} matched · {attention.length} need a pick · {addCount}{" "}
          new
          {alreadyCount > 0 ? ` · ${alreadyCount} already invited` : ""}
        </p>
        {skippedLine ? (
          <p className="text-sm text-ink-muted">{skippedLine}</p>
        ) : null}
        {focusRow && filter === "needs" ? (
          <div className="md:hidden">
            <ReviewCard
              row={focusRow}
              remaining={attention.length}
              total={drafts.length}
              claimed={claimedKeys(focusRow.index)}
              onPick={(person) => pickCandidate(focusRow.index, person)}
              onFind={() => {
                setFindIndex(focusRow.index);
                setFindQuery("");
              }}
              onAdd={() =>
                patchRow(focusRow.index, { decision: "add", selected: null })
              }
              onSkip={() =>
                patchRow(focusRow.index, { decision: "skip", selected: null })
              }
            />
          </div>
        ) : null}
        {attention.length === 0 ? (
          <p className="text-[15px] leading-6 text-ink md:hidden" role="status">
            Every name has a decision. Name the list and send them to Invite or
            Maybe.
          </p>
        ) : null}
        {nicknameFields}
        <div
          className="flex flex-nowrap gap-2 overflow-x-auto"
          role="tablist"
          aria-label="Rows"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === "needs"}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm",
              filter === "needs"
                ? "bg-ink text-canvas"
                : "bg-secondary text-ink-muted hover:text-ink",
            )}
            onClick={() => setFilter("needs")}
          >
            Needs attention
            <span className="tabular-nums text-oxide">{attention.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "matched"}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm",
              filter === "matched"
                ? "bg-ink text-canvas"
                : "bg-secondary text-ink-muted hover:text-ink",
            )}
            onClick={() => setFilter("matched")}
          >
            Matched
            <span className="tabular-nums text-oxide">{paired.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm",
              filter === "all"
                ? "bg-ink text-canvas"
                : "bg-secondary text-ink-muted hover:text-ink",
            )}
            onClick={() => setFilter("all")}
          >
            All
            <span className="tabular-nums text-oxide">{drafts.length}</span>
          </button>
        </div>
        {attention.length > 0 ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {leftOff > 0 && filter !== "matched" ? (
              <p className="text-sm text-ink-muted" role="status">
                {leftOff} {leftOff === 1 ? "name" : "names"} will be left off.
              </p>
            ) : (
              <span />
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addRemainingAsNew}
            >
              Add remaining as new
            </Button>
          </div>
        ) : leftOff > 0 && filter !== "matched" ? (
          <p className="text-sm text-ink-muted" role="status">
            {leftOff} {leftOff === 1 ? "name" : "names"} will be left off.
          </p>
        ) : null}
        {filter === "matched" && paired.length === 0 ? (
          <p className="text-sm text-ink-muted" role="status">
            No matches yet. Confirm a name or keep matching.
          </p>
        ) : null}
        <ul
          className={cn(
            "divide-y divide-rule overflow-hidden rounded-md border border-rule bg-surface md:hidden",
            filter === "needs" && attention.length > 0 ? "hidden" : null,
          )}
          hidden={filter === "needs" && attention.length > 0}
        >
          {visible.map((row) => {
            const badge = statusBadge(row.decision);
            return (
              <li key={row.index} className="flex flex-col gap-3 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {row.name.displayName}
                    </p>
                    <p className="mt-1 truncate text-sm text-ink-muted">
                      {row.selected
                        ? `${row.selected.displayName} · ${row.selected.phone}`
                        : row.decision === "add"
                          ? (row.name.phoneOriginal ??
                            "No number yet. Add a phone later.")
                          : "No match yet"}
                    </p>
                  </div>
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </div>
                {filter === "matched" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setFindIndex(row.index);
                      setFindQuery("");
                    }}
                  >
                    Change
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-auto rounded-md border border-rule bg-surface md:block">
          <table className="w-full min-w-[36rem] text-start text-sm">
            <thead className="sticky top-0 border-b border-rule bg-surface text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">List name</th>
                <th className="px-4 py-3 font-medium">Match</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium"> </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const badge = statusBadge(row.decision);
                const active = cursor === row.index;
                const choices = openCandidates(row, claimedKeys(row.index));
                const yesCandidate =
                  needsAttention(row) && choices.length === 1
                    ? choices[0]
                    : null;
                return (
                  <tr
                    key={row.index}
                    className={active ? "bg-secondary/60" : undefined}
                  >
                    <td className="max-w-[10rem] truncate px-4 py-3 font-medium">
                      {row.name.displayName}
                    </td>
                    <td className="max-w-[12rem] truncate px-4 py-3">
                      {row.decision === "add"
                        ? "New guest"
                        : row.selected
                          ? row.selected.displayName
                          : yesCandidate
                            ? `${yesCandidate.displayName}?`
                            : choices.length > 1
                              ? `${choices.length} people`
                              : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink-muted">
                      {row.decision === "add"
                        ? (row.name.phoneOriginal ?? "No number")
                        : (row.selected?.phone ??
                          yesCandidate?.phone ??
                          "—")}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {yesCandidate ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              pickCandidate(row.index, yesCandidate)
                            }
                          >
                            Yes
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setCursor(row.index);
                            setFindIndex(row.index);
                            setFindQuery("");
                          }}
                        >
                          {isPaired(row) ? "Change" : "Find"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            patchRow(row.index, {
                              decision: "add",
                              selected: null,
                            })
                          }
                        >
                          Add
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            patchRow(row.index, {
                              decision: "skip",
                              selected: null,
                            })
                          }
                        >
                          Skip
                        </Button>
                      </div>
                      {findIndex === row.index && !isMobile ? (
                        <div className="mt-3 min-w-[16rem]">{findPanel}</div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hidden text-sm text-ink-muted md:block">
          ↑↓ next · Y Yes · Enter Find · A Add · S Skip
        </p>
        <div
          className={cn(
            "border-t border-rule bg-canvas py-4 md:static md:bottom-auto",
            attention.length === 0
              ? "sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10"
              : null,
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm tabular-nums text-ink-muted">
              {(!listSide && !targetImportId) || !listName
                ? landingMaybe
                  ? `Name the list and pick whose it is, then send ${inviteCount} to Maybe.`
                  : `Name the list and pick whose it is, then invite ${inviteCount}.`
                : inviteCount === 0
                  ? "Match or add someone before confirming."
                  : landingMaybe
                    ? `Send ${inviteCount} ${inviteCount === 1 ? "person" : "people"} to Maybe.`
                    : `Invite ${inviteCount} ${inviteCount === 1 ? "person" : "people"}.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={clearList}>
                Paste Another List
              </Button>
              <Button type="submit" disabled={confirmPending || !canInvite}>
                {confirmPending ? (
                  <>
                    <Loader2 className="animate-spin" />
                    {landingMaybe ? "Sending…" : "Inviting…"}
                  </>
                ) : landingMaybe ? (
                  `Send ${inviteCount} to Maybe`
                ) : (
                  `Invite ${inviteCount}`
                )}
              </Button>
            </div>
          </div>
        </div>
        {errorMessage ? (
          <p className="text-sm text-danger" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {findRow && isMobile ? (
          <Sheet
            labelledBy="find-contact-title"
            onClose={() => setFindIndex(null)}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 id="find-contact-title" className="text-lg font-medium">
                Find {findRow.name.displayName}
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-sheet-close
                onClick={() => setFindIndex(null)}
              >
                Close
              </Button>
            </div>
            {findPanel}
          </Sheet>
        ) : null}
      </form>
    );
  }

  return (
    <form onSubmit={onPreview} className="flex flex-col gap-6">
      <div>
        <Label htmlFor={pasteId}>Add a list</Label>
        <Textarea
          ref={textareaRef}
          id={pasteId}
          name="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          className="mt-2 min-h-40"
          placeholder="Dana Levi 054-303-4040&#10;Amit&#10;Yossi Cohen +972501112233"
        />
        {!text.trim() ? (
          <div className="mt-3">
            <p className="text-lg font-medium">Paste a list</p>
            <p className="mt-1 max-w-md text-[15px] leading-6 text-ink-muted">
              WhatsApp, Notes, or a spreadsheet of names and numbers. Headings
              like Family or Mom’s side are skipped. Same first names need a
              tap. Then send them to Invite or Maybe.
            </p>
          </div>
        ) : null}
      </div>
      <label
        htmlFor={fileId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-4 py-3 text-sm transition-colors",
          dragging
            ? "border-ink bg-surface"
            : "border-dashed border-rule bg-surface hover:border-ink/50",
        )}
      >
        Choose a .txt or .csv
        <input
          ref={fileRef}
          id={fileId}
          type="file"
          accept=".txt,.csv,text/plain,text/csv"
          className="sr-only"
          onChange={(event) => assignFile(event.target.files?.[0])}
        />
      </label>
      {previewPending ? (
        <ul className="divide-y divide-rule overflow-hidden rounded-md border border-rule bg-surface delay-300">
          {["a", "b", "c"].map((key) => (
            <li key={key} className="h-16 animate-pulse bg-secondary/60" />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={previewPending || !text.trim()}>
          {previewPending ? (
            <>
              <Loader2 className="animate-spin" />
              Matching…
            </>
          ) : (
            "Match Names"
          )}
        </Button>
      </div>
      {errorMessage ? (
        <p className="text-sm text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}

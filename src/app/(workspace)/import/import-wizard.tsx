"use client";

import { GuestSide } from "@prisma/client";
import { Loader2 } from "lucide-react";
import {
  startTransition,
  useActionState,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  confirmImportAction,
  previewImportAction,
  type ConfirmActionState,
  type PreviewActionState,
} from "@/app/(workspace)/import/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  classifyImportMatch,
  LIST_TAG,
  NICKNAME_MAX,
  parseNickname,
} from "@/lib/contacts/import-label";
import type { PreviewKind, PreviewRow } from "@/lib/contacts/preview-import";

const PREVIEW_INITIAL: PreviewActionState | null = null;
const CONFIRM_INITIAL: ConfirmActionState | null = null;
const MAX_FILE_BYTES = 5_000_000;

function formatBytes(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }
  return `${Math.round(size / 1024)} KB`;
}

function statusLabel(
  kind: PreviewKind,
  row: PreviewRow,
  partnerAName: string,
  partnerBName: string,
): string {
  if (kind === "new") {
    return "New";
  }
  if (kind === "skipped") {
    return row.message ? `Skipped · ${row.message}` : "Skipped";
  }
  if (kind === "duplicate") {
    return "Already on this list";
  }
  const tags = row.existingTags ?? [];
  const hasA = tags.includes(LIST_TAG.PARTNER_A);
  const hasB = tags.includes(LIST_TAG.PARTNER_B);
  if (hasA && !hasB) {
    return `On ${partnerAName}'s list · will show on both`;
  }
  if (hasB && !hasA) {
    return `On ${partnerBName}'s list · will show on both`;
  }
  return "Already imported · will add to this list";
}

function fileToFormData(file: File): FormData {
  const data = new FormData();
  data.set("file", file);
  return data;
}

function PreviewActions({
  addLabel,
  addCount,
  confirmPending,
  canAdd,
  onClear,
}: {
  addLabel: string;
  addCount: number;
  confirmPending: boolean;
  canAdd: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm tabular-nums text-ink-muted">{addLabel}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" onClick={onClear}>
          Choose Another File
        </Button>
        <Button type="submit" disabled={confirmPending || addCount === 0 || !canAdd}>
          {confirmPending ? (
            <>
              <Loader2 className="animate-spin" />
              Adding…
            </>
          ) : (
            `Add ${addCount} ${addCount === 1 ? "Person" : "People"}`
          )}
        </Button>
      </div>
    </div>
  );
}

export function ImportWizard({
  partnerAName,
  partnerBName,
  namedLists,
}: {
  partnerAName: string;
  partnerBName: string;
  namedLists: Array<{ id: string; nickname: string }>;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dismissedPreview, setDismissedPreview] = useState(false);
  const [listSide, setListSide] = useState<GuestSide | null>(null);
  const [targetImportId, setTargetImportId] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [previewState, previewAction, previewPending] = useActionState(
    previewImportAction,
    PREVIEW_INITIAL,
  );
  const [confirmState, confirmAction, confirmPending] = useActionState(
    confirmImportAction,
    CONFIRM_INITIAL,
  );

  function assignFile(next: File | undefined) {
    if (!next) {
      return;
    }
    if (!/\.(vcf|csv)$/i.test(next.name)) {
      setFileError("Choose a .vcf or .csv file.");
      setFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      setFileError("File is larger than 5 MB.");
      setFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      return;
    }
    setFile(next);
    setFileError(null);
    setDismissedPreview(false);
    if (inputRef.current) {
      const transfer = new DataTransfer();
      transfer.items.add(next);
      inputRef.current.files = transfer.files;
    }
    startTransition(() => {
      previewAction(fileToFormData(next));
    });
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    assignFile(event.dataTransfer.files[0]);
  }

  function clearFile() {
    setFile(null);
    setFileError(null);
    setDismissedPreview(true);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  function onConfirm(event: FormEvent) {
    event.preventDefault();
    const listName = parseNickname(nickname);
    if (!file || !listName || (!listSide && !targetImportId)) {
      return;
    }
    startTransition(() => {
      const data = fileToFormData(file);
      if (listSide) data.set("listSide", listSide);
      if (targetImportId) data.set("targetImportId", targetImportId);
      data.set("nickname", listName);
      confirmAction(data);
    });
  }

  const previewOk =
    !dismissedPreview && previewState?.ok === true ? previewState : null;
  const errorMessage =
    fileError ??
    (previewState?.ok === false ? previewState.message : null) ??
    (confirmState?.ok === false ? confirmState.message : null);

  if (previewOk && file) {
    const listName = parseNickname(nickname);
    const rows = previewOk.rows.map((row) => {
      if (row.kind === "skipped") {
        return row;
      }
      return {
        ...row,
        kind: classifyImportMatch(
          row.existingTags,
          row.inFileDuplicate,
          listSide,
          targetImportId,
        ),
      };
    });
    const newCount = rows.filter((row) => row.kind === "new").length;
    const otherListCount = rows.filter(
      (row) => row.kind === "other_list",
    ).length;
    const duplicateCount = rows.filter(
      (row) => row.kind === "duplicate",
    ).length;
    const addCount = newCount + otherListCount;
    const canAdd = Boolean(listName) && Boolean(listSide || targetImportId);
    const targetName = namedLists.find((list) => list.id === targetImportId)
      ?.nickname;
    const ownerName = targetName
      ? targetName
      : listSide === GuestSide.PARTNER_A
        ? partnerAName
        : listSide === GuestSide.PARTNER_B
          ? partnerBName
          : "Both";
    const addLabel =
      addCount === 0
        ? "No new people in this file."
        : !canAdd
          ? `Name the list and pick whose it is, then add ${addCount} ${addCount === 1 ? "person" : "people"} to Review.`
          : `Add ${addCount} ${addCount === 1 ? "person" : "people"} to ${ownerName}’s Review.`;

    const owners: Array<{ value: GuestSide; label: string }> = [
      { value: GuestSide.PARTNER_A, label: partnerAName },
      { value: GuestSide.PARTNER_B, label: partnerBName },
      { value: GuestSide.SHARED, label: "Both" },
    ];

    return (
      <form onSubmit={onConfirm} className="flex flex-col gap-6">
        <p className="text-sm tabular-nums text-ink-muted">
          {newCount} new · {otherListCount} already on the other list ·{" "}
          {duplicateCount} already on this list · {previewOk.skippedCount}{" "}
          skipped
        </p>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium" htmlFor="import-nickname">
              List nickname
            </label>
            <Input
              id="import-nickname"
              name="nickname"
              value={nickname}
              maxLength={NICKNAME_MAX}
              required
              autoComplete="off"
              placeholder="Idan’s iPhone"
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
            <p className="text-sm font-medium" id="import-list">
              Whose list is this?
            </p>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="group"
              aria-labelledby="import-list"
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
                list. Someone already on another list is kept once and marked
                Both.
              </p>
            ) : null}
          </div>
        </div>
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 border-t border-rule bg-canvas py-4 md:static md:bottom-auto md:border-b md:border-t-0">
          <PreviewActions
            addLabel={addLabel}
            addCount={addCount}
            confirmPending={confirmPending}
            canAdd={canAdd}
            onClear={clearFile}
          />
        </div>
        <ul className="divide-y divide-rule overflow-hidden rounded-md border border-rule bg-surface md:hidden">
          {rows.map((row, index) => (
            <li
              key={`${row.fullName}-${index}`}
              className={
                row.kind === "duplicate" || row.kind === "skipped"
                  ? "px-4 py-3 text-ink-muted"
                  : "px-4 py-3 text-ink"
              }
            >
              <p className="truncate font-medium text-ink">{row.fullName}</p>
              <p className="mt-1 text-sm tabular-nums">
                {row.phone || "No number"}
              </p>
              <p className="mt-1 text-sm">
                {statusLabel(row.kind, row, partnerAName, partnerBName)}
              </p>
            </li>
          ))}
        </ul>
        <div className="hidden max-h-[min(28rem,50vh)] overflow-auto rounded-md border border-rule bg-surface md:block">
          <table className="w-full min-w-[32rem] text-start text-sm">
            <thead className="sticky top-0 border-b border-rule bg-surface text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.fullName}-${index}`}
                  className={
                    row.kind === "duplicate" || row.kind === "skipped"
                      ? "text-ink-muted"
                      : "text-ink"
                  }
                >
                  <td className="max-w-[12rem] truncate px-4 py-3">
                    {row.fullName}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.phone || "—"}</td>
                  <td className="px-4 py-3">
                    {statusLabel(
                      row.kind,
                      row,
                      partnerAName,
                      partnerBName,
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="hidden md:block">
          <PreviewActions
            addLabel={addLabel}
            addCount={addCount}
            confirmPending={confirmPending}
            canAdd={canAdd}
            onClear={clearFile}
          />
        </div>
        {addCount === 0 ? (
          <p className="text-sm text-ink-muted">
            Nothing new to add — every row is already on this list or skipped.
          </p>
        ) : null}
        {errorMessage ? (
          <p className="text-sm text-danger" role="alert">
            {errorMessage}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-md border px-8 text-center transition-colors ${
          dragging
            ? "border-ink bg-surface"
            : "border-dashed border-rule bg-surface hover:border-ink/50"
        }`}
      >
        <span className="text-2xl font-medium leading-tight tracking-tight text-ink md:text-[28px]">
          {previewPending
            ? "Reading the file…"
            : file
              ? file.name
              : "Choose a file"}
        </span>
        <span className="mt-3 text-sm text-ink-muted">
          {previewPending
            ? "This takes a moment."
            : file
              ? formatBytes(file.size)
              : "vCard or CSV · 5 MB max · drop also works on desktop"}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          name="file"
          type="file"
          accept=".vcf,.csv,text/vcard,text/csv"
          className="sr-only"
          onChange={(event) => assignFile(event.target.files?.[0])}
        />
      </label>
      {file && !previewPending ? (
        <div className="flex items-center justify-between gap-4 rounded-md border border-rule bg-surface px-4 py-3">
          <p className="min-w-0 truncate text-sm text-ink">
            {file.name}
            <span className="ms-2 text-ink-muted">{formatBytes(file.size)}</span>
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={clearFile}>
            Remove
          </Button>
        </div>
      ) : null}
      {previewPending ? (
        <p className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="size-4 animate-spin" />
          Reading…
        </p>
      ) : (
        <p className="text-sm text-ink-muted">
          Choose a file. Name the list, pick whose it is, then add people to
          Review.
        </p>
      )}
      {errorMessage ? (
        <p className="text-sm text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

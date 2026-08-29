"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  deleteImportedListAction,
  renameImportedListAction,
} from "@/app/(workspace)/import/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  importedListLabel,
  importSourceLabel,
  type ImportedList,
} from "@/lib/contacts/imported-lists";
import { NICKNAME_MAX, parseNickname } from "@/lib/contacts/import-label";
import { cn } from "@/lib/utils";

function formatListDate(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ImportListRow({ list }: { list: ImportedList }) {
  const router = useRouter();
  const label = importedListLabel(list);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [nickname, setNickname] = useState(list.nickname || label);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const listName = parseNickname(nickname);

  async function onRename() {
    if (!listName) {
      return;
    }
    setPending(true);
    setMessage(null);
    const data = new FormData();
    data.set("importId", list.id);
    data.set("nickname", listName);
    const result = await renameImportedListAction(data);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setEditing(false);
    router.refresh();
  }

  async function onDelete() {
    setPending(true);
    setMessage(null);
    const data = new FormData();
    data.set("importId", list.id);
    const result = await deleteImportedListAction(data);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {editing ? (
            <div>
              <label className="sr-only" htmlFor={`rename-${list.id}`}>
                List nickname
              </label>
              <Input
                id={`rename-${list.id}`}
                value={nickname}
                maxLength={NICKNAME_MAX}
                autoComplete="off"
                className="max-w-xs"
                onChange={(event) => setNickname(event.target.value)}
              />
            </div>
          ) : (
            <p className="truncate font-medium text-ink">{label}</p>
          )}
          <p className="mt-1 text-sm tabular-nums text-ink-muted">
            {list.personCount} {list.personCount === 1 ? "person" : "people"} ·{" "}
            {importSourceLabel(list.source)} · {formatListDate(list.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button
                type="button"
                size="sm"
                disabled={pending || !listName}
                onClick={() => void onRename()}
              >
                Save
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setEditing(false);
                  setNickname(list.nickname || label);
                  setMessage(null);
                }}
              >
                Cancel
              </Button>
            </>
          ) : confirming ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => void onDelete()}
              >
                Remove list
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Link
                href={
                  list.source === "MANUAL"
                    ? `/guests?side=invite&import=${list.id}`
                    : `/guests?import=${list.id}`
                }
                className={cn(
                  "inline-flex h-9 min-h-9 items-center rounded-md bg-ink px-3 text-sm font-medium text-canvas no-underline hover:bg-ink/85",
                )}
              >
                Open
              </Link>
              <Link
                href={`/guests/export?import=${list.id}`}
                className={cn(
                  "inline-flex h-9 min-h-9 items-center rounded-md bg-secondary px-3 text-sm font-medium text-ink no-underline hover:bg-secondary/80",
                )}
              >
                Export
              </Link>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setEditing(true)}
              >
                Rename
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirming(true)}
              >
                Delete
              </Button>
            </>
          )}
        </div>
      </div>
      {confirming && !editing ? (
        <p className="text-sm text-ink-muted">
          Remove “{label}” and the people on it? This cannot be undone.
        </p>
      ) : null}
      {message ? (
        <p className="text-sm text-danger" role="alert">
          {message}
        </p>
      ) : null}
    </li>
  );
}

export function ImportLists({ lists }: { lists: ImportedList[] }) {
  return (
    <section className="mt-16 max-w-3xl" aria-labelledby="imported-lists-heading">
      <h2
        id="imported-lists-heading"
        className="text-lg font-medium tracking-tight"
      >
        Imported lists
      </h2>
      {lists.length === 0 ? (
        <p className="mt-3 text-[15px] leading-6 text-ink-muted">
          Lists you import or match show up here. Open one to see those people.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-rule overflow-hidden rounded-md border border-rule bg-surface">
          {lists.map((list) => (
            <ImportListRow key={list.id} list={list} />
          ))}
        </ul>
      )}
    </section>
  );
}

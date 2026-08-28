"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { savePlanDocUrlAction } from "@/app/(workspace)/plan/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseGoogleDocUrl } from "@/lib/planning/google-doc";

export function PlanDocument({
  coupleLabel,
  planDocUrl,
}: {
  coupleLabel: string;
  planDocUrl: string | null;
}) {
  const inputId = useId();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [changing, setChanging] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const parsed = planDocUrl ? parseGoogleDocUrl(planDocUrl) : null;

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const result = await savePlanDocUrlAction(url);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setUrl("");
    setChanging(false);
    router.refresh();
  }

  async function onRemove() {
    setPending(true);
    setMessage(null);
    const result = await savePlanDocUrlAction("");
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  if (!parsed || changing) {
    return (
      <div className="mx-auto w-full max-w-[816px]">
        <div className="min-h-0 rounded-md border border-rule bg-surface px-5 py-8 shadow-[0_1px_2px_rgba(22,22,21,0.06)] md:min-h-[70vh] md:px-16 md:py-14">
          <p className="text-sm text-ink-muted">{coupleLabel}</p>
          <h2 className="mt-6 text-2xl font-medium leading-tight tracking-tight md:text-[28px]">
            Shared plan
          </h2>
          <p className="mt-3 max-w-md text-[15px] leading-6 text-ink-muted">
            Paste a Google Doc or Sheet the couple already uses. View or edit
            share is fine. It stays on this page until you change it.
          </p>
          <form onSubmit={onSave} className="mt-8 flex flex-col gap-3">
            <Label htmlFor={inputId}>Google Doc or Sheet link</Label>
            <Input
              id={inputId}
              type="url"
              name="planDocUrl"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://docs.google.com/…"
              autoComplete="url"
              inputMode="url"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending || url.trim() === ""}>
                {pending ? "Opening…" : "Show Document"}
              </Button>
              {parsed ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    setChanging(false);
                    setMessage(null);
                    setUrl("");
                  }}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
          <p className="mt-6 text-sm leading-6 text-ink-muted">
            In Google Docs or Sheets: Share → Anyone with the link can view or
            edit. Published “Publish to web” links work too.
          </p>
          {message ? (
            <p className="mt-4 text-sm text-danger" role="alert">
              {message}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="rounded-md border border-rule bg-surface px-5 py-6 md:hidden">
        <p className="text-sm text-ink-muted">{coupleLabel}</p>
        <p className="mt-3 text-[15px] leading-6 text-ink-muted">
          {parsed.published
            ? "Published view. Open it in Google to read or edit on your phone."
            : parsed.kind === "spreadsheet"
              ? "Edits save in Google Sheets. Open the sheet instead of embedding it here."
              : "Edits save in Google Docs. Open the doc instead of embedding it here."}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Button asChild>
            <a href={parsed.editUrl} target="_blank" rel="noreferrer">
              {parsed.kind === "spreadsheet"
                ? "Open in Google Sheets"
                : "Open in Google Docs"}
            </a>
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setChanging(true)}
          >
            Change
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => void onRemove()}
          >
            Remove document
          </Button>
        </div>
      </div>

      <div className="hidden min-h-0 flex-1 flex-col gap-4 md:flex">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">
            {parsed.published
              ? "Published view. It stays here until you change it."
              : parsed.kind === "spreadsheet"
                ? "Shared with the couple and the producer. Edits save in Google Sheets."
                : "Shared with the couple and the producer. Edits save in Google Docs."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setChanging(true)}
            >
              Change
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href={parsed.editUrl} target="_blank" rel="noreferrer">
                {parsed.kind === "spreadsheet"
                  ? "Open in Google Sheets"
                  : "Open in Google Docs"}
              </a>
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-rule bg-surface shadow-[0_1px_2px_rgba(22,22,21,0.06)]">
          <iframe
            title={`${coupleLabel} plan`}
            src={parsed.embedUrl}
            className="h-[calc(100dvh-12rem)] w-full border-0 bg-surface"
            allow="clipboard-write"
          />
        </div>
        <button
          type="button"
          className="self-start text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          disabled={pending}
          onClick={() => void onRemove()}
        >
          Remove document
        </button>
      </div>
      {message ? (
        <p className="text-sm text-danger" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}

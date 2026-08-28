"use client";

import { useId, useState } from "react";
import {
  excludeContactAction,
  excludeGuestAction,
  setPersonPipelineAction,
  triageContactAction,
} from "@/app/(workspace)/guests/actions";
import type { PersonRow } from "@/app/(workspace)/guests/types";
import { Sheet } from "@/components/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  displayPhone,
  pipelineBadgeVariant,
  pipelineLabel,
} from "@/lib/pipeline";

export function PersonDrawer({
  person,
  onClose,
  onAssigned,
}: {
  person: PersonRow;
  onClose: () => void;
  onAssigned: (message: string) => void;
}) {
  const titleId = useId();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const phones =
    person.phonesE164.length > 0 ? person.phonesE164 : person.phonesOriginal;

  async function movePerson(next: "INVITE" | "MAYBE" | "EXCLUDE") {
    if (busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result =
        next === "EXCLUDE"
          ? person.guestId
            ? await excludeGuestAction(person.guestId)
            : person.contactId
              ? await excludeContactAction(person.contactId)
              : { ok: false as const, message: "Could not update this person." }
          : person.guestId
            ? await setPersonPipelineAction(person.guestId, next)
            : person.contactId
              ? await triageContactAction(person.contactId, next)
              : { ok: false as const, message: "Could not update this person." };
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onAssigned(
        next === "EXCLUDE"
          ? `${person.displayName} · Trash`
          : next === "MAYBE"
            ? `${person.displayName} · Maybe`
            : `${person.displayName} · Invite`,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2
          id={titleId}
          className="text-2xl font-medium leading-tight tracking-tight md:text-[28px]"
        >
          {person.displayName}
        </h2>
        <Button data-sheet-close variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <dl className="mt-8 space-y-5 text-[15px] leading-6">
        <div>
          <dt className="text-sm text-ink-muted">Phone</dt>
          <dd className="mt-1 tabular-nums text-ink">
            {phones.length > 0 ? phones.join(" · ") : "No number"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-muted">Email</dt>
          <dd className="mt-1 break-words text-ink">
            {person.emails[0] ?? "No email"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-muted">Pipeline</dt>
          <dd className="mt-2">
            <Badge variant={pipelineBadgeVariant(person.pipelineStatus)}>
              {pipelineLabel(person.pipelineStatus)}
            </Badge>
          </dd>
        </div>
      </dl>

      <div className="mt-8 flex flex-col gap-2">
        <p className="text-sm font-medium">Send to…</p>
        <Button
          type="button"
          onClick={() => void movePerson("INVITE")}
          disabled={busy}
        >
          Invite
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => void movePerson("MAYBE")}
          disabled={busy}
        >
          Maybe
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => void movePerson("EXCLUDE")}
          disabled={busy}
        >
          Trash
        </Button>
      </div>

      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <p className="mt-auto pt-8 text-sm text-ink-muted">
        {displayPhone({
          phonesE164: person.phonesE164,
          phonesOriginal: person.phonesOriginal,
        })}
      </p>
    </Sheet>
  );
}

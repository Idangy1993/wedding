"use client";

import { RsvpStatus } from "@prisma/client";
import { useId, useState } from "react";
import { sendWhatsAppBulkAction } from "@/app/(workspace)/guests/actions";
import type { PersonRow } from "@/app/(workspace)/guests/types";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fillRsvpMessage } from "@/lib/people/rsvp";

const SEND_BATCH = 25;

export function inviteSendBuckets(rows: PersonRow[]) {
  const ready: PersonRow[] = [];
  const missingPhone: PersonRow[] = [];
  let awaiting = 0;
  for (const row of rows) {
    if (row.rsvpStatus === RsvpStatus.PENDING) {
      awaiting += 1;
    }
    if (
      !row.guestId ||
      !row.rsvpToken ||
      row.rsvpStatus !== RsvpStatus.NOT_SENT
    ) {
      continue;
    }
    if (row.phonesE164[0]) {
      ready.push(row);
    } else {
      missingPhone.push(row);
    }
  }
  return { ready, missingPhone, awaiting };
}

export function SendWhatsAppSheet({
  rows,
  template,
  configured,
  onClose,
  onSent,
}: {
  rows: PersonRow[];
  template: string;
  configured: boolean;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const titleId = useId();
  const templateId = useId();
  const [body, setBody] = useState(template);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { ready, missingPhone, awaiting } = inviteSendBuckets(rows);
  const batch = ready.slice(0, SEND_BATCH);
  const remainingAfter = Math.max(0, ready.length - batch.length);
  const first = batch[0];
  const preview = first
    ? fillRsvpMessage(body, {
        name: first.displayName,
        rsvp_link: `${window.location.origin}/rsvp/${first.rsvpToken}`,
      })
    : "";

  const disabledReason = !configured
    ? "WhatsApp send is not configured."
    : batch.length === 0
      ? missingPhone.length > 0
        ? "Add a phone first."
        : "No one is ready to send."
      : null;

  async function send() {
    if (busy || disabledReason) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await sendWhatsAppBulkAction({
        guestIds: batch
          .map((row) => row.guestId)
          .filter((id): id is string => Boolean(id)),
        templateBody: body,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const sent = result.sent ?? 0;
      const failed = result.failed ?? 0;
      const leftover = result.remaining ?? remainingAfter;
      const parts = [
        sent === 1 ? "Sent 1 WhatsApp" : `Sent ${sent} WhatsApp`,
      ];
      if (failed > 0) {
        parts.push(failed === 1 ? "1 failed" : `${failed} failed`);
      }
      if (leftover > 0) {
        parts.push(`${leftover} still not sent`);
      }
      onSent(parts.join(" · "));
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
          Send WhatsApp
        </h2>
        <Button data-sheet-close variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="mt-4 text-[15px] leading-6 text-ink-muted">
        {`${ready.length} ready · ${missingPhone.length} missing phone · ${awaiting} awaiting`}
      </p>
      {batch.length > 0 ? (
        <p className="mt-2 text-sm tabular-nums text-ink-muted">
          {remainingAfter > 0
            ? `This send covers ${batch.length}. ${remainingAfter} stay on Not sent.`
            : `This send covers ${batch.length}.`}
        </p>
      ) : null}

      <div className="mt-8">
        <Label htmlFor={templateId}>Message</Label>
        <Textarea
          id={templateId}
          name="whatsappTemplate"
          className="mt-2"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <p className="mt-1 text-sm text-ink-muted">
          Use {"{{name}}"} and {"{{rsvp_link}}"}.
        </p>
      </div>

      {preview ? (
        <div className="mt-6">
          <p className="text-sm font-medium">Preview</p>
          <p className="mt-2 whitespace-pre-wrap text-[15px] leading-6 text-ink">
            {preview}
          </p>
        </div>
      ) : null}

      <div className="mt-8 flex flex-col gap-2">
        <Button
          type="button"
          onClick={() => void send()}
          disabled={busy || Boolean(disabledReason)}
        >
          Send WhatsApp
        </Button>
        {disabledReason ? (
          <p className="text-sm text-ink-muted">{disabledReason}</p>
        ) : null}
      </div>

      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </Sheet>
  );
}

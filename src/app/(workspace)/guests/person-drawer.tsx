"use client";

import { RsvpStatus } from "@prisma/client";
import { useId, useState } from "react";
import {
  addSeatToGroupAction,
  excludeContactAction,
  excludeGuestAction,
  joinPeopleAction,
  markRsvpSentAction,
  sendWhatsAppAction,
  setGroupPrimaryAction,
  setPersonPipelineAction,
  triageContactAction,
  ungroupPeopleAction,
  updatePersonDetailsAction,
} from "@/app/(workspace)/guests/actions";
import { AddToGroupForm } from "@/app/(workspace)/guests/add-to-group-form";
import type { PersonRow } from "@/app/(workspace)/guests/types";
import { Sheet } from "@/components/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { coupleRsvpLabel, fillRsvpMessage } from "@/lib/people/rsvp";
import {
  inviteSideFromContext,
  type ListOwnerFilter,
} from "@/lib/contacts/import-label";
import {
  displayPhone,
  pipelineBadgeVariant,
  pipelineLabel,
} from "@/lib/pipeline";

function rsvpBadgeVariant(
  status: RsvpStatus,
): "outline" | "maybe" | "success" | "danger" | "invite" {
  switch (status) {
    case RsvpStatus.ATTENDING:
      return "success";
    case RsvpStatus.DECLINED:
      return "danger";
    case RsvpStatus.PENDING:
      return "maybe";
    case RsvpStatus.NOT_SENT:
      return "outline";
    case RsvpStatus.MAYBE:
      return "invite";
  }
}

function personHasPhone(row: PersonRow): boolean {
  return Boolean(row.phonesE164[0] ?? row.phonesOriginal[0]);
}

function groupOptionLabel(row: PersonRow): string {
  const phone = row.phonesE164[0] ?? row.phonesOriginal[0];
  return phone ? `${row.displayName} · ${phone}` : row.displayName;
}

export function PersonDrawer({
  person,
  people,
  listOwner,
  whatsappTemplate,
  whatsappConfigured,
  onClose,
  onAssigned,
  onKeepScroll,
}: {
  person: PersonRow;
  people: PersonRow[];
  listOwner: ListOwnerFilter;
  whatsappTemplate: string;
  whatsappConfigured: boolean;
  onClose: () => void;
  onAssigned: (message: string) => void;
  onKeepScroll?: () => () => void;
}) {
  const titleId = useId();
  const nameId = useId();
  const seatsId = useId();
  const phoneId = useId();
  const groupId = useId();
  const initialPhone =
    person.phonesE164[0] ?? person.phonesOriginal[0] ?? "";
  const [displayName, setDisplayName] = useState(person.displayName);
  const [savedName, setSavedName] = useState(person.displayName);
  const [seats, setSeats] = useState(
    person.allocatedSeats != null ? String(person.allocatedSeats) : "1",
  );
  const [savedSeats, setSavedSeats] = useState(
    person.allocatedSeats != null ? String(person.allocatedSeats) : "1",
  );
  const [phone, setPhone] = useState(initialPhone);
  const [savedPhone, setSavedPhone] = useState(initialPhone);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"link" | "whatsapp" | null>(null);
  const [addingToGroup, setAddingToGroup] = useState(false);
  const dirty =
    displayName.trim() !== savedName.trim() ||
    phone.trim() !== savedPhone.trim() ||
    (person.guestId != null && seats !== savedSeats);

  const phones =
    person.phonesE164.length > 0 ? person.phonesE164 : person.phonesOriginal;
  const canSend =
    Boolean(person.guestId && person.rsvpToken) &&
    Boolean(phone.trim() || phones[0]);
  const sendAgain =
    person.rsvpStatus != null && person.rsvpStatus !== RsvpStatus.NOT_SENT;

  function rsvpUrl(): string {
    if (!person.rsvpToken) {
      return "";
    }
    return `${window.location.origin}/rsvp/${person.rsvpToken}`;
  }

  async function copyToClipboard(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function afterCopy(kind: "link" | "whatsapp") {
    if (!person.guestId) {
      return;
    }
    const result = await markRsvpSentAction(person.guestId);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCopied(kind);
    onAssigned(
      result.changed
        ? kind === "whatsapp"
          ? `${displayName.trim() || person.displayName} · copied WhatsApp · Awaiting`
          : `${displayName.trim() || person.displayName} · copied RSVP link · Awaiting`
        : kind === "whatsapp"
          ? `${displayName.trim() || person.displayName} · copied WhatsApp`
          : `${displayName.trim() || person.displayName} · copied RSVP link`,
    );
  }

  async function copyLink() {
    const url = rsvpUrl();
    if (!url || busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const ok = await copyToClipboard(url);
      if (!ok) {
        setError("Could not copy. Select the link and copy it yourself.");
        return;
      }
      await afterCopy("link");
    } finally {
      setBusy(false);
    }
  }

  async function copyWhatsApp() {
    const url = rsvpUrl();
    if (!url || busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const text = fillRsvpMessage(whatsappTemplate, {
        name: displayName.trim() || person.displayName,
        rsvp_link: url,
      });
      const ok = await copyToClipboard(text);
      if (!ok) {
        setError("Could not copy. Select the message and copy it yourself.");
        return;
      }
      await afterCopy("whatsapp");
    } finally {
      setBusy(false);
    }
  }

  async function sendWhatsApp() {
    if (!person.guestId || busy) {
      return;
    }
    if (dirty) {
      setError("Save changes first.");
      return;
    }
    if (!canSend) {
      setError("Add a phone first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await sendWhatsAppAction({
        guestId: person.guestId,
        sendAgain,
        templateBody: whatsappTemplate,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onAssigned(
        sendAgain
          ? `${displayName.trim() || person.displayName} · sent WhatsApp again`
          : `${displayName.trim() || person.displayName} · sent WhatsApp · Awaiting`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function markSent() {
    if (!person.guestId || busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await markRsvpSentAction(person.guestId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onAssigned(
        result.changed
          ? `${person.displayName} · Awaiting`
          : `${person.displayName} · already ${coupleRsvpLabel(person.rsvpStatus)?.toLowerCase() ?? "updated"}`,
      );
    } finally {
      setBusy(false);
    }
  }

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
              ? await triageContactAction(
                  person.contactId,
                  next,
                  inviteSideFromContext(listOwner, person.heuristicTags),
                )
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

  const groupMembers = person.householdId
    ? people.filter(
        (row) => row.householdId === person.householdId && row.id !== person.id,
      )
    : [];
  const groupChoices = people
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

  async function joinWith(otherGuestId: string) {
    if (!person.guestId || busy) {
      return;
    }
    const releaseScroll = onKeepScroll?.() ?? (() => {});
    setBusy(true);
    setError("");
    try {
      const result = await joinPeopleAction({
        guestId: person.guestId,
        otherGuestId,
      });
      if (!result.ok) {
        releaseScroll();
        setError(result.message);
        return;
      }
      const other = people.find((row) => row.guestId === otherGuestId);
      onAssigned(
        `Grouped ${person.displayName} with ${other?.displayName ?? "this person"}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function leaveGroup() {
    if (!person.guestId || busy) {
      return;
    }
    const releaseScroll = onKeepScroll?.() ?? (() => {});
    setBusy(true);
    setError("");
    try {
      const result = await ungroupPeopleAction({ ids: [person.guestId] });
      if (!result.ok) {
        releaseScroll();
        setError(result.message);
        return;
      }
      onAssigned(`${person.displayName} left the group`);
    } finally {
      setBusy(false);
    }
  }

  async function addSeat() {
    if (!person.householdId || busy) {
      return;
    }
    const releaseScroll = onKeepScroll?.() ?? (() => {});
    setBusy(true);
    setError("");
    try {
      const result = await addSeatToGroupAction({
        householdId: person.householdId,
      });
      if (!result.ok) {
        releaseScroll();
        setError(result.message);
        return;
      }
      onAssigned("Added a seat");
    } finally {
      setBusy(false);
    }
  }

  async function setMain(guestId: string) {
    if (!person.householdId || busy) {
      return;
    }
    const releaseScroll = onKeepScroll?.() ?? (() => {});
    setBusy(true);
    setError("");
    try {
      const result = await setGroupPrimaryAction({
        householdId: person.householdId,
        guestId,
      });
      if (!result.ok) {
        releaseScroll();
        setError(result.message);
        return;
      }
      onAssigned("Updated the main number");
    } finally {
      setBusy(false);
    }
  }

  async function saveDetails() {
    if (busy) {
      return;
    }
    const nextName = displayName.trim();
    let allocatedSeats: number | undefined;
    if (person.guestId) {
      allocatedSeats = Number.parseInt(seats, 10);
      if (!Number.isInteger(allocatedSeats) || allocatedSeats < 1) {
        setError("Seats must be at least 1.");
        return;
      }
    }
    const releaseScroll = onKeepScroll?.() ?? (() => {});
    setBusy(true);
    setError("");
    try {
      const result = await updatePersonDetailsAction({
        contactId: person.contactId,
        guestId: person.guestId,
        displayName: nextName,
        allocatedSeats,
        phone,
      });
      if (!result.ok) {
        releaseScroll();
        setError(result.message);
        return;
      }
      setDisplayName(nextName);
      setSavedName(nextName);
      setSavedPhone(phone.trim());
      if (allocatedSeats !== undefined) {
        setSeats(String(allocatedSeats));
        setSavedSeats(String(allocatedSeats));
      }
      onAssigned(`${nextName} · saved`);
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
          {displayName.trim() || person.displayName}
        </h2>
        <Button data-sheet-close variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="mt-8 space-y-5">
        <div>
          <Label htmlFor={nameId}>Name</Label>
          <Input
            id={nameId}
            name="displayName"
            className="mt-2"
            value={displayName}
            autoComplete="off"
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={phoneId}>Phone</Label>
          <Input
            id={phoneId}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="mt-2"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
        {person.guestId ? (
          <div>
            <Label htmlFor={seatsId}>Seats</Label>
            <Input
              id={seatsId}
              name="allocatedSeats"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              className="mt-2"
              value={seats}
              onChange={(event) => setSeats(event.target.value)}
            />
            {person.rsvpHeadcount != null ? (
              <p className="mt-1 text-sm tabular-nums text-ink-muted">
                {person.rsvpHeadcount} attending
              </p>
            ) : null}
          </div>
        ) : null}
        <Button
          type="button"
          onClick={() => void saveDetails()}
          disabled={busy || !dirty}
        >
          Save Changes
        </Button>
        {person.guestId ? (
          <div>
            <Label htmlFor={groupId}>Group with</Label>
            <select
              id={groupId}
              className="mt-2 flex h-11 w-full rounded-md border border-input bg-surface px-3 py-2 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxide disabled:cursor-not-allowed disabled:opacity-50"
              defaultValue=""
              disabled={busy || groupChoices.length === 0}
              onChange={(event) => {
                const otherGuestId = event.target.value;
                event.target.value = "";
                if (otherGuestId) {
                  void joinWith(otherGuestId);
                }
              }}
            >
              <option value="">
                {groupChoices.length === 0
                  ? "No one else on Invite"
                  : "Choose a person"}
              </option>
              {groupChoices.map((row) => (
                <option key={row.id} value={row.guestId ?? row.id}>
                  {groupOptionLabel(row)}
                </option>
              ))}
            </select>
            {person.householdId ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-ink-muted">
                  {person.householdName ?? "Group"}
                  {person.householdSeats
                    ? ` · ${person.householdSeats} ${person.householdSeats === 1 ? "seat" : "seats"}`
                    : ""}
                  {groupMembers.length > 0
                    ? ` · ${groupMembers.map((row) => row.displayName).join(", ")}`
                    : ""}
                </p>
                {personHasPhone(person) ||
                groupMembers.some(personHasPhone) ? (
                  <div className="flex flex-wrap gap-2">
                    {[person, ...groupMembers]
                      .filter(personHasPhone)
                      .map((row) => {
                        const pressed =
                          Boolean(row.guestId) &&
                          row.guestId === person.householdPrimaryGuestId;
                        return (
                          <Button
                            key={row.id}
                            type="button"
                            size="sm"
                            variant={pressed ? "default" : "outline"}
                            aria-pressed={pressed}
                            disabled={busy || !row.guestId}
                            onClick={() =>
                              row.guestId ? void setMain(row.guestId) : undefined
                            }
                          >
                            Main {row.displayName}
                          </Button>
                        );
                      })}
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void addSeat()}
                  >
                    + Seat
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setAddingToGroup(true)}
                  >
                    Add person
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void leaveGroup()}
                  >
                    Leave group
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                Pick someone on Invite to sit them together.
              </p>
            )}
          </div>
        ) : null}
      </div>
      <dl className="mt-8 space-y-5 text-[15px] leading-6">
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
        {person.guestId ? (
          <>
            <div>
              <dt className="text-sm text-ink-muted">RSVP</dt>
              <dd className="mt-2">
                {person.rsvpStatus ? (
                  <Badge variant={rsvpBadgeVariant(person.rsvpStatus)}>
                    {coupleRsvpLabel(person.rsvpStatus)}
                  </Badge>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            {person.rsvpMeals.length > 0 ? (
              <div>
                <dt className="text-sm text-ink-muted">Meals</dt>
                <dd className="mt-1 text-ink">
                  {person.rsvpMeals.map((meal) => {
                    const who = meal.guestLabel ? `${meal.guestLabel}: ` : "";
                    const qty = meal.quantity > 1 ? ` × ${meal.quantity}` : "";
                    return `${who}${meal.name}${qty}`;
                  }).join(" · ")}
                </dd>
              </div>
            ) : null}
            {person.rsvpMessage ? (
              <div>
                <dt className="text-sm text-ink-muted">Note</dt>
                <dd className="mt-1 whitespace-pre-wrap text-ink">
                  {person.rsvpMessage}
                </dd>
              </div>
            ) : null}
          </>
        ) : null}
      </dl>

      {person.guestId && person.rsvpToken ? (
        <div className="mt-8 flex flex-col gap-2">
          <p className="text-sm font-medium">Share RSVP</p>
          <Button
            type="button"
            onClick={() => void sendWhatsApp()}
            disabled={busy || !whatsappConfigured || !canSend || dirty}
          >
            {sendAgain ? "Send Again" : "Send WhatsApp"}
          </Button>
          {!whatsappConfigured ? (
            <p className="text-sm text-ink-muted">
              WhatsApp send is not configured.
            </p>
          ) : dirty ? (
            <p className="text-sm text-ink-muted">Save changes first.</p>
          ) : !canSend ? (
            <p className="text-sm text-ink-muted">Add a phone first.</p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={() => void copyLink()}
            disabled={busy}
          >
            {copied === "link" ? "Copied RSVP Link" : "Copy RSVP Link"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void copyWhatsApp()}
            disabled={busy}
          >
            {copied === "whatsapp" ? "Copied WhatsApp" : "Copy WhatsApp"}
          </Button>
          {person.rsvpStatus === RsvpStatus.NOT_SENT ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => void markSent()}
              disabled={busy}
            >
              Mark Sent
            </Button>
          ) : null}
        </div>
      ) : null}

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
      {addingToGroup && person.householdId ? (
        <AddToGroupForm
          householdId={person.householdId}
          householdName={person.householdName ?? "group"}
          onClose={() => setAddingToGroup(false)}
          onAdded={(message) => {
            setAddingToGroup(false);
            onAssigned(message);
          }}
        />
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

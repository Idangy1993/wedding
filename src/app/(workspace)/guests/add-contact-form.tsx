"use client";

import { GuestSide } from "@prisma/client";
import { useId, useState, type FormEvent } from "react";
import { createContactAction } from "@/app/(workspace)/guests/actions";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAssignableSide, type AssignableSide } from "@/lib/people/sides";

export function AddContactForm({
  partnerAName,
  partnerBName,
  defaultSide,
  onClose,
  onCreated,
}: {
  partnerAName: string;
  partnerBName: string;
  defaultSide: AssignableSide | null;
  onClose: () => void;
  onCreated: (contactId: string, side: AssignableSide) => void;
}) {
  const titleId = useId();
  const nameId = useId();
  const phoneId = useId();
  const emailId = useId();
  const listId = useId();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [listSide, setListSide] = useState<AssignableSide | null>(defaultSide);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameReady = Boolean(fullName.trim());
  const canSave = nameReady && listSide !== null && !busy;
  const owners: Array<{ value: AssignableSide; label: string }> = [
    { value: GuestSide.PARTNER_A, label: partnerAName },
    { value: GuestSide.PARTNER_B, label: partnerBName },
    { value: GuestSide.SHARED, label: "Both" },
  ];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!listSide || !isAssignableSide(listSide) || busy) {
      return;
    }
    if (!nameReady) {
      setError("Add a name first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createContactAction({
        fullName,
        phone,
        email,
        side: listSide,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (!result.contactId) {
        setError("Could not add this person.");
        return;
      }
      onCreated(result.contactId, listSide);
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
          Add contact
        </h2>
        <Button data-sheet-close variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
        <div>
          <Label htmlFor={nameId}>Name</Label>
          <Input
            id={nameId}
            name="fullName"
            className="mt-2"
            value={fullName}
            autoComplete="name"
            required
            onChange={(event) => setFullName(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={phoneId}>Phone</Label>
          <Input
            id={phoneId}
            name="phone"
            type="tel"
            className="mt-2"
            value={phone}
            autoComplete="tel"
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={emailId}>Email</Label>
          <Input
            id={emailId}
            name="email"
            type="email"
            className="mt-2"
            value={email}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <p className="text-sm font-medium" id={listId}>
            Whose list?
          </p>
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-labelledby={listId}
          >
            {owners.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={listSide === item.value ? "default" : "secondary"}
                onClick={() => setListSide(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {!listSide ? (
            <p className="mt-2 text-sm text-ink-muted">Required.</p>
          ) : null}
        </div>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSave}>
            {busy ? "Adding…" : "Add to Review"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

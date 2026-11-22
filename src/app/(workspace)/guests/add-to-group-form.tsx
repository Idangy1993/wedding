"use client";

import { useId, useState, type FormEvent } from "react";
import { addPersonToGroupAction } from "@/app/(workspace)/guests/actions";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddToGroupForm({
  householdId,
  householdName,
  onClose,
  onAdded,
}: {
  householdId: string;
  householdName: string;
  onClose: () => void;
  onAdded: (message: string) => void;
}) {
  const titleId = useId();
  const nameId = useId();
  const phoneId = useId();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nameReady = Boolean(fullName.trim());
  const canSave = nameReady && !busy;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameReady || busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await addPersonToGroupAction({
        householdId,
        displayName: fullName,
        phone,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onAdded(`Added ${fullName.trim()} to ${householdName}`);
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
          Add to {householdName}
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
          <p className="mt-2 text-sm text-ink-muted">Optional.</p>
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
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

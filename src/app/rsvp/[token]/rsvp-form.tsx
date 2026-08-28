"use client";

import { useMemo, useState, type FormEvent } from "react";
import { submitRsvpAction } from "@/app/rsvp/[token]/actions";
import type { MealChoice, RsvpChoice } from "@/lib/rsvp/types";
import {
  eventEnd,
  googleCalendarUrl,
  icsBody,
  mapLinks,
  outlookCalendarUrl,
} from "@/lib/rsvp/calendar";

export type RsvpMealOption = {
  id: string;
  name: string;
  description: string | null;
};

export type RsvpWeddingInfo = {
  partnerAName: string;
  partnerBName: string;
  title: string;
  eventAt: string;
  venueName: string | null;
  venueAddress: string | null;
  venueLat: number | null;
  venueLng: number | null;
  calendarTitle: string | null;
  calendarDescription: string | null;
};

export function RsvpForm({
  token,
  displayName,
  allocatedSeats,
  meals,
  wedding,
}: {
  token: string;
  displayName: string;
  allocatedSeats: number;
  meals: RsvpMealOption[];
  wedding: RsvpWeddingInfo;
}) {
  const firstName = displayName.split(" ")[0] ?? displayName;
  const [choice, setChoice] = useState<RsvpChoice | null>(null);
  const [headcount, setHeadcount] = useState(1);
  const [mealIds, setMealIds] = useState<string[]>(() =>
    Array.from({ length: allocatedSeats }, () => meals[0]?.id ?? ""),
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<RsvpChoice | null>(null);

  const start = useMemo(() => new Date(wedding.eventAt), [wedding.eventAt]);
  const end = useMemo(() => eventEnd(start), [start]);
  const location = [wedding.venueName, wedding.venueAddress]
    .filter(Boolean)
    .join(", ");
  const calendarTitle =
    wedding.calendarTitle ?? `${wedding.partnerAName} & ${wedding.partnerBName}`;
  const details = wedding.calendarDescription ?? calendarTitle;
  const maps = mapLinks({
    lat: wedding.venueLat,
    lng: wedding.venueLng,
    address: location,
  });

  function setHeadcountSafe(value: number) {
    const next = Math.min(allocatedSeats, Math.max(1, value));
    setHeadcount(next);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!choice || busy) {
      setError("Choose whether you can come.");
      return;
    }
    const selected: MealChoice[] =
      choice === "yes"
        ? mealIds.slice(0, headcount).map((mealOptionId, index) => ({
            mealOptionId,
            quantity: 1,
            guestLabel: index === 0 ? firstName : `Guest ${index + 1}`,
          }))
        : [];
    setBusy(true);
    setError("");
    try {
      const result = await submitRsvpAction({
        token,
        choice,
        headcount: choice === "yes" ? headcount : 0,
        message,
        meals: selected,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDone(result.choice);
    } finally {
      setBusy(false);
    }
  }

  function downloadIcs() {
    const body = icsBody({
      title: calendarTitle,
      start,
      end,
      details,
      location,
    });
    const blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "wedding.ics";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const linkClass =
    "inline-flex min-h-11 items-center justify-center rounded-md border border-[#1A1714]/15 px-4 text-sm transition-colors hover:bg-[#1A1714]/5";

  if (done) {
    return (
      <div className="mt-10">
        <p className="font-[family-name:var(--font-ceremony)] text-3xl leading-tight">
          {done === "yes"
            ? "We cannot wait to see you."
            : done === "maybe"
              ? "Thank you — we will keep a seat warm."
              : "Thank you for letting us know."}
        </p>
        {done === "yes" ? (
          <div className="mt-8 flex flex-col gap-3">
            <a
              className={linkClass}
              href={googleCalendarUrl({
                title: calendarTitle,
                start,
                end,
                details,
                location,
              })}
            >
              Add to Google Calendar
            </a>
            <button type="button" className={linkClass} onClick={downloadIcs}>
              Add to Apple Calendar
            </button>
            <a
              className={linkClass}
              href={outlookCalendarUrl({
                title: calendarTitle,
                start,
                end,
                details,
                location,
              })}
            >
              Add to Outlook
            </a>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <a className="underline underline-offset-4" href={maps.google}>
                Google Maps
              </a>
              <a className="underline underline-offset-4" href={maps.apple}>
                Apple Maps
              </a>
              <a className="underline underline-offset-4" href={maps.waze}>
                Waze
              </a>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="mt-10">
      <p className="text-sm uppercase tracking-[0.18em] text-[#1A1714]/60">
        Will you join us?
      </p>
      <div className="mt-4 grid gap-2">
        {(
          [
            ["yes", "Joyfully accept"],
            ["maybe", "Not sure yet"],
            ["no", "Regretfully decline"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setChoice(value)}
            className={`min-h-12 rounded-md border px-4 text-start text-[15px] transition-colors ${
              choice === value
                ? "border-[#1A1714] bg-[#1A1714] text-[#F6F1EA]"
                : "border-[#1A1714]/15 hover:bg-[#1A1714]/5"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {choice === "yes" ? (
        <div className="mt-8 space-y-6">
          <div>
            <label htmlFor="headcount" className="text-sm font-medium">
              How many of you?
            </label>
            <select
              id="headcount"
              name="headcount"
              className="mt-2 flex h-11 w-full rounded-md border border-[#1A1714]/15 bg-transparent px-3 text-base"
              value={headcount}
              onChange={(event) => setHeadcountSafe(Number(event.target.value))}
            >
              {Array.from({ length: allocatedSeats }, (_, index) => index + 1).map(
                (value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ),
              )}
            </select>
            <p className="mt-2 text-sm text-[#1A1714]/60">
              {`Up to ${allocatedSeats} ${allocatedSeats === 1 ? "seat" : "seats"}.`}
            </p>
          </div>
          {Array.from({ length: headcount }, (_, index) => (
            <div key={index}>
              <label htmlFor={`meal-${index}`} className="text-sm font-medium">
                {index === 0 ? `${firstName}’s meal` : `Guest ${index + 1} meal`}
              </label>
              <select
                id={`meal-${index}`}
                name={`meal-${index}`}
                className="mt-2 flex h-11 w-full rounded-md border border-[#1A1714]/15 bg-transparent px-3 text-base"
                value={mealIds[index] ?? meals[0]?.id ?? ""}
                onChange={(event) => {
                  const next = [...mealIds];
                  next[index] = event.target.value;
                  setMealIds(next);
                }}
              >
                {meals.map((meal) => (
                  <option key={meal.id} value={meal.id}>
                    {meal.name}
                    {meal.description ? ` — ${meal.description}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-8">
        <label htmlFor="rsvp-message" className="text-sm font-medium">
          A note (optional)
        </label>
        <textarea
          id="rsvp-message"
          name="message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className="mt-2 min-h-24 w-full rounded-md border border-[#1A1714]/15 bg-transparent px-3 py-2 text-base"
        />
      </div>

      {error ? (
        <p className="mt-4 text-sm text-[#9B2C2C]" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-md bg-[#1A1714] px-5 text-sm text-[#F6F1EA] disabled:opacity-50"
      >
        Send RSVP
      </button>
    </form>
  );
}

import { RsvpForm } from "@/app/rsvp/[token]/rsvp-form";
import { loadRsvpPage } from "@/lib/rsvp/submit";
import { prisma } from "@/lib/db";

export default async function RsvpPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const guest = await loadRsvpPage(prisma, token);

  if (!guest) {
    return (
      <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-16 pt-[max(4rem,env(safe-area-inset-top))] pb-[max(4rem,env(safe-area-inset-bottom))]">
        <h1 className="font-[family-name:var(--font-ceremony)] text-4xl leading-tight">
          This invitation could not be found.
        </h1>
        <p className="mt-4 text-[15px] leading-6 text-[#1A1714]/70">
          Check the link you were sent. If it still fails, write the couple.
        </p>
      </main>
    );
  }

  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: guest.wedding.timezone,
  }).format(guest.wedding.eventAt);

  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-16 pt-[max(4rem,env(safe-area-inset-top))] pb-[max(4rem,env(safe-area-inset-bottom))]"
    >
      <p className="text-sm uppercase tracking-[0.2em] text-[#1A1714]/55">
        {guest.wedding.title}
      </p>
      <h1 className="mt-4 font-[family-name:var(--font-ceremony)] text-5xl leading-[1.1]">
        {guest.wedding.partnerAName}
        <span className="mx-3 text-3xl font-normal text-[#1A1714]/40">&</span>
        {guest.wedding.partnerBName}
      </h1>
      <p className="mt-6 text-[15px] leading-6 text-[#1A1714]/75">
        {`Dear ${guest.givenName ?? guest.displayName}, we would love you with us on ${dateLabel}${guest.wedding.venueName ? ` at ${guest.wedding.venueName}` : ""}.`}
      </p>
      <RsvpForm
        token={token}
        displayName={guest.displayName}
        allocatedSeats={guest.allocatedSeats}
        meals={guest.wedding.mealOptions}
        wedding={{
          partnerAName: guest.wedding.partnerAName,
          partnerBName: guest.wedding.partnerBName,
          title: guest.wedding.title,
          eventAt: guest.wedding.eventAt.toISOString(),
          venueName: guest.wedding.venueName,
          venueAddress: guest.wedding.venueAddress,
          venueLat: guest.wedding.venueLat,
          venueLng: guest.wedding.venueLng,
          calendarTitle: guest.wedding.calendarTitle,
          calendarDescription: guest.wedding.calendarDescription,
        }}
      />
    </main>
  );
}

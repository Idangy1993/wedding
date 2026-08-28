export function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function eventEnd(start: Date, hours = 5): Date {
  return new Date(start.getTime() + hours * 60 * 60 * 1000);
}

export function googleCalendarUrl(input: {
  title: string;
  start: Date;
  end: Date;
  details: string;
  location: string;
}): string {
  const dates = `${toIcsUtc(input.start)}/${toIcsUtc(input.end)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates,
    details: input.details,
    location: input.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function outlookCalendarUrl(input: {
  title: string;
  start: Date;
  end: Date;
  details: string;
  location: string;
}): string {
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: input.title,
    startdt: input.start.toISOString(),
    enddt: input.end.toISOString(),
    body: input.details,
    location: input.location,
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export function icsBody(input: {
  title: string;
  start: Date;
  end: Date;
  details: string;
  location: string;
}): string {
  const escape = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vows//RSVP//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(input.start)}`,
    `DTEND:${toIcsUtc(input.end)}`,
    `SUMMARY:${escape(input.title)}`,
    `DESCRIPTION:${escape(input.details)}`,
    `LOCATION:${escape(input.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function mapLinks(input: {
  lat: number | null;
  lng: number | null;
  address: string;
}): { google: string; apple: string; waze: string } {
  const query =
    input.lat != null && input.lng != null
      ? `${input.lat},${input.lng}`
      : input.address;
  const encoded = encodeURIComponent(
    input.address || query,
  );
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${encoded}`,
    apple: `https://maps.apple.com/?q=${encoded}`,
    waze:
      input.lat != null && input.lng != null
        ? `https://waze.com/ul?ll=${input.lat},${input.lng}&navigate=yes`
        : `https://waze.com/ul?q=${encoded}&navigate=yes`,
  };
}

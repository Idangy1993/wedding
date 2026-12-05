import {
  GuestSide,
  ImportSource,
  PipelineStatus,
  RsvpStatus,
  type PrismaClient,
} from "@prisma/client";
import {
  listOwnerMatches,
  listTagsForPerson,
  ownerSideForLists,
  parseImportId,
  parseListOwner,
  personOnImport,
  type ListOwnerFilter,
} from "@/lib/contacts/import-label";
import { parseSideFilter, type SideFilter } from "@/lib/people/sides";
import {
  exportAttendingHeadcount,
  parseRsvpFilter,
  rsvpStatusMatches,
} from "@/lib/people/rsvp";

export const RSVP_EXPORT_HEADERS = [
  "name",
  "phone",
  "email",
  "seats",
  "headcount",
  "side",
  "rsvp_link",
  "rsvp_status",
] as const;

export type RsvpExportRow = {
  name: string;
  phone: string;
  email: string;
  seats: string;
  headcount: string;
  side: string;
  rsvp_link: string;
  rsvp_status: string;
};

type LoadedPerson = {
  id: string | null;
  displayName: string;
  phonesE164: string[];
  phonesOriginal: string[];
  emails: string[];
  allocatedSeats: number | null;
  rsvpHeadcount: number | null;
  side: GuestSide | null;
  rsvpToken: string | null;
  rsvpStatus: RsvpStatus | null;
  pipelineStatus: PipelineStatus;
  heuristicTags: string[];
  importId: string | null;
  householdId: string | null;
  householdName: string | null;
  householdSeats: number | null;
  householdPrimaryGuestId: string | null;
};

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function rsvpStatusLabel(status: RsvpStatus | null): string {
  switch (status) {
    case RsvpStatus.ATTENDING:
      return "attending";
    case RsvpStatus.DECLINED:
      return "declined";
    case RsvpStatus.MAYBE:
      return "maybe";
    case RsvpStatus.PENDING:
      return "pending";
    case RsvpStatus.NOT_SENT:
      return "not_sent";
    default:
      return "";
  }
}

export function rsvpLink(origin: string, token: string | null): string {
  if (!token) {
    return "";
  }
  return `${origin.replace(/\/$/, "")}/rsvp/${token}`;
}

export function toRsvpCsv(rows: RsvpExportRow[]): string {
  const lines = [
    RSVP_EXPORT_HEADERS.join(","),
    ...rows.map((row) =>
      RSVP_EXPORT_HEADERS.map((header) => csvField(row[header])).join(","),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function rsvpExportFilename(label: string): string {
  const slug =
    label
      .normalize("NFKD")
      .replace(/[^\w]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 40) || "list";
  return `${slug}-rsvp.csv`;
}

function matchesQuery(person: LoadedPerson, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    person.displayName,
    ...person.emails,
    ...person.phonesE164,
    ...person.phonesOriginal,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function inSideFilter(person: LoadedPerson, filter: SideFilter): boolean {
  switch (filter) {
    case "unassigned":
      return person.pipelineStatus === PipelineStatus.INBOX;
    case "invite":
      return person.pipelineStatus === PipelineStatus.INVITE;
    case "maybe":
      return person.pipelineStatus === PipelineStatus.MAYBE;
    case "trash":
      return person.pipelineStatus === PipelineStatus.EXCLUDE;
    case "partner_a":
      return (
        person.side === GuestSide.PARTNER_A &&
        (person.pipelineStatus === PipelineStatus.INVITE ||
          person.pipelineStatus === PipelineStatus.MAYBE)
      );
    case "partner_b":
      return (
        person.side === GuestSide.PARTNER_B &&
        (person.pipelineStatus === PipelineStatus.INVITE ||
          person.pipelineStatus === PipelineStatus.MAYBE)
      );
    default:
      return (
        person.side !== GuestSide.VENDOR &&
        (person.pipelineStatus === PipelineStatus.INVITE ||
          person.pipelineStatus === PipelineStatus.MAYBE)
      );
  }
}

export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto =
    request.headers.get("x-forwarded-proto") ??
    url.protocol.replace(":", "") ??
    "http";
  return `${proto}://${host}`;
}

export async function loadRsvpExport(
  db: PrismaClient,
  input: {
    weddingId: string;
    origin: string;
    partnerAName: string;
    partnerBName: string;
    side?: string;
    list?: string;
    importId?: string;
    query?: string;
    rsvp?: string;
  },
): Promise<{ rows: RsvpExportRow[]; filename: string }> {
  const importId = parseImportId(input.importId);
  const hasSide = Boolean(input.side);
  const sideFilter = parseSideFilter(input.side, undefined);
  const listOwner: ListOwnerFilter = parseListOwner(input.list);
  const rsvpFilter = parseRsvpFilter(input.rsvp);
  const query = input.query?.trim() ?? "";

  const namedImports = await db.contactImport.findMany({
    where: {
      weddingId: input.weddingId,
      source: ImportSource.MANUAL,
      NOT: { nickname: "" },
    },
    select: { id: true },
  });
  const namedListIds = new Set(namedImports.map((row) => row.id));

  const [guests, inbox, trashContacts, importRecord] = await Promise.all([
    db.guest.findMany({
      where: { weddingId: input.weddingId },
      orderBy: { displayName: "asc" },
      select: {
        id: true,
        displayName: true,
        phoneE164: true,
        email: true,
        allocatedSeats: true,
        side: true,
        rsvpToken: true,
        rsvpStatus: true,
        pipelineStatus: true,
        householdId: true,
        household: {
          select: {
            name: true,
            allocatedSeats: true,
            primaryGuestId: true,
          },
        },
        rsvpResponses: {
          orderBy: { respondedAt: "desc" as const },
          take: 1,
          select: { headcount: true },
        },
        contact: {
          select: {
            phonesE164: true,
            phonesOriginal: true,
            emails: true,
            heuristicTags: true,
            importId: true,
          },
        },
      },
    }),
    db.contact.findMany({
      where: {
        weddingId: input.weddingId,
        pipelineStatus: PipelineStatus.INBOX,
      },
      orderBy: { fullName: "asc" },
      select: {
        fullName: true,
        phonesE164: true,
        phonesOriginal: true,
        emails: true,
        heuristicTags: true,
        importId: true,
        pipelineStatus: true,
      },
    }),
    db.contact.findMany({
      where: {
        weddingId: input.weddingId,
        pipelineStatus: PipelineStatus.EXCLUDE,
        guest: { is: null },
      },
      orderBy: { fullName: "asc" },
      select: {
        fullName: true,
        phonesE164: true,
        phonesOriginal: true,
        emails: true,
        heuristicTags: true,
        importId: true,
        pipelineStatus: true,
      },
    }),
    importId
      ? db.contactImport.findFirst({
          where: { id: importId, weddingId: input.weddingId },
          select: { nickname: true, filename: true },
        })
      : Promise.resolve(null),
  ]);

  const people: LoadedPerson[] = [
    ...guests.map((guest) => ({
      id: guest.id,
      displayName: guest.displayName,
      phonesE164: guest.contact?.phonesE164?.length
        ? guest.contact.phonesE164
        : guest.phoneE164
          ? [guest.phoneE164]
          : [],
      phonesOriginal: guest.contact?.phonesOriginal ?? [],
      emails: guest.contact?.emails?.length
        ? guest.contact.emails
        : guest.email
          ? [guest.email]
          : [],
      allocatedSeats: guest.allocatedSeats,
      rsvpHeadcount: guest.rsvpResponses[0]?.headcount ?? null,
      side: guest.side,
      rsvpToken: guest.rsvpToken,
      rsvpStatus: guest.rsvpStatus,
      pipelineStatus: guest.pipelineStatus,
      heuristicTags: guest.contact?.heuristicTags ?? [],
      importId: guest.contact?.importId ?? null,
      householdId: guest.householdId,
      householdName: guest.household?.name ?? null,
      householdSeats: guest.household?.allocatedSeats ?? null,
      householdPrimaryGuestId: guest.household?.primaryGuestId ?? null,
    })),
    ...inbox.map((contact) => ({
      id: null,
      displayName: contact.fullName,
      phonesE164: contact.phonesE164,
      phonesOriginal: contact.phonesOriginal,
      emails: contact.emails,
      allocatedSeats: null,
      rsvpHeadcount: null,
      side: null,
      rsvpToken: null,
      rsvpStatus: null,
      pipelineStatus: contact.pipelineStatus,
      heuristicTags: contact.heuristicTags,
      importId: contact.importId,
      householdId: null,
      householdName: null,
      householdSeats: null,
      householdPrimaryGuestId: null,
    })),
    ...trashContacts.map((contact) => ({
      id: null,
      displayName: contact.fullName,
      phonesE164: contact.phonesE164,
      phonesOriginal: contact.phonesOriginal,
      emails: contact.emails,
      allocatedSeats: null,
      rsvpHeadcount: null,
      side: null,
      rsvpToken: null,
      rsvpStatus: null,
      pipelineStatus: contact.pipelineStatus,
      heuristicTags: contact.heuristicTags,
      importId: contact.importId,
      householdId: null,
      householdName: null,
      householdSeats: null,
      householdPrimaryGuestId: null,
    })),
  ];

  const scoped = people.filter((person) => {
    if (importId) {
      if (!personOnImport(person, importId)) {
        return false;
      }
      if (hasSide && !inSideFilter(person, sideFilter)) {
        return false;
      }
    } else if (!inSideFilter(person, sideFilter)) {
      return false;
    }
    if (!rsvpStatusMatches(person.rsvpStatus, rsvpFilter)) {
      return false;
    }
    if (!importId) {
      const matchSide = ownerSideForLists(
        person.heuristicTags,
        person.side,
        person.importId,
        namedListIds,
      );
      const matchTags =
        matchSide === null && person.side !== null
          ? person.heuristicTags
          : listTagsForPerson(person.heuristicTags, matchSide ?? person.side);
      if (
        !listOwnerMatches(
          matchTags,
          listOwner,
          matchSide,
          sideFilter === "unassigned" ? "leftover" : "union",
          namedListIds,
        )
      ) {
        return false;
      }
    }
    return matchesQuery(person, query);
  });

  function sideName(side: GuestSide | null): string {
    switch (side) {
      case GuestSide.PARTNER_A:
        return input.partnerAName;
      case GuestSide.PARTNER_B:
        return input.partnerBName;
      case GuestSide.SHARED:
        return "Together";
      case GuestSide.VENDOR:
        return "Vendor";
      default:
        return "";
    }
  }

  function personPhone(person: LoadedPerson): string {
    return person.phonesE164[0] ?? person.phonesOriginal[0] ?? "";
  }

  function householdHeadcount(members: LoadedPerson[]): string {
    let total = 0;
    let any = false;
    for (const member of members) {
      const value = exportAttendingHeadcount(member);
      if (!value) {
        continue;
      }
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) {
        continue;
      }
      any = true;
      total += parsed;
    }
    return any ? String(total) : "";
  }

  function toPersonRow(person: LoadedPerson): RsvpExportRow {
    return {
      name: person.displayName,
      phone: personPhone(person),
      email: person.emails[0] ?? "",
      seats: person.allocatedSeats != null ? String(person.allocatedSeats) : "",
      headcount: exportAttendingHeadcount(person),
      side: sideName(person.side),
      rsvp_link: rsvpLink(input.origin, person.rsvpToken),
      rsvp_status: rsvpStatusLabel(person.rsvpStatus),
    };
  }

  const emittedHouseholds = new Set<string>();
  const rows: RsvpExportRow[] = [];
  for (const person of scoped) {
    const householdId = person.householdId;
    if (!householdId) {
      rows.push(toPersonRow(person));
      continue;
    }
    if (emittedHouseholds.has(householdId)) {
      continue;
    }
    emittedHouseholds.add(householdId);
    const members = people.filter((row) => row.householdId === householdId);
    const primary =
      members.find(
        (row) =>
          row.id === person.householdPrimaryGuestId && Boolean(personPhone(row)),
      ) ??
      members.find((row) => Boolean(personPhone(row))) ??
      members[0] ??
      person;
    rows.push({
      name: person.householdName?.trim() || primary.displayName,
      phone: personPhone(primary),
      email: primary.emails[0] ?? "",
      seats:
        person.householdSeats != null
          ? String(person.householdSeats)
          : String(
              members.reduce((sum, row) => sum + (row.allocatedSeats ?? 0), 0),
            ),
      headcount: householdHeadcount(members),
      side: sideName(primary.side),
      rsvp_link: rsvpLink(input.origin, primary.rsvpToken),
      rsvp_status: rsvpStatusLabel(primary.rsvpStatus),
    });
  }

  const label = importRecord
    ? importRecord.nickname.trim() || importRecord.filename
    : rsvpFilter !== "all"
      ? `${sideFilter}-${rsvpFilter}`
      : sideFilter;
  return { rows, filename: rsvpExportFilename(label) };
}

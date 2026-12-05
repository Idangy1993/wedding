import { GuestSide, ImportSource, MessageChannel, PipelineStatus, Prisma } from "@prisma/client";
import { GuestWorkspace } from "@/app/(workspace)/guests/guest-workspace";
import type {
  CountWithSeats,
  NamedPeopleList,
  OwnerCounts,
  PersonRow,
} from "@/app/(workspace)/guests/types";
import { PageHeader } from "@/components/page-header";
import { personDisplayName } from "@/lib/contacts/assemble";
import {
  listOwnerMatches,
  listTagsForPerson,
  ownerSideForLists,
  parseImportId,
  parseListOwner,
  personOnImport,
  sideFromListTags,
} from "@/lib/contacts/import-label";
import { prisma } from "@/lib/db";
import {
  countRsvpStatuses,
  DEFAULT_WHATSAPP_RSVP,
  EMPTY_PERSON_RSVP,
  inviteSeatTotals,
  parseRsvpFilter,
  personRsvpFromGuest,
  rsvpInviteSummary,
  rsvpStatusMatches,
  sumAllocatedSeats,
} from "@/lib/people/rsvp";
import { parseSideFilter, peopleFilterLabel } from "@/lib/people/sides";
import { togetherCount } from "@/lib/people/assign";
import { isWhatsAppConfigured } from "@/lib/env";
import { getCurrentWedding } from "@/lib/wedding";

export const maxDuration = 60;

const guestPersonSelect = {
  id: true,
  contactId: true,
  displayName: true,
  phoneE164: true,
  email: true,
  notes: true,
  pipelineStatus: true,
  side: true,
  allocatedSeats: true,
  plusOnesAllowed: true,
  householdId: true,
  household: {
    select: {
      name: true,
      allocatedSeats: true,
      primaryGuestId: true,
    },
  },
  rsvpToken: true,
  rsvpStatus: true,
  rsvpResponses: {
    orderBy: { respondedAt: "desc" as const },
    take: 1,
    select: {
      headcount: true,
      message: true,
      meals: {
        select: {
          quantity: true,
          guestLabel: true,
          mealOption: { select: { name: true } },
        },
      },
    },
  },
  contact: {
    select: {
      phonesE164: true,
      phonesOriginal: true,
      emails: true,
      organization: true,
      heuristicTags: true,
      importId: true,
    },
  },
} satisfies Prisma.GuestSelect;

function matchesQuery(person: PersonRow, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    person.displayName,
    person.organization ?? "",
    person.note ?? "",
    ...person.emails,
    ...person.phonesE164,
    ...person.phonesOriginal,
    ...person.heuristicTags,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function peopleAndSeats(rows: PersonRow[]): CountWithSeats {
  return { people: rows.length, seats: sumAllocatedSeats(rows) };
}

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{
    side?: string;
    list?: string;
    status?: string;
    q?: string;
    person?: string;
    added?: string;
    from?: string;
    import?: string;
    rsvp?: string;
  }>;
}) {
  const params = await searchParams;
  const sideFilter = parseSideFilter(params.side, params.status);
  const rsvpFilter = parseRsvpFilter(params.rsvp);
  const listOwner = parseListOwner(params.list);
  const query = params.q?.trim() ?? "";
  const selectedId = params.person ?? null;
  const addedCount = Number.parseInt(params.added ?? "", 10);
  const added = Number.isFinite(addedCount) && addedCount >= 0 ? addedCount : 0;
  const fromImport = params.from === "import";
  const wedding = await getCurrentWedding();

  if (!wedding) {
    return (
      <main id="main" className="px-6 py-10 md:px-10">
        <PageHeader title="People" />
        <p className="max-w-md text-[15px] leading-6 text-ink-muted">
          No wedding found. Seed the database first.
        </p>
      </main>
    );
  }

  const [inbox, invited, maybe, trashContacts, trashGuests, whatsappTemplate] =
    await Promise.all([
      prisma.contact.findMany({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.INBOX,
        },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          phonesE164: true,
          phonesOriginal: true,
          emails: true,
          organization: true,
          note: true,
          heuristicTags: true,
          pipelineStatus: true,
          importId: true,
        },
      }),
      prisma.guest.findMany({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.INVITE,
        },
        orderBy: { displayName: "asc" },
        select: guestPersonSelect,
      }),
      prisma.guest.findMany({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.MAYBE,
        },
        orderBy: { displayName: "asc" },
        select: guestPersonSelect,
      }),
      prisma.contact.findMany({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.EXCLUDE,
        },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          phonesE164: true,
          phonesOriginal: true,
          emails: true,
          organization: true,
          note: true,
          heuristicTags: true,
          pipelineStatus: true,
          importId: true,
        },
      }),
      prisma.guest.findMany({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.EXCLUDE,
          contactId: null,
        },
        orderBy: { displayName: "asc" },
        select: guestPersonSelect,
      }),
      prisma.messageTemplate.findFirst({
        where: {
          weddingId: wedding.id,
          channel: MessageChannel.WHATSAPP,
        },
        orderBy: { isDefault: "desc" },
        select: { body: true },
      }),
    ],
  );

  const unassigned: PersonRow[] = inbox.map((contact) => ({
    kind: "contact",
    id: contact.id,
    contactId: contact.id,
    guestId: null,
    displayName: personDisplayName({
      fullName: contact.fullName,
      organization: contact.organization,
      emails: contact.emails,
    }),
    phonesE164: contact.phonesE164,
    phonesOriginal: contact.phonesOriginal,
    emails: contact.emails,
    organization: contact.organization,
    note: contact.note,
    heuristicTags: contact.heuristicTags,
    pipelineStatus: contact.pipelineStatus,
    side: sideFromListTags(contact.heuristicTags),
    importId: contact.importId,
    allocatedSeats: null,
    plusOnesAllowed: null,
    householdId: null,
    householdName: null,
    householdSeats: null,
    householdPrimaryGuestId: null,
    rsvpToken: null,
    ...EMPTY_PERSON_RSVP,
  }));

  function toGuestRow(
    guest: (typeof invited)[number],
  ): PersonRow {
    return {
      kind: "guest",
      id: guest.id,
      contactId: guest.contactId,
      guestId: guest.id,
      displayName: personDisplayName({
        fullName: guest.displayName,
        organization: guest.contact?.organization,
        emails: guest.contact?.emails?.length
          ? guest.contact.emails
          : guest.email
            ? [guest.email]
            : [],
      }),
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
      organization: guest.contact?.organization ?? null,
      note: guest.notes,
      heuristicTags: guest.contact?.heuristicTags ?? [],
      pipelineStatus: guest.pipelineStatus,
      side: guest.side,
      importId: guest.contact?.importId ?? null,
      allocatedSeats: guest.allocatedSeats,
      plusOnesAllowed: guest.plusOnesAllowed,
      householdId: guest.householdId,
      householdName: guest.household?.name ?? null,
      householdSeats: guest.household?.allocatedSeats ?? null,
      householdPrimaryGuestId: guest.household?.primaryGuestId ?? null,
      rsvpToken: guest.rsvpToken,
      ...personRsvpFromGuest(guest),
    };
  }

  const inviteRows = invited.map(toGuestRow);
  const maybeRows = maybe.map(toGuestRow);
  const liveGuests = [...inviteRows, ...maybeRows];
  const trashRows: PersonRow[] = [
    ...trashContacts.map((contact) => ({
      kind: "contact" as const,
      id: contact.id,
      contactId: contact.id,
      guestId: null,
      displayName: personDisplayName({
        fullName: contact.fullName,
        organization: contact.organization,
        emails: contact.emails,
      }),
      phonesE164: contact.phonesE164,
      phonesOriginal: contact.phonesOriginal,
      emails: contact.emails,
      organization: contact.organization,
      note: contact.note,
      heuristicTags: contact.heuristicTags,
      pipelineStatus: contact.pipelineStatus,
      side: sideFromListTags(contact.heuristicTags),
      importId: contact.importId,
      allocatedSeats: null,
      plusOnesAllowed: null,
      householdId: null,
      householdName: null,
      householdSeats: null,
      householdPrimaryGuestId: null,
      rsvpToken: null,
      ...EMPTY_PERSON_RSVP,
    })),
    ...trashGuests.map(toGuestRow),
  ];

  const counts = togetherCount(
    liveGuests.map((row) => ({ side: row.side ?? GuestSide.SHARED })),
  );
  const headcount = sumAllocatedSeats(liveGuests);
  const inviteSeats = inviteSeatTotals(inviteRows);

  let people: PersonRow[] = [];
  if (sideFilter === "unassigned") {
    people = unassigned;
  } else if (sideFilter === "invite") {
    people = inviteRows;
  } else if (sideFilter === "maybe") {
    people = maybeRows;
  } else if (sideFilter === "trash") {
    people = trashRows;
  } else if (sideFilter === "partner_a") {
    people = liveGuests.filter((row) => row.side === GuestSide.PARTNER_A);
  } else if (sideFilter === "partner_b") {
    people = liveGuests.filter((row) => row.side === GuestSide.PARTNER_B);
  } else {
    people = liveGuests.filter((row) => row.side !== GuestSide.VENDOR);
  }
  people = people.filter((person) => matchesQuery(person, query));

  const namedImportRows = await prisma.contactImport.findMany({
    where: {
      weddingId: wedding.id,
      source: ImportSource.MANUAL,
      NOT: { nickname: "" },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, nickname: true },
  });
  const namedIds = new Set(namedImportRows.map((row) => row.id));
  const activeImportId = parseImportId(params.import);

  function ownerSide(person: PersonRow): GuestSide | null {
    return ownerSideForLists(
      person.heuristicTags,
      person.side,
      person.importId,
      namedIds,
    );
  }

  const ownerTags = (person: PersonRow) => {
    const side = ownerSide(person);
    return side === null && person.side !== null
      ? person.heuristicTags
      : listTagsForPerson(person.heuristicTags, side ?? person.side);
  };
  const allMode = sideFilter === "unassigned" ? "leftover" : "union";

  const ownerCounts: OwnerCounts = {
    all: peopleAndSeats(
      people.filter((row) =>
        listOwnerMatches(ownerTags(row), "all", ownerSide(row), allMode, namedIds),
      ),
    ),
    partnerA: peopleAndSeats(
      people.filter((row) =>
        listOwnerMatches(
          ownerTags(row),
          "partner_a",
          ownerSide(row),
          "union",
          namedIds,
        ),
      ),
    ),
    partnerB: peopleAndSeats(
      people.filter((row) =>
        listOwnerMatches(
          ownerTags(row),
          "partner_b",
          ownerSide(row),
          "union",
          namedIds,
        ),
      ),
    ),
    shared: peopleAndSeats(
      people.filter((row) =>
        listOwnerMatches(
          ownerTags(row),
          "shared",
          ownerSide(row),
          "union",
          namedIds,
        ),
      ),
    ),
  };
  const namedLists: NamedPeopleList[] = namedImportRows.map((row) => ({
    id: row.id,
    nickname: row.nickname,
    count: peopleAndSeats(
      people.filter((person) =>
        personOnImport(
          {
            importId: person.importId,
            heuristicTags: person.heuristicTags,
          },
          row.id,
        ),
      ),
    ),
  }));
  if (activeImportId) {
    people = people.filter((person) =>
      personOnImport(
        {
          importId: person.importId,
          heuristicTags: person.heuristicTags,
        },
        activeImportId,
      ),
    );
  } else {
    people = people.filter((person) =>
      listOwnerMatches(
        ownerTags(person),
        listOwner,
        ownerSide(person),
        allMode,
        namedIds,
      ),
    );
  }
  const rsvpCounts = countRsvpStatuses(people);
  if (sideFilter === "invite" && rsvpFilter !== "all") {
    people = people.filter((person) =>
      rsvpStatusMatches(person.rsvpStatus, rsvpFilter),
    );
  }

  const title =
    sideFilter === "partner_a"
      ? wedding.partnerAName
      : sideFilter === "partner_b"
        ? wedding.partnerBName
        : sideFilter === "together"
          ? "Together"
          : peopleFilterLabel(sideFilter);

  return (
    <main id="main" className="px-4 py-6 md:px-10 md:py-10">
      <PageHeader
        title={title}
        meta={`${wedding.partnerAName} & ${wedding.partnerBName}`}
      >
        {sideFilter === "invite"
          ? rsvpInviteSummary({
              attending: inviteSeats.attending,
              invited: inviteSeats.invited,
              hall: wedding.venueCapacity,
            })
          : null}
      </PageHeader>
      <GuestWorkspace
        people={people}
        sideFilter={sideFilter}
        rsvpFilter={rsvpFilter}
        rsvpCounts={rsvpCounts}
        listOwner={listOwner}
        namedLists={namedLists}
        activeImportId={activeImportId}
        query={query}
        selectedId={selectedId}
        partnerAName={wedding.partnerAName}
        partnerBName={wedding.partnerBName}
        addedCount={fromImport ? added : 0}
        fromImport={fromImport}
        whatsappTemplate={whatsappTemplate?.body ?? DEFAULT_WHATSAPP_RSVP}
        whatsappConfigured={isWhatsAppConfigured()}
        ownerCounts={ownerCounts}
        counts={{
          unassigned: unassigned.length,
          invite: inviteRows.length,
          maybe: maybeRows.length,
          trash: trashRows.length,
          partnerA: counts.partnerA,
          partnerB: counts.partnerB,
          together: counts.together,
          headcount,
          attendingHeadcount: inviteSeats.attending,
          invitedSeats: inviteSeats.invited,
          maybeSeats: sumAllocatedSeats(maybeRows),
          trashSeats: sumAllocatedSeats(trashRows),
          venueCapacity: wedding.venueCapacity,
        }}
      />
    </main>
  );
}

import {
  ArrivalStatus,
  GuestSide,
  ImportSource,
  MealKind,
  MessageChannel,
  PipelineStatus,
  type PrismaClient,
  RsvpStatus,
  TableShape,
  TagKind,
  TaskStatus,
} from "@prisma/client";

export const SEED_WEDDING_ID = "00000000-0000-4000-8000-000000000001";
export const SEED_OWNER_ID = "00000000-0000-4000-8000-0000000000aa";

const CONTACT_IDS = [
  "00000000-0000-4000-8000-000000000101",
  "00000000-0000-4000-8000-000000000102",
  "00000000-0000-4000-8000-000000000103",
  "00000000-0000-4000-8000-000000000104",
  "00000000-0000-4000-8000-000000000105",
  "00000000-0000-4000-8000-000000000106",
  "00000000-0000-4000-8000-000000000107",
  "00000000-0000-4000-8000-000000000108",
  "00000000-0000-4000-8000-000000000109",
  "00000000-0000-4000-8000-000000000110",
  "00000000-0000-4000-8000-000000000111",
  "00000000-0000-4000-8000-000000000112",
  "00000000-0000-4000-8000-000000000113",
  "00000000-0000-4000-8000-000000000114",
  "00000000-0000-4000-8000-000000000115",
  "00000000-0000-4000-8000-000000000116",
  "00000000-0000-4000-8000-000000000117",
  "00000000-0000-4000-8000-000000000118",
  "00000000-0000-4000-8000-000000000119",
  "00000000-0000-4000-8000-000000000120",
  "00000000-0000-4000-8000-000000000121",
  "00000000-0000-4000-8000-000000000122",
  "00000000-0000-4000-8000-000000000123",
  "00000000-0000-4000-8000-000000000124",
] as const;

type ContactSeed = {
  id: string;
  fullName: string;
  givenName: string;
  familyName: string;
  organization: string | null;
  phonesOriginal: string[];
  emails: string[];
  heuristicTags: string[];
  pipelineStatus: PipelineStatus;
};

const CONTACT_SEEDS: ContactSeed[] = [
  { id: CONTACT_IDS[0], fullName: "Dana Levi", givenName: "Dana", familyName: "Levi", organization: null, phonesOriginal: ["052-111-2233"], emails: ["dana.levi@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[1], fullName: "Amit Levi", givenName: "Amit", familyName: "Levi", organization: null, phonesOriginal: ["052-111-2234"], emails: ["amit.levi@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[2], fullName: "Noa Shapiro", givenName: "Noa", familyName: "Shapiro", organization: "IDF Reserve", phonesOriginal: ["054-200-1001"], emails: ["noa.s@example.com"], heuristicTags: ["Army"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[3], fullName: "Yael Cohen", givenName: "Yael", familyName: "Cohen", organization: "Studio Light", phonesOriginal: ["050-300-4000"], emails: ["yael@studiolight.co.il"], heuristicTags: ["Vendor", "Photographer"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[4], fullName: "Tom Berger", givenName: "Tom", familyName: "Berger", organization: "Wix", phonesOriginal: ["053-444-1212"], emails: ["tom.b@wix.com"], heuristicTags: ["Work"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[5], fullName: "Maya Ben-David", givenName: "Maya", familyName: "Ben-David", organization: null, phonesOriginal: ["0521234567"], emails: ["maya.bd@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[6], fullName: "Omar Haddad", givenName: "Omar", familyName: "Haddad", organization: null, phonesOriginal: ["+972-50-555-0101"], emails: ["omar.h@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.MAYBE },
  { id: CONTACT_IDS[7], fullName: "Lior Azulay", givenName: "Lior", familyName: "Azulay", organization: "Unit 8200", phonesOriginal: ["058-777-8888"], emails: ["lior.a@example.com"], heuristicTags: ["Army"], pipelineStatus: PipelineStatus.MAYBE },
  { id: CONTACT_IDS[8], fullName: "Sarah Klein", givenName: "Sarah", familyName: "Klein", organization: "Google", phonesOriginal: ["+1-415-555-0100"], emails: ["sarah.k@google.com"], heuristicTags: ["Work"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[9], fullName: "Daniel Rossi", givenName: "Daniel", familyName: "Rossi", organization: null, phonesOriginal: ["+39 347 123 4567"], emails: ["d.rossi@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.MAYBE },
  { id: CONTACT_IDS[10], fullName: "Rotem Katz", givenName: "Rotem", familyName: "Katz", organization: null, phonesOriginal: ["054-909-1000"], emails: ["rotem.k@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[11], fullName: "Ido Peretz", givenName: "Ido", familyName: "Peretz", organization: "Monday.com", phonesOriginal: ["050-222-3333"], emails: ["ido.p@monday.com"], heuristicTags: ["Work"], pipelineStatus: PipelineStatus.INVITE },
  { id: CONTACT_IDS[12], fullName: "Shira Mizrahi", givenName: "Shira", familyName: "Mizrahi", organization: null, phonesOriginal: ["052-888-0001"], emails: ["shira.m@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[13], fullName: "Gilad Noy", givenName: "Gilad", familyName: "Noy", organization: "Reserve Duty", phonesOriginal: ["053-101-2020"], emails: ["gilad.n@example.com"], heuristicTags: ["Army"], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[14], fullName: "Hila Bar", givenName: "Hila", familyName: "Bar", organization: null, phonesOriginal: ["054-303-4040"], emails: ["hila.b@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[15], fullName: "Eitan Gold", givenName: "Eitan", familyName: "Gold", organization: "Fiverr", phonesOriginal: ["050-606-7070"], emails: ["eitan.g@fiverr.com"], heuristicTags: ["Work"], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[16], fullName: "Nadine Farah", givenName: "Nadine", familyName: "Farah", organization: null, phonesOriginal: ["+33 6 12 34 56 78"], emails: ["nadine.f@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[17], fullName: "Yuval Stern", givenName: "Yuval", familyName: "Stern", organization: null, phonesOriginal: ["052-444-5555"], emails: ["yuval.s@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[18], fullName: "Tamar Elbaz", givenName: "Tamar", familyName: "Elbaz", organization: "DJ Tamar", phonesOriginal: ["058-121-2121"], emails: ["tamar@djtamar.com"], heuristicTags: ["Vendor", "DJ"], pipelineStatus: PipelineStatus.INBOX },
  { id: CONTACT_IDS[19], fullName: "Ben Adler", givenName: "Ben", familyName: "Adler", organization: null, phonesOriginal: ["053-999-1111"], emails: ["ben.adler@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.EXCLUDE },
  { id: CONTACT_IDS[20], fullName: "Old Colleague", givenName: "Old", familyName: "Colleague", organization: "Ex Corp", phonesOriginal: ["050-000-1111"], emails: ["old@excorp.com"], heuristicTags: ["Work"], pipelineStatus: PipelineStatus.EXCLUDE },
  { id: CONTACT_IDS[21], fullName: "Spam Florist", givenName: "Spam", familyName: "Florist", organization: "Cold Call Flowers", phonesOriginal: ["03-555-0000"], emails: ["sales@coldflowers.co.il"], heuristicTags: ["Vendor"], pipelineStatus: PipelineStatus.EXCLUDE },
  { id: CONTACT_IDS[22], fullName: "Distant Relative", givenName: "Distant", familyName: "Relative", organization: null, phonesOriginal: ["052-000-9999"], emails: ["distant@example.com"], heuristicTags: ["Family"], pipelineStatus: PipelineStatus.EXCLUDE },
  { id: CONTACT_IDS[23], fullName: "Alex Morgan", givenName: "Alex", familyName: "Morgan", organization: "NYC", phonesOriginal: ["+1 212 555 0199"], emails: ["alex.morgan@example.com"], heuristicTags: [], pipelineStatus: PipelineStatus.INBOX },
];

export type SeedResult = {
  weddingId: string;
  contactCount: number;
  guestCount: number;
  tagCount: number;
  mealOptionCount: number;
  householdCount: number;
  tableCount: number;
};

export async function seedWedding(db: PrismaClient): Promise<SeedResult> {
  await db.wedding.deleteMany({ where: { id: SEED_WEDDING_ID } });

  await db.wedding.create({
    data: {
      id: SEED_WEDDING_ID,
      ownerId: SEED_OWNER_ID,
      title: "Idan & Noam",
      partnerAName: "Idan",
      partnerBName: "Noam",
      eventAt: new Date("2026-10-15T18:00:00+03:00"),
      timezone: "Asia/Jerusalem",
      venueName: "The Jaffa Grove",
      venueAddress: "Yefet St 12, Tel Aviv-Yafo",
      venueLat: 32.0534,
      venueLng: 34.7519,
      locale: "he",
      currency: "ILS",
      venueCapacity: 180,
      budgetPerGuest: "420.00",
      totalBudget: "75600.00",
      themeJson: { accent: "#9C6B4A" },
      calendarTitle: "Idan & Noam's Wedding",
      calendarDescription: "Join us at The Jaffa Grove, Tel Aviv.",
    },
  });

  const [family] = await Promise.all([
    db.tag.create({
      data: { weddingId: SEED_WEDDING_ID, slug: "family", name: "Family", color: "#8F2D2D", kind: TagKind.SYSTEM },
    }),
    db.tag.create({
      data: { weddingId: SEED_WEDDING_ID, slug: "work", name: "Work", color: "#3D5C4A", kind: TagKind.SYSTEM },
    }),
    db.tag.create({
      data: { weddingId: SEED_WEDDING_ID, slug: "army", name: "Army", color: "#4A5A3F", kind: TagKind.SYSTEM },
    }),
    db.tag.create({
      data: { weddingId: SEED_WEDDING_ID, slug: "vendor", name: "Vendor", color: "#9C6B4A", kind: TagKind.SYSTEM },
    }),
  ]);

  const [meat, , vegetarian] = await Promise.all([
    db.mealOption.create({
      data: { weddingId: SEED_WEDDING_ID, name: "Meat", kind: MealKind.MEAT, sortOrder: 1 },
    }),
    db.mealOption.create({
      data: { weddingId: SEED_WEDDING_ID, name: "Fish", kind: MealKind.FISH, sortOrder: 2 },
    }),
    db.mealOption.create({
      data: { weddingId: SEED_WEDDING_ID, name: "Vegetarian", kind: MealKind.VEGETARIAN, sortOrder: 3 },
    }),
    db.mealOption.create({
      data: { weddingId: SEED_WEDDING_ID, name: "Kids", kind: MealKind.KIDS, sortOrder: 4 },
    }),
  ]);

  const contactImport = await db.contactImport.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      source: ImportSource.GOOGLE_CSV,
      filename: "maya-noam-contacts.csv",
      fileHash: "seed-hash-v1",
      rowCount: CONTACT_SEEDS.length,
      createdCount: CONTACT_SEEDS.length,
      duplicateCount: 0,
      errorCount: 0,
    },
  });

  await db.contact.createMany({
    data: CONTACT_SEEDS.map((c) => ({
      id: c.id,
      weddingId: SEED_WEDDING_ID,
      importId: contactImport.id,
      fullName: c.fullName,
      givenName: c.givenName,
      familyName: c.familyName,
      organization: c.organization,
      emails: c.emails,
      phonesOriginal: c.phonesOriginal,
      phonesE164: [],
      heuristicTags: c.heuristicTags,
      fingerprint: `${c.familyName.toLowerCase()}|${c.givenName.toLowerCase()}|${c.phonesOriginal[0]}`,
      pipelineStatus: c.pipelineStatus,
      rawJson: { source: "seed" },
    })),
  });

  const leviHousehold = await db.household.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      name: "Levi family",
      allocatedSeats: 3,
    },
  });
  const shapiroHousehold = await db.household.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      name: "Shapiro",
      allocatedSeats: 1,
    },
  });

  const groveOne = await db.table.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      name: "Grove 1",
      capacity: 10,
      shape: TableShape.ROUND,
      posX: 120,
      posY: 80,
      sortOrder: 1,
    },
  });

  const dana = await db.guest.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      contactId: CONTACT_IDS[0],
      householdId: leviHousehold.id,
      tableId: groveOne.id,
      displayName: "Dana Levi",
      givenName: "Dana",
      familyName: "Levi",
      phoneE164: null,
      email: "dana.levi@example.com",
      side: GuestSide.PARTNER_A,
      allocatedSeats: 2,
      plusOnesAllowed: 1,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpStatus: RsvpStatus.ATTENDING,
      arrivalStatus: ArrivalStatus.EXPECTED,
      rsvpToken: "seed-token-dana-levi",
      dietaryNotes: "No shellfish",
      tags: { create: [{ tagId: family.id }] },
    },
  });

  const amit = await db.guest.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      contactId: CONTACT_IDS[1],
      householdId: leviHousehold.id,
      tableId: groveOne.id,
      displayName: "Amit Levi",
      givenName: "Amit",
      familyName: "Levi",
      email: "amit.levi@example.com",
      side: GuestSide.PARTNER_A,
      allocatedSeats: 1,
      pipelineStatus: PipelineStatus.INVITE,
      rsvpStatus: RsvpStatus.ATTENDING,
      arrivalStatus: ArrivalStatus.EXPECTED,
      rsvpToken: "seed-token-amit-levi",
      tags: { create: [{ tagId: family.id }] },
    },
  });

  await db.household.update({
    where: { id: leviHousehold.id },
    data: { primaryGuestId: dana.id },
  });

  await db.guest.createMany({
    data: [
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[2],
        householdId: shapiroHousehold.id,
        displayName: "Noa Shapiro",
        givenName: "Noa",
        familyName: "Shapiro",
        email: "noa.s@example.com",
        side: GuestSide.PARTNER_B,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.PENDING,
        rsvpToken: "seed-token-noa-shapiro",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[3],
        displayName: "Yael Cohen",
        givenName: "Yael",
        familyName: "Cohen",
        email: "yael@studiolight.co.il",
        side: GuestSide.VENDOR,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-yael-cohen",
        notes: "Photographer — vendor meal",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[4],
        displayName: "Tom Berger",
        givenName: "Tom",
        familyName: "Berger",
        email: "tom.b@wix.com",
        side: GuestSide.PARTNER_B,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.DECLINED,
        rsvpToken: "seed-token-tom-berger",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[5],
        displayName: "Maya Ben-David",
        givenName: "Maya",
        familyName: "Ben-David",
        email: "maya.bd@example.com",
        side: GuestSide.PARTNER_A,
        allocatedSeats: 2,
        plusOnesAllowed: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.MAYBE,
        rsvpToken: "seed-token-maya-bd",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[6],
        displayName: "Omar Haddad",
        givenName: "Omar",
        familyName: "Haddad",
        email: "omar.h@example.com",
        side: GuestSide.SHARED,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.MAYBE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-omar-haddad",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[7],
        displayName: "Lior Azulay",
        givenName: "Lior",
        familyName: "Azulay",
        email: "lior.a@example.com",
        side: GuestSide.PARTNER_B,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.MAYBE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-lior-azulay",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[8],
        displayName: "Sarah Klein",
        givenName: "Sarah",
        familyName: "Klein",
        email: "sarah.k@google.com",
        side: GuestSide.PARTNER_B,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.PENDING,
        rsvpToken: "seed-token-sarah-klein",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[9],
        displayName: "Daniel Rossi",
        givenName: "Daniel",
        familyName: "Rossi",
        email: "d.rossi@example.com",
        side: GuestSide.SHARED,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.MAYBE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-daniel-rossi",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[10],
        displayName: "Rotem Katz",
        givenName: "Rotem",
        familyName: "Katz",
        email: "rotem.k@example.com",
        side: GuestSide.PARTNER_A,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-rotem-katz",
      },
      {
        weddingId: SEED_WEDDING_ID,
        contactId: CONTACT_IDS[11],
        displayName: "Ido Peretz",
        givenName: "Ido",
        familyName: "Peretz",
        email: "ido.p@monday.com",
        side: GuestSide.PARTNER_B,
        allocatedSeats: 1,
        pipelineStatus: PipelineStatus.INVITE,
        rsvpStatus: RsvpStatus.NOT_SENT,
        rsvpToken: "seed-token-ido-peretz",
      },
    ],
  });

  const rsvp = await db.rsvpResponse.create({
    data: {
      guestId: dana.id,
      attending: true,
      headcount: 2,
      message: "Can't wait — see you under the grove.",
    },
  });

  await db.mealSelection.createMany({
    data: [
      { rsvpResponseId: rsvp.id, mealOptionId: meat.id, quantity: 1, guestLabel: "Dana" },
      { rsvpResponseId: rsvp.id, mealOptionId: vegetarian.id, quantity: 1, guestLabel: "plus one" },
    ],
  });

  await db.seatAssignment.createMany({
    data: [
      { tableId: groveOne.id, guestId: dana.id, seatIndex: 1 },
      { tableId: groveOne.id, guestId: amit.id, seatIndex: 2 },
    ],
  });

  await db.guestTag.createMany({
    data: [
      { guestId: amit.id, tagId: family.id },
    ],
    skipDuplicates: true,
  });

  await db.messageTemplate.create({
    data: {
      weddingId: SEED_WEDDING_ID,
      name: "RSVP invite",
      channel: MessageChannel.WHATSAPP,
      body: "Hi {{name}} — Idan & Noam would love you with them. RSVP: {{rsvp_link}}",
      isDefault: true,
    },
  });

  await db.planningTask.createMany({
    data: [
      {
        weddingId: SEED_WEDDING_ID,
        title: "Confirm florist deposit",
        status: TaskStatus.TODO,
        owner: GuestSide.SHARED,
        category: "Venue",
        sortOrder: 0,
        dueAt: new Date("2026-09-01T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Final guest count to catering",
        status: TaskStatus.TODO,
        owner: GuestSide.SHARED,
        category: "Food",
        sortOrder: 1,
        dueAt: new Date("2026-10-01T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Fittings and veil",
        status: TaskStatus.TODO,
        owner: GuestSide.PARTNER_A,
        category: "Attire",
        sortOrder: 2,
        dueAt: new Date("2026-09-15T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Print ketubah and programs",
        status: TaskStatus.TODO,
        owner: GuestSide.SHARED,
        category: "Paper",
        sortOrder: 3,
        dueAt: new Date("2026-09-25T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Suits and shoes",
        status: TaskStatus.IN_PROGRESS,
        owner: GuestSide.PARTNER_B,
        category: "Attire",
        sortOrder: 0,
        dueAt: new Date("2026-09-20T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Call her aunts",
        status: TaskStatus.IN_PROGRESS,
        owner: GuestSide.PARTNER_A,
        category: "People",
        sortOrder: 1,
        dueAt: new Date("2026-08-30T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Book hair and makeup trial",
        status: TaskStatus.DONE,
        owner: GuestSide.PARTNER_A,
        category: "Attire",
        sortOrder: 0,
        dueAt: new Date("2026-08-10T10:00:00+03:00"),
      },
      {
        weddingId: SEED_WEDDING_ID,
        title: "Taste menu with chef",
        status: TaskStatus.DONE,
        owner: GuestSide.SHARED,
        category: "Food",
        sortOrder: 1,
        dueAt: new Date("2026-08-20T10:00:00+03:00"),
      },
    ],
  });

  return {
    weddingId: SEED_WEDDING_ID,
    contactCount: CONTACT_SEEDS.length,
    guestCount: 12,
    tagCount: 4,
    mealOptionCount: 4,
    householdCount: 2,
    tableCount: 1,
  };
}

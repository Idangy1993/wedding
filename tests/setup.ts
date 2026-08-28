import { PrismaClient } from "@prisma/client";
import { config } from "dotenv";
import { afterAll, beforeEach } from "vitest";

config();

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  throw new Error("DATABASE_URL_TEST is required for tests.");
}

process.env.DATABASE_URL = testUrl;

export const prisma = new PrismaClient();

const TRUNCATE_SQL = `
  TRUNCATE TABLE
    meal_selections,
    rsvp_responses,
    guest_tags,
    seat_assignments,
    check_in_events,
    dispatch_logs,
    guests,
    contacts,
    contact_imports,
    tags,
    households,
    meal_options,
    tables,
    message_templates,
    planning_tasks,
    weddings
  RESTART IDENTITY CASCADE
`;

beforeEach(async () => {
  await prisma.$executeRawUnsafe(TRUNCATE_SQL);
});

afterAll(async () => {
  await prisma.$disconnect();
});

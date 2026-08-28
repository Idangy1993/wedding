import { PrismaClient } from "@prisma/client";
import { seedWedding } from "../src/db/seed";

const prisma = new PrismaClient();

async function main() {
  const result = await seedWedding(prisma);
  console.log(`Seeded wedding ${result.weddingId}: ${result.contactCount} contacts, ${result.guestCount} guests.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

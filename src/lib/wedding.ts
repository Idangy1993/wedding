import { prisma } from "@/lib/db";

export async function getCurrentWedding() {
  return prisma.wedding.findFirst({
    orderBy: { createdAt: "asc" },
  });
}

export async function requireCurrentWedding() {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    throw new Error("No wedding found. Seed the database first.");
  }
  return wedding;
}

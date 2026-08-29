"use server";

import { PipelineStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentWedding } from "@/lib/wedding";

export async function getInboxCount(): Promise<number> {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return 0;
  }
  return prisma.contact.count({
    where: {
      weddingId: wedding.id,
      pipelineStatus: PipelineStatus.INBOX,
    },
  });
}

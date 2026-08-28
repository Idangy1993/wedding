import type { ReactNode } from "react";
import { Suspense } from "react";
import { WorkspaceNav } from "@/components/workspace-nav";
import { PipelineStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentWedding } from "@/lib/wedding";

export async function AppShell({ children }: { children: ReactNode }) {
  const wedding = await getCurrentWedding();
  const inboxCount = wedding
    ? await prisma.contact.count({
        where: {
          weddingId: wedding.id,
          pipelineStatus: PipelineStatus.INBOX,
        },
      })
    : 0;
  const coupleLabel = wedding
    ? `${wedding.partnerAName} & ${wedding.partnerBName}`
    : "No wedding yet";

  return (
    <div className="flex min-h-dvh flex-col bg-canvas md:flex-row">
      <Suspense fallback={<div className="hidden w-[220px] shrink-0 border-e border-rule md:block" />}>
        <WorkspaceNav inboxCount={inboxCount} coupleLabel={coupleLabel} />
      </Suspense>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </div>
    </div>
  );
}

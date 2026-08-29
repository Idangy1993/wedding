import type { ReactNode } from "react";
import { Suspense } from "react";
import { getInboxCount } from "@/app/(workspace)/inbox-count";
import { WorkspaceNav } from "@/components/workspace-nav";
import { getCurrentWedding } from "@/lib/wedding";

export async function AppShell({ children }: { children: ReactNode }) {
  const [wedding, inboxCount] = await Promise.all([
    getCurrentWedding(),
    getInboxCount(),
  ]);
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

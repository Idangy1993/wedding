import { PlanDocument } from "@/app/(workspace)/plan/plan-document";
import { PageHeader } from "@/components/page-header";
import { getCurrentWedding } from "@/lib/wedding";

export default async function PlanPage() {
  const wedding = await getCurrentWedding();

  if (!wedding) {
    return (
      <main id="main" className="px-4 py-6 md:px-10 md:py-10">
        <PageHeader title="Plan" />
        <p className="max-w-md text-[15px] leading-6 text-ink-muted">
          No wedding found. Seed the database first.
        </p>
      </main>
    );
  }

  const coupleLabel = `${wedding.partnerAName} & ${wedding.partnerBName}`;

  return (
    <main
      id="main"
      className="flex min-h-0 flex-1 flex-col px-4 py-6 md:px-10 md:py-10"
    >
      <PageHeader title="Plan" meta={coupleLabel} />
      <PlanDocument coupleLabel={coupleLabel} planDocUrl={wedding.planDocUrl} />
    </main>
  );
}

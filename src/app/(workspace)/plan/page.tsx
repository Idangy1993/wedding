import { PlanDocument } from "@/app/(workspace)/plan/plan-document";
import { getCurrentWedding } from "@/lib/wedding";

export default async function PlanPage() {
  const wedding = await getCurrentWedding();

  if (!wedding) {
    return (
      <main id="main" className="px-4 py-6 md:px-10 md:py-10">
        <h1 className="text-2xl font-medium leading-tight tracking-tight md:text-[32px]">
          Plan
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-6 text-ink-muted">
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
      <div className="mb-6 flex flex-col gap-1">
        <h1 className="text-2xl font-medium leading-tight tracking-tight md:text-[32px]">
          Plan
        </h1>
        <p className="text-sm text-ink-muted">{coupleLabel}</p>
      </div>
      <PlanDocument coupleLabel={coupleLabel} planDocUrl={wedding.planDocUrl} />
    </main>
  );
}

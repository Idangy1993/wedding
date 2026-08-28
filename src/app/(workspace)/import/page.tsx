import { ImportWizard } from "@/app/(workspace)/import/import-wizard";
import { getCurrentWedding } from "@/lib/wedding";

export default async function ImportPage() {
  const wedding = await getCurrentWedding();
  const partnerAName = wedding?.partnerAName ?? "Partner A";
  const partnerBName = wedding?.partnerBName ?? "Partner B";

  return (
    <main id="main" className="px-4 py-6 md:px-10 md:py-10">
      <h1 className="text-2xl font-medium leading-tight tracking-tight md:text-[32px]">
        Import
      </h1>
      <p className="mt-2 max-w-md text-[15px] leading-6 text-ink-muted">
        iPhone vCard, Google CSV, or Outlook. Name the list, pick whose it is,
        preview, then add people to Review.
      </p>
      <div className="mt-10 max-w-3xl">
        <ImportWizard
          partnerAName={partnerAName}
          partnerBName={partnerBName}
        />
      </div>
    </main>
  );
}

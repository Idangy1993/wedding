import { ImportSource } from "@prisma/client";
import Link from "next/link";
import { ImportLists } from "@/app/(workspace)/import/import-lists";
import { ImportWizard } from "@/app/(workspace)/import/import-wizard";
import { NameListWizard } from "@/app/(workspace)/import/name-list-wizard";
import { PageHeader } from "@/components/page-header";
import { listImportedLists } from "@/lib/contacts/imported-lists";
import { prisma } from "@/lib/db";
import { getCurrentWedding } from "@/lib/wedding";
import { cn } from "@/lib/utils";

export const maxDuration = 60;

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const mode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const namesMode = mode === "names";
  const wedding = await getCurrentWedding();
  const partnerAName = wedding?.partnerAName ?? "Partner A";
  const partnerBName = wedding?.partnerBName ?? "Partner B";
  const lists = wedding ? await listImportedLists(prisma, wedding.id) : [];
  const namedLists = lists
    .filter(
      (list) => list.source === ImportSource.MANUAL && list.nickname.trim(),
    )
    .map((list) => ({ id: list.id, nickname: list.nickname }));

  return (
    <main id="main" className="px-4 py-6 md:px-10 md:py-10">
      <PageHeader title={namesMode ? "Add a list" : "Import"}>
        {namesMode
          ? `Paste names and numbers. Exact phones and full names match on their own. Same first names need a check. Then send them to Invite or Maybe on ${partnerAName}, ${partnerBName}, or Together.`
          : "iPhone vCard, Google CSV, or Outlook. Name the list, pick whose it is, preview, then add people to Review."}
      </PageHeader>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Import type">
        <Link
          href="/import"
          aria-current={!namesMode ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-md px-3 text-sm transition-colors",
            !namesMode
              ? "bg-ink text-canvas"
              : "bg-secondary text-ink-muted hover:text-ink",
          )}
        >
          Contacts
        </Link>
        <Link
          href="/import?mode=names"
          aria-current={namesMode ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-md px-3 text-sm transition-colors",
            namesMode
              ? "bg-ink text-canvas"
              : "bg-secondary text-ink-muted hover:text-ink",
          )}
        >
          Add a list
        </Link>
      </nav>
      <div className="mt-10 max-w-3xl">
        {namesMode ? (
          <NameListWizard
            partnerAName={partnerAName}
            partnerBName={partnerBName}
            namedLists={namedLists}
          />
        ) : (
          <ImportWizard
            partnerAName={partnerAName}
            partnerBName={partnerBName}
            namedLists={namedLists}
          />
        )}
      </div>
      <ImportLists lists={lists} />
    </main>
  );
}

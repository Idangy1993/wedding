import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  loadRsvpExport,
  requestOrigin,
  toRsvpCsv,
} from "@/lib/people/export-rsvp";
import { getCurrentWedding } from "@/lib/wedding";

export async function GET(request: Request) {
  const wedding = await getCurrentWedding();
  if (!wedding) {
    return NextResponse.json(
      { message: "No wedding found. Seed the database first." },
      { status: 404 },
    );
  }

  const url = new URL(request.url);
  const { rows, filename } = await loadRsvpExport(prisma, {
    weddingId: wedding.id,
    origin: requestOrigin(request),
    partnerAName: wedding.partnerAName,
    partnerBName: wedding.partnerBName,
    side: url.searchParams.get("side") ?? undefined,
    list: url.searchParams.get("list") ?? undefined,
    importId: url.searchParams.get("import") ?? undefined,
    query: url.searchParams.get("q") ?? undefined,
    rsvp: url.searchParams.get("rsvp") ?? undefined,
  });

  return new NextResponse(toRsvpCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

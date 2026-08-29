import type { ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  return <AppShell>{children}</AppShell>;
}

import type { Metadata } from "next";
import type { ReactNode } from "react";
import DashboardShell from "./DashboardShell";

// The dashboard is authenticated app UI, not public content. Its pages were
// being indexed (e.g. /dashboard/practice/<id> in search results), wasting
// crawl budget and showing generic app-shell titles in SERPs. Server layout
// owns metadata; the interactive shell lives in DashboardShell.tsx.
export const metadata: Metadata = {
  title: "ড্যাশবোর্ড",
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}

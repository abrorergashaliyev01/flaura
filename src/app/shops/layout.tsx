import type { ReactNode } from "react";
import { requireSuperadmin } from "@/lib/auth/guards";
import { AdminShell } from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

export default async function ShopsLayout({ children }: { children: ReactNode }) {
  const { session } = await requireSuperadmin();
  return <AdminShell session={session}>{children}</AdminShell>;
}

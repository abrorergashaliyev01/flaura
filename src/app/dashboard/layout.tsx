import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireShopOwner } from "@/lib/auth/guards";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { routes } from "@/lib/routes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  manifest: routes.dashboardManifest,
  appleWebApp: {
    capable: true,
    title: "Do'kon kabineti",
    statusBarStyle: "default",
  },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const access = await requireShopOwner();
  return (
    <DashboardShell session={access.session} shop={access.shop}>
      {children}
    </DashboardShell>
  );
}

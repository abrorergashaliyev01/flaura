import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLocale } from "@/i18n/server";
import { platformUrl } from "@/lib/config";

const appName = process.env.APP_NAME?.trim() || "Flaura";

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(platformUrl()),
    title: {
      default: appName,
      template: `%s · ${appName}`,
    },
    applicationName: appName,
    description: "Gullar do'konlari uchun yagona platforma.",
    formatDetection: { telephone: false, email: false, address: false },
    icons: {
      icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    openGraph: {
      images: [{ url: "/og-default.png", width: 1200, height: 630 }],
    },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#5e0a49",
  colorScheme: "light",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir="ltr">
      <body className="shell-bg min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-wine-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-cream-50"
        >
          Asosiy tarkibga o&apos;tish
        </a>
        {children}
      </body>
    </html>
  );
}

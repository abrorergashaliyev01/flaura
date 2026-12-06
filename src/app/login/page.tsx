import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant/context";
import { getTranslation } from "@/i18n/server";
import { safeInternalPath } from "@/lib/routes";
import { redirectIfAuthenticated } from "@/app/login/actions";
import { LoginForm } from "@/components/auth/login-form";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { Icon } from "@/components/ui/icon";
import { FlauraLogo, Wordmark } from "@/components/ui/logo";

const appName = process.env.APP_NAME?.trim() || "Flaura";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  if (tenant.kind === "shop") {
    return { title: tenant.shop.name };
  }
  return { title: "Platforma kirish" };
}

function FlowerOrnament({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 320" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.1" strokeLinecap="round">
        <path d="M160 158C120 120 110 72 132 40c14-20 44-24 60-6 16 18 14 50-6 78" />
        <path d="M160 158c40-38 50-86 28-118-14-20-44-24-60-6-16 18-14 50 6 78" />
        <path d="M160 158c48 8 88 42 92 84 2 28-22 48-48 40-26-8-42-42-44-82" />
        <path d="M160 158c-48 8-88 42-92 84-2 28 22 48 48 40 26-8 42-42 44-82" />
        <circle cx="160" cy="158" r="18" />
        <circle cx="160" cy="158" r="7" />
        <path d="M160 158c-32-32-38-74-18-100 12-16 32-16 44 0 20 26 14 68-18 100Z" />
      </g>
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();

  const params = await searchParams;
  const nextPath = safeInternalPath(
    typeof params.next === "string" ? params.next : undefined,
    "",
  );

  await redirectIfAuthenticated(nextPath || undefined);

  const { locale, t } = await getTranslation();
  const labels = {
    "uz-Latn": t("language.uzLatn"),
    "uz-Cyrl": t("language.uzCyrl"),
  };
  const switcher = (
    <LanguageSwitcher locale={locale} label={t("a11y.language")} labels={labels} />
  );

  if (tenant.kind === "archived") {
    return (
      <main className="grid min-h-dvh place-items-center px-5 py-16">
        <div className="card w-full max-w-md p-8 text-center animate-fade-up">
          <div className="mb-6 flex justify-center">
            <span className="grid size-14 place-items-center rounded-full bg-cream-200 text-ink-500">
              <Icon name="archive" className="size-6" />
            </span>
          </div>
          <h1 className="font-display text-3xl text-ink-900">
            {t("errors.archivedTitle")}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-500">
            {t("errors.archivedText")}
          </p>
          <p className="mt-2 text-sm font-semibold text-ink-700">{tenant.shop.name}</p>
          <div className="mt-7 flex justify-center">{switcher}</div>
        </div>
      </main>
    );
  }

  const isPlatform = tenant.kind === "platform";
  const surface = isPlatform ? "platform" : "shop";
  const shopName = !isPlatform ? tenant.shop.name : undefined;

  return (
    <main id="main" className="min-h-dvh lg:grid lg:grid-cols-[1.08fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[linear-gradient(155deg,#3a072e_0%,#560c45_46%,#7a125e_100%)] text-cream-100 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(210,177,120,0.22),transparent_65%)]" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[34rem] rounded-full bg-[radial-gradient(circle,rgba(240,205,210,0.18),transparent_62%)]" />
        <FlowerOrnament className="pointer-events-none absolute -right-16 bottom-[-6rem] w-[26rem] text-cream-100/[0.13] animate-float" />
        <div className="pointer-events-none absolute inset-0 texture-dots opacity-[0.35] mix-blend-overlay" />

        <div className="relative px-12 pt-12">
          <FlauraLogo tone="light" alt={appName} className="w-[10.75rem]" />
        </div>

        <div className="relative mt-auto px-12 pb-16">
          <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-gold-300">
            <span className="h-px w-8 bg-gold-400/70" />
            {isPlatform ? (shopName ?? t("admin.nav.area")) : shopName}
          </p>
          <h2 className="mt-5 max-w-[22ch] font-display text-[2.9rem] leading-[1.04] text-cream-50">
            {t("auth.asideTitle")}
          </h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream-200/80">
            {t("auth.asideText")}
          </p>

          <ul className="mt-9 space-y-3.5">
            {[
              { icon: "store" as const, text: t("auth.pointShops") },
              { icon: "telegram" as const, text: t("auth.pointTelegram") },
              { icon: "qr" as const, text: t("auth.pointQr") },
            ].map((item) => (
              <li
                key={item.text}
                className="flex items-center gap-3 text-sm text-cream-100/90"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-gold-400/30 bg-white/5 text-gold-300">
                  <Icon name={item.icon} className="size-4" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <section className="relative flex min-h-dvh flex-col px-5 pb-10 pt-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between gap-4 lg:justify-end">
          <span className="lg:hidden">
            <Wordmark
              name={appName}
              subtitle={isPlatform ? t("admin.nav.area") : t("dashboard.title")}
              compact
            />
          </span>
          {switcher}
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[26.5rem] animate-fade-up">
            <div className="mb-7">
              <p className="eyebrow">
                {isPlatform ? t("admin.nav.area") : (shopName ?? t("auth.shopTitle"))}
              </p>
              <h1 className="mt-3 font-display text-[2.4rem] leading-tight text-ink-900">
                {isPlatform ? t("auth.adminTitle") : t("auth.shopTitle")}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-500">
                {isPlatform ? t("auth.adminSubtitle") : t("auth.shopSubtitle")}
              </p>
            </div>

            <div className="card p-6 sm:p-7">
              <LoginForm locale={locale} surface={surface} next={nextPath || undefined} />
            </div>

            {!isPlatform ? (
              <div className="mt-6 flex justify-center">
                <Link href="/" className="btn btn-ghost btn-sm">
                  <Icon name="arrow-left" className="size-4" />
                  {t("auth.backToShop")}
                </Link>
              </div>
            ) : null}
          </div>
        </div>

        <p className="text-center text-[0.68rem] text-ink-400">
          © {new Date().getFullYear()} {appName}
        </p>
      </section>
    </main>
  );
}

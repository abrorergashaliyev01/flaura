import Link from "next/link";
import type { Locale } from "@/i18n/locale";
import type { Translator } from "@/i18n/messages";
import type { SocialLinkDto } from "@/lib/services/social";
import { routes } from "@/lib/routes";
import { formatUzPhone, telHref } from "@/lib/phone";
import { CartBadge } from "@/components/store/cart-badge";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { Icon } from "@/components/ui/icon";

/**
 * Storefront header: shop identity, contact, the social profiles the owner has
 * actually connected, the language switch and (from tablet up) the cart. It is
 * sticky, so it stays visible while the catalogue scrolls. On phones the cart
 * moves to a fixed bar at the bottom of the viewport instead.
 */
export function StoreHeader({
  shop,
  socials,
  locale,
  t,
}: {
  shop: { id: string; name: string; orderPhone: string };
  socials: SocialLinkDto[];
  locale: Locale;
  t: Translator;
}) {
  const phoneLabel = formatUzPhone(shop.orderPhone);
  const instagram = socials.find((link) => link.platform === "INSTAGRAM");
  const telegram = socials.find((link) => link.platform === "TELEGRAM");
  const labels = {
    "uz-Latn": t("language.uzLatn"),
    "uz-Cyrl": t("language.uzCyrl"),
  };
  const socialClass =
    "grid size-8 place-items-center rounded-full text-ink-500 transition hover:bg-wine-50 hover:text-wine-700 sm:size-9";

  return (
    <header className="glass-bar sticky top-0 z-40">
      <div className="container-page flex h-16 items-center justify-between gap-2 sm:h-[4.5rem] sm:gap-4">
        <Link
          href={routes.storefront}
          className="flex min-w-0 items-center gap-2.5"
          aria-label={shop.name}
        >
          <span className="hidden size-10 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(150deg,#8d2542,#5b152a)] text-cream-50 shadow-[0_10px_22px_-14px_rgba(91,21,42,0.9)] sm:grid">
            <Icon name="flower" className="size-5" />
          </span>
          <span className="truncate font-display text-lg leading-tight text-ink-900 sm:text-xl">
            {shop.name}
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          <a
            href={telHref(shop.orderPhone)}
            className="hidden h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-600 transition hover:bg-wine-50 hover:text-wine-700 md:inline-flex"
            dir="ltr"
          >
            <Icon name="phone" className="size-4" />
            {phoneLabel}
          </a>
          <a
            href={telHref(shop.orderPhone)}
            aria-label={phoneLabel}
            className="grid size-8 place-items-center rounded-full text-ink-600 transition hover:bg-wine-50 hover:text-wine-700 md:hidden sm:size-9"
          >
            <Icon name="phone" className="size-[1.05rem]" />
          </a>

          {instagram ? (
            <a
              href={instagram.url}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("a11y.instagramIcon")}
              className={socialClass}
            >
              <Icon name="instagram" className="size-[1.05rem]" />
            </a>
          ) : null}
          {telegram ? (
            <a
              href={telegram.url}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t("a11y.telegramIcon")}
              className={socialClass}
            >
              <Icon name="telegram" className="size-[1.05rem]" />
            </a>
          ) : null}

          <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" />
          <LanguageSwitcher
            locale={locale}
            label={t("a11y.language")}
            labels={labels}
            compact
            dense
            className="ml-0.5 bg-surface/70 sm:ml-0"
          />
          <CartBadge
            shopId={shop.id}
            label={t("store.viewCart")}
            className="hidden size-10 place-items-center rounded-full border border-line bg-surface text-wine-700 transition hover:border-wine-200 hover:bg-wine-50 sm:grid"
          />
        </div>
      </div>
    </header>
  );
}

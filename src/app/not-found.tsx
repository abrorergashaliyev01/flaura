import Link from "next/link";
import { getTranslation } from "@/i18n/server";
import { buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FlauraLogo } from "@/components/ui/logo";

export default async function NotFound() {
  const { t } = await getTranslation();
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-md text-center animate-fade-up">
        <div className="mx-auto mb-7 flex justify-center">
          <FlauraLogo className="w-40" />
        </div>
        <p className="eyebrow justify-center">404</p>
        <h1 className="mt-3 font-display text-4xl text-ink-900">
          {t("errors.notFoundTitle")}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-500">
          {t("errors.notFoundText")}
        </p>
        <div className="mt-8 flex justify-center">
          <Link href="/" className={buttonClass("secondary")}>
            <Icon name="arrow-left" className="size-4" />
            {t("common.backHome")}
          </Link>
        </div>
      </div>
    </main>
  );
}

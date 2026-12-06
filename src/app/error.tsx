"use client";

import { useState } from "react";
import { translatorFor } from "@/i18n";
import { toLocale, LOCALE_COOKIE, DEFAULT_LOCALE } from "@/i18n/locale";
import { buttonClass } from "@/components/ui/button";
import { FlauraLogo } from "@/components/ui/logo";
import { Icon } from "@/components/ui/icon";

function readLocale() {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LOCALE_COOKIE}=`));
  return toLocale(match?.split("=")[1]);
}

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const [locale] = useState(readLocale);
  const t = translatorFor(locale);

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-7 flex justify-center">
          <FlauraLogo className="w-40" />
        </div>
        <h1 className="font-display text-3xl text-ink-900">
          {t("common.somethingWrong")}
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-500">
          {t("errors.generic")}
        </p>
        <button
          type="button"
          onClick={reset}
          className={`${buttonClass("primary")} mt-8`}
        >
          <Icon name="refresh" className="size-4" />
          {t("common.retry")}
        </button>
      </div>
    </main>
  );
}

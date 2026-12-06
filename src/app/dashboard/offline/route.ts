import { getTranslation } from "@/i18n/server";

export const dynamic = "force-dynamic";

/**
 * Offline shell for the installed dashboard PWA. This route handler bypasses the
 * authenticated dashboard layout so the service worker can always cache it.
 */
export async function GET() {
  const { t } = await getTranslation();

  const html = `<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#731b34">
<title>${t("pwa.offlineTitle")}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem;
    background-color: #faf4ec;
    background-image:
      radial-gradient(40rem 26rem at 10% -10%, rgba(240,205,210,.6), transparent 62%),
      radial-gradient(36rem 24rem at 100% 0%, rgba(242,228,201,.65), transparent 58%);
    color: #291c21;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  .card {
    width: 100%; max-width: 26rem; text-align: center; background: #fffdfa;
    border: 1px solid #e9ded3; border-radius: 1.5rem; padding: 2.25rem 1.75rem;
    box-shadow: 0 2px 4px rgba(67,16,31,.05), 0 24px 48px -24px rgba(67,16,31,.25);
  }
  .mark {
    width: 4.25rem; height: 4.25rem; margin: 0 auto 1.25rem; border-radius: 1.35rem;
    display: grid; place-items: center;
    background: linear-gradient(160deg, #8d2542, #5b152a);
    box-shadow: 0 16px 30px -18px rgba(91,21,42,.85);
  }
  h1 { font-family: Georgia, "Palatino Linotype", serif; font-size: 1.6rem; letter-spacing: -.02em; margin: 0 0 .5rem; }
  p { margin: 0; font-size: .9rem; line-height: 1.6; color: #705a63; }
  button {
    margin-top: 1.5rem; height: 2.6rem; padding: 0 1.3rem; border: 0; border-radius: 999px;
    background: linear-gradient(180deg, #8d2542, #731b34); color: #fff7f3;
    font: inherit; font-size: .875rem; font-weight: 600; cursor: pointer;
  }
</style>
</head>
<body>
  <main class="card">
    <div class="mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#f6e1e6" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 12c-1.7-1.5-2.4-3.4-1.9-5.1.4-1.4 1.7-2.4 3.1-2.4 1.4 0 2.7 1 3.1 2.4.5 1.7-.2 3.6-1.9 5.1"/>
        <path d="M12 12c2.2-.4 4.1.3 5 1.8.7 1.3.4 2.9-.7 3.8-1.3 1.1-3.2 1-4.8-.2"/>
        <path d="M12 12c.4 2.2-.3 4.1-1.8 5-1.3.7-2.9.4-3.8-.7-1.1-1.3-1-3.2.2-4.8"/>
        <path d="M12 12c-1.5 1.7-3.4 2.4-5.1 1.9-1.4-.4-2.4-1.7-2.4-3.1 0-1.4 1-2.7 2.4-3.1C8.6 7.2 10.5 7.9 12 9.6"/>
        <circle cx="12" cy="12" r="1.1" fill="#f6e1e6" stroke="none"/>
      </svg>
    </div>
    <h1>${t("pwa.offlineTitle")}</h1>
    <p>${t("pwa.offlineText")}</p>
    <button type="button" onclick="location.reload()">${t("common.retry")}</button>
  </main>
  <script>
    addEventListener("online", function () { location.reload(); });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}

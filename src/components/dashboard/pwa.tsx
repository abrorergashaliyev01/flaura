"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";

/** Registers the dashboard-only service worker (never the storefront). */
export function PwaRegister({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register("/dashboard/sw.js", { scope: "/dashboard/" })
        .catch(() => {
          // PWA support is progressive; ignore registration failures.
        });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, [enabled]);
  return null;
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallAppButton({ label }: { label: string }) {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  return (
    <button
      type="button"
      className="btn btn-secondary btn-sm"
      disabled={!promptEvent}
      onClick={async () => {
        if (!promptEvent) return;
        await promptEvent.prompt();
        setPromptEvent(null);
      }}
    >
      <Icon name="download" className="size-4" />
      {label}
    </button>
  );
}

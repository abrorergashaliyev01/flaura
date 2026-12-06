"use client";

import { useEffect } from "react";
import type { ActionState } from "@/lib/action-types";

/**
 * Performs a full-document navigation when a server action returns a trusted
 * `redirectTo`. A hard navigation is used instead of a client-side route change
 * because the destination layout must be rendered on a fresh document request
 * (server actions that call `redirect()` can resolve against a stale router
 * tree, which renders the not-found page).
 */
export function useActionRedirect(state: ActionState): void {
  useEffect(() => {
    if (state.status === "success" && state.redirectTo) {
      window.location.assign(state.redirectTo);
    }
  }, [state]);
}

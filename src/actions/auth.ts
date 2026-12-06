"use server";

import { redirect } from "next/navigation";
import { destroySession, getSession, csrfMatches } from "@/lib/auth/session";
import { getTenant } from "@/lib/tenant/context";
import { routes } from "@/lib/routes";

/** Server-side session revocation. Invalid CSRF tokens do not revoke anything. */
export async function logoutAction(formData: FormData): Promise<void> {
  const tenant = await getTenant();
  const target = tenant.kind === "platform" ? routes.adminLogin : routes.shopLogin;

  const session = await getSession();
  if (!session) redirect(target);

  if (!csrfMatches(session, formData.get("csrf"))) redirect(target);

  await destroySession();
  redirect(target);
}

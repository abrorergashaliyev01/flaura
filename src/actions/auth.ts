"use server";

import { redirect } from "next/navigation";
import { destroySession, getSession, csrfMatches } from "@/lib/auth/session";
import { getTenant } from "@/lib/tenant/context";
import { platformUrl, shopUrl } from "@/lib/config";
import { routes } from "@/lib/routes";

/** Server-side session revocation. Invalid CSRF tokens do not revoke anything. */
export async function logoutAction(formData: FormData): Promise<void> {
  const tenant = await getTenant();
  // Use absolute, canonical origins. A relative "/login" can resolve on an
  // alias or otherwise unrecognized host, where the login page fails closed
  // with notFound(). Sending the browser to the canonical host always lands on
  // a real login page with the correct tenant.
  const target =
    tenant.kind === "shop"
      ? shopUrl(tenant.shop.slug, routes.shopLogin)
      : platformUrl(routes.adminLogin);

  const session = await getSession();
  if (!session) redirect(target);

  if (!csrfMatches(session, formData.get("csrf"))) redirect(target);

  await destroySession();
  redirect(target);
}

"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { headers } from "next/headers";
import { getTenant } from "@/lib/tenant/context";
import { getSession, createSession } from "@/lib/auth/session";
import { verifyPassword, burnPasswordTime } from "@/lib/auth/password";
import {
  clearLoginLock,
  loginLockState,
  normalizeExpiredLoginLock,
  registerFailedLogin,
} from "@/lib/auth/login-lock";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validation";
import { limiters } from "@/lib/rate-limit";
import { clientIpFromHeaders } from "@/lib/tenant/host";
import { assertSameOrigin } from "@/lib/origin";
import { AUDIT, audit } from "@/lib/audit";
import { routes, safeInternalPath } from "@/lib/routes";
import { maskPhone } from "@/lib/phone";
import { toErrorState, type ActionState } from "@/lib/action";
import { logger, errorSummary } from "@/lib/logger";

function redirectTarget(tenantKind: "platform" | "shop", requested?: string): string {
  const fallback = tenantKind === "platform" ? routes.shops : routes.dashboardProducts;
  // Only same-origin paths inside the user's own area are honoured (for example
  // a read-only order-item link opened from a Telegram message).
  const next = safeInternalPath(requested, "");
  const prefix = tenantKind === "platform" ? routes.shops : routes.dashboard;
  if (next === prefix || next.startsWith(`${prefix}/`)) return next;
  return fallback;
}

/**
 * Single login endpoint for both platform administrators and shop owners.
 * The account type is checked against the host: a superadmin cannot sign in on
 * a shop subdomain and an owner cannot sign in on the platform domain.
 */
export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    await assertSameOrigin();

    const tenant = await getTenant();
    if (tenant.kind !== "platform" && tenant.kind !== "shop") {
      return { status: "error", error: "auth.invalidCredentials" };
    }

    const headerStore = await headers();
    const ip = clientIpFromHeaders(headerStore);
    const ipKey = `login:ip:${ip}`;
    if (!limiters.loginByIp.check(ipKey).allowed) {
      return { status: "error", error: "auth.tooManyAttempts" };
    }

    const parsed = loginSchema.safeParse({
      phone: formData.get("phone"),
      password: formData.get("password"),
    });
    if (!parsed.success) return { status: "error", error: "auth.invalidCredentials" };

    const { phone, password } = parsed.data;
    const phoneKey = `login:phone:${phone}`;
    if (!limiters.loginByPhone.check(phoneKey).allowed) {
      return { status: "error", error: "auth.tooManyAttempts" };
    }

    const shopId = tenant.kind === "shop" ? tenant.shop.id : null;

    const auditFailure = async (reason: string) => {
      await prisma
        .$transaction((tx) =>
          audit(tx, {
            action: AUDIT.LOGIN_FAILURE,
            entityType: "user",
            entityId: phone,
            shopId,
            metadata: { reason, phone: maskPhone(phone), surface: tenant.kind },
          }),
        )
        .catch(() => undefined);
    };

    /**
     * Counts one wrong credential. The third consecutive failure locks both the
     * in-memory bucket and, when the account exists, the shared account lock.
     */
    const fail = async (reason: string, userId?: string): Promise<ActionState> => {
      const phoneState = limiters.loginByPhone.hit(phoneKey);
      if (phoneState.remaining === 0) limiters.loginByPhone.block(phoneKey);

      const ipState = limiters.loginByIp.hit(ipKey);
      if (ipState.remaining === 0) limiters.loginByIp.block(ipKey);

      const lock = userId ? await registerFailedLogin(userId) : null;
      await auditFailure(reason);

      if (lock?.locked || phoneState.remaining === 0) {
        return { status: "error", error: "auth.tooManyAttempts" };
      }
      return { status: "error", error: "auth.invalidCredentials" };
    };

    /** Credentials were valid but this account may not use this surface. */
    const reject = async (reason: string): Promise<ActionState> => {
      await auditFailure(reason);
      return { status: "error", error: "auth.invalidCredentials" };
    };

    const user = await prisma.user.findUnique({
      where: { phoneE164: phone },
      select: {
        id: true,
        passwordHash: true,
        isActive: true,
        systemRole: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user) {
      await burnPasswordTime(password);
      return fail("unknown_user");
    }

    const normalized = await normalizeExpiredLoginLock(user.id, user);
    if (loginLockState(normalized).locked) {
      await auditFailure("account_locked");
      return { status: "error", error: "auth.tooManyAttempts" };
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) return fail("bad_password", user.id);
    if (!user.isActive) return reject("inactive_user");

    if (tenant.kind === "platform") {
      if (user.systemRole !== "SUPERADMIN") return reject("not_superadmin");
    } else {
      if (user.systemRole === "SUPERADMIN") return reject("superadmin_on_shop");
      if (tenant.shop.status !== "ACTIVE") return reject("shop_archived");
      const membership = await prisma.shopMember.findFirst({
        where: {
          shopId: tenant.shop.id,
          userId: user.id,
          role: "SHOP_OWNER",
          isActive: true,
        },
        select: { id: true },
      });
      if (!membership) return reject("no_membership");
    }

    await createSession(user.id);
    await clearLoginLock(user.id);
    limiters.loginByPhone.reset(phoneKey);
    limiters.loginByIp.reset(ipKey);

    await prisma
      .$transaction((tx) =>
        audit(tx, {
          action: AUDIT.LOGIN_SUCCESS,
          entityType: "user",
          entityId: user.id,
          actorUserId: user.id,
          shopId,
          metadata: { surface: tenant.kind },
        }),
      )
      .catch(() => undefined);

    // Return the destination and let the client perform a full navigation.
    // A document load is the most reliable way to pick up the fresh session
    // cookie on the destination layout.
    const nextValue = formData.get("next");
    return {
      status: "success",
      redirectTo: redirectTarget(
        tenant.kind,
        typeof nextValue === "string" ? nextValue : undefined,
      ),
    };
  } catch (error) {
    // `redirect()` throws a control-flow error that must not be swallowed.
    unstable_rethrow(error);
    logger.error("auth.login_failed", errorSummary(error));
    return toErrorState(error);
  }
}

/** Login page redirect for users that already hold a valid session. */
export async function redirectIfAuthenticated(next?: string): Promise<void> {
  const tenant = await getTenant();
  const session = await getSession();
  if (!session) return;

  if (tenant.kind === "platform" && session.user.systemRole === "SUPERADMIN") {
    redirect(redirectTarget("platform", next));
  }

  if (tenant.kind === "shop") {
    const membership = await prisma.shopMember.findFirst({
      where: {
        shopId: tenant.shop.id,
        userId: session.userId,
        role: "SHOP_OWNER",
        isActive: true,
      },
      select: { id: true },
    });
    if (membership) redirect(redirectTarget("shop", next));
  }
}

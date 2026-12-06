import { cookies } from "next/headers";
import { cache } from "react";
import { getConfig, secureCookies } from "@/lib/config";
import { prisma } from "@/lib/db";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { safeEqual } from "@/lib/security";
import type { User } from "@/generated/prisma/client";

export type SessionRecord = {
  id: string;
  userId: string;
  csrfToken: string;
  expiresAt: Date;
  lastSeenAt: Date;
  user: User;
};

function cookieOptions(expiresAt?: Date) {
  const config = getConfig();
  return {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax" as const,
    path: "/",
    ...(config.SESSION_COOKIE_DOMAIN ? { domain: config.SESSION_COOKIE_DOMAIN } : {}),
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

/** Creates a new server-side session and sets an HttpOnly cookie. */
export async function createSession(userId: string): Promise<{ csrfToken: string }> {
  const config = getConfig();
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const expiresAt = new Date(Date.now() + config.SESSION_TTL_HOURS * 3_600_000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256Hex(token),
      csrfToken,
      expiresAt,
    },
  });

  const jar = await cookies();
  jar.set(config.SESSION_COOKIE_NAME, token, cookieOptions(expiresAt));
  return { csrfToken };
}

/**
 * Resolve the current session. Enforces absolute and idle expiry, revokes
 * sessions of deactivated users, and refreshes last-seen at most every 5 min.
 */
export const getSession = cache(async (): Promise<SessionRecord | null> => {
  const config = getConfig();
  const jar = await cookies();
  const raw = jar.get(config.SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const tokenHash = sha256Hex(raw);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) return null;

  const now = Date.now();
  const idleMs = config.SESSION_IDLE_MINUTES * 60_000;
  const expired =
    session.expiresAt.getTime() <= now || session.lastSeenAt.getTime() + idleMs <= now;

  if (expired || !session.user.isActive) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  if (now - session.lastSeenAt.getTime() > 5 * 60_000) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  return {
    id: session.id,
    userId: session.userId,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    lastSeenAt: session.lastSeenAt,
    user: session.user,
  };
});

/** Deletes the current session row (server-side revocation) and cookie. */
export async function destroySession(): Promise<void> {
  const config = getConfig();
  const jar = await cookies();
  const raw = jar.get(config.SESSION_COOKIE_NAME)?.value;
  if (raw) {
    await prisma.session.deleteMany({ where: { tokenHash: sha256Hex(raw) } });
  }
  jar.set(config.SESSION_COOKIE_NAME, "", { ...cookieOptions(), maxAge: 0 });
}

export async function revokeUserSessions(userId: string): Promise<number> {
  const result = await prisma.session.deleteMany({ where: { userId } });
  return result.count;
}

export function csrfMatches(
  session: Pick<SessionRecord, "csrfToken">,
  submitted: unknown,
): boolean {
  if (typeof submitted !== "string" || submitted.length < 16) return false;
  return safeEqual(session.csrfToken, submitted);
}

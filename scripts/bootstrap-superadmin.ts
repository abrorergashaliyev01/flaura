import "./env-bootstrap";

import { normalizeUzPhone } from "@/lib/phone";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";

/**
 * Creates or promotes the platform superadmin.
 *
 * Usage:
 *   SUPERADMIN_BOOTSTRAP_PHONE=+998901234567 \
 *   SUPERADMIN_BOOTSTRAP_PASSWORD='strong-password' npm run bootstrap
 *
 * The script is idempotent: running it again updates the password and keeps
 * the account active. Clear the bootstrap variables after the first run.
 * A superadmin is never attached to a shop; shop access is membership-based.
 */
async function main() {
  const rawPhone = process.env.SUPERADMIN_BOOTSTRAP_PHONE?.trim() ?? "";
  const password = process.env.SUPERADMIN_BOOTSTRAP_PASSWORD ?? "";

  if (!rawPhone || !password) {
    console.error(
      "Missing SUPERADMIN_BOOTSTRAP_PHONE or SUPERADMIN_BOOTSTRAP_PASSWORD. " +
        "Set both environment variables and rerun.",
    );
    process.exitCode = 1;
    return;
  }

  const phone = normalizeUzPhone(rawPhone);
  if (!phone) {
    console.error("SUPERADMIN_BOOTSTRAP_PHONE is not a valid Uzbekistan phone number.");
    process.exitCode = 1;
    return;
  }
  if (!validatePasswordStrength(password)) {
    console.error("SUPERADMIN_BOOTSTRAP_PASSWORD must be between 10 and 128 characters.");
    process.exitCode = 1;
    return;
  }

  const { prisma } = await import("@/lib/db");
  const passwordHash = await hashPassword(password);

  try {
    const user = await prisma.user.upsert({
      where: { phoneE164: phone },
      update: {
        passwordHash,
        systemRole: "SUPERADMIN",
        isActive: true,
      },
      create: {
        fullName: "Platform administrator",
        phoneE164: phone,
        passwordHash,
        systemRole: "SUPERADMIN",
        isActive: true,
      },
      select: { id: true, phoneE164: true },
    });

    // Revoke existing sessions so a password rotation takes effect immediately.
    await prisma.session.deleteMany({ where: { userId: user.id } });

    console.log(`Superadmin ready: ${user.phoneE164}`);
    console.log("Remove SUPERADMIN_BOOTSTRAP_PHONE/PASSWORD from the environment now.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Bootstrap failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

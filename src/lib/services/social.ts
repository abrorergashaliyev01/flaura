import type { SocialPlatform } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { AUDIT, audit } from "@/lib/audit";
import { normalizeSocialUrl, type SocialPlatform as Platform } from "@/lib/social";

export type SocialLinkDto = {
  id: string;
  platform: SocialPlatform;
  url: string;
  updatedAt: Date;
};

export async function listSocialLinks(shopId: string): Promise<SocialLinkDto[]> {
  return prisma.socialLink.findMany({
    where: { shopId },
    orderBy: { platform: "asc" },
    select: { id: true, platform: true, url: true, updatedAt: true },
  });
}

export async function getPublicSocialLinks(shopId: string): Promise<SocialLinkDto[]> {
  return listSocialLinks(shopId);
}

export async function saveSocialLink(
  shopId: string,
  platform: Platform,
  rawUrl: string,
  actorUserId: string,
): Promise<string> {
  const url = normalizeSocialUrl(platform, rawUrl);
  if (!url) throw new AppError("validation.socialUrl", "url");

  return prisma.$transaction(async (tx) => {
    const shop = await tx.shop.findUnique({
      where: { id: shopId },
      select: { id: true },
    });
    if (!shop) throw new AppError("errors.notFoundTitle");

    const link = await tx.socialLink.upsert({
      where: { shopId_platform: { shopId, platform } },
      update: { url },
      create: { shopId, platform, url },
      select: { id: true },
    });

    await audit(tx, {
      action: AUDIT.SOCIAL_LINK_UPSERT,
      entityType: "social_link",
      entityId: link.id,
      actorUserId,
      shopId,
      metadata: { platform },
    });
    return link.id;
  });
}

export async function removeSocialLink(
  shopId: string,
  platform: Platform,
  actorUserId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.socialLink.findUnique({
      where: { shopId_platform: { shopId, platform } },
      select: { id: true },
    });
    if (!existing) return;

    await tx.socialLink.delete({ where: { id: existing.id } });
    await audit(tx, {
      action: AUDIT.SOCIAL_LINK_DELETE,
      entityType: "social_link",
      entityId: existing.id,
      actorUserId,
      shopId,
      metadata: { platform },
    });
  });
}

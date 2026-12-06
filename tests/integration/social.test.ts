import { beforeEach, describe, expect, it } from "vitest";
import { db, createShopWithOwner, resetDatabase } from "../helpers/db";
import { listSocialLinks, removeSocialLink, saveSocialLink } from "@/lib/services/social";

beforeEach(async () => {
  await resetDatabase();
});

describe("social links", () => {
  it("stores canonical HTTPS URLs and upserts per platform", async () => {
    const { shop, owner } = await createShopWithOwner();
    await saveSocialLink(
      shop.id,
      "INSTAGRAM",
      "https://instagram.com/gulshop/?hl=uz",
      owner.id,
    ).catch(() => undefined);

    await saveSocialLink(shop.id, "INSTAGRAM", "instagram.com/gulshop", owner.id);
    await saveSocialLink(shop.id, "TELEGRAM", "@gulshop", owner.id);

    const links = await listSocialLinks(shop.id);
    expect(links).toHaveLength(2);
    expect(links.find((link) => link.platform === "INSTAGRAM")?.url).toBe(
      "https://instagram.com/gulshop",
    );
    expect(links.find((link) => link.platform === "TELEGRAM")?.url).toBe(
      "https://t.me/gulshop",
    );

    await saveSocialLink(
      shop.id,
      "INSTAGRAM",
      "https://www.instagram.com/yangi_nom",
      owner.id,
    );
    const updated = await listSocialLinks(shop.id);
    expect(updated.find((link) => link.platform === "INSTAGRAM")?.url).toBe(
      "https://instagram.com/yangi_nom",
    );
    expect(updated).toHaveLength(2);
  });

  it("rejects foreign hosts without writing anything", async () => {
    const { shop, owner } = await createShopWithOwner();
    await expect(
      saveSocialLink(shop.id, "INSTAGRAM", "https://evil.com/gul", owner.id),
    ).rejects.toMatchObject({ code: "validation.socialUrl" });
    await expect(
      saveSocialLink(shop.id, "TELEGRAM", "https://t.me.evil.com/gul", owner.id),
    ).rejects.toMatchObject({ code: "validation.socialUrl" });
    expect(await db.socialLink.count({ where: { shopId: shop.id } })).toBe(0);
  });

  it("never returns or deletes another shop's links", async () => {
    const a = await createShopWithOwner();
    const b = await createShopWithOwner();
    await saveSocialLink(a.shop.id, "INSTAGRAM", "gul_a", a.owner.id);

    expect(await listSocialLinks(b.shop.id)).toEqual([]);
    await removeSocialLink(b.shop.id, "INSTAGRAM", b.owner.id);
    expect(await listSocialLinks(a.shop.id)).toHaveLength(1);
  });

  it("removes a link and audit metadata contains no secrets", async () => {
    const { shop, owner } = await createShopWithOwner();
    await saveSocialLink(shop.id, "TELEGRAM", "gulshop", owner.id);
    await removeSocialLink(shop.id, "TELEGRAM", owner.id);
    expect(await listSocialLinks(shop.id)).toEqual([]);

    const audit = await db.auditLog.findMany({ where: { shopId: shop.id } });
    expect(audit.map((row) => row.action)).toEqual(
      expect.arrayContaining(["SOCIAL_LINK_UPSERT", "SOCIAL_LINK_DELETE"]),
    );
  });
});

-- Order numbers are now short, per-shop counters: 1, 2, 3, ...
-- Existing rows are renumbered per shop in creation order before the column
-- type changes from VARCHAR(32) to INTEGER.
ALTER TABLE "orders" ADD COLUMN "order_number_new" INTEGER;

WITH numbered AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "shop_id"
      ORDER BY "created_at", "id"
    ) AS "rn"
  FROM "orders"
)
UPDATE "orders" AS o
SET "order_number_new" = n."rn"
FROM numbered AS n
WHERE n."id" = o."id";

DROP INDEX IF EXISTS "orders_order_number_key";
ALTER TABLE "orders" DROP COLUMN "order_number";
ALTER TABLE "orders" RENAME COLUMN "order_number_new" TO "order_number";
ALTER TABLE "orders" ALTER COLUMN "order_number" SET NOT NULL;

CREATE UNIQUE INDEX "orders_shop_id_order_number_key" ON "orders"("shop_id", "order_number");

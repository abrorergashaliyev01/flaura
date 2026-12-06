-- Integrity constraints that Prisma's schema language cannot express.

-- Money and quantities are always positive integers.
ALTER TABLE products
  ADD CONSTRAINT products_price_positive CHECK (price_uzs > 0),
  ADD CONSTRAINT products_flower_count_positive CHECK (flower_count > 0),
  ADD CONSTRAINT products_dona_single_stem CHECK (sell_unit <> 'DONA' OR flower_count = 1),
  ADD CONSTRAINT products_slug_safe_name CHECK (length(trim(name)) > 0);

ALTER TABLE order_items
  ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0),
  ADD CONSTRAINT order_items_unit_price_positive CHECK (unit_price_uzs > 0),
  ADD CONSTRAINT order_items_line_total_valid CHECK (line_total_uzs = unit_price_uzs * quantity),
  ADD CONSTRAINT order_items_flower_count_positive CHECK (flower_count_snapshot > 0),
  ADD CONSTRAINT order_items_dona_single_stem CHECK (sell_unit_snapshot <> 'DONA' OR flower_count_snapshot = 1);

ALTER TABLE orders
  ADD CONSTRAINT orders_total_non_negative CHECK (total_uzs >= 0),
  ADD CONSTRAINT orders_customer_phone_e164 CHECK (customer_phone ~ '^\+[1-9][0-9]{7,14}$'),
  ADD CONSTRAINT orders_idempotency_key_length CHECK (length(idempotency_key) BETWEEN 8 AND 64);

ALTER TABLE users
  ADD CONSTRAINT users_phone_e164 CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  ADD CONSTRAINT users_full_name_not_blank CHECK (length(trim(full_name)) > 0);

ALTER TABLE shops
  ADD CONSTRAINT shops_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) BETWEEN 2 AND 63),
  ADD CONSTRAINT shops_order_phone_e164 CHECK (order_phone ~ '^\+[1-9][0-9]{7,14}$'),
  ADD CONSTRAINT shops_archived_at_consistent CHECK (
    (status = 'ARCHIVED' AND archived_at IS NOT NULL) OR (status = 'ACTIVE' AND archived_at IS NULL)
  );

ALTER TABLE shop_slug_aliases
  ADD CONSTRAINT shop_slug_aliases_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) BETWEEN 2 AND 63);

ALTER TABLE social_links
  ADD CONSTRAINT social_links_https CHECK (url LIKE 'https://%');

ALTER TABLE product_images
  ADD CONSTRAINT product_images_sort_order_valid CHECK (sort_order BETWEEN 0 AND 2),
  ADD CONSTRAINT product_images_size_positive CHECK (file_size_bytes > 0);

ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_attempts_non_negative CHECK (attempt_count >= 0);

-- Audit logs are append-only. Even an accidental SQL client cannot rewrite history.
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();

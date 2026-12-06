"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { translatorFor, hasMessage } from "@/i18n";
import type { Locale } from "@/i18n/locale";
import type { MessageKey } from "@/i18n/messages/uz-Latn";
import {
  clearCart,
  getIdempotencyKey,
  readCart,
  removeLine,
  resetIdempotencyKey,
  setLineQuantity,
  writeCart,
  type CartLine,
} from "@/lib/cart";
import { formatUzs } from "@/lib/money";
import { routes } from "@/lib/routes";
import { normalizeUzPhone } from "@/lib/phone";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/button";
import { Spinner } from "@/components/ui/submit-button";
import { Icon } from "@/components/ui/icon";

type ApiItem = {
  id: string;
  name: string;
  sellUnit: "BUKET" | "DONA";
  flowerCount: number;
  priceUzs: string;
  imageUrl: string | null;
};

type OrderSuccess = { orderNumber: number; totalUzs: string };

export function CartView({
  shopId,
  locale,
  phonePlaceholder,
}: {
  shopId: string;
  locale: Locale;
  phonePlaceholder: string;
}) {
  const t = translatorFor(locale);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [items, setItems] = useState<ApiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [success, setSuccess] = useState<OrderSuccess | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const initial = readCart(shopId);
    // localStorage is an external store; this is the one-time mount read for
    // the active shop. There is no render-time API for its initial value.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines(initial);
    if (initial.length === 0) {
      setLoading(false);
      return () => controller.abort();
    }

    fetch(routes.apiPublicCart, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: initial.map((line) => line.productId) }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("cart_lookup_failed");
        return (await response.json()) as { items: ApiItem[] };
      })
      .then((data) => {
        const valid = new Set(data.items.map((item) => item.id));
        const next = initial.filter((line) => valid.has(line.productId));
        if (next.length !== initial.length) {
          // Deleted/foreign products silently disappear from the cart.
          writeCart(shopId, next);
        }
        setItems(data.items);
        setLines(next);
      })
      .catch((error) => {
        if ((error as Error).name !== "AbortError") setErrorKey("errors.loadFailed");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [shopId]);

  const rows = useMemo(
    () =>
      lines
        .map((line) => {
          const item = items.find((entry) => entry.id === line.productId);
          return item ? { ...line, item } : null;
        })
        .filter((row): row is CartLine & { item: ApiItem } => Boolean(row)),
    [items, lines],
  );

  const total = useMemo(
    () =>
      rows.reduce(
        (sum, row) => sum + BigInt(row.item.priceUzs) * BigInt(row.quantity),
        0n,
      ),
    [rows],
  );
  const count = rows.reduce((sum, row) => sum + row.quantity, 0);

  const changeQuantity = (productId: string, quantity: number) => {
    setLineQuantity(shopId, productId, quantity);
    setLines(readCart(shopId));
  };

  const remove = (productId: string) => {
    removeLine(shopId, productId);
    setLines(readCart(shopId));
  };

  const clear = () => {
    clearCart(shopId);
    setLines([]);
    setItems([]);
    setErrorKey(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorKey(null);

    if (name.trim().length < 2) {
      setErrorKey("validation.nameLength");
      return;
    }
    if (!normalizeUzPhone(phone)) {
      setErrorKey("validation.invalidPhone");
      return;
    }
    if (lines.length === 0) {
      setErrorKey("store.checkoutEmpty");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(routes.apiPublicOrders, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customerName: name.trim(),
          customerPhone: phone.trim(),
          items: lines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
          })),
          idempotencyKey: getIdempotencyKey(shopId),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        orderNumber?: number;
        totalUzs?: string;
        error?: string;
      };

      if (!response.ok) {
        setErrorKey(hasMessage(data.error) ? data.error : "store.orderError");
        return;
      }
      if (!data.orderNumber || !data.totalUzs) {
        setErrorKey("store.orderError");
        return;
      }

      resetIdempotencyKey(shopId);
      clearCart(shopId);
      setLines([]);
      setItems([]);
      setSuccess({ orderNumber: data.orderNumber, totalUzs: data.totalUzs });
    } catch {
      setErrorKey("errors.network");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center sm:p-10">
        <span className="mx-auto grid size-16 place-items-center rounded-full border border-sage-200 bg-sage-100 text-sage-700">
          <Icon name="check-circle" className="size-8" />
        </span>
        <h1 className="mt-5 font-display text-2xl text-ink-900 sm:text-3xl">
          {t("store.orderSuccess")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          {t("store.orderPhoneNote")}
        </p>
        <div className="mx-auto mt-6 max-w-xs rounded-xl border border-line bg-cream-50 px-4 py-3 text-left">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-ink-400">{t("orders.number")}</span>
            <span className="font-mono font-semibold text-ink-900">
              #{success.orderNumber}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs">
            <span className="text-ink-400">{t("store.totalPrice")}</span>
            <span className="price font-display text-base font-semibold text-wine-800">
              {formatUzs(BigInt(success.totalUzs), locale)}
            </span>
          </div>
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
          <Link href={routes.storefront} className="btn btn-primary btn-sm">
            <Icon name="flower" className="size-4" />
            {t("store.continueShopping")}
          </Link>
          <Link href={routes.cart} className="btn btn-secondary btn-sm">
            {t("store.cartTitle")}
          </Link>
        </div>
      </div>
    );
  }

  if (!loading && rows.length === 0) {
    return (
      <div className="card mx-auto max-w-xl">
        <EmptyState
          icon="bag"
          title={t("store.cartEmpty")}
          description={t("store.cartEmptyHint")}
          action={
            <Link href={routes.storefront} className="btn btn-primary btn-sm">
              <Icon name="flower" className="size-4" />
              {t("store.continueShopping")}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-3">
        {loading
          ? [0, 1, 2].map((index) => (
              <div key={index} className="card flex animate-pulse gap-4 p-4">
                <div className="size-20 rounded-xl bg-cream-200" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-2/3 rounded bg-cream-200" />
                  <div className="h-3 w-1/3 rounded bg-cream-100" />
                  <div className="h-4 w-1/4 rounded bg-cream-200" />
                </div>
              </div>
            ))
          : rows.map((row) => {
              const item = row.item;
              const lineTotal = BigInt(item.priceUzs) * BigInt(row.quantity);
              return (
                <article
                  key={row.productId}
                  className="card flex gap-3.5 p-3.5 sm:gap-4 sm:p-4"
                >
                  <Link
                    href={routes.product(item.id)}
                    className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-cream-200 sm:size-24"
                  >
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={t("a11y.productImage", { name: item.name })}
                        fill
                        unoptimized
                        sizes="96px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center text-ink-300">
                        <Icon name="image" className="size-6" />
                      </span>
                    )}
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={routes.product(item.id)}
                          className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900 hover:text-wine-700"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-1 flex items-center gap-1.5 text-[0.66rem] text-ink-400">
                          <Icon name="flower" className="size-3.5 text-wine-400" />
                          {item.sellUnit === "BUKET"
                            ? t("store.flowersInBouquet", { count: item.flowerCount })
                            : t("products.unitDona")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(item.id)}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-ink-300 transition hover:bg-[#fff0ed] hover:text-[#9b2c22]"
                        aria-label={t("store.remove")}
                        title={t("store.remove")}
                      >
                        <Icon name="trash" className="size-4" />
                      </button>
                    </div>

                    <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
                      <div className="inline-flex items-center rounded-full border border-line bg-surface p-0.5">
                        <button
                          type="button"
                          className="grid size-7 place-items-center rounded-full text-ink-500 transition hover:bg-wine-50 hover:text-wine-700 disabled:opacity-40"
                          onClick={() => changeQuantity(item.id, row.quantity - 1)}
                          disabled={row.quantity <= 1}
                          aria-label={`${t("store.quantity")} −`}
                        >
                          <span aria-hidden="true" className="text-base leading-none">
                            −
                          </span>
                        </button>
                        <span className="w-7 text-center text-xs font-semibold text-ink-900">
                          {row.quantity}
                        </span>
                        <button
                          type="button"
                          className="grid size-7 place-items-center rounded-full text-ink-500 transition hover:bg-wine-50 hover:text-wine-700 disabled:opacity-40"
                          onClick={() => changeQuantity(item.id, row.quantity + 1)}
                          disabled={row.quantity >= 999}
                          aria-label={`${t("store.quantity")} +`}
                        >
                          <Icon name="plus" className="size-3.5" />
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="price text-sm font-semibold text-wine-800">
                          {formatUzs(lineTotal, locale)}
                        </p>
                        <p className="price text-[0.62rem] text-ink-400">
                          {formatUzs(BigInt(item.priceUzs), locale)} × {row.quantity}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}

        {!loading ? (
          <div className="flex items-center justify-between gap-3">
            <Link href={routes.storefront} className="btn btn-ghost btn-sm">
              <Icon name="arrow-left" className="size-4" />
              {t("store.continueShopping")}
            </Link>
            <button
              type="button"
              onClick={clear}
              className="btn btn-ghost btn-sm text-[#9b2c22]"
            >
              <Icon name="trash" className="size-4" />
              {t("store.clearCart")}
            </button>
          </div>
        ) : null}
      </div>

      <aside className="lg:sticky lg:top-24">
        <form onSubmit={submit} className="card space-y-4 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl text-ink-900">
              {t("store.checkoutTitle")}
            </h2>
            <span className="badge badge-wine">
              {count} {t("store.itemCount")}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-ink-500">
            {t("store.checkoutHint")}
          </p>

          {errorKey ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#efcdc8] bg-[#fff4f2] px-3 py-2.5 text-xs font-medium text-[#96352a]"
            >
              <Icon name="alert" className="mt-0.5 size-3.5 shrink-0" />
              {t(errorKey)}
            </div>
          ) : null}

          <div>
            <label className="label" htmlFor="checkout-name">
              {t("store.customerName")}
            </label>
            <input
              id="checkout-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="input h-11"
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="checkout-phone">
              {t("store.customerPhone")}
            </label>
            <input
              id="checkout-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="input h-11"
              placeholder={phonePlaceholder}
              dir="ltr"
              required
            />
          </div>

          <div className="paper-divider" />

          <div className="flex items-end justify-between gap-3">
            <span className="text-sm font-semibold text-ink-700">
              {t("store.totalPrice")}
            </span>
            <span className="price font-display text-2xl leading-none text-wine-800">
              {formatUzs(total, locale)}
            </span>
          </div>

          <button
            type="submit"
            className={buttonClass("primary", "md", "w-full")}
            disabled={submitting || loading || rows.length === 0}
          >
            {submitting ? <Spinner /> : <Icon name="check" className="size-4" />}
            {submitting ? t("store.submitting") : t("store.placeOrder")}
          </button>
        </form>
      </aside>
    </div>
  );
}

import type { SellUnit } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/locale";

export type TelegramOrderItem = {
  productNameSnapshot: string;
  sellUnitSnapshot: SellUnit;
  flowerCountSnapshot: number;
  quantity: number;
  unitPriceUzs: bigint;
  lineTotalUzs: bigint;
  /** Read-only owner page for this ordered flower; omitted when unavailable. */
  url?: string | null;
};

export type TelegramOrder = {
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  totalUzs: bigint;
  createdAt: Date;
  items: TelegramOrderItem[];
};

const LABELS = {
  "uz-Latn": {
    order: "Yangi buyurtma",
    number: "Buyurtma",
    date: "Sana",
    customer: "Mijoz",
    phone: "Telefon",
    unitBuket: "buket",
    unitDona: "dona",
    stems: "ta gul",
    total: "Jami",
    view: "Gulni ko'rish",
  },
  "uz-Cyrl": {
    order: "Янги буюртма",
    number: "Буюртма",
    date: "Сана",
    customer: "Мижоз",
    phone: "Телефон",
    unitBuket: "букет",
    unitDona: "дона",
    stems: "та гул",
    total: "Жами",
    view: "Гулни кўриш",
  },
} as const;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function group(value: bigint): string {
  return new Intl.NumberFormat("en-US").format(value).replace(/,/g, " ");
}

function formatWhen(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const map = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return `${map.day}.${map.month}.${map.year} ${map.hour}:${map.minute}`;
}

/**
 * Builds the order message using immutable snapshot data. All user-generated
 * values are HTML-escaped because Telegram parses the message as HTML.
 */
export function buildOrderMessage(
  shopName: string,
  order: TelegramOrder,
  locale: Locale,
): string {
  const labels = LABELS[locale];
  const lines: string[] = [];
  lines.push(`💐 <b>${escapeHtml(shopName)}</b>`);
  lines.push(`<b>${labels.order}</b>`);
  lines.push(`${labels.number}: <b>#${order.orderNumber}</b>`);
  lines.push(`${labels.date}: ${formatWhen(order.createdAt)}`);
  lines.push(`${labels.customer}: ${escapeHtml(order.customerName)}`);
  lines.push(`${labels.phone}: ${escapeHtml(order.customerPhone)}`);
  lines.push("");

  order.items.forEach((item, index) => {
    const unit = item.sellUnitSnapshot === "BUKET" ? labels.unitBuket : labels.unitDona;
    const flowerInfo =
      item.sellUnitSnapshot === "BUKET"
        ? ` (${item.flowerCountSnapshot} ${labels.stems})`
        : "";
    lines.push(
      `${index + 1}. ${escapeHtml(item.productNameSnapshot)}${flowerInfo} — ` +
        `${item.quantity} ${unit} × ${group(item.unitPriceUzs)} = ` +
        `<b>${group(item.lineTotalUzs)}</b>`,
    );
    if (item.url) {
      lines.push(`   🔗 <a href="${escapeHtml(item.url)}">${labels.view}</a>`);
    }
  });

  lines.push("");
  lines.push(
    `${labels.total}: <b>${group(order.totalUzs)}</b> ${locale === "uz-Cyrl" ? "сўм" : "so'm"}`,
  );

  const text = lines.join("\n");
  // Telegram caps messages at 4096 characters. The order service caps item
  // count at 50 so this is a defensive bound, not a normal path.
  return text.length > 4000 ? `${text.slice(0, 3980)}\n…` : text;
}

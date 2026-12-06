import QRCode from "qrcode";
import sharp from "sharp";

/**
 * Heart-shaped shop QR.
 *
 * A real QR symbol must keep its square grid, its three finder patterns and a
 * light quiet zone, so the dark modules cannot literally be moulded into a
 * heart without breaking the code. This design keeps the symbol fully intact
 * and rotates it 45° inside a heart silhouette:
 *
 *  - The three finder patterns sit at the left, right and bottom points of the
 *    heart, exactly like the reference artwork.
 *  - A slim light quiet zone surrounds the symbol. Outside it, the heart is
 *    filled with deterministic square modules on the same rotated grid. This
 *    alignment is essential: a decoration grid with a different rotation
 *    breaks finder detection in scanners such as ZXing.
 *  - Hard-edged modules and diamond finder rings match the reference artwork.
 *  - Decorative modules never enter the quiet zone, so decoders still see a
 *    clean, standards-compliant symbol with high error correction (H).
 */

const CANVAS = 1000;
const PNG_SIZE = 2000;

/** Centre of the rotated symbol inside the heart. */
const CENTER_X = 500;
const CENTER_Y = 530;
const ROTATION = 225; // finders land at the left, right and bottom points
const QUIET_MODULES = 1;
const DOT_SCALE = 0.9;
const DECORATION_DENSITY = 0.58;

export const QR_RED = "#E51B23";

const HEART_PATH =
  "M500 885 C 385 825, 80 520, 80 370 C 80 190, 210 80, 355 80 " +
  "C 435 80, 485 140, 500 205 C 515 140, 565 80, 645 80 " +
  "C 790 80, 920 190, 920 370 C 920 520, 615 825, 500 885 Z";

export type HeartQr = {
  svg: string;
  size: number;
  payload: string;
  moduleCount: number;
};

/** Largest module size that keeps the rotated symbol inside the heart. */
function moduleSize(count: number): number {
  return Math.max(4, Math.floor(466 / count));
}

/** Stable pseudo-random value per grid cell; the artwork must not flicker. */
function noise(row: number, col: number): number {
  let hash = 2166136261 ^ row;
  hash = Math.imul(hash, 16777619) ^ col;
  hash = Math.imul(hash, 16777619);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 16777619);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

function isFinderCell(row: number, col: number, count: number): boolean {
  return (
    (row < 7 && col < 7) || (row < 7 && col >= count - 7) || (row >= count - 7 && col < 7)
  );
}

export function buildHeartQr(payload: string): HeartQr {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "H" });
  const count = qr.modules.size;
  const unit = moduleSize(count);

  // The decoration grid shares the symbol's rotation and cell alignment. Its
  // margin cells cover the whole heart while leaving the quiet zone empty.
  const margin = Math.ceil((CANVAS - count * unit) / (2 * unit)) + 1;
  const grid = count + margin * 2;
  const gridSize = grid * unit;
  const transform =
    `translate(${CENTER_X} ${CENTER_Y}) rotate(${ROTATION}) ` +
    `translate(${-gridSize / 2} ${-gridSize / 2})`;

  const dot = unit * DOT_SCALE;
  const inset = (unit - dot) / 2;
  const cell = (row: number, col: number): string =>
    `<rect x="${(col * unit + inset).toFixed(2)}" y="${(row * unit + inset).toFixed(2)}" width="${dot.toFixed(2)}" height="${dot.toFixed(2)}" fill="${QR_RED}"/>`;

  const quietStart = margin - QUIET_MODULES;
  const quietEnd = margin + count + QUIET_MODULES - 1;

  const decorations: string[] = [];
  for (let row = 0; row < grid; row += 1) {
    for (let col = 0; col < grid; col += 1) {
      const inQuietZone =
        row >= quietStart && row <= quietEnd && col >= quietStart && col <= quietEnd;
      if (inQuietZone) continue;
      if (noise(row + 7, col + 13) < DECORATION_DENSITY) {
        decorations.push(cell(row, col));
      }
    }
  }

  const modules: string[] = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.modules.get(row, col)) continue;
      if (isFinderCell(row, col, count)) continue;
      modules.push(cell(row + margin, col + margin));
    }
  }

  const finders: string[] = [];
  for (const [row, col] of [
    [0, 0],
    [0, count - 7],
    [count - 7, 0],
  ]) {
    const x = (col + margin) * unit;
    const y = (row + margin) * unit;
    finders.push(
      `<rect x="${x - unit}" y="${y - unit}" width="${9 * unit}" height="${9 * unit}" fill="#FFFFFF"/>`,
      `<rect x="${x}" y="${y}" width="${7 * unit}" height="${7 * unit}" fill="${QR_RED}"/>`,
      `<rect x="${x + unit}" y="${y + unit}" width="${5 * unit}" height="${5 * unit}" fill="#FFFFFF"/>`,
      `<rect x="${x + 2 * unit}" y="${y + 2 * unit}" width="${3 * unit}" height="${3 * unit}" fill="${QR_RED}"/>`,
    );
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" width="${PNG_SIZE}" height="${PNG_SIZE}" role="img" aria-label="QR">`,
    `<title>QR</title>`,
    `<rect width="${CANVAS}" height="${CANVAS}" fill="#FFFFFF"/>`,
    `<defs><clipPath id="heart"><path d="${HEART_PATH}"/></clipPath></defs>`,
    `<g clip-path="url(#heart)"><g transform="${transform}">`,
    ...decorations,
    ...modules,
    `</g></g>`,
    `<g transform="${transform}">`,
    ...finders,
    `</g>`,
    `</svg>`,
  ].join("");

  return { svg, size: PNG_SIZE, payload, moduleCount: count };
}

export async function renderHeartQrPng(payload: string): Promise<Buffer> {
  const { svg } = buildHeartQr(payload);
  return sharp(Buffer.from(svg), { density: 300 })
    .resize(PNG_SIZE, PNG_SIZE, { fit: "fill" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export function qrPayloadForShop(origin: string): string {
  const normalized = origin.replace(/\/+$/, "");
  return `${normalized}/`;
}

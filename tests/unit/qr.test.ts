import { describe, expect, it } from "vitest";
import sharp from "sharp";
import jsQR from "jsqr";
import {
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from "@zxing/library";
import { buildHeartQr, QR_RED, qrPayloadForShop, renderHeartQrPng } from "@/lib/qr";

const PAYLOAD = "https://gul-buketi.localhost:3000/";
const LONG_PAYLOAD = `https://${"a".repeat(60)}.example.com/`;

async function rgba(png: Buffer, width: number) {
  const { data, info } = await sharp(png)
    .resize(width, width, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), info };
}

async function decodeWithJsQr(png: Buffer, width: number) {
  const { data, info } = await rgba(png, width);
  return (
    jsQR(data, info.width, info.height, {
      inversionAttempts: "dontInvert",
    })?.data ?? null
  );
}

async function decodeWithZxing(png: Buffer, width: number) {
  const { data, info } = await rgba(png, width);
  // ZXing's RGB source expects packed 0xAARRGGBB integers.
  const argb = new Int32Array(info.width * info.height);
  for (let i = 0; i < argb.length; i += 1) {
    const offset = i * 4;
    argb[i] =
      (255 << 24) | (data[offset] << 16) | (data[offset + 1] << 8) | data[offset + 2];
  }
  const source = new RGBLuminanceSource(argb, info.width, info.height);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  return new QRCodeReader().decode(bitmap).getText();
}

describe("heart-shaped QR", () => {
  it("draws the symbol inside a heart clip with high error correction", () => {
    const qr = buildHeartQr(PAYLOAD);
    expect(qr.payload).toBe(PAYLOAD);
    expect(qr.moduleCount).toBeGreaterThan(20);
    expect(qr.svg).toContain("<svg");
    expect(qr.svg).toContain(QR_RED);
    // The modules are clipped to a heart path; the symbol itself stays intact
    // and a light quiet zone separates it from the decorative lobes.
    expect(qr.svg).toContain('clipPath id="heart"');
    expect(qr.svg).toContain("M500 885");
  });

  it("is decodable by jsQR after rasterization", async () => {
    const png = await renderHeartQrPng(PAYLOAD);
    expect(await decodeWithJsQr(png, 1000)).toBe(PAYLOAD);
  });

  it("is decodable by a second, independent decoder (ZXing)", async () => {
    const png = await renderHeartQrPng(PAYLOAD);
    expect(await decodeWithZxing(png, 1200)).toBe(PAYLOAD);
  });

  it("stays decodable for a long shop origin with a larger symbol", async () => {
    const png = await renderHeartQrPng(LONG_PAYLOAD);
    expect(await decodeWithJsQr(png, 1200)).toBe(LONG_PAYLOAD);
    expect(await decodeWithZxing(png, 1600)).toBe(LONG_PAYLOAD);
  });

  it("renders a square PNG at 2000 pixels", async () => {
    const png = await renderHeartQrPng(PAYLOAD);
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(2000);
    expect(meta.height).toBe(2000);
  });

  it("uses the canonical origin with exactly one trailing slash", () => {
    expect(qrPayloadForShop("https://gul.example.com")).toBe("https://gul.example.com/");
    expect(qrPayloadForShop("https://gul.example.com/")).toBe("https://gul.example.com/");
  });
});

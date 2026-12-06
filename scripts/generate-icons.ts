import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * Generates the platform icon set and the Open Graph fallback from the brand
 * assets in `public/brand`. The compact mark is the "F" from the Flaura
 * wordmark on the brand magenta; the full lockup is used for the OG image.
 *
 *   npm run icons
 */

const ROOT = process.cwd();
const BRAND = path.join(ROOT, "public", "brand");
const OUT = path.join(ROOT, "public", "icons");

const MONOGRAM = await readFile(path.join(BRAND, "flaura-monogram-light.svg"));
const MONOGRAM_URI = `data:image/svg+xml;base64,${MONOGRAM.toString("base64")}`;

function masterSvg({ maskable }: { maskable: boolean }): string {
  const size = 512;
  const markHeight = maskable ? 196 : 240;
  const markWidth = Math.round((markHeight * 162) / 215);
  const inset = maskable ? 26 : 20;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#c623a3"/>
      <stop offset="52%" stop-color="#b00a87"/>
      <stop offset="100%" stop-color="#760b5b"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.28" r="0.72">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${maskable ? 0 : 116}" fill="url(#bg)"/>
  <rect width="${size}" height="${size}" rx="${maskable ? 0 : 116}" fill="url(#glow)"/>
  ${
    maskable
      ? ""
      : `<rect x="${inset}" y="${inset}" width="${size - inset * 2}" height="${size - inset * 2}" rx="98" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="3"/>`
  }
  <image href="${MONOGRAM_URI}" x="${(size - markWidth) / 2}" y="${(size - markHeight) / 2}" width="${markWidth}" height="${markHeight}" preserveAspectRatio="xMidYMid meet"/>
</svg>`;
}

async function generateIcons() {
  await mkdir(OUT, { recursive: true });

  const iconSvg = masterSvg({ maskable: false });
  const maskSvg = masterSvg({ maskable: true });
  await writeFile(path.join(OUT, "icon.svg"), iconSvg, "utf8");

  const render = (svg: string, size: number) =>
    sharp(Buffer.from(svg), { density: 300 })
      .resize(size, size, { fit: "cover" })
      .png()
      .toBuffer();

  await Promise.all([
    writeFile(path.join(OUT, "icon-192.png"), await render(iconSvg, 192)),
    writeFile(path.join(OUT, "icon-512.png"), await render(iconSvg, 512)),
    writeFile(path.join(OUT, "icon-maskable-512.png"), await render(maskSvg, 512)),
    writeFile(path.join(OUT, "apple-touch-icon.png"), await render(maskSvg, 180)),
    writeFile(path.join(OUT, "favicon-32.png"), await render(iconSvg, 32)),
  ]);
}

async function generateOgImage() {
  const background = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs>
      <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fffdfa"/>
        <stop offset="55%" stop-color="#faf4ec"/>
        <stop offset="100%" stop-color="#f1e3d5"/>
      </linearGradient>
      <linearGradient id="rule" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#d2b178" stop-opacity="0"/>
        <stop offset="35%" stop-color="#d2b178" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#d2b178" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#paper)"/>
    <circle cx="1070" cy="96" r="230" fill="#f6c2e8" fill-opacity="0.35"/>
    <circle cx="1130" cy="540" r="190" fill="#f2e4c9" fill-opacity="0.75"/>
    <circle cx="60" cy="600" r="170" fill="#dde4d6" fill-opacity="0.55"/>
    <rect x="566" y="176" width="2" height="278" fill="url(#rule)"/>
    <text x="612" y="252" font-family="Helvetica, Arial, sans-serif" font-size="21" font-weight="700" letter-spacing="5" fill="#920a70">GULLAR PLATFORMASI</text>
    <text x="610" y="340" font-family="Georgia, 'Times New Roman', serif" font-size="47" fill="#3a072e">Gullar do&#8217;konlari uchun</text>
    <text x="610" y="398" font-family="Georgia, 'Times New Roman', serif" font-size="47" fill="#3a072e">yagona platforma</text>
    <text x="612" y="458" font-family="Helvetica, Arial, sans-serif" font-size="21" fill="#705a63">Onlayn vitrina va do&#8217;kon kabineti</text>
  </svg>`;

  const logo = await sharp(path.join(BRAND, "flaura-logo.svg"), { density: 300 })
    .resize({ width: 430 })
    .png()
    .toBuffer();
  const logoMeta = await sharp(logo).metadata();

  const ogBuffer = await sharp(Buffer.from(background), { density: 200 })
    .resize(1200, 630, { fit: "cover" })
    .composite([
      {
        input: logo,
        top: Math.round((630 - logoMeta.height) / 2),
        left: 86,
      },
    ])
    .png()
    .toBuffer();

  await writeFile(path.join(ROOT, "public", "og-default.png"), ogBuffer);
}

await generateIcons();
await generateOgImage();
console.log(`Generated icons in ${OUT} and the OG fallback in public/`);

/**
 * Play listing graphics for Rora (release 2.2.19z), from the app's own sources.
 *
 *   node make-play-assets.mjs --repo <repo root> [--sharp <path to sharp>] [--out <dir>]
 *
 * - play-icon-512.png: the launcher icon exactly as scripts/mobile/brandAssets.mjs draws it (the start screen's vector
 *   star, startScreen.mjs STAR, at ICON_STAR_SHARE 0.487 of a #000 square), rendered at 512 px, opaque, 32-bit RGBA.
 *   Proof that this is the same pipeline: the same function at 192 px and 1024 px reproduces the committed
 *   mipmap-xxxhdpi/ic_launcher.png and the iOS AppIcon-512@2x.png byte for byte (printed as "launcher match").
 * - play-feature-1024x500.png: pure black, the same star, and the slogan "Create a world for your world!" in Sora (the
 *   app's UI face, public/fonts, OFL), rendered in Chromium; 24-bit PNG, no alpha.
 */
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const REPO = resolve(arg("repo", resolve(here, "../../..")));
const FRONTEND = resolve(REPO, "rora-frontend");
const OUT = resolve(arg("out", here));
const require = createRequire(import.meta.url);
const sharp = require(resolve(arg("sharp", resolve(REPO, "backend-logic/node_modules/sharp"))));
const { STAR } = await import(pathToFileURL(resolve(FRONTEND, "scripts/mobile/startScreen.mjs")).href);
const { chromium } = await import(pathToFileURL(resolve(FRONTEND, "node_modules/playwright/index.mjs")).href);

// ── brandAssets.mjs, unchanged (vectorStar, starSide, iconOnField) ─────────────────────────────────────────────────
const FIELD = { r: 0, g: 0, b: 0 };
const ICON_STAR_SHARE = 0.487;
async function vectorStar(size) {
  const svg = STAR.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" `);
  return sharp(Buffer.from(svg)).png().toBuffer();
}
function starSide(size, share) {
  const side = Math.round(size * share);
  return side % 2 === size % 2 ? side : side + 1;
}
async function iconOnField(size, share, { alpha = 1 } = {}) {
  const side = starSide(size, share);
  const offset = (size - side) / 2;
  return sharp({ create: { width: size, height: size, channels: 4, background: { ...FIELD, alpha } } })
    .composite([{ input: await vectorStar(side), top: offset, left: offset }])
    .png()
    .toBuffer();
}

const sha = (buffer) => createHash("sha256").update(buffer).digest("hex");
const report = {};

// The pipeline check: the same code reproduces the committed launcher and App Store icons.
const launcher192 = await iconOnField(192, ICON_STAR_SHARE);
const launcherFile = readFileSync(resolve(FRONTEND, "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png"));
const ios1024 = await sharp(await iconOnField(1024, ICON_STAR_SHARE)).flatten({ background: FIELD }).png().toBuffer();
const iosFile = readFileSync(resolve(FRONTEND, "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"));
report.launcherMatch = {
  "mipmap-xxxhdpi/ic_launcher.png (192)": sha(launcher192) === sha(launcherFile),
  "AppIcon-512@2x.png (1024)": sha(ios1024) === sha(iosFile),
};

// ── 512 icon: opaque square, kept as RGBA because Play asks for a 32-bit PNG ──────────────────────────────────────
const icon = await sharp(await sharp(await iconOnField(512, ICON_STAR_SHARE)).flatten({ background: FIELD }).png().toBuffer())
  .ensureAlpha(1)
  .png({ compressionLevel: 9 })
  .toBuffer();

// ── 1024×500 feature graphic ─────────────────────────────────────────────────────────────────────────────────────
const fonts = resolve(FRONTEND, "public/fonts");
const font64 = (file) => readFileSync(resolve(fonts, file)).toString("base64");
const SLOGAN = "Create a world for your world!";
const STAR_PX = Number(arg("star", 168));
const TEXT_PX = Number(arg("text", 42));
const GAP_PX = Number(arg("gap", 40));
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "Sora"; font-weight: 100 800; src: url(data:font/woff2;base64,${font64("sora-latin-xMQ9uFFYT72X5wkB_18qmnndmSdSnh2BAfO5mnuyOo1lfiQwV6-x.woff2")}) format("woff2"); }
html, body { margin: 0; width: 1024px; height: 500px; background: #000; overflow: hidden; }
.group { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.group svg { width: ${STAR_PX}px; height: ${STAR_PX}px; display: block; }
.slogan { margin-top: ${GAP_PX}px; font-family: "Sora", sans-serif; font-weight: 500; font-size: ${TEXT_PX}px; line-height: 1.2;
  letter-spacing: -0.01em; color: #fff; white-space: nowrap; }
</style></head><body><div class="group">${STAR}<div class="slogan">${SLOGAN}</div></div></body></html>`;

const browser = await chromium.launch();
let feature;
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  report.featureLayout = await page.evaluate(() => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    return { soraLoaded: document.fonts.check('500 42px "Sora"'), star: box(document.querySelector("svg")), slogan: box(document.querySelector(".slogan")) };
  });
  const shot = await page.screenshot({ type: "png", omitBackground: false });
  feature = await sharp(shot).flatten({ background: FIELD }).removeAlpha().png({ compressionLevel: 9 }).toBuffer();
} finally {
  await browser.close();
}

mkdirSync(OUT, { recursive: true });
for (const [name, buffer] of [["play-icon-512.png", icon], ["play-feature-1024x500.png", feature]]) {
  writeFileSync(resolve(OUT, name), buffer);
  const meta = await sharp(buffer).metadata();
  report[name] = { width: meta.width, height: meta.height, channels: meta.channels, hasAlpha: meta.hasAlpha, bytes: buffer.length, sha256: sha(buffer) };
}
console.log(JSON.stringify(report, null, 2));

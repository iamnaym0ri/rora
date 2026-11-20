// Release 2.2.19k (owner brief S7, E5–E11; contract S7 "Preview images"): link-preview images captured from the
// website's render pages (/__preview/<type>/<id>?v=&w=&h=, the laptop's real components) in headless Chromium.
//
//   - Square 1080×1080 for Instagram, Facebook, WhatsApp, iMessage and Discord; 1200×628 for X (summary_large_image).
//   - The page draws no logo; the official logo (rora-frontend/src/assets/RoraSM.png, cropped, never redrawn) is set
//     top right with its black made transparent and a soft shadow, no box (2.2.19n S9). The black image (refusals and
//     failures) has no logo: the Rora star, centred.
//   - The browser only reaches Rora's site, API and media origins; anything else is aborted. No cookies, no storage,
//     no service workers: it is a stranger. One capture at a time, a short queue, and the browser closes when idle.
//   - Cache: in memory only, keyed by the model's version, so a cached image is served only while the model a
//     stranger may see is unchanged (the caller re-proves it on every request). No rendered image is ever stored.
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { logger } from "../shared/logger.js";
import { publicSiteOrigin } from "./publicOrigin.js";
import { mediaPublicOrigin, roraApiUrl } from "../mediaArch/mediaReference.js";

export const PREVIEW_FRAMES = Object.freeze({ square: Object.freeze([1080, 1080]), wide: Object.freeze([1200, 628]) });
export const frameFor = (value) => (value === "wide" ? "wide" : "square");
// Laptop notes 3 (19 Nov): the cards are drawn the way the phone app shows them, so each frame is rendered at phone
// width (CSS px, below Rora's 600 px phone breakpoint) at device scale 3: 360×360 → 1080×1080, 400×209 → 1200×627,
// padded one black row to X's 628. Logo band and card fitting work in output pixels.
export const PAGE_FRAMES = Object.freeze({ square: Object.freeze([360, 360]), wide: Object.freeze([400, 209]) });
export const DEVICE_SCALE = 3;

const NAV_TIMEOUT_MS = 10_000;
const READY_TIMEOUT_MS = 8_000;
const IDLE_CLOSE_MS = 60_000;
const MAX_WAITING = 6;
const CACHE_TTL_MS = 15 * 60_000;
const CACHE_MAX = 160;
const LOGO_FILE = fileURLToPath(new URL("./previewAssets/RoraSM.png", import.meta.url));
const LOGO_SHADOW_OPACITY = 0.55;

// The Rora star (rora-frontend/src/components/LoadingState.jsx), as on the existing preview card.
const STAR_SVG = (size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-100 -100 200 200">
<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="-100" y1="0" x2="100" y2="0">
<stop offset="0" stop-color="#191819"/><stop offset=".3333" stop-color="#E11364"/><stop offset=".6667" stop-color="#9E309F"/><stop offset="1" stop-color="#0E0C0C"/></linearGradient></defs>
<path fill="url(#g)" fill-rule="evenodd" d="M100 0 32.01-32.01 0-100-32.01-32.01-100 0-32.01 32.01 0 100 32.01 32.01ZM44.84 0 14.27-14.27 0-44.84-14.27-14.27-44.84 0-14.27 14.27 0 44.84 14.27 14.27Z"/></svg>`);

// ── The black image ─────────────────────────────────────────────────────────────────────────────────────────────
const errorImages = new Map();
/** Pure black with the Rora star centred, no logo (contract S7). */
export async function errorImage(frame = "square") {
  const key = frameFor(frame);
  if (!errorImages.has(key)) {
    const [width, height] = PREVIEW_FRAMES[key];
    const star = Math.round(Math.min(width, height) * 0.3);
    errorImages.set(key, sharp({ create: { width, height, channels: 3, background: "#000000" } })
      .composite([{ input: STAR_SVG(star), left: Math.round((width - star) / 2), top: Math.round((height - star) / 2) }])
      .jpeg({ quality: 90, mozjpeg: true }).toBuffer());
  }
  return errorImages.get(key);
}

// ── The logo badge ──────────────────────────────────────────────────────────────────────────────────────────────
const badges = new Map();
/** The badge's width: a fifth of the shorter side (216 px on the square), a little larger on X's wide frame (157 px). */
export const badgeWidthFor = (width, height) => Math.round(Math.min(width, height) * 0.2 * (width > height ? 1.25 : 1));
async function logoBadge(badgeWidth) {
  if (!badges.has(badgeWidth)) {
    badges.set(badgeWidth, (async () => {
      // The wordmark's own box in the file, with some of its black around it; the file is otherwise untouched.
      const { info } = await sharp(LOGO_FILE).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
      const meta = await sharp(LOGO_FILE).metadata();
      const box = { left: -info.trimOffsetLeft, top: -info.trimOffsetTop, width: info.width, height: info.height };
      const pad = Math.round(box.height * 0.32);
      const crop = {
        left: Math.max(0, box.left - pad), top: Math.max(0, box.top - pad),
        width: Math.min(meta.width, box.left + box.width + pad) - Math.max(0, box.left - pad),
        height: Math.min(meta.height, box.top + box.height + pad) - Math.max(0, box.top - pad),
      };
      const height = Math.round(badgeWidth * (crop.height / crop.width));
      // 2.2.19n S9 (owner: "no black container, just the rora logo with the star"): the same crop at the same size
      // and place, but the file's black becomes transparency. The logo is drawn on pure black, so each pixel is its
      // colour times its coverage: coverage = the brightest channel, colour = pixel / coverage ("un-blending" from
      // black). Over black it gives back the file's pixels exactly; nothing is redrawn. A soft shadow under it keeps
      // the white wordmark legible on bright pictures, with no box.
      const { data } = await sharp(LOGO_FILE).extract(crop).resize(badgeWidth, height).removeAlpha().raw()
        .toBuffer({ resolveWithObject: true });
      const logo = Buffer.alloc(badgeWidth * height * 4);
      const shadow = Buffer.alloc(badgeWidth * height * 4);
      for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
        const a = Math.max(data[i], data[i + 1], data[i + 2]);
        if (a < 3) continue;
        logo[o] = Math.min(255, Math.round((data[i] * 255) / a));
        logo[o + 1] = Math.min(255, Math.round((data[i + 1] * 255) / a));
        logo[o + 2] = Math.min(255, Math.round((data[i + 2] * 255) / a));
        logo[o + 3] = a;
        shadow[o + 3] = Math.round(a * LOGO_SHADOW_OPACITY);
      }
      const raw = { raw: { width: badgeWidth, height, channels: 4 } };
      const dy = Math.max(1, Math.round(height * 0.03));
      const blurred = await sharp(shadow, raw).extend({ top: dy, bottom: 0, left: 0, right: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .extract({ left: 0, top: 0, width: badgeWidth, height }).blur(Math.max(0.6, height * 0.06)).png().toBuffer();
      const input = await sharp(blurred).composite([{ input: await sharp(logo, raw).png().toBuffer() }]).png().toBuffer();
      return { input, width: badgeWidth, height };
    })());
  }
  return badges.get(badgeWidth);
}

/**
 * A captured PNG with the logo top right, as the JPEG crawlers receive. `stage` is the drawn card's box (the render
 * page's .rora-link-preview-stage, on black) when there is one: a card that would sit under the badge is fitted, whole,
 * below the logo's band and centred, so the logo never covers it. A full-frame picture or profile keeps the logo over it.
 */
export async function withLogo(png, width, height, { stage = null } = {}) {
  const badge = await logoBadge(badgeWidthFor(width, height));
  const margin = Math.round(Math.min(width, height) * 0.035);
  const gap = Math.round(margin * 0.6);
  const logo = { input: badge.input, left: width - badge.width - margin, top: margin };
  // A capture one row short (X's 1200×627 at scale 3) is padded with black, never stretched.
  const captured = await sharp(png).metadata();
  const extendBy = { top: 0, left: 0, bottom: Math.max(0, height - (captured.height || height)), right: Math.max(0, width - (captured.width || width)), background: "#000000" };
  const fitted = extendBy.bottom > 0 && extendBy.bottom <= 2 && extendBy.right === 0
    ? sharp(png).extend(extendBy)
    : sharp(png).resize(width, height, { fit: "cover" });
  const frame = await sharp(await fitted.png().toBuffer()).flatten({ background: "#000000" }).png().toBuffer();
  const band = margin + badge.height + gap;
  const box = stage && Number.isFinite(stage.top) && Number.isFinite(stage.bottom) && stage.bottom > stage.top && stage.right > stage.left
    ? { left: Math.max(0, Math.floor(stage.left)), top: Math.max(0, Math.floor(stage.top)),
      right: Math.min(width, Math.ceil(stage.right)), bottom: Math.min(height, Math.ceil(stage.bottom)) } : null;
  const covered = box && box.top < band && box.right > logo.left - gap;
  if (!covered) {
    return sharp(frame).composite([logo]).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  }
  const pad = Math.round(height * 0.04);
  const cardW = box.right - box.left;
  const cardH = box.bottom - box.top;
  const scale = Math.min(1, (height - band - pad) / cardH, (width - 2 * pad) / cardW);
  const fitW = Math.max(1, Math.round(cardW * scale));
  const fitH = Math.max(1, Math.round(cardH * scale));
  const card = await sharp(frame).extract({ left: box.left, top: box.top, width: cardW, height: cardH }).resize(fitW, fitH).png().toBuffer();
  return sharp({ create: { width, height, channels: 3, background: "#000000" } })
    .composite([
      { input: card, left: Math.round((width - fitW) / 2), top: band + Math.round((height - band - pad - fitH) / 2) },
      logo,
    ])
    .jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

// ── The browser ────────────────────────────────────────────────────────────────────────────────────────────────
let browserPromise = null;
let idleTimer = null;
let running = false;
const waiting = [];

export function allowedRequestUrl(url, origins = allowedOrigins()) {
  if (/^(data|blob):/i.test(String(url))) return true;
  try { return origins.has(new URL(url).origin); } catch { return false; }
}
function allowedOrigins() {
  const out = new Set();
  for (const value of [publicSiteOrigin(), mediaPublicOrigin(), roraApiUrl("/")]) {
    try { if (value) out.add(new URL(value).origin); } catch { /* not configured */ }
  }
  return out;
}

async function launchBrowser() {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    headless: true,
    // The container runs as root, where Chromium's sandbox cannot start; the page is Rora's own site, every other
    // origin is aborted, JIT is off, and uploaded pictures were re-encoded on the way in.
    chromiumSandbox: false,
    args: ["--disable-dev-shm-usage", "--disable-gpu", "--js-flags=--jitless", "--no-first-run", "--mute-audio"],
  });
  browser.on("disconnected", () => { browserPromise = null; });
  return browser;
}

function scheduleIdleClose() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    if (running || waiting.length || !browserPromise) return;
    const pending = browserPromise;
    browserPromise = null;
    try { await (await pending).close(); } catch { /* already gone */ }
  }, IDLE_CLOSE_MS);
  idleTimer.unref?.();
}

async function exclusive(task) {
  if (running) {
    if (waiting.length >= MAX_WAITING) throw Object.assign(new Error("Link preview renderer busy"), { code: "preview_busy" });
    await new Promise((resolve) => waiting.push(resolve));
  }
  running = true;
  try { return await task(); } finally {
    running = false;
    const next = waiting.shift();
    if (next) next(); else scheduleIdleClose();
  }
}

/**
 * Captures one render page. Resolves to the JPEG with the logo, or null when the page refused (the caller then
 * answers the black image). Throws on a failure (timeout, no browser), which the caller answers without caching.
 */
export async function capturePreview({ type, id, version, frame, body = null }, deps = {}) {
  const [width, height] = PREVIEW_FRAMES[frameFor(frame)];
  const [pageWidth, pageHeight] = PAGE_FRAMES[frameFor(frame)];
  const site = String(deps.siteOrigin || publicSiteOrigin() || "").replace(/\/+$/, "");
  if (!/^https?:\/\//.test(site)) throw Object.assign(new Error("No public site origin"), { code: "preview_unconfigured" });
  const url = `${site}/__preview/${type}/${encodeURIComponent(String(id))}?v=${encodeURIComponent(version || "")}&w=${pageWidth}&h=${pageHeight}`;
  const origins = deps.origins || allowedOrigins();
  return exclusive(async () => {
    browserPromise ||= (deps.launch || launchBrowser)().catch((err) => { browserPromise = null; throw err; });
    const browser = await browserPromise;
    const context = await browser.newContext({
      viewport: { width: pageWidth, height: pageHeight }, deviceScaleFactor: DEVICE_SCALE,
      serviceWorkers: "block", acceptDownloads: false,
      colorScheme: "dark", timezoneId: "UTC", locale: "en-US",
      userAgent: "Mozilla/5.0 (compatible; RoraLinkPreview/1.0; +https://rorasocial.com)",
    });
    try {
      await context.route("**/*", (route) => (allowedRequestUrl(route.request().url(), origins) ? route.continue() : route.abort()));
      // The page's own model request is answered with the model the server has just proved (`body`), so the image is
      // drawn from exactly what was checked, without a second trip through the network.
      if (body) {
        const answer = JSON.stringify(body);
        await context.route((url) => url.pathname.startsWith("/api/share/preview-model/"), (route) => route.fulfill({
          status: 200, contentType: "application/json", body: answer,
          headers: { "access-control-allow-origin": "*", "cache-control": "no-store" },
        }));
      }
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
      const state = await (await page.waitForFunction(() => {
        const value = document.documentElement.dataset.previewReady;
        return value === "1" || value === "refused" ? value : null;
      }, null, { timeout: READY_TIMEOUT_MS, polling: 100 })).jsonValue();
      if (state !== "1") return null;
      const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: pageWidth, height: pageHeight }, animations: "disabled" });
      // The drawn card's box, when the page drew a card (the Verse widget, a Reader or picture-less post).
      const stage = await page.evaluate(() => {
        const el = document.querySelector("#rora-preview-root .rora-link-preview-stage");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
      const scale = DEVICE_SCALE;
      return await withLogo(png, width, height, { stage: stage && { left: stage.left * scale, top: stage.top * scale,
        right: stage.right * scale, bottom: stage.bottom * scale } });
    } finally {
      await context.close().catch(() => {});
    }
  });
}

// ── The memory cache ───────────────────────────────────────────────────────────────────────────────────────────
const cache = new Map();
export function cachedPreview(key, now = Date.now()) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires <= now) { cache.delete(key); return null; }
  return hit.bytes;
}
export function rememberPreview(key, bytes, now = Date.now()) {
  cache.delete(key);
  cache.set(key, { bytes, expires: now + CACHE_TTL_MS });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
}
export function resetPreviewRenderer() {
  cache.clear();
  errorImages.clear();
  badges.clear();
}
export async function closePreviewBrowser() {
  const pending = browserPromise;
  browserPromise = null;
  if (pending) { try { await (await pending).close(); } catch { /* gone */ } }
}

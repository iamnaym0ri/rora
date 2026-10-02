/**
 * Renders Android's launch-screen mark from the app's own start screen.
 *
 *   node scripts/mobile/splashMark.mjs
 *
 * Writes android/app/src/main/res/drawable-xxxhdpi/splash_mark.png. The output
 * is committed; run this again only when the start screen changes, then run
 * brandAssets.mjs, which copies it into iOS's launch screen (SplashMark).
 *
 * Why an image, and why this one. Android 12+ shows its launch screen the
 * moment the icon is tapped, before the app can draw anything, and it can show
 * only one drawable there. With the star alone, "Rora" appeared about a second
 * later, when the app's start screen took over (owner: both must appear at the
 * exact same time). So the launch screen shows the whole start screen: the
 * star and the wordmark, rendered by Chrome from the very markup and styles
 * the app's index.html gets (startScreen.mjs). Launch screen and start screen
 * are the same picture, and nothing appears late.
 *
 * Geometry. The launch-screen icon is a 288dp box, cropped to a circle 192dp
 * across. The page is 288x288 CSS px at 4x, so 1152 px = 288dp at xxxhdpi and
 * one CSS px is one dp, as on the phone. The start screen centres the star and
 * wordmark as one group, which is what keeps every pixel inside the circle;
 * this script measures that and refuses to write an image that would be cut.
 *
 * Needs Chrome: CHROME_PATH, or the default Windows install location.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { START_SCREEN_HEAD, START_SCREEN_MARKUP } from "./startScreen.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const FRONTEND = resolve(here, "../..");
// sharp lives in the backend workspace, as for brandAssets.mjs: a one-off
// generator whose output is committed, not a build step.
const sharp = createRequire(import.meta.url)(resolve(FRONTEND, "../backend-logic/node_modules/sharp"));
const OUT = resolve(FRONTEND, "android/app/src/main/res/drawable-xxxhdpi/splash_mark.png");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BOX_DP = 288;
const SCALE = 4;
const CIRCLE_RADIUS_DP = 96;

const page = `<!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
${START_SCREEN_HEAD}
    <style>html, body, .rora-boot-splash { background: transparent !important; }</style>
  </head><body>${START_SCREEN_MARKUP}</body></html>`;

const server = createServer((req, res) => {
  if (req.url.startsWith("/fonts/")) {
    res.writeHead(200, { "content-type": "font/woff2" });
    res.end(readFileSync(resolve(FRONTEND, "public", req.url.slice(1))));
    return;
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(page);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`,
  `--user-data-dir=${resolve(tmpdir(), "rora-splash-mark-chrome")}`, "about:blank"], { stdio: "ignore" });
try {
  let target;
  for (let i = 0; i < 50 && !target; i += 1) {
    await new Promise((r) => setTimeout(r, 200));
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* starting */ }
  }
  if (!target) throw new Error("Chrome did not start (set CHROME_PATH)");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });

  await send("Emulation.setDeviceMetricsOverride", { width: BOX_DP, height: BOX_DP, deviceScaleFactor: SCALE, mobile: false });
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send("Page.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  const ready = await send("Runtime.evaluate", { awaitPromise: true, returnByValue: true, expression: `(async () => {
    await new Promise((r) => document.readyState === "complete" ? r() : addEventListener("load", r, { once: true }));
    await document.fonts.load('38px "Rora Splash"', "Rora");
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return document.fonts.check('38px "Rora Splash"', "Rora");
  })()` });
  if (ready.result?.result?.value !== true) throw new Error("the wordmark's face did not load");

  const viewport = await send("Runtime.evaluate", { returnByValue: true, expression: "[innerWidth, innerHeight]" });
  if (String(viewport.result.result.value) !== `${BOX_DP},${BOX_DP}`) throw new Error(`the page laid out at ${viewport.result.result.value}, not ${BOX_DP}x${BOX_DP}`);

  const shot = await send("Page.captureScreenshot", { format: "png" });
  const png = Buffer.from(shot.result.data, "base64");
  ws.close();

  // Every visible pixel must sit inside the circle Android crops the icon to.
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== BOX_DP * SCALE || info.height !== BOX_DP * SCALE) throw new Error(`rendered ${info.width}x${info.height}, expected ${BOX_DP * SCALE}`);
  const centre = (BOX_DP * SCALE) / 2;
  let farthest = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] > 8) farthest = Math.max(farthest, Math.hypot(x + 0.5 - centre, y + 0.5 - centre));
    }
  }
  const farthestDp = farthest / SCALE;
  if (!farthestDp) throw new Error("nothing was drawn");
  if (farthestDp > CIRCLE_RADIUS_DP) throw new Error(`the mark reaches ${farthestDp.toFixed(1)}dp from the centre; Android crops at ${CIRCLE_RADIUS_DP}dp`);

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, png);
  console.log(`splash_mark.png: ${info.width}x${info.height} px (${BOX_DP}dp at xxxhdpi); farthest visible pixel ${farthestDp.toFixed(1)}dp from the centre (crop circle ${CIRCLE_RADIUS_DP}dp)`);
} finally {
  chrome.kill();
  server.close();
}

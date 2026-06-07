import { chromium, webkit, firefox } from "playwright";
import fs from "node:fs";

const ENGINE = process.env.ENGINE || "chromium";
const W = Number(process.env.W || 390);
const H = Number(process.env.H || 844);
const BASE = process.env.BASE || "https://rorasocial.com";
const TAG = process.env.TAG || `${ENGINE}-${W}`;

const COOKIE_LINE = fs.readFileSync("/tmp/rora_session.txt", "utf8")
  .split("\n").find((l) => l.startsWith("COOKIE ")).replace("COOKIE ", "").trim();
const [, cookieValue] = COOKIE_LINE.match(/^connect\.sid=(.+)$/);

const engines = { chromium, webkit, firefox };
const browser = await engines[ENGINE].launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 2,
  isMobile: ENGINE === "chromium",
  hasTouch: true,
});
await context.addCookies([{
  name: "connect.sid", value: decodeURIComponent(cookieValue),
  domain: "api.rorasocial.com", path: "/", httpOnly: true, secure: true, sameSite: "None",
}]);

const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") { errors.push(msg.text()); console.log(`[console.error]`, msg.text()); } });
page.on("pageerror", (err) => { errors.push("PAGEERROR: " + err.message); console.log("[pageerror]", err.message); });

await page.goto(`${BASE}/verse/aesthetics`, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("goto warn:", e.message));
await page.waitForTimeout(3500);

// Detect which profile component renders by clicking You (phone) — but on wider
// viewports the layout differs. Try the phone tab first; otherwise look for nav.
const youTab = page.locator('[data-tab="you"]');
if (await youTab.count()) {
  await youTab.first().click();
} else {
  // tablet/desktop: try a profile nav control
  const profBtn = page.locator('[data-nav="profile"], [data-route="profile"], a[href*="profile"], button:has-text("Profile")').first();
  if (await profBtn.count()) await profBtn.click().catch(() => {});
}
await page.waitForTimeout(4000);
await page.screenshot({ path: `/tmp/flex-${TAG}.png`, fullPage: true });

const dump = await page.evaluate(() => {
  const phone = document.querySelector(".av-phone-profile");
  const grunge = document.querySelector('[data-role="aesthetic-profile"], .aesthetic-profile, [class*="ProfileBlock"]');
  const phoneItems = document.querySelectorAll(".av-phone-profile-grid__item").length;
  // any img with naturalWidth 0 (broken) among profile grid
  const imgs = Array.from(document.querySelectorAll(".av-phone-profile-grid__item img"));
  const broken = imgs.filter((i) => i.complete && i.naturalWidth === 0).length;
  const loaded = imgs.filter((i) => i.complete && i.naturalWidth > 0).length;
  return {
    phoneProfilePresent: !!phone,
    grungeProfilePresent: !!grunge,
    phoneGridItems: phoneItems,
    imgsTotal: imgs.length, imgsLoaded: loaded, imgsBroken: broken,
    bodyClass: document.body.className,
    runtimeClass: document.querySelector(".rora-verse-runtime")?.className || null,
  };
});
console.log(`=== ${TAG} DOM ===`);
console.log(JSON.stringify(dump, null, 2));
console.log(`=== ${TAG} errors: ${errors.length} ===`);
await browser.close();

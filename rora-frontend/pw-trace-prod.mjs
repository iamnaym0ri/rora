import { chromium } from "playwright";
import fs from "node:fs";

const COOKIE_LINE = fs.readFileSync("/tmp/rora_session.txt", "utf8")
  .split("\n").find((l) => l.startsWith("COOKIE ")).replace("COOKIE ", "").trim();
// format: connect.sid=<value>
const [, cookieValue] = COOKIE_LINE.match(/^connect\.sid=(.+)$/);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
});

// Auth cookie for the production API (cross-site, SameSite=None)
await context.addCookies([{
  name: "connect.sid",
  value: decodeURIComponent(cookieValue),
  domain: "api.rorasocial.com",
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "None",
}]);

const page = await context.newPage();
const netlog = [];
page.on("console", (msg) => {
  const t = msg.type();
  if (t === "error" || t === "warning") console.log(`[console.${t}]`, msg.text());
});
page.on("requestfailed", (req) => {
  console.log("[requestfailed]", req.method(), req.url(), req.failure()?.errorText);
});
page.on("response", async (res) => {
  const url = res.url();
  if (url.includes("/verses/") || url.includes("/subacc")) {
    let body = "";
    try {
      if (url.includes("/posts") || url.includes("/saved") || url.match(/\/subacc\/\d+(\?|$)/)) {
        const txt = await res.text();
        body = txt.slice(0, 300);
      }
    } catch {}
    netlog.push({ status: res.status(), url: url.replace("https://api.rorasocial.com", ""), body });
  }
});

console.log("=== Loading /verse/aesthetics ===");
await page.goto("https://rorasocial.com/verse/aesthetics", { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("goto warn:", e.message));
await page.waitForTimeout(3500);
console.log("URL after load:", page.url());
await page.screenshot({ path: "/tmp/prod-01-verse-load.png" });

// Confirm logged in / runtime present
const runtimeExists = await page.locator(".rora-verse-runtime").count();
console.log("rora-verse-runtime count:", runtimeExists);
const tabbarExists = await page.locator('[data-role="tabbar"]').count();
console.log("phone tabbar count:", tabbarExists);

// Click the "You" tab
const youTab = page.locator('[data-tab="you"]');
if (await youTab.count()) {
  console.log("=== Clicking 'You' tab ===");
  await youTab.first().click();
  await page.waitForTimeout(4000);
} else {
  console.log("!! 'You' tab not found");
}
console.log("URL after You:", page.url());
await page.screenshot({ path: "/tmp/prod-02-profile.png", fullPage: true });

// Inspect profile DOM
const dump = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const prof = q('[data-role="phone-profile"]') || q(".av-phone-profile");
  const grid = q('[data-role="profile-posts-grid"]');
  const empty = q(".av-phone-profile__empty");
  const tabs = q('[data-role="profile-tabs"]');
  const items = document.querySelectorAll(".av-phone-profile-grid__item");
  return {
    profilePresent: !!prof,
    profileMode: prof?.getAttribute("data-profile-mode"),
    privateBlocked: prof?.getAttribute("data-private-blocked"),
    tabsText: tabs?.innerText,
    gridPresent: !!grid,
    gridItemCount: items.length,
    emptyText: empty?.innerText || null,
    profileHTMLsnippet: prof ? prof.innerHTML.slice(0, 0) : null,
  };
});
console.log("=== PROFILE DOM ===");
console.log(JSON.stringify(dump, null, 2));

console.log("=== NETWORK (/verses/) ===");
for (const n of netlog) console.log(n.status, n.url, n.body ? "\n   body: " + n.body : "");

await browser.close();

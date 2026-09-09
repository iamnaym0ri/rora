import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-probe");
const ROUTES = [
  ["dashboard", "/dashboard"], ["queue", "/queue"], ["reports", "/reports"], ["appeals", "/appeals"], ["users", "/users"],
  ["bug-reports", "/bug-reports"], ["feedback", "/feedback"], ["performance", "/performance"], ["transparency", "/transparency"], ["audit", "/audit"],
  ["reservations", "/reservations"], ["backer-codes", "/backer-codes"], ["readiness", "/readiness"], ["support-services", "/support-services"],
  ["control-plane", "/control-plane"], ["operations", "/operations"], ["verses", "/verses"], ["obs-health", "/control-plane/health"],
  ["intel-economics", "/control-plane/intelligence/economics"], ["incidents", "/incidents"], ["automation", "/automation"],
  ["accounts", "/accounts"], ["policy", "/policy"], ["emergency", "/emergency"], ["system", "/system"], ["settings", "/settings"],
];

(async () => {
  const browser = await chromium.launch();
  const out = {};
  for (const tier of ["mod", "admin", "root"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const page = await ctx.newPage();
    await installMock(page, { tier });
    const denied = [], reachable = [];
    let navLinks = null;
    for (const [name, route] of ROUTES) {
      await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => {
        const main = document.querySelector(".portal-main__scroll");
        const h1 = main ? main.querySelector("h1") : null;
        const eyebrow = main ? main.querySelector(".eyebrow") : null;
        return {
          pageHeading: h1 ? h1.textContent.trim() : null,
          eyebrow: eyebrow ? eyebrow.textContent.trim() : null,
          h1Count: document.querySelectorAll("h1").length,
          firstH1InDom: document.querySelector("h1").textContent.trim(),
          navLinks: Array.from(document.querySelectorAll(".portal-nav a")).map((a) => a.textContent.trim()),
        };
      });
      navLinks = r.navLinks;
      (r.pageHeading === "Not authorized" ? denied : reachable).push(name);
      if (tier === "mod" && name === "dashboard") out.headingStructure = { h1Count: r.h1Count, firstH1InDom: r.firstH1InDom, pageHeading: r.pageHeading };
    }
    out[tier] = { navLinkCount: navLinks.length, navLinks, reachable, denied, deniedButLinkedInNav: denied.length };
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, "probes3.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();

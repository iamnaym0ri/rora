import { chromium } from "playwright";
import { installMock, TOKEN } from "./mock.mjs";
const BASE = "http://127.0.0.1:4185";
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const p = await ctx.newPage();
  await installMock(p, { tier: "root" });
  const out = {};
  await p.goto(`${BASE}/p/${TOKEN}/audit`, { waitUntil: "networkidle" }); await p.waitForTimeout(400);
  out.badgeStretch = await p.evaluate(() => {
    const res = [];
    for (const cell of Array.from(document.querySelectorAll(".stacked-cell")).slice(0, 4)) {
      const badge = cell.querySelector(".status-badge");
      if (!badge) continue;
      const bw = badge.getBoundingClientRect().width;
      const span = document.createElement("span");
      span.style.cssText = getComputedStyle(badge).cssText;
      res.push({ label: badge.textContent.trim(), badgeWidthPx: Math.round(bw), parentWidthPx: Math.round(cell.getBoundingClientRect().width), alignSelf: getComputedStyle(badge).alignSelf });
    }
    return res;
  });
  await p.goto(`${BASE}/p/${TOKEN}/transparency`, { waitUntil: "networkidle" }); await p.waitForTimeout(300);
  await p.getByRole("button", { name: /^Generate$/ }).click(); await p.waitForTimeout(600);
  out.transparency = await p.evaluate(() => {
    const t = document.body.innerText;
    return { showsReasonsTrackedCount: /Reasons tracked\s*\n?\s*\d+/.test(t), snippet: (t.match(/Content Actions[\s\S]{0,120}/) || [""])[0].replace(/\s+/g, " ") };
  });
  await p.screenshot({ path: "shots-probe/R1-transparency-generated.png" });
  await p.goto(`${BASE}/p/${TOKEN}/performance`, { waitUntil: "networkidle" }); await p.waitForTimeout(400);
  await p.screenshot({ path: "shots-probe/R2-performance.png" });
  await p.goto(`${BASE}/p/${TOKEN}/control-plane/intelligence/economics`, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
  out.costSeries = await p.evaluate(() => {
    const svg = document.querySelector(".cost-series svg");
    const scale = document.querySelector(".cost-series__scale");
    return { present: !!svg, ariaLabel: svg ? svg.getAttribute("aria-label") : null, xAxisLabels: scale ? scale.innerText.replace(/\s+/g, " ") : null };
  });
  await p.screenshot({ path: "shots-probe/R3-intel-economics-chart.png" });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})();

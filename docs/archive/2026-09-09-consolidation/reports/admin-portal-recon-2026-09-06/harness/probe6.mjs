import { chromium } from "playwright";
import { installMock, TOKEN } from "./mock.mjs";
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const p = await ctx.newPage();
  await installMock(p, { tier: "root" });
  await p.goto(`http://127.0.0.1:4185/p/${TOKEN}/control-plane/intelligence/routing`, { waitUntil: "networkidle" });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((x) => /preview\s*&\s*arm/i.test(x.textContent));
    if (!btn) return { found: false };
    const cs = getComputedStyle(btn);
    return { found: true, className: btn.className, border: cs.borderWidth + " " + cs.borderStyle + " " + cs.borderColor, background: cs.backgroundColor, color: cs.color, text: btn.textContent.trim() };
  });
  console.log(JSON.stringify(r, null, 2));
  await p.screenshot({ path: "shots-probe/R4-intel-routing-arm-button.png", clip: { x: 240, y: 100, width: 900, height: 420 } });
  await b.close();
})();

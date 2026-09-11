// Is the CSSOM actually readable from the deployed page?
//
// auditPanelVisualPolish.mjs resolves hover/focus by walking document.styleSheets.
// If any sheet throws on .cssRules the walk silently yields an empty index and
// every element then reports "no hover, no focus" -- a wrong answer that looks
// exactly like a real finding. This script proves the index is populated and
// shows which selectors actually match a named element.

import "dotenv/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const SLUG = String(process.argv.find((v) => v.startsWith("--slug="))?.split("=")[1] || "secv").trim();
const SECTION = String(process.argv.find((v) => v.startsWith("--section="))?.split("=")[1] || "moderation").trim();

async function main() {
  const baseUrl = String(process.env.PANEL_AUDIT_FRONTEND_URL || "https://rorasocial.com").replace(/\/$/, "");
  const { chromium } = require(resolve(__dirname, "../../rora-frontend/node_modules/@playwright/test"));
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.getByLabel(/Email or Username/i).fill(process.env.AUTH_ACCOUNT_USERNAME);
    await page.getByLabel(/^Password$/i).fill(process.env.AUTH_ACCOUNT_PASSWORD);
    await Promise.all([
      page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 }),
      page.getByRole("button", { name: /^Log in$/i }).click(),
    ]);
    await page.goto(`${baseUrl}/verse/${encodeURIComponent(SLUG)}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.locator('[data-role="verse-command-launcher"]').click({ force: true });
    await page.locator('[data-role="command-panel"]').first().waitFor({ state: "visible", timeout: 15_000 });
    await page.locator(`[data-role="command-panel-section-button"][data-section="${SECTION}"]`)
      .evaluate((element) => element.click());
    await page.waitForTimeout(2_500);

    const report = await page.evaluate(() => {
      const sheets = [...document.styleSheets].map((sheet) => {
        let ruleCount = null;
        let readable = true;
        let error = null;
        try { ruleCount = sheet.cssRules.length; } catch (e) { readable = false; error = String(e.name); }
        return { href: sheet.href, readable, ruleCount, error };
      });

      const hover = [];
      const focus = [];
      const walk = (rules) => {
        for (const rule of rules) {
          if (rule.cssRules) { walk(rule.cssRules); continue; }
          if (!rule.selectorText) continue;
          for (const part of rule.selectorText.split(",")) {
            const selector = part.trim();
            if (/:hover/.test(selector)) hover.push(selector);
            if (/:focus/.test(selector)) focus.push(selector);
          }
        }
      };
      for (const sheet of document.styleSheets) {
        try { walk(sheet.cssRules); } catch { /* unreadable */ }
      }

      const content = document.querySelector('[data-role="command-panel-section-content"]');
      const select = content?.querySelector("select");
      const submit = content?.querySelector(".v-command-panel-control-submit");
      const strip = (s) => s.replace(/:(hover|focus|focus-visible|focus-within|active|disabled)\b/g, "").trim();
      const matching = (node, list) => (node
        ? list.filter((selector) => { try { return node.matches(strip(selector)); } catch { return false; } })
        : []);

      return {
        sheetCount: sheets.length,
        allSheets: sheets,
        unreadableSheets: sheets.filter((s) => !s.readable),
        totalHoverSelectors: hover.length,
        totalFocusSelectors: focus.length,
        selectFocusMatches: matching(select, focus),
        selectHoverMatches: matching(select, hover),
        submitFocusMatches: matching(submit, focus),
        submitHoverMatches: matching(submit, hover),
        panelHoverSample: hover.filter((s) => s.includes("command-panel")).slice(0, 12),
      };
    });

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});

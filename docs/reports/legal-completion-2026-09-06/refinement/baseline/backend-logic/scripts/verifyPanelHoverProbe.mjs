// Ground-truth check for the hover/focus method used by auditPanelVisualPolish.mjs.
//
// That instrument resolves hover and focus from the CSSOM instead of moving a
// pointer over thousands of elements. This script proves the method by doing
// the expensive thing on one section: it reads each interactive element at
// rest, then really hovers it, then really focuses it, and diffs the computed
// style. If the CSSOM answer and the pointer answer disagree anywhere, the
// instrument is wrong and the survey built on it cannot be trusted.

import "dotenv/config";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const SLUG = String(process.argv.find((v) => v.startsWith("--slug="))?.split("=")[1] || "").trim();
const SECTION = String(process.argv.find((v) => v.startsWith("--section="))?.split("=")[1] || "moderation").trim();
if (!SLUG) throw new Error("--slug=<verse-slug> is required");

const WATCHED = [
  "color", "backgroundColor", "borderTopColor", "borderTopWidth", "outlineStyle",
  "outlineWidth", "outlineColor", "boxShadow", "opacity", "textDecorationLine", "transform",
];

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

    const content = page.locator('[data-role="command-panel-section-content"]');
    const handles = await content.locator(
      'button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])',
    ).elementHandles();

    const results = [];
    for (const handle of handles) {
      const box = await handle.boundingBox();
      if (!box) continue;

      await page.mouse.move(1438, 898);
      await page.waitForTimeout(80);
      const rest = await handle.evaluate((element, props) => {
        const style = getComputedStyle(element);
        return Object.fromEntries(props.map((property) => [property, style[property]]));
      }, WATCHED);

      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(220);
      const hovered = await handle.evaluate((element, props) => {
        const style = getComputedStyle(element);
        return { ...Object.fromEntries(props.map((p) => [p, style[p]])), isHover: element.matches(":hover") };
      }, WATCHED);

      await page.mouse.move(1438, 898);
      await page.waitForTimeout(80);
      await handle.evaluate((element) => element.focus());
      await page.waitForTimeout(180);
      const focused = await handle.evaluate((element, props) => {
        const style = getComputedStyle(element);
        return {
          ...Object.fromEntries(props.map((p) => [p, style[p]])),
          isFocus: element.matches(":focus"),
          isFocusVisible: (() => { try { return element.matches(":focus-visible"); } catch { return null; } })(),
        };
      }, WATCHED);
      await handle.evaluate((element) => element.blur());

      const diff = (after) => WATCHED.filter((property) => rest[property] !== after[property])
        .map((property) => `${property}: ${rest[property]} -> ${after[property]}`);

      results.push({
        tag: await handle.evaluate((element) => element.tagName.toLowerCase()),
        text: (await handle.evaluate((element) => String(element.textContent || "").trim().replace(/\s+/g, " "))).slice(0, 48),
        className: await handle.evaluate((element) => (typeof element.className === "string" ? element.className : "")),
        pointerReachedElement: hovered.isHover,
        hoverChanged: diff(hovered),
        focusReachedElement: focused.isFocus,
        focusVisible: focused.isFocusVisible,
        focusChanged: diff(focused),
      });
    }

    const noHover = results.filter((row) => row.pointerReachedElement && row.hoverChanged.length === 0);
    const noFocus = results.filter((row) => row.focusReachedElement && row.focusChanged.length === 0);
    process.stdout.write(`${JSON.stringify({
      slug: SLUG,
      section: SECTION,
      probed: results.length,
      pointerConfirmedNoHoverChange: noHover.length,
      focusConfirmedNoFocusChange: noFocus.length,
      results,
    }, null, 2)}\n`);
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});

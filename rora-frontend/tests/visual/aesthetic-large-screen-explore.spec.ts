// Exploratory DOM/visual probe for the desktop + tablet Aesthetic Verse.
// Not a regression test: it renders the live payload through the mock,
// screenshots the surfaces, and prints a DOM outline so the refinement
// pass can target real selectors.

import { expect, test, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
import { waitForAppReady } from "./helpers";
import { mockAestheticLargeScreen, DESKTOP_ROOT } from "./aestheticLargeScreenMock";

const OUT = process.env.AES_CAPTURE_DIR || path.resolve(HERE, "../../test-results/aesthetic-explore");

test.beforeAll(() => { fs.mkdirSync(OUT, { recursive: true }); });

async function outline(page: Page, rootSelector = ".verse-surface", maxDepth = 6) {
  return page.evaluate(({ rootSelector, maxDepth }) => {
    const lines: string[] = [];
    const root = document.querySelector(rootSelector);
    if (!root) return `NO ${rootSelector}`;
    const walk = (el: Element, depth: number) => {
      if (depth > maxDepth) return;
      const tag = el.tagName.toLowerCase();
      const cls = (el.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 4).join(".");
      const aria = el.getAttribute("aria-label");
      const role = el.getAttribute("role");
      const text = el.children.length === 0 ? (el.textContent || "").trim().slice(0, 40) : "";
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      lines.push(`${"  ".repeat(depth)}${tag}${cls ? "." + cls : ""}${aria ? ` [aria=${aria}]` : ""}${role ? ` [role=${role}]` : ""}${text ? ` "${text}"` : ""} (${Math.round(r.width)}x${Math.round(r.height)})`);
      let n = 0;
      for (const child of Array.from(el.children)) {
        if (n++ > 18) { lines.push(`${"  ".repeat(depth + 1)}…`); break; }
        walk(child, depth + 1);
      }
    };
    walk(root, 0);
    return lines.join("\n");
  }, { rootSelector, maxDepth });
}

async function classList(page: Page, rootSelector: string) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return `NO ${sel}`;
    const set = new Set<string>();
    root.querySelectorAll("*").forEach((el) => (el.getAttribute("class") || "").split(/\s+/).forEach((c) => c && set.add(c)));
    return Array.from(set).sort().join(" ");
  }, rootSelector);
}

function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_REFUSED/.test(m.text())) errors.push(`console: ${m.text().slice(0, 240)}`); });
  return errors;
}

async function dump(page: Page, name: string, rootSelector: string, depth = 8, errors: string[] = []) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  const text = await outline(page, rootSelector, depth);
  const classes = await classList(page, rootSelector);
  fs.writeFileSync(path.join(OUT, `${name}-outline.txt`), `${text}\n\n--- classes ---\n${classes}\n\n--- errors ---\n${errors.join("\n")}`);
}

async function openDesktop(page: Page, route = "feed") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.goto(`/verse/aesthetics/${route}`, { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await page.waitForTimeout(500);
}

test("desktop feed outline @1440x900", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await dump(page, "desktop-feed-1440x900", ".verse-surface", 6, errors);
  const buttons = await page.evaluate(() => Array.from(document.querySelectorAll(".verse-surface button, .verse-surface a, .verse-surface [role=button]")).map((b) => {
    const r = b.getBoundingClientRect();
    return `${b.tagName.toLowerCase()}.${(b.getAttribute("class") || "").split(/\s+/).slice(0, 3).join(".")} aria=${b.getAttribute("aria-label") || ""} title=${b.getAttribute("title") || ""} text=${(b.textContent || "").trim().slice(0, 30)} @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
  }).join("\n"));
  fs.writeFileSync(path.join(OUT, "desktop-feed-buttons.txt"), buttons);
  expect(errors.filter((e) => e.startsWith("pageerror"))).toEqual([]);
});

test("desktop tracker widget outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await dump(page, "desktop-tracker-widget", ".v-lobby-trackerSlot", 9, errors);
});

test("desktop explore outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button[title='Explore']").first().click({ timeout: 5000 });
  await page.waitForTimeout(800);
  await dump(page, "desktop-explore", ".region-center", 8, errors);
});

test("desktop post focus outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("article.feed-card").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-post-focus", ".region-center", 9, errors);
});

test("desktop profile outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator(".v-nav-right .card.button-style").first().click({ timeout: 5000 });
  await page.waitForTimeout(1200);
  await dump(page, "desktop-profile", ".region-right", 9, errors);
});

test("desktop profile expanded outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator(".v-nav-right .card.button-style").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  const expand = page.locator(".aprof__iconBtn, .aprof__btn").first();
  await expand.click({ timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(900);
  await dump(page, "desktop-profile-expanded", ".v-overlay-root, .region-center", 9, errors);
});

test("desktop tracker overlay outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator(".atrk-openBtn").first().click({ timeout: 5000 });
  await page.waitForTimeout(1000);
  await dump(page, "desktop-tracker-overlay", ".v-overlay-root", 9, errors);
});

test("desktop composer outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button[title='Post']").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-composer", ".v-overlay-root", 9, errors);
});

test("desktop activity outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button[aria-label='activity']").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-activity", ".v-overlay-root", 9, errors);
});

test("desktop user overlay outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button.fc-user").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-user-overlay", ".v-overlay-root, .region-right", 9, errors);
});

test("desktop chat room outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button.v-lobby-roomMain").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-chat-room", ".verse-surface", 8, errors);
});

test("desktop private messages outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page);
  await page.locator("button.v-lobby-roomMain:has-text('Private Messages')").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "desktop-private-messages", ".verse-surface", 8, errors);
});

test("desktop messages route outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page, "messages");
  await dump(page, "desktop-messages-route", ".verse-surface", 8, errors);
});

test("desktop settings outline", async ({ page }) => {
  const errors = watch(page);
  await openDesktop(page, "settings");
  await dump(page, "desktop-settings", ".verse-surface", 8, errors);
});

test("tablet feed outline @820x1180", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = watch(page);
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, ".verse-surface.is-aesthetic-tablet");
  await dump(page, "tablet-feed-820x1180", "body", 7, errors);
  await context.close();
});

test("tablet discovery drawer + hide menu @820x1180", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = watch(page);
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, ".verse-surface.is-aesthetic-tablet");
  await page.locator(".aest-tablet-feed-fab").first().click({ timeout: 5000 });
  await page.waitForTimeout(700);
  await dump(page, "tablet-drawer-820x1180", "body", 7, errors);
  await context.close();
});

test("tablet tracker rail @820x1180", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = watch(page);
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, ".verse-surface.is-aesthetic-tablet");
  await page.locator(".aest-tablet-tracker-rail__button").first().click({ timeout: 5000 });
  await page.waitForTimeout(900);
  await dump(page, "tablet-tracker-rail-820x1180", "body", 7, errors);
  await context.close();
});

test("tablet landscape feed @1180x820", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = watch(page);
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, ".verse-surface.is-aesthetic-tablet");
  await dump(page, "tablet-feed-1180x820", "body", 7, errors);
  await context.close();
});

for (const section of ["explore", "messages", "board", "profile"]) {
  test(`tablet ${section} outline @820x1180`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = watch(page);
    await mockAestheticLargeScreen(page, { unreadCount: 3 });
    await page.goto(`/verse/aesthetics/${section}`, { waitUntil: "commit" });
    await waitForAppReady(page, ".verse-surface.is-aesthetic-tablet");
    await dump(page, `tablet-${section}-820x1180`, "body", 7, errors);
    await context.close();
  });
}

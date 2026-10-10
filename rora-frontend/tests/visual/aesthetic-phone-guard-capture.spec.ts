// Protected-phone capture matrix (2026-10-09 refinement).
//
// Not a regression test. Captures the Aesthetic PHONE surfaces, through the
// unchanged Phase 7 mock, so the before/after trees can be pixel-compared to
// prove the desktop/tablet refinement did not reach the phone. The surfaces,
// fixtures and viewports are identical on both sides; only the source tree
// differs. Output: AES_CAPTURE_DIR/<AES_CAPTURE_LABEL>/<project>/phone--*.png

import { test, expect, Browser, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForAppReady, stabilizeForScreenshot } from "./helpers";
import { mockAestheticPhonePhase7 } from "./aestheticPhonePhase7Mock";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LABEL = process.env.AES_CAPTURE_LABEL || "scratch";
const OUT_ROOT = process.env.AES_CAPTURE_DIR || path.resolve(HERE, "../../test-results/aesthetic-captures");
const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

const PHONE_VIEWPORTS = [
  { width: 360, height: 800, tag: "phone-360x800" },
  { width: 390, height: 844, tag: "phone-390x844" },
  { width: 430, height: 932, tag: "phone-430x932" },
  { width: 599, height: 900, tag: "edge-phone-599x900" },
];

// A landscape phone (844x390) is wider than 600px and therefore takes the
// tablet branch today. It is captured so that behaviour is proven unchanged.
const LANDSCAPE_PHONE = { width: 844, height: 390, tag: "phone-landscape-844x390" };

function outDir(project: string) {
  const dir = path.join(OUT_ROOT, LABEL, project);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function shot(page: Page, project: string, tag: string, surface: string, fullPage = false) {
  await stabilizeForScreenshot(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir(project), `${tag}--${surface}.png`), fullPage, animations: "disabled" });
}

async function safely(fn: () => Promise<void>) {
  try { await fn(); } catch { /* recorded by the missing capture */ }
}

async function phoneMatrix(browser: Browser, project: string, vp: { width: number; height: number; tag: string }) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: project !== "firefox", deviceScaleFactor: 2 });
  const page = await context.newPage();
  try {
    await mockAestheticPhonePhase7(page, { unreadCount: 3 });

    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.waitForTimeout(500);
    await shot(page, project, vp.tag, "feed");
    await shot(page, project, vp.tag, "feed-full", true);

    await safely(async () => {
      await page.locator(`${PHONE_ROOT} [data-role="feed-card"]`).first().click({ timeout: 5000 });
      await expect(page.locator(`${PHONE_ROOT} [data-role="phone-post-focus"]`)).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(600);
      await shot(page, project, vp.tag, "post-focus");
    });

    await page.goto("/verse/aesthetics/explore", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.waitForTimeout(500);
    await shot(page, project, vp.tag, "explore");

    await page.goto("/verse/aesthetics/compose", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.waitForTimeout(500);
    await shot(page, project, vp.tag, "compose");
    await safely(async () => {
      await page.locator('[data-role="visibility-toggle"]').first().click({ timeout: 3000 });
      await page.waitForTimeout(500);
      await shot(page, project, vp.tag, "compose-visibility-sheet");
    });

    await page.goto("/verse/aesthetics/messages", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.waitForTimeout(500);
    await shot(page, project, vp.tag, "messages");
    await safely(async () => {
      await page.locator(`${PHONE_ROOT} [data-role="phone-messages-segments"] [data-segment="rooms"]`).first().click({ timeout: 3000 });
      await page.locator(`${PHONE_ROOT} [data-role="phone-room-row"]`).first().click({ timeout: 3000 });
      await page.waitForTimeout(700);
      await shot(page, project, vp.tag, "messages-room");
    });

    await page.goto("/verse/aesthetics/profile", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.waitForTimeout(500);
    await shot(page, project, vp.tag, "profile");
    await shot(page, project, vp.tag, "profile-full", true);
    await safely(async () => {
      await page.locator(`${PHONE_ROOT} [data-role="profile-tabs"] button`, { hasText: "Boards" }).first().click({ timeout: 3000 });
      await page.waitForTimeout(500);
      await shot(page, project, vp.tag, "profile-boards");
    });

    for (const surface of ["boards", "tracker", "settings", "activity"]) {
      await page.goto(`/verse/aesthetics/${surface}`, { waitUntil: "commit" });
      await waitForAppReady(page, PHONE_ROOT);
      await page.waitForTimeout(600);
      await shot(page, project, vp.tag, surface);
    }
  } finally {
    await context.close();
  }
}

test.describe("aesthetic phone guard capture", () => {
  test.describe.configure({ mode: "default", timeout: 420_000 });
  for (const vp of PHONE_VIEWPORTS) {
    test(`phone ${vp.tag}`, async ({ browser }, testInfo) => {
      test.setTimeout(240_000);
      await phoneMatrix(browser, testInfo.project.name, vp);
    });
  }
  test(`landscape ${LANDSCAPE_PHONE.tag}`, async ({ browser }, testInfo) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: LANDSCAPE_PHONE.width, height: LANDSCAPE_PHONE.height }, hasTouch: true, isMobile: testInfo.project.name !== "firefox", deviceScaleFactor: 2 });
    const page = await context.newPage();
    try {
      await mockAestheticPhonePhase7(page, { unreadCount: 3 });
      for (const surface of ["feed", "explore", "messages", "profile"]) {
        await page.goto(`/verse/aesthetics/${surface}`, { waitUntil: "commit" });
        await waitForAppReady(page, ".verse-surface, " + PHONE_ROOT);
        await page.waitForTimeout(600);
        await shot(page, testInfo.project.name, LANDSCAPE_PHONE.tag, surface);
      }
    } finally {
      await context.close();
    }
  });
});

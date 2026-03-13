import { devices, expect, test } from "@playwright/test";
import {
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

const TABLET_USER_AGENT = devices["iPad Pro 11"].userAgent;

const TABLET_VIEWPORTS = [
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
];

const SECTION_CASES = [
  {
    key: "feed",
    label: "Feed",
    prefix: "tablet-feed",
    prepare: async (page) => {
      const fab = page.getByRole("button", { name: "Open Friends Corner" });
      await expect(fab).toBeVisible({ timeout: 20000 });
      await fab.click();
      await expect(page.locator(".main-friends-corner.is-tablet-open")).toBeVisible({ timeout: 20000 });
      await expect(page.locator(".main-top-chrome[data-section='feed'] .main-top-create-btn")).toBeHidden();
      await expectBackdropBlur(page, [".main-friends-corner", ".main-top-left"]);
    },
  },
  {
    key: "messages",
    label: "Messages",
    prefix: "tablet-messages",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Messages" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages", { timeout: 20000 });
    },
  },
  {
    key: "verses",
    label: "Verse Hub",
    prefix: "tablet-verses",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Verse Hub" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Verse Hub", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-verse-recommendation-column", ".main-top-left"]);
    },
  },
  {
    key: "overview",
    label: "Overview",
    prefix: "tablet-overview",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Overview" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Overview", { timeout: 20000 });
    },
  },
  {
    key: "profile",
    label: "Profile",
    prefix: "tablet-profile",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Profile" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Profile", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-profile-activity-card", ".main-top-left"]);
    },
  },
];

test.describe("visual-tablet-layout", () => {
  for (const viewport of TABLET_VIEWPORTS) {
    for (const sectionCase of SECTION_CASES) {
      test(`${sectionCase.key}-${viewport.width}x${viewport.height}`, async ({ browser }) => {
        const context = await browser.newContext({
          viewport,
          hasTouch: true,
          isMobile: true,
          deviceScaleFactor: 2,
          userAgent: TABLET_USER_AGENT,
        });
        const page = await context.newPage();

        try {
          await mockAuthenticatedApi(page);
          await page.goto("/app");
          await waitForAppReady(page, ".main-shell-root");
          await sectionCase.prepare(page);

          await expect(page).toHaveScreenshot(snapshotName(sectionCase.prefix, viewport.width, viewport.height), {
            fullPage: true,
            animations: "disabled",
          });
        } finally {
          await context.close();
        }
      });
    }
  }
});

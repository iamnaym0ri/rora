import { expect, test, type Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import { openReader } from "../../../../../rora-frontend/tests/visual/reader-stabilization.fixture";
import fs from "node:fs";
import path from "node:path";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(HERE, "states");

async function capture(page: Page, name: string) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
}

test("primary Reader destinations and overlays", async ({ page }) => {
  await openReader(page, { width: 1280, height: 860 }, "owner");
  await capture(page, "archive-owner-1280");

  await page.locator(".rd-nav").getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved works", exact: true }).first()).toBeVisible();
  await capture(page, "saved-owner-1280");

  await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
  await expect(page.getByRole("heading", { name: "References", exact: true })).toBeVisible();
  await capture(page, "references-owner-1280");

  await page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true }).click();
  await expect(page.getByRole("heading", { name: "E. Marchetti", exact: true })).toBeVisible();
  await capture(page, "curator-owner-1280");

  await page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Archived works", exact: true }).first()).toBeVisible();
  await capture(page, "archived-owner-1280");

  await page.locator(".rd-nav").getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("button", { name: "New work", exact: true }).click();
  await expect(page.locator('[data-role="reader-composer"]')).toBeVisible();
  await capture(page, "composer-create-owner-1280");
});

test("member profile and work discussion", async ({ page }) => {
  await openReader(page, { width: 1280, height: 860 }, "member");
  await page.locator(".rd-nav").getByRole("button", { name: "Profile", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Reader Guest" })).toBeVisible();
  await capture(page, "profile-member-1280");
  await page.getByRole("button", { name: "Close Reader Guest" }).click();

  await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
  await expect(page.locator('[data-role="reader-discussion"]')).toBeVisible();
  await capture(page, "work-discussion-member-1280");
  await page.getByRole("button", { name: "Focus", exact: true }).click();
  await expect(page.locator('[data-role="reader-view"]')).toHaveAttribute("aria-modal", "true");
  await capture(page, "focus-member-1280");
});

test("phone recomposition for secondary destination and composer", async ({ page }) => {
  await openReader(page, { width: 390, height: 844 }, "owner");
  await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
  await capture(page, "references-owner-390");
  await page.locator(".rd-nav").getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("button", { name: "New work", exact: true }).click();
  await capture(page, "composer-create-owner-390");
});

test("dependency, empty, scoped-failure, and fatal states", async ({ page }) => {
  await openReader(page, { width: 1440, height: 900 }, "owner", { holdWorks: true });
  await capture(page, "archive-loading-1440");

  await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true });
  await capture(page, "archive-empty-1440");

  await openReader(page, { width: 1440, height: 900 }, "owner", { worksFail: true });
  await capture(page, "archive-works-failure-1440");

  await openReader(page, { width: 1440, height: 900 }, "owner", { runtimeFail: true, emptyWorks: true });
  await capture(page, "archive-runtime-failure-1440");
});

test("compact mast navigation content geometry", async ({ page }) => {
  const frames = [];
  for (const width of [390, 320]) {
    await openReader(page, { width, height: 844 }, "owner");
    frames.push(await page.locator(".rd-nav").evaluate((nav, frameWidth) => {
      const title = document.querySelector(".rd-chrome .nm") as HTMLElement;
      const actions = document.querySelector(".rd-chrome .rd-mast-acts") as HTMLElement;
      const titleBox = title.getBoundingClientRect();
      const actionBox = actions.getBoundingClientRect();
      const buttons = Array.from(nav.querySelectorAll("button")).map((node) => {
        const element = node as HTMLElement;
        const rect = element.getBoundingClientRect();
        return {
          text: String(element.textContent || "").trim(),
          left: rect.left,
          right: rect.right,
          width: rect.width,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          contentOverflows: element.scrollWidth > element.clientWidth + 1,
        };
      });
      return {
        width: frameWidth,
        navClientWidth: (nav as HTMLElement).clientWidth,
        navScrollWidth: (nav as HTMLElement).scrollWidth,
        title: {
          text: String(title.textContent || "").trim(),
          left: titleBox.left,
          right: titleBox.right,
          clientWidth: title.clientWidth,
          scrollWidth: title.scrollWidth,
          clipped: title.scrollWidth > title.clientWidth + 1,
          overlapsActions: titleBox.right > actionBox.left + 1,
        },
        actions: { left: actionBox.left, right: actionBox.right, width: actionBox.width },
        buttons,
        overflowingLabels: buttons.filter((entry) => entry.contentOverflows).map((entry) => entry.text),
      };
    }, width));
  }
  fs.writeFileSync(path.join(HERE, "phone-nav-geometry.json"), `${JSON.stringify({ frames }, null, 2)}\n`);
});

test.describe("coarse-pointer compact mast geometry", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("records label containment inside coarse touch targets", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "owner");
    const measurement = await page.locator(".rd-nav").evaluate((nav) => {
      const title = document.querySelector(".rd-chrome .nm") as HTMLElement;
      const actions = document.querySelector(".rd-chrome .rd-mast-acts") as HTMLElement;
      const titleBox = title.getBoundingClientRect();
      const actionBox = actions.getBoundingClientRect();
      const buttons = Array.from(nav.querySelectorAll("button")).map((node) => {
        const element = node as HTMLElement;
        const rect = element.getBoundingClientRect();
        return {
          text: String(element.textContent || "").trim(),
          width: rect.width,
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
          contentOverflows: element.scrollWidth > element.clientWidth + 1,
        };
      });
      return {
        coarse: window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches,
        navClientWidth: (nav as HTMLElement).clientWidth,
        navScrollWidth: (nav as HTMLElement).scrollWidth,
        title: {
          text: String(title.textContent || "").trim(),
          left: titleBox.left,
          right: titleBox.right,
          clientWidth: title.clientWidth,
          scrollWidth: title.scrollWidth,
          clipped: title.scrollWidth > title.clientWidth + 1,
          overlapsActions: titleBox.right > actionBox.left + 1,
        },
        actions: { left: actionBox.left, right: actionBox.right, width: actionBox.width },
        buttons,
        overflowingLabels: buttons.filter((entry) => entry.contentOverflows).map((entry) => entry.text),
      };
    });
    fs.writeFileSync(path.join(HERE, "phone-nav-coarse-geometry.json"), `${JSON.stringify(measurement, null, 2)}\n`);
    await capture(page, "archive-owner-coarse-390");
  });
});

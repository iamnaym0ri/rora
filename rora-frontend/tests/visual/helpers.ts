import { expect, Page } from "@playwright/test";

export const DESKTOP_VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
  { width: 3840, height: 2160 },
];

export async function mockUnauthenticatedApi(page: Page) {
  await page.route("**/rora/main/me", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ message: "not authed" }),
    });
  });
}

export async function mockAuthenticatedApi(page: Page) {
  await page.route("**/rora/main/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();

    if (path.endsWith("/rora/main/csrf")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "visual-csrf-token" }) });
    }

    if (path.endsWith("/rora/main/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: 1001,
            username: "visual_user",
            display_name: "Visual User",
            profile_picture: "",
          },
        }),
      });
    }

    if (path.endsWith("/rora/main/legal/consent-status")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          acceptedAll: true,
          requiredVersions: { terms: "current", privacy: "current" },
          acceptedTerms: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" },
          acceptedPrivacy: { isCurrent: true, version: "current", acceptedAt: "2026-01-01T00:00:00.000Z" },
        }),
      });
    }

    if (path.endsWith("/rora/main/verses/metadata")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ metadata: {} }) });
    }

    if (path.includes("/rora/main/inbox")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ events: [], unreadCount: 0, hasMore: false, nextCursor: null }),
      });
    }

    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }

    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  await page.route("**/verses/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method().toUpperCase();

    if (!path.startsWith("/verses/")) {
      return route.continue();
    }

    if (path.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: 501 }) });
    }

    if (path.includes("/verses/enter/")) {
      const routePayload = {
        id: 501,
        layout: { type: "grid", gap: "12px", padding: "16px", leftWidth: "280px", rightWidth: "340px" },
        regions: { topbar: true, left: true, center: true, right: true },
        features: [],
      };

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: {
            id: 501,
            key: "aesthetics",
            routes: {
              feed: routePayload,
              messages: routePayload,
              profile: routePayload,
              settings: routePayload,
            },
          },
          subAcc: {
            id: 9001,
            versetype: "aesthetics",
            username: "visual_user",
          },
        }),
      });
    }

    if (path.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }

    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }

    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

export async function stabilizeForScreenshot(page: Page) {
  await page.addStyleTag({
    content: `
      *,
      *::before,
      *::after {
        animation-duration: 0ms !important;
        animation-delay: 0ms !important;
        transition-duration: 0ms !important;
        transition-delay: 0ms !important;
        caret-color: transparent !important;
      }
    `,
  });
}

export async function waitForAppReady(page: Page, selector: string) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(selector).first()).toBeVisible({ timeout: 120000 });
  await stabilizeForScreenshot(page);
}

export async function expectBackdropBlur(page: Page, selector: string | string[]) {
  const selectors = Array.isArray(selector) ? selector : [selector];
  const diagnostics = [];

  for (const candidate of selectors) {
    const locator = page.locator(candidate).first();

    try {
      await expect(locator).toBeVisible({ timeout: 5000 });
    } catch {
      diagnostics.push(`${candidate}:not-visible`);
      continue;
    }

    const computedBackdrop = await locator.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return `${style.backdropFilter || ""} ${style.webkitBackdropFilter || ""}`.trim();
    });

    if (computedBackdrop.toLowerCase().includes("blur")) return;
    diagnostics.push(`${candidate}:${computedBackdrop || "<empty>"}`);
  }

  throw new Error(`Backdrop blur missing for selectors: ${diagnostics.join(", ")}`);
}

export function snapshotName(prefix: string, width: number, height: number) {
  return `${prefix}-${width}x${height}.png`;
}

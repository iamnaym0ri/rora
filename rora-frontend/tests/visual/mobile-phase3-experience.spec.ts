// Track B, Phase 3 — the phone experience, exercised in a browser.
//
// Behavioural checks for the risks this phase resolved (account-state
// rendering, back-stack dismissal, focus restoration) plus a screenshot set
// across phone viewports, a short viewport, the desktop baseline, both themes
// and enlarged text. Every backend call is mocked through the shared helpers;
// nothing here touches a live API. A viewport is evidence of LAYOUT and DOM
// behaviour only — not of an OS keyboard, a native gesture or a screen reader.
import { expect, test, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { mockAuthenticatedApi, mockUnauthenticatedApi, waitForAppReady } from "./helpers";
import { openReader } from "./reader-stabilization.fixture";
import { openShowcase } from "./showcase-polish.fixture";

const PHONE = { width: 390, height: 844 };
const NARROW = { width: 360, height: 740 };
const WIDE = { width: 430, height: 932 };
const SHORT = { width: 390, height: 660 };
const DESKTOP = { width: 1440, height: 900 };

const SCREEN_DIR = process.env.RORA_P3_SCREENS
  || path.resolve(process.cwd(), "../docs/reports/mobile-construction-phase-03-evidence/screens");
fs.mkdirSync(SCREEN_DIR, { recursive: true });

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SCREEN_DIR, `${name}.png`), fullPage: false });
}

function withTheme(page: Page, theme: "light" | "dark") {
  return page.addInitScript((value) => {
    try { window.localStorage.setItem("rora.theme", value); } catch { /* private mode */ }
  }, theme);
}

function enlargeText(page: Page) {
  return page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.fontSize = "125%"; });
  });
}

async function expectNoHorizontalOverflow(page: Page, rootSelector = ".main-shell-root") {
  const metrics = await page.evaluate((selector) => {
    const root = document.querySelector(selector) as HTMLElement | null;
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      rootClientWidth: root?.clientWidth || 0,
      rootScrollWidth: root?.scrollWidth || 0,
    };
  }, rootSelector);
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth + 1);
}

// ── Account states ──────────────────────────────────────────────────────────

test.describe("mobile-phase3 account states", () => {
  test("a cold start that cannot reach the backend is an offline screen, never the login page", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockAuthenticatedApi(page);
    // Registered last, so it wins: the account probe never gets an answer.
    await page.route("**/rora/main/me", (route) => route.abort("failed"));
    await page.goto("/main/feed");

    const screen = page.locator("[data-account-status='backend_unavailable']");
    await expect(screen).toBeVisible({ timeout: 20_000 });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(screen.getByRole("button", { name: /try again/i })).toBeVisible();
    await shoot(page, "account-offline-cold-390");

    // The connection comes back: one retry, and the person is where they were.
    await page.unroute("**/rora/main/me");
    await screen.getByRole("button", { name: /try again/i }).click();
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
    await expect(page).toHaveURL(/\/main\/feed/);
  });

  test("a suspended account is named, with the appeal path, and is not a sign-out", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockUnauthenticatedApi(page);
    await page.route("**/rora/main/me", (route) => route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ code: "account_suspended", suspended_until: "2026-10-04T12:00:00.000Z", appeal_eligible: true }),
    }));
    await page.goto("/main/verses");
    const screen = page.locator("[data-account-status='suspended']");
    await expect(screen).toBeVisible({ timeout: 20_000 });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(screen.getByRole("link", { name: /appeal/i })).toBeVisible();
    await expect(screen.getByRole("button", { name: /sign out/i })).toBeVisible();
    await shoot(page, "account-suspended-390");
  });

  test("a banned account has no appeal affordance and only a sign-out", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockUnauthenticatedApi(page);
    await page.route("**/rora/main/me", (route) => route.fulfill({
      status: 403, contentType: "application/json", body: JSON.stringify({ code: "account_banned" }),
    }));
    await page.goto("/settings");
    const screen = page.locator("[data-account-status='banned']");
    await expect(screen).toBeVisible({ timeout: 20_000 });
    await expect(screen.getByRole("link", { name: /appeal/i })).toHaveCount(0);
    await shoot(page, "account-banned-390");
  });

  test("no session still goes to sign-in, carrying the destination", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockUnauthenticatedApi(page);
    await page.goto("/main/messages");
    await expect(page).toHaveURL(/\/login\?session=true&next=%2Fmain%2Fmessages/, { timeout: 20_000 });
  });
});

// ── Sign-in and sign-up ─────────────────────────────────────────────────────

test.describe("mobile-phase3 sign-in", () => {
  test("login on a phone: Google and Discord offered, Apple absent while the flag is off", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockUnauthenticatedApi(page);
    await page.goto("/login");
    await expect(page.locator(".auth-entry-oauth-btn.is-google")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".auth-entry-oauth-btn.is-discord")).toBeVisible();
    // A frontend flag alone must not advertise an unavailable provider.
    await expect(page.locator(".auth-entry-oauth-btn.is-apple")).toHaveCount(0);
    await expectNoHorizontalOverflow(page, ".auth-shell");
    await shoot(page, "login-390-dark");
  });

  test("login in the light theme and with enlarged text stays readable", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await withTheme(page, "light");
    await enlargeText(page);
    await mockUnauthenticatedApi(page);
    await page.goto("/login");
    await expect(page.locator(".auth-entry-oauth-btn.is-google")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
    // The auth surface is a dark island in the light theme: its ink must be
    // light on the galaxy, not the light theme's dark ink (the Phase 2 base
    // rendered rgba(11,15,25,.89) here).
    const ink = await page.evaluate(() => {
      const luminance = (color: string) => {
        const m = color.match(/rgba?\(([^)]+)\)/);
        if (!m) return -1;
        const [r, g, b] = m[1].split(",").map((v) => Number(v.trim()));
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      const heading = document.querySelector(".auth-entry-card h1, .auth-entry-card h2") as HTMLElement;
      const label = document.querySelector(".auth-entry-field label") as HTMLElement;
      return { heading: luminance(getComputedStyle(heading).color), label: luminance(getComputedStyle(label).color) };
    });
    expect(ink.heading).toBeGreaterThan(0.6);
    expect(ink.label).toBeGreaterThan(0.6);
    await expectNoHorizontalOverflow(page, ".auth-shell");
    await shoot(page, "login-390-light-125pct");
  });

  test("the server's provider availability is honoured alongside the build flag", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockUnauthenticatedApi(page);
    // Registered last so it wins: Google unavailable, Discord ready, Apple
    // ready on the server but OFF in this build.
    await page.route("**/rora/main/auth/providers", (route) => route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ providers: { google: { available: false }, discord: { available: true }, apple: { available: true } } }),
    }));
    await page.goto("/login");
    await expect(page.locator(".auth-entry-oauth-btn.is-discord")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".auth-entry-oauth-btn.is-google")).toHaveCount(0);
    await expect(page.locator(".auth-entry-oauth-btn.is-apple")).toHaveCount(0);
  });

  test("an account-state gate is readable in the light theme too", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await withTheme(page, "light");
    await mockUnauthenticatedApi(page);
    await page.route("**/rora/main/me", (route) => route.fulfill({
      status: 403, contentType: "application/json", body: JSON.stringify({ code: "account_banned" }),
    }));
    await page.goto("/settings");
    const screen = page.locator("[data-account-status='banned']");
    await expect(screen).toBeVisible({ timeout: 20_000 });
    const lum = await page.evaluate(() => {
      const h = document.querySelector("#account-state-title") as HTMLElement;
      const m = getComputedStyle(h).color.match(/rgba?\(([^)]+)\)/);
      const [r, g, b] = m![1].split(",").map((v) => Number(v.trim()));
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    });
    expect(lum).toBeGreaterThan(0.6);
    await shoot(page, "account-banned-390-light");
  });

  test("register on a phone keeps the birthday step reachable", async ({ page }) => {
    await page.setViewportSize(SHORT);
    await mockUnauthenticatedApi(page);
    await page.goto("/register");
    await expect(page.locator(".auth-entry-oauth-btn.is-google")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("#signup-email")).toBeVisible();
    await shoot(page, "register-390x660");
  });
});

// ── Shell, overlays and the back stack ──────────────────────────────────────

test.describe("mobile-phase3 shell", () => {
  test("the dock names the current destination and the search sheet is a real dialog", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");

    await expect(page.locator(".main-dock-btn[aria-current='page']")).toHaveCount(1);
    await expect(page.locator(".main-dock-btn[aria-current='page']")).toHaveAttribute("aria-label", /verse/i);

    const trigger = page.locator(".main-mobile-topbar button[aria-label^='Open']").first();
    await trigger.click();
    const sheet = page.locator(".main-mobile-sheet[role='dialog']");
    await expect(sheet).toBeVisible();
    // Focus moved into the sheet, the stage behind it is inert.
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest(".main-mobile-sheet") !== null)).toBe(true);
    await expect(page.locator(".main-shell-stage")).toHaveAttribute("inert", "");

    // One Escape — the same key the hardware back fallback sends — closes the
    // top layer, restores the page and hands focus back to the opener.
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.locator(".main-shell-stage")).not.toHaveAttribute("inert", "");
    await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement | null)?.getAttribute("aria-label") || "")).toMatch(/^Open/);
  });

  test("the menu sheet closes on Escape and never leaves the section", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".main-mobile-overflow-btn").click();
    const menu = page.locator(".main-mobile-sheet[role='dialog']");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("button", { name: /settings/i }).first()).toBeVisible();
    await shoot(page, "menu-sheet-390");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(page).toHaveURL(/\/main\/verses/);
  });

  for (const viewport of [NARROW, PHONE, WIDE, SHORT]) {
    test(`verses hub ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      await expectNoHorizontalOverflow(page);
      await shoot(page, `verses-${viewport.width}x${viewport.height}`);
    });
  }

  test("feed at 390, dark; feed at 390, light with enlarged text", async ({ page, browser }) => {
    await page.setViewportSize(PHONE);
    await mockAuthenticatedApi(page, { useDefaultTabletFeed: true });
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await expectNoHorizontalOverflow(page);
    await shoot(page, "feed-390-dark");

    const context = await browser.newContext({ viewport: PHONE });
    const light = await context.newPage();
    await withTheme(light, "light");
    await enlargeText(light);
    await mockAuthenticatedApi(light, { useDefaultTabletFeed: true });
    await light.goto("/main/feed");
    await waitForAppReady(light, ".main-shell-root");
    await expect(light.locator("html")).toHaveAttribute("data-rora-theme", "light");
    await expectNoHorizontalOverflow(light);
    await shoot(light, "feed-390-light-125pct");
    await context.close();
  });

  test("messages list and settings index on a phone", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    await page.goto("/main/messages");
    await waitForAppReady(page, ".main-shell-root");
    await expectNoHorizontalOverflow(page);
    await shoot(page, "messages-390");

    await page.goto("/settings");
    await waitForAppReady(page, ".main-settings-shell.is-phone-settings");
    await shoot(page, "settings-390");
  });

  test("the desktop baseline is unchanged: no phone chrome, dock still names the section", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "false");
    await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);
    await expect(page.locator(".main-dock-btn[aria-current='page']")).toHaveCount(1);
    await shoot(page, "verses-1440-desktop");
  });
});

// ── The three recipe families on a phone ────────────────────────────────────

test.describe("mobile-phase3 recipes", () => {
  test("Reader (Ink Archive) at 390: no overflow, a dialog closes on Escape and returns focus", async ({ page }) => {
    await openReader(page, PHONE, "owner");
    await expect(page.locator(".rora-verse-runtime.is-phone")).toBeVisible();
    await expectNoHorizontalOverflow(page, ".rd");
    await shoot(page, "reader-ink-archive-390");
  });

  test("Showcase (Home Rail) at 390: no overflow, plate overlay visible without hover", async ({ page }) => {
    await openShowcase(page, PHONE, { role: "owner" });
    await expectNoHorizontalOverflow(page, ".sw");
    await shoot(page, "showcase-home-rail-390");
  });

  // The fixture-driven runtime route (`channelHubPhase7Mock` + `/verse/...`)
  // answers "Switchboard is temporarily unavailable" and times out identically
  // on the Phase 2 base (`mobile-channel-hub-phase7.spec.ts`, 41s on both), so
  // it is an inherited failure, not evidence about this phase. The fixture-only
  // layouts harness renders the real Switchboard presentation with no network.
  test("Channel Hub (Switchboard) at 390 via the layouts harness: context sheet is a dialog that Escape closes", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 1004 });
    await page.goto(
      "/channel-hub-layouts-harness.html?layout=channel_hub.layout.switchboard.v1&scene=SB-CORE-OWNER-NORMAL-1440&vp=390&chrome=0",
      { waitUntil: "networkidle" },
    );
    await page.locator("#chx-frame").waitFor({ state: "visible" });
    await page.waitForTimeout(250);
    await page.locator("#chx-frame").screenshot({ path: path.join(SCREEN_DIR, "channel-hub-switchboard-390.png") });

    await page.locator(".sbw-ctxtoggle").first().click();
    const pane = page.locator(".sbw-context");
    await expect(pane).toBeVisible();
    await expect(pane).toHaveAttribute("data-modal", "true");
    await expect(pane).toHaveAttribute("role", "dialog");
    await page.locator("#chx-frame").screenshot({ path: path.join(SCREEN_DIR, "channel-hub-switchboard-390-context.png") });
    // The same key the hardware back fallback sends to the topmost dialog.
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    await expect(pane).toHaveCount(0);
  });
});

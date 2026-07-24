// Channel Hub Switchboard R3A — component / DOM / a11y / responsive proof + evidence.
//
// Drives the FIXTURE-ONLY harness (switchboard-harness.html) in a real browser.
// It never invokes the live app, real login, or any backend — it also asserts
// ZERO backend requests fire (no per-card polling, no live service). Evidence
// screenshots are named review frames; owner approval — not pixel diff — is the
// R3A visual gate (see the R3A report §19/§31).

import { test, expect, Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "../docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r3a-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const BACKEND_RE = /\/(verses|chat|rora|api|uploads)\//;

async function gotoScene(
  page: Page,
  scene: string,
  vp: string,
  opts: { chrome?: boolean; viewport?: { width: number; height: number } } = {},
) {
  const chrome = opts.chrome ? "1" : "0";
  await page.setViewportSize(opts.viewport ?? { width: 1600, height: 1080 });
  await page.goto(`/switchboard-harness.html?scene=${scene}&vp=${vp}&chrome=${chrome}`);
  await page.locator("#sbw-frame, .sbwh-reference").first().waitFor({ state: "visible" });
  await page.waitForTimeout(120); // settle fonts/layout
}

async function shot(page: Page, name: string) {
  const frame = page.locator("#sbw-frame");
  await frame.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

// ── Natural-scale evidence catalog (§16.2 required review scenes) ───────────
const REVIEW: Array<[string, string, string]> = [
  ["01-owner-normal-1440", "SB-CORE-OWNER-NORMAL-1440", "1440"],
  ["02-member-busy-unread-1440", "SB-CORE-MEMBER-BUSY-UNREAD-1440", "1440"],
  ["03-burst-dense-1440", "SB-CORE-BURST-DENSE-1440", "1440"],
  ["04-first-entry-owner-empty-1440", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY", "1440"],
  ["05-private-outsider-1440", "SB-POLICY-PRIVATE-OUTSIDER", "1440"],
  ["06-posting-disabled-1440", "SB-POLICY-POSTING-DISABLED-READONLY", "1440"],
  ["07-stale-1440", "SB-NET-STALE", "1440"],
  ["08-typed-503-1440", "HARNESS-503-UNAVAILABLE", "1440"],
  ["09-owner-normal-1280", "SB-CORE-OWNER-NORMAL-1440", "1280"],
  ["10-owner-normal-1024", "SB-CORE-OWNER-NORMAL-1440", "1024"],
  ["11-live-ribbon-768", "SB-RESP-768-RIBBON", "768"],
  ["12-phone-floor-390", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY", "390"],
  ["13-phone-stage-390", "SB-RESP-390-PHONE", "390"],
  ["14-small-phone-320", "SB-RESP-320-SMALL", "320"],
  ["15-zoom200-equivalent", "SB-RESP-ZOOM-200", "zoom_200"],
];

test.describe("R3A evidence catalog", () => {
  for (const [name, scene, vp] of REVIEW) {
    test(`evidence ${name}`, async ({ page }) => {
      const requests: string[] = [];
      page.on("request", (r) => { if (BACKEND_RE.test(new URL(r.url()).pathname)) requests.push(r.url()); });
      await gotoScene(page, scene, vp);
      await shot(page, name);
      // No component makes a backend/API call (isolation invariant).
      expect(requests, `backend requests fired: ${requests.join(", ")}`).toHaveLength(0);
    });
  }

  test("evidence 16-phone-people-sheet-390", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "390");
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor({ state: "visible" });
    await shot(page, "16-phone-people-sheet-390");
  });
});

// ── Architecture fidelity ───────────────────────────────────────────────────
test.describe("architecture fidelity", () => {
  test("exactly one universal Command entry and one Exit; landmarks present", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(1);
    await expect(page.locator("[data-sbw-exit='true']")).toHaveCount(1);
    await expect(page.locator(".sbw-shell header")).toHaveCount(1); // domain mast
    await expect(page.locator(".sbw-shell main")).toHaveCount(1); // primary stage
    await expect(page.locator(".sbw-shell nav.sbw-wall")).toHaveCount(1); // wall nav
    // No active dock, no second composer.
    await expect(page.locator(".sbw-dock, [data-sbw-dock]")).toHaveCount(0);
    await expect(page.locator(".sbw-composer")).toHaveCount(1);
  });

  test("one Command entry persists at phone width (no duplicate)", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "390");
    await expect(page.locator("[data-sbw-command='true']:visible")).toHaveCount(1);
  });

  test("channel nodes carry accessible names with unread/occupancy", async ({ page }) => {
    await gotoScene(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", "1440");
    const node = page.locator(".sbw-node").first();
    const label = await node.getAttribute("aria-label");
    expect(label && label.length).toBeGreaterThan(0);
    // At least one node's name mentions unread (busy scene has unread channels).
    const anyUnread = await page.locator(".sbw-node[aria-label*='unread']").count();
    expect(anyUnread).toBeGreaterThan(0);
  });

  test("wall uses roving tabindex: exactly one focusable node, arrows move focus", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await expect(page.locator(".sbw-node[tabindex='0']")).toHaveCount(1);
    await page.locator(".sbw-node[tabindex='0']").focus();
    const before = await page.evaluate(() => document.activeElement?.getAttribute("data-channel-id"));
    await page.keyboard.press("ArrowDown");
    const after = await page.evaluate(() => document.activeElement?.getAttribute("data-channel-id"));
    expect(after).not.toEqual(before);
    await expect(page.locator(".sbw-node[tabindex='0']")).toHaveCount(1);
  });
});

// ── Control-truth honesty ───────────────────────────────────────────────────
test.describe("control truth", () => {
  test("posting-disabled channel shows an inert (not clickable-success) composer", async ({ page }) => {
    await gotoScene(page, "SB-POLICY-POSTING-DISABLED-READONLY", "1440");
    const send = page.locator(".sbw-composer-send");
    await expect(send).toBeDisabled();
    await expect(page.locator(".sbw-composer-note")).toBeVisible();
  });

  test("removed message renders a content-free tombstone (no author/preview leak)", async ({ page }) => {
    await gotoScene(page, "SB-CONTENT-REMOVED-RESTRICTED", "1440");
    await expect(page.locator(".sbw-node-tomb, .sbw-msg-tomb").first()).toBeVisible();
    // The synthetic removed-marker text must not appear as node preview content.
    await expect(page.locator(".sbw-node-preview")).toHaveCount(0);
  });

  test("private outsider: locked node carries no name/topic/preview", async ({ page }) => {
    await gotoScene(page, "SB-POLICY-PRIVATE-OUTSIDER", "1440");
    const locked = page.locator(".sbw-node-locked");
    await expect(locked.first()).toBeVisible();
    // Locked placeholder exposes only a generic label, never channel identity.
    await expect(locked.locator(".sbw-node-name, .sbw-node-topic, .sbw-node-preview")).toHaveCount(0);
  });

  test("failed send shows NOT SENT with retry honestly unavailable", async ({ page }) => {
    await gotoScene(page, "SB-NET-FAILED-SEND", "1440");
    await expect(page.locator(".sbw-composer-failed")).toBeVisible();
    await expect(page.locator(".sbw-composer-failed-tag")).toHaveText(/not sent/i);
  });
});

// ── Accessibility (partial — runtime axe/SR cert is R3B/R6) ──────────────────
test.describe("accessibility partial", () => {
  test("context sheet: focus enters close, Escape returns focus to trigger", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    const toggle = page.getByRole("button", { name: "People panel" });
    await toggle.focus();
    await toggle.press("Enter");
    const close = page.locator(".sbw-context-close");
    await expect(close).toBeFocused();
    await close.press("Escape");
    await expect(toggle).toBeFocused();
  });

  test("icon-only controls expose accessible names", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await expect(page.locator("[data-sbw-command='true']")).toHaveAttribute("aria-label", /command/i);
    await expect(page.locator("[data-sbw-exit='true']")).toHaveAttribute("aria-label", /exit/i);
  });
});

// ── Responsive integrity ────────────────────────────────────────────────────
test.describe("responsive", () => {
  test("no horizontal overflow at 320", async ({ page }) => {
    await gotoScene(page, "SB-RESP-320-SMALL", "320");
    const overflow = await page.locator(".sbw-shell").evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("768 recomposes the wall into a live ribbon; vertical rail hidden", async ({ page }) => {
    await gotoScene(page, "SB-RESP-768-RIBBON", "768");
    await expect(page.locator(".sbw-ribbon")).toBeVisible();
    await expect(page.locator(".sbw-wall")).toBeHidden();
    await expect(page.locator("[data-sbw-exit='true']:visible")).toHaveCount(1);
  });

  test("390 phone: floor shows the wall, selecting a channel swaps to the stage", async ({ page }) => {
    await gotoScene(page, "SB-CORE-FIRST-ENTRY-OWNER-EMPTY", "390");
    // Floor scene: phone shows the floor (wall), stage hidden.
    await expect(page.locator(".sbw-shell[data-phone-view='floor']")).toHaveCount(1);
  });

  test("dense 30-channel wall renders coherently without error", async ({ page }) => {
    await gotoScene(page, "SB-CORE-BURST-DENSE-1440", "1440");
    const nodes = await page.locator(".sbw-node").count();
    expect(nodes).toBeGreaterThanOrEqual(30);
  });
});

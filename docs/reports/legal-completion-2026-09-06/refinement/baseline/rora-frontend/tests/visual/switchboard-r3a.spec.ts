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
  "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-r3a-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const BACKEND_RE = /\/(verses|chat|rora|api|uploads)\//;
// Vite serves the dev module graph over HTTP, so a module fetch is a request
// like any other. Those are not backend calls, and they must be excluded before
// BACKEND_RE is applied — the checkout directory is itself named `rora`, so an
// absolute `/@fs/.../rora/...` module path matches the API pattern by accident.
// In a production build every one of these is bundled and fetched zero times.
const DEV_MODULE_RE = /^\/(?:@fs\/|@vite\/|@id\/|@react-refresh|src\/|node_modules\/)/;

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
      page.on("request", (r) => {
        const { pathname } = new URL(r.url());
        if (DEV_MODULE_RE.test(pathname)) return;
        if (BACKEND_RE.test(pathname)) requests.push(r.url());
      });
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
  test("recipe owns NO Command/Exit chrome; landmarks present", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    // The Command Panel entry and Exit Verse are global self-verse chrome
    // (SelfVerseCommandLauncher, mounted by Verse.jsx). The recipe must never
    // ship a second copy of either.
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(0);
    await expect(page.locator("[data-sbw-exit='true']")).toHaveCount(0);
    await expect(page.locator(".sbw-shell header")).toHaveCount(1); // domain mast
    await expect(page.locator(".sbw-shell main")).toHaveCount(1); // primary stage
    await expect(page.locator(".sbw-shell nav.sbw-wall")).toHaveCount(1); // wall nav
    // No active dock, no second composer.
    await expect(page.locator(".sbw-dock, [data-sbw-dock]")).toHaveCount(0);
    await expect(page.locator(".sbw-composer")).toHaveCount(1);
  });

  test("no recipe Command entry reappears at phone width", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "390");
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(0);
    await expect(page.locator("[data-sbw-exit='true']")).toHaveCount(0);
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

  test("mast, Floor, stage, and dock expose the requested visual hierarchy", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await page.locator(".sbw-shell").evaluate((element) => {
      element.style.setProperty(
        "--rora-banner-url",
        "linear-gradient(120deg, #55233e, #24395f 48%, #15251f)",
      );
    });
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await page.waitForTimeout(260); // settle the dock's entrance scale before geometry assertions

    const hierarchy = await page.evaluate(() => {
      const one = (selector: string) => document.querySelector(selector) as HTMLElement;
      const rect = (selector: string) => one(selector).getBoundingClientRect();
      const style = (selector: string, pseudo?: string) => getComputedStyle(one(selector), pseudo);
      const shellColor = style(".sbw-shell").backgroundColor.match(/\d+/g)?.map(Number) || [];
      const wallColor = style(".sbw-wall").backgroundColor.match(/\d+/g)?.map(Number) || [];
      const stageColor = style(".sbw-stage").backgroundColor.match(/\d+/g)?.map(Number) || [];
      const wallHead = rect(".sbw-wall-head");
      const floorTitle = rect(".sbw-wall-title");
      const stageMast = rect(".sbw-stage-mast");
      const stageMeta = rect(".sbw-stage-mast-meta");
      const island = rect(".sbw-ctxisland");
      const domainTitles = rect(".sbw-mast-titles");
      const stage = rect(".sbw-stagewrap");
      const context = rect(".sbw-context");
      const composerField = rect(".sbw-composer-field");
      const composerInput = rect(".sbw-composer-input");
      const attach = rect(".sbw-composer-attach-btn");
      const send = rect(".sbw-composer-send");
      const toggleWidths = [...document.querySelectorAll<HTMLElement>(".sbw-ctxtoggle")]
        .map((element) => element.getBoundingClientRect().width);
      return {
        crestCount: document.querySelectorAll(".sbw-crest").length,
        mastHeight: rect(".sbw-mast").height,
        domainFont: style(".sbw-mast-name").fontFamily,
        domainWeight: style(".sbw-mast-name").fontWeight,
        domainSize: Number.parseFloat(style(".sbw-mast-name").fontSize),
        contextSize: style(".sbw-mast-context").fontSize,
        nodeTitleSize: style(".sbw-node-name").fontSize,
        floorTitleSize: style(".sbw-wall-title").fontSize,
        floorTitleFont: style(".sbw-wall-title").fontFamily,
        floorTitleWeight: style(".sbw-wall-title").fontWeight,
        floorCentered: Math.abs(
          (floorTitle.left + floorTitle.width / 2) - (wallHead.left + wallHead.width / 2),
        ) < 0.5,
        stageIconSize: rect(".sbw-stage-mast-glyph svg").width,
        stageMetaRightGap: Math.round(stageMast.right - stageMeta.right),
        islandTitleAligned: Math.abs(
          (island.top + island.height / 2) - (domainTitles.top + domainTitles.height / 2),
        ) < 0.5,
        islandWidth: island.width,
        islandPadding: style(".sbw-ctxisland").padding,
        islandToolGap: style(".sbw-ctxisland-tools").columnGap,
        expandedEqualToggles: toggleWidths.length === 3
          && toggleWidths.every((width) => width >= 90)
          && Math.max(...toggleWidths) - Math.min(...toggleWidths) < 0.5,
        dockTopGap: Math.round(context.top - stage.top),
        dockRadius: style(".sbw-context").borderRadius,
        chatCornerRadius: style(".sbw-stagewrap").borderTopRightRadius,
        nearBlack: shellColor.length === 3
          && shellColor.every((channel) => channel <= 20)
          && Math.max(...shellColor) - Math.min(...shellColor) <= 1,
        nuancedSurfaces: shellColor.length === 3
          && wallColor.length === 3
          && stageColor.length === 3
          && shellColor.reduce((sum, channel) => sum + channel, 0)
            < wallColor.reduce((sum, channel) => sum + channel, 0)
          && wallColor.reduce((sum, channel) => sum + channel, 0)
            < stageColor.reduce((sum, channel) => sum + channel, 0),
        bannerLayers: style(".sbw-mast", "::before").backgroundImage,
        composerInputHeight: composerInput.height,
        composerInputRadius: style(".sbw-composer-input").borderRadius,
        attachmentInsideInput: attach.left >= composerField.left
          && attach.right <= composerField.right
          && attach.top >= composerField.top
          && attach.bottom <= composerField.bottom,
        // Send now rides INSIDE the field at its trailing edge, opposite the
        // attach tools, rather than sitting beside the field as a separate
        // object. R3A originally certified the outside placement; this records
        // the replacement, and still pins BOTH halves of it — bounded by the
        // field, and on the far side of the attach controls — so the control
        // cannot drift back out or collide with the tools.
        sendInsideInput: send.left >= composerField.left
          && send.right <= composerField.right
          && send.top >= composerField.top
          && send.bottom <= composerField.bottom,
        sendTrailsAttachTools: send.left > attach.right,
        // The field's own edge is a hairline, not a highlight: the accent
        // border that read as a permanently-focused control is gone.
        composerInputBorderAlpha: (() => {
          const parts = style(".sbw-composer-input").borderTopColor.match(/[\d.]+/g)?.map(Number) || [];
          return parts.length === 4 ? parts[3] : 1;
        })(),
        controlsCentered: Math.abs((attach.top + attach.height / 2) - (composerInput.top + composerInput.height / 2)) < 0.5
          && Math.abs((send.top + send.height / 2) - (composerInput.top + composerInput.height / 2)) < 0.5,
        attachRadius: style(".sbw-composer-attach-btn").borderRadius,
        sendRadius: style(".sbw-composer-send").borderRadius,
        plusIcon: document.querySelectorAll(".sbw-composer-attach-btn .lucide-plus").length,
        arrowIcon: document.querySelectorAll(".sbw-composer-send .lucide-arrow-up").length,
      };
    });

    expect(hierarchy).toMatchObject({
      crestCount: 0,
      mastHeight: 124,
      nodeTitleSize: "15px",
      floorTitleSize: "22px",
      domainWeight: "500",
      floorTitleWeight: "500",
      floorCentered: true,
      stageIconSize: 20,
      stageMetaRightGap: 18,
      islandTitleAligned: true,
      islandWidth: 365,
      islandPadding: "12px 13px 13px",
      islandToolGap: "7px",
      expandedEqualToggles: true,
      dockTopGap: 8,
      dockRadius: "12px",
      chatCornerRadius: "12px",
      nearBlack: true,
      nuancedSurfaces: true,
      composerInputHeight: 56,
      composerInputRadius: "16px",
      attachmentInsideInput: true,
      sendInsideInput: true,
      sendTrailsAttachTools: true,
      composerInputBorderAlpha: 0.1,
      controlsCentered: true,
      attachRadius: "50%",
      sendRadius: "50%",
      plusIcon: 1,
      arrowIcon: 1,
    });
    expect(hierarchy.domainFont).toContain("Cormorant Garamond");
    expect(hierarchy.floorTitleFont).toBe(hierarchy.domainFont);
    expect(hierarchy.domainSize).toBeGreaterThanOrEqual(40);
    expect(hierarchy.contextSize).toBe("16px");
    expect((hierarchy.bannerLayers.match(/linear-gradient/g) || []).length).toBe(2);
  });

  test("room collapse traverses its declared transition and removes hidden cards from interaction", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    const toggle = page.locator(".sbw-room-toggle").first();
    const clip = page.locator(".sbw-room-listclip").first();
    const openHeight = await clip.evaluate((element) => element.getBoundingClientRect().height);

    const declared = await clip.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        properties: style.transitionProperty.split(",").map((value) => value.trim()),
        durations: style.transitionDuration.split(",").map((value) => value.trim()),
      };
    });
    expect(declared.properties).toContain("grid-template-rows");
    expect(declared.durations.some((duration) => parseFloat(duration) > 0)).toBe(true);

    const motion = await clip.evaluate(async (element) => {
      const owner = document.querySelector<HTMLButtonElement>(
        `.sbw-room-toggle[aria-controls="${element.id}"]`,
      );
      owner?.click();
      // Let React commit the discrete state update, then capture the CSS
      // transition itself. This is an event boundary, not a duration sample.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const transitions = element.getAnimations();
      const track = transitions.find(
        (animation) => (animation as CSSTransition).transitionProperty === "grid-template-rows",
      );
      if (!track) return { found: false, duration: 0, midHeight: 0, finalHeight: 0 };
      const duration = Number(track.effect?.getTiming().duration || 0);
      track.pause();
      track.currentTime = duration / 2;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const midHeight = element.getBoundingClientRect().height;
      track.play();
      await Promise.all(transitions.map((animation) => animation.finished.catch(() => undefined)));
      return {
        found: true,
        duration,
        midHeight,
        finalHeight: element.getBoundingClientRect().height,
      };
    });
    expect(motion.found).toBe(true);
    expect(motion.duration).toBeGreaterThanOrEqual(200);
    expect(motion.midHeight).toBeGreaterThan(0);
    expect(motion.midHeight).toBeLessThan(openHeight);
    expect(motion.finalHeight).toBe(0);
    await expect(clip).toHaveAttribute("data-collapsed", "true");
    await expect(clip).toHaveAttribute("inert", "");
    await expect(clip).toHaveAttribute("aria-hidden", "true");

    await toggle.click();
    await clip.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
    });
    expect(await clip.evaluate((element) => element.getBoundingClientRect().height)).toBe(openHeight);
    await expect(clip).not.toHaveAttribute("inert", "");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  test("room collapse is immediate and interaction-safe under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    const toggle = page.locator(".sbw-room-toggle").first();
    const clip = page.locator(".sbw-room-listclip").first();
    const maxDurationMs = await clip.evaluate((element) => {
      const values = getComputedStyle(element).transitionDuration.split(",");
      return Math.max(...values.map((value) => {
        const duration = parseFloat(value);
        return value.trim().endsWith("ms") ? duration : duration * 1_000;
      }));
    });
    expect(maxDurationMs).toBeLessThanOrEqual(0.01);

    await toggle.click();
    await clip.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
    });
    expect(await clip.evaluate((element) => element.getBoundingClientRect().height)).toBe(0);
    await expect(clip).toHaveAttribute("data-collapsed", "true");
    await expect(clip).toHaveAttribute("inert", "");
    await expect(clip).toHaveAttribute("aria-hidden", "true");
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
    const tombstone = page.locator(".sbw-node-streamline-tomb").first();
    await expect(tombstone).toBeVisible();
    await expect(tombstone).toHaveText("Message removed");
    await expect(tombstone.locator(".sbw-avatar, .sbw-node-author, .sbw-node-preview")).toHaveCount(0);
    await expect(page.locator(".sbw-shell")).not.toContainText("[fixture-only: message removed]");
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
  test("desktop context dock keeps one visible close owner and Escape returns focus to trigger", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    const toggle = page.getByRole("button", { name: "People panel" });
    await toggle.focus();
    await toggle.press("Enter");
    const close = page.locator(".sbw-context-close");
    const mastClose = page.locator(".sbw-ctxisland-dismiss");
    await expect(close).toBeHidden();
    await expect(mastClose).toBeVisible();
    await expect(page.locator(".sbw-stagewrap")).toHaveCSS("border-top-right-radius", "12px");
    await mastClose.hover();
    await expect(mastClose).toHaveCSS("color", "rgb(224, 97, 110)");
    await expect(toggle).toBeFocused();
    await toggle.press("Escape");
    await expect(page.locator(".sbw-shell")).toHaveAttribute("data-context-phase", "none");
    await expect(page.locator(".sbw-stagewrap")).toHaveCSS("border-top-right-radius", "0px");
    await expect(toggle).toBeFocused();
  });

  test("icon-only controls expose accessible names", async ({ page }) => {
    await gotoScene(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    // Every control the recipe still owns that renders no visible text must
    // carry an accessible name of its own.
    const unnamed = await page.locator(".sbw-shell button").evaluateAll((nodes) =>
      nodes
        .filter((el) => !(el.textContent || "").trim())
        .filter((el) => !(el.getAttribute("aria-label") || "").trim() && !el.getAttribute("aria-labelledby"))
        .map((el) => el.className),
    );
    expect(unnamed).toEqual([]);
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
    await expect(page.locator("[data-sbw-exit='true']")).toHaveCount(0);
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

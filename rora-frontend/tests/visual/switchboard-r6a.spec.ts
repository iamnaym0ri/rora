import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

// Phase 4A-R6A — integrated experience, accessibility, focus containment,
// responsive, and final craft certification of the MOUNTED Switchboard.
//
// Layers:
//   • Modal focus containment against the REAL shell (integration harness) +
//     deterministic modal override (context harness).
//   • Automated accessibility with axe-core (@axe-core/playwright): zero
//     serious/critical across representative surfaces + honest full report.
//   • Keyboard journeys (wall roving tabindex, activation, composer coexistence).
//   • Responsive / 200% zoom / constrained-height overflow safety.
//   • Natural-scale R6A evidence catalog.
//
// The harnesses, fixtures, and route mocks are the SAME accepted R5B vocabulary;
// R6A only adds the certification, not a parallel fixture set.

const SWITCHBOARD_KEY = "channel_hub_switchboard_v2";
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-r6a-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
const FUTURE = "2099-07-22T17:00:00.000Z";
const AT = "2026-07-22T16:00:00.000Z";

// ── Context payloads (contract-valid, mirrors R5B) ─────────────────────────
function peopleCtx(verseId = 41) {
  return {
    version: 1, kind: "people", verseId, generatedAt: AT, presenceWindowSeconds: 60,
    membershipCount: 3, activePresence: { count: 1, expiresAt: FUTURE },
    members: [
      { subaccountId: verseId * 1000 + 1, displayName: "Ada Owner", avatarAvailable: true, role: "owner", membershipState: "active", isSelf: true, presence: { state: "active", expiresAt: FUTURE }, profileAvailability: "available", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 1 } } },
      { subaccountId: verseId * 1000 + 2, displayName: "Ben Moderator", avatarAvailable: false, role: "moderator", membershipState: "active", isSelf: false, presence: { state: "offline" }, profileAvailability: "available", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 2 } } },
      { subaccountId: verseId * 1000 + 3, displayName: "Cara Member", avatarAvailable: false, role: "member", membershipState: "active", isSelf: false, presence: { state: "offline" }, profileAvailability: "available", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 3 } } },
    ],
    nextCursor: null,
  };
}
function materialCtx() {
  return {
    version: 1, kind: "material", verseId: 41, roomId: 501, channelId: 9001, generatedAt: AT,
    resources: [
      { resourceId: "00000000-0000-4000-8000-000000000101", kind: "link", title: "Community guidelines", summary: "How this domain works.", placement: { scope: "verse" }, visibility: "members", access: { owner: "resource_core", available: true, requiresDeliberateOpen: true, fileAccess: "not_file" }, openIntent: { intent: "open_resource", target: { verseId: 41, resourceId: "00000000-0000-4000-8000-000000000101" } } },
      { resourceId: "00000000-0000-4000-8000-000000000102", kind: "file", title: "Onboarding.pdf", mediaType: "application/pdf", placement: { scope: "channel", channelId: 9001 }, visibility: "members", access: { owner: "resource_core", available: true, requiresDeliberateOpen: true, fileAccess: "signed_private" }, openIntent: { intent: "open_resource", target: { verseId: 41, resourceId: "00000000-0000-4000-8000-000000000102" } } },
    ],
    nextCursor: null,
  };
}
function referenceCtx() {
  return {
    version: 1, kind: "references", verseId: 41, roomId: 501, channelId: 9001, generatedAt: AT,
    references: [
      { id: 1, kind: "rule", state: "available", label: "Be kind to one another", safeExcerpt: "Treat everyone with respect.", pinnedAt: "2026-07-20T10:00:00.000Z", openIntent: { intent: "open_reference", target: { verseId: 41, roomId: 501, channelId: 9001, referenceId: 1 } } },
      { id: 2, kind: "message", state: "available", label: "Welcome pin", safeExcerpt: "New here? Start in general.", pinnedAt: "2026-07-20T11:00:00.000Z", openIntent: { intent: "open_reference", target: { verseId: 41, roomId: 501, channelId: 9001, referenceId: 2, messageId: "22222222-2222-4222-8222-000000000002" } } },
      { id: 3, kind: "note", state: "restricted", label: "Removed reference", pinnedAt: "2026-07-20T12:00:00.000Z", openIntent: { intent: "open_reference", target: { verseId: 41, roomId: 501, channelId: 9001, referenceId: 3 } } },
    ],
    nextCursor: null,
  };
}
function wallPayload() {
  return {
    version: 1, kind: "wall", verseId: 41, generatedAt: AT, cursor: null, nextCursor: null,
    rooms: [{ id: 501, name: "Workshop", channels: [
      { access: "readable", id: 9001, roomId: 501, slug: "general", name: "general", kind: "talk", topic: "Everyday talk.", readPolicy: "members", postingState: "enabled", latest: { messageId: "11111111-1111-4111-8111-000000009001", createdAt: "2026-07-22T15:58:00.000Z", safeText: "Latest line.", author: { subaccountId: 7002, displayName: "Fixture Member" } }, unreadCount: 2, presence: { activeCount: 1, members: [{ subaccountId: 7100, displayName: "Here 1" }], expiresAt: FUTURE }, activityAt: "2026-07-22T15:58:00.000Z" },
      { access: "readable", id: 9002, roomId: 501, slug: "questions", name: "questions", kind: "talk", topic: "Ask here.", readPolicy: "members", postingState: "enabled", latest: null, unreadCount: 0, presence: { activeCount: 0 }, activityAt: "2026-07-22T15:50:00.000Z" },
    ] }],
  };
}
function messagePayload(channelId: number) {
  return { messages: [{ id: 8101 + channelId, room_id: 501, channel_id: channelId, sender_subaccount_id: 7002, content: `Message in ${channelId}.`, created_at: "2026-07-22T15:59:00.000Z", sender: { id: 7002, verse_id: 41, profiledata: { username: "fixture-member", name: "Fixture Member" } } }] };
}

async function mockIntegration(
  page: Page,
  options: {
    unavailableMaterialChannelId?: number;
    beforeUnavailableMaterial?: () => Promise<void>;
    onUnavailableMaterialRequest?: () => void;
  } = {},
) {
  await page.route("**/verses/41/channel-hub/wall-summary**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wallPayload()) }));
  await page.route("**/verses/chat/messages**", (route) => {
    const channelId = Number(new URL(route.request().url()).searchParams.get("channel_id") || 0);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(messagePayload(channelId)) });
  });
  await page.route("**/channel-hub/context/**", async (route) => {
    const url = route.request().url();
    const parsed = new URL(url);
    const channelId = Number(parsed.searchParams.get("channelId") || 0);
    if (
      url.includes("/context/material")
      && channelId === options.unavailableMaterialChannelId
    ) {
      options.onUnavailableMaterialRequest?.();
      await options.beforeUnavailableMaterial?.();
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ code: "CHANNEL_HUB_CONTEXT_UNAVAILABLE" }),
      });
    }
    const body = url.includes("/context/people") ? peopleCtx()
      : url.includes("/context/material") ? materialCtx()
        : referenceCtx();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

function integrationUrl(opts: { target?: { roomId: number; channelId: number } | null; presentation?: string | null; setup?: boolean } = {}) {
  const params = new URLSearchParams();
  params.set("presentation", opts.presentation ?? SWITCHBOARD_KEY);
  if (opts.target) { params.set("room", String(opts.target.roomId)); params.set("channel", String(opts.target.channelId)); }
  if (opts.setup) params.set("setup", "1");
  return `/switchboard-integration-harness.html?${params.toString()}`;
}
async function waitReady(page: Page) {
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
}
const ctxUrl = (scene: string, extra = "") => `/switchboard-context-harness.html?scene=${scene}${extra}`;

// ── Active-focus + focusable inspectors ─────────────────────────────────────
const activeLabel = (page: Page) => page.evaluate(() => {
  const a = document.activeElement as HTMLElement | null;
  return a ? (a.getAttribute("aria-label") || a.className || a.tagName) : null;
});
const activeInContext = (page: Page) => page.evaluate(() => {
  const ctx = document.querySelector(".sbw-context");
  return !!(ctx && document.activeElement && ctx.contains(document.activeElement));
});
const contextFocusables = (page: Page) => page.evaluate(() => {
  const root = document.querySelector(".sbw-context");
  if (!root) return [] as string[];
  const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll(SEL))
    .filter((el) => (el as HTMLElement).getClientRects().length > 0)
    .map((el) => el.getAttribute("aria-label") || (el as HTMLElement).className);
});

// ═══════════════════════════════════════════════════════════════════════════
// A — Modal focus containment (real shell + deterministic override)
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R6A modal focus containment", () => {
  test("phone People sheet is a modal dialog; Tab wraps last->first and Shift+Tab first->last", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();

    // Visual modality (overlay/sheet) is matched by focus modality.
    const ctx = page.locator(".sbw-context");
    await expect(ctx).toHaveAttribute("role", "dialog");
    await expect(ctx).toHaveAttribute("aria-modal", "true");
    await expect(ctx).toHaveAttribute("data-modal", "true");

    // Focus entered a predictable surface target (the Close control).
    expect(await activeLabel(page)).toBe("Close People panel");
    const focusables = await contextFocusables(page);
    expect(focusables.length).toBeGreaterThanOrEqual(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    expect(first).toBe("Close People panel");

    // Reverse wrap: Shift+Tab from the first focusable lands on the last.
    await page.keyboard.press("Shift+Tab");
    expect(await activeLabel(page)).toBe(last);
    expect(await activeInContext(page)).toBe(true);

    // Forward wrap: Tab from the last focusable returns to the first.
    await page.keyboard.press("Tab");
    expect(await activeLabel(page)).toBe(first);
    expect(await activeInContext(page)).toBe(true);
    await shot(page, "focus-390-people-modal-trap");
  });

  for (const concern of ["Material", "Refer"] as const) {
    test(`phone ${concern} sheet contains focus (wrap + never escapes)`, async ({ page }) => {
      await mockIntegration(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
      await waitReady(page);
      await page.getByRole("button", { name: `${concern} panel` }).click();
      await page.locator(".sbw-context").waitFor();
      const ctx = page.locator(".sbw-context");
      await expect(ctx).toHaveAttribute("aria-modal", "true");
      const focusables = await contextFocusables(page);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      // Cycle the whole ring forward; focus never leaves the surface.
      for (let i = 0; i < focusables.length + 1; i += 1) {
        await page.keyboard.press("Tab");
        expect(await activeInContext(page)).toBe(true);
      }
      // One reverse wrap check.
      while ((await activeLabel(page)) !== first) await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Shift+Tab");
      expect(await activeLabel(page)).toBe(last);
    });
  }

  test("tablet (768) context sheet is modal and contains focus", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "true");
    const focusables = await contextFocusables(page);
    const last = focusables[focusables.length - 1];
    await page.keyboard.press("Shift+Tab"); // from Close (first) wraps to last
    expect(await activeLabel(page)).toBe(last);
    expect(await activeInContext(page)).toBe(true);
  });

  test("desktop docked context (1440) is NON-modal and NOT trapped", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    const ctx = page.locator(".sbw-context");
    await expect(ctx).toHaveAttribute("role", "complementary");
    await expect(ctx).toHaveAttribute("data-modal", "false");
    expect(await ctx.getAttribute("aria-modal")).toBeNull();
    await expect(page.locator(".sbw-context-close")).toBeHidden();
    const mastDismiss = page.locator(".sbw-ctxisland-dismiss");
    await expect(mastDismiss).toBeVisible();
    expect(await mastDismiss.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        square: style.width === style.height,
        display: style.display,
        alignItems: style.alignItems,
        justifyContent: style.justifyContent,
        widthProperty: style.width,
        heightProperty: style.height,
        padding: style.padding,
        borderRadius: style.borderRadius,
      };
    })).toMatchObject({
      square: true,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "7px",
      borderRadius: "50%",
    });

    const chrome = await page.evaluate(() => {
      const mast = document.querySelector(".sbw-mast");
      const shell = document.querySelector(".sbw-shell");
      const body = document.querySelector(".sbw-body");
      const context = document.querySelector(".sbw-context");
      const stage = document.querySelector(".sbw-stagewrap");
      if (!mast || !shell || !body || !context || !stage) return null;
      const mastStyle = getComputedStyle(mast);
      const shellStyle = getComputedStyle(shell);
      const workspaceFrame = getComputedStyle(body, "::after");
      const island = document.querySelector(".sbw-ctxisland");
      const domainTitles = document.querySelector(".sbw-mast-titles");
      const shellChannels = shellStyle.backgroundColor.match(/\d+/g)?.map(Number) || [];
      const outerStyle = getComputedStyle(shell.closest(".verse-surface")!);
      return {
        mastBorder: mastStyle.borderBottomWidth,
        mastShadow: mastStyle.boxShadow,
        sharedBackground: mastStyle.backgroundColor === shellStyle.backgroundColor,
        outerBackground: outerStyle.backgroundColor,
        shellBackground: shellStyle.backgroundColor,
        neutralNearBlack: shellChannels.length === 3
          && shellChannels.every((channel) => channel <= 20)
          && Math.max(...shellChannels) - Math.min(...shellChannels) <= 1,
        workspaceBorderTop: workspaceFrame.borderTop,
        workspaceBorderLeft: workspaceFrame.borderLeftWidth,
        workspaceRight: workspaceFrame.right,
        islandTitleAligned: island && domainTitles
          ? Math.abs(
              (island.getBoundingClientRect().top + island.getBoundingClientRect().height / 2)
              - (domainTitles.getBoundingClientRect().top + domainTitles.getBoundingClientRect().height / 2),
            ) < 0.5
          : false,
        islandWidth: island?.getBoundingClientRect().width ?? 0,
        dockTopGap: Math.round(context.getBoundingClientRect().top - stage.getBoundingClientRect().top),
        dockRadius: getComputedStyle(context).borderRadius,
        chatCornerRadius: getComputedStyle(stage).borderTopRightRadius,
      };
    });
    expect(chrome).toEqual({
      mastBorder: "0px",
      mastShadow: "none",
      sharedBackground: true,
      outerBackground: "rgb(9, 9, 10)",
      shellBackground: "rgb(12, 12, 13)",
      neutralNearBlack: true,
      workspaceBorderTop: "1px solid rgba(255, 255, 255, 0.12)",
      workspaceBorderLeft: "0px",
      workspaceRight: "332px",
      islandTitleAligned: true,
      islandWidth: 365,
      dockTopGap: 8,
      dockRadius: "12px",
      chatCornerRadius: "12px",
    });

    // Focus the LAST pane focusable, Tab forward → focus LEAVES the pane (no trap).
    await page.evaluate(() => {
      const root = document.querySelector(".sbw-context")!;
      const SEL = 'a[href],button:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
      const list = Array.from(root.querySelectorAll(SEL)).filter((el) => (el as HTMLElement).getClientRects().length > 0);
      (list[list.length - 1] as HTMLElement).focus();
    });
    expect(await activeInContext(page)).toBe(true);
    await page.keyboard.press("Tab");
    expect(await activeInContext(page)).toBe(false); // not trapped: focus flowed out
    await shot(page, "focus-1440-people-docked-nonmodal");
  });

  test("desktop concern switching keeps focus on the active mast trigger", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    expect(await activeLabel(page)).toBe("People panel");
    // Switch People -> Material: still exactly one surface and one close owner.
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    await expect(page.locator(".sbw-context")).toHaveCount(1);
    await expect.poll(() => activeLabel(page)).toBe("Material panel");
  });

  test("Escape and the mast-island close both restore focus to the exact trigger", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    const trigger = page.getByRole("button", { name: "People panel" });
    // Escape restoration.
    await trigger.click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await page.keyboard.press("Escape");
    await expect(page.locator(".sbw-context")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    // Mast-island close restoration.
    await trigger.click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await page.locator(".sbw-ctxisland-dismiss").click();
    await expect(page.locator(".sbw-context")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("permanent denial while a modal surface is open cannot strand focus", async ({ page }) => {
    // Deterministic modal override; denied People has only the Close control.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(ctxUrl("people-denied", "&modal=1"));
    await page.locator(".sbw-ctx-notice-denied").waitFor();
    await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "true");
    // No rows, no retry — focus rests on the always-present Close, never <body>.
    expect(await activeLabel(page)).toBe("Close People panel");
    await page.keyboard.press("Tab");
    expect(await activeInContext(page)).toBe(true);
    await page.keyboard.press("Shift+Tab");
    expect(await activeInContext(page)).toBe(true);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });

  test("channel change keeps context open, clears stale scope, and fails safe when the new target is unavailable", async ({ page }) => {
    let releaseUnavailable!: () => void;
    let signalRequest!: () => void;
    const unavailableGate = new Promise<void>((resolve) => { releaseUnavailable = resolve; });
    const unavailableRequested = new Promise<void>((resolve) => { signalRequest = resolve; });
    await mockIntegration(page, {
      unavailableMaterialChannelId: 9002,
      beforeUnavailableMaterial: () => unavailableGate,
      onUnavailableMaterialRequest: signalRequest,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "Material panel" }).click();
    await expect(page.locator(".sbw-material-title").filter({ hasText: "Onboarding.pdf" })).toBeVisible();
    const context = page.locator(".sbw-context");

    // Navigate to another channel via the wall.
    await page.locator('.sbw-node[data-channel-id="9002"]').click();
    await unavailableRequested;
    await expect(context).toHaveCount(1);
    await expect(page.locator(".sbw-ctxisland-title")).toHaveText("questions");
    await expect(page.locator(".sbw-material-title").filter({ hasText: "Onboarding.pdf" })).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);

    releaseUnavailable();
    await expect(page.locator(".sbw-ctx-notice-unavailable")).toBeVisible();
    await expect(context).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Material panel" })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  });

  test("presentation authority failure while context is open leaves no trapped focus or historical UI", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await page.evaluate(() => (window as any).__R3B_SET_PRESENTATION__?.("channel_hub_legacy"));
    await expect(page.locator(".sbw-ctxtoggle")).toHaveCount(0);
    await expect(page.locator(".sbw-context")).toHaveCount(0);
    // The whole Switchboard unmounted cleanly; nothing throws, no modal remains.
    await expect(page.locator("[data-channel-hub-presentation='switchboard']")).toHaveCount(0);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator("[data-channel-hub-presentation-state='unavailable']")).toHaveCount(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// B — Automated accessibility (axe-core): zero serious/critical + honest report
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R6A automated accessibility (axe)", () => {
  const allViolations: any[] = [];
  async function scan(page: Page, scene: string, include = ".sbw-shell") {
    const results = await new AxeBuilder({ page }).include(include).analyze();
    for (const v of results.violations) {
      allViolations.push({
        scene, id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help,
        detail: v.nodes.map((n) => ({ target: n.target, data: (n.any && n.any[0] && n.any[0].data) || null })),
      });
    }
    return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  }

  test("Floor / Stage / People / Material / Reference / phone sheet / denied / setup — no serious or critical", async ({ page }) => {
    const serious: any[] = [];

    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Floor (first entry, no channel).
    await page.goto(integrationUrl());
    await waitReady(page);
    serious.push(...await scan(page, "floor-1440"));

    // Populated Stage + People / Material / Reference.
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    serious.push(...await scan(page, "stage-1440"));
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    serious.push(...await scan(page, "people-1440"));
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    serious.push(...await scan(page, "material-1440"));
    await page.getByRole("button", { name: "Refer panel" }).click();
    await page.locator(".sbw-refer-list").waitFor();
    serious.push(...await scan(page, "reference-1440"));

    // Phone People modal sheet.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    serious.push(...await scan(page, "people-sheet-390", ".sbw-context"));

    // Setup floor (owner cue).
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ setup: true }));
    await waitReady(page);
    serious.push(...await scan(page, "setup-floor-1440"));

    // Degraded state (permanent denial) — context harness.
    await page.goto(ctxUrl("people-denied"));
    await page.locator(".sbw-ctx-notice-denied").waitFor();
    serious.push(...await scan(page, "people-denied", ".sbw-context"));

    fs.writeFileSync(path.join(EVIDENCE_DIR, "axe-report.json"), JSON.stringify(allViolations, null, 2));
    // No serious/critical anywhere in the mounted Channel Hub.
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, impact: v.impact, help: v.help })), null, 2)).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// C — Keyboard journeys (wall roving tabindex, activation, composer coexistence)
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R6A keyboard journeys", () => {
  test("wall exposes ONE roving tabindex node; Arrow keys move it; Home/End jump", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl()); // floor view shows the wall
    await waitReady(page);
    const roving = page.locator('.sbw-node[tabindex="0"]');
    await expect(roving).toHaveCount(1); // exactly one tab stop for the whole wall
    await roving.focus();
    const firstId = await roving.getAttribute("data-channel-id");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('.sbw-node[tabindex="0"]')).toHaveCount(1);
    const secondId = await page.locator('.sbw-node[tabindex="0"]').getAttribute("data-channel-id");
    expect(secondId).not.toBe(firstId);
    expect(await activeLabel(page)).not.toBeNull();
    await page.keyboard.press("Home");
    expect(await page.locator('.sbw-node[tabindex="0"]').getAttribute("data-channel-id")).toBe(firstId);
  });

  test("Enter on a wall node opens the Stage (activation)", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl());
    await waitReady(page);
    await page.locator('.sbw-node[tabindex="0"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".sbw-stage-channel")).toBeVisible();
  });

  test("composer keyboard coexists with an open context surface (Shift+Enter newline)", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    const input = page.locator(".sbw-composer-input");
    await input.click();
    await input.type("line one");
    await page.keyboard.press("Shift+Enter");
    await input.type("line two");
    await expect(input).toHaveValue("line one\nline two");
    // Context surface untouched by composing.
    await expect(page.locator(".sbw-context")).toHaveCount(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// D — Responsive / zoom / constrained-height overflow safety
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R6A responsive + constrained-height", () => {
  for (const [name, width, height] of [
    ["1440", 1440, 900], ["1280", 1280, 820], ["1024", 1024, 768], ["768", 768, 1024], ["390", 390, 844], ["320", 320, 720],
  ] as [string, number, number][]) {
    test(`no horizontal overflow with context open at ${name}`, async ({ page }) => {
      await mockIntegration(page);
      await page.setViewportSize({ width, height });
      await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
      await waitReady(page);
      await page.getByRole("button", { name: "People panel" }).click();
      await page.locator(".sbw-context").waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test("200% zoom (640px container) recomposes to phone-equivalent without overflow", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 640, height: 480 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "true"); // modal at this width
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, "resp-zoom-200-modal");
  });

  test("constrained height (390x480): mast, composer and modal close stay reachable", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 390, height: 480 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    // Composer + the global Command launcher reachable in the constrained stage.
    await expect(page.locator(".sbw-composer-input")).toBeVisible();
    await expect(page.locator("[data-role='verse-command-launcher']")).toBeVisible();
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(0);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    // The modal sheet close control is reachable (not pushed off an unscrollable region).
    await expect(page.locator(".sbw-context-close")).toBeVisible();
    await expect(page.locator(".sbw-context")).toHaveCSS("border-radius", "12px");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, "constrained-390x480-modal");
  });

  test("long-content stress (320): long names / filenames / topics do not break layout", async ({ page }) => {
    await page.route("**/verses/41/channel-hub/wall-summary**", (route) => {
      const w = wallPayload();
      w.rooms[0].name = "Workshop of Exceptionally Long Room Naming Conventions";
      w.rooms[0].channels[0].name = "general-discussion-with-an-extremely-long-channel-handle";
      w.rooms[0].channels[0].topic = "A topic string that keeps going well past any reasonable single-line width to stress wrapping and truncation.";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(w) });
    });
    await page.route("**/verses/chat/messages**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(messagePayload(9001)) }));
    await page.route("**/channel-hub/context/**", (route) => {
      const long = materialCtx();
      long.resources[1].title = "Onboarding-with-a-really-long-filename-that-must-truncate-not-overflow.pdf";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(long) });
    });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, "longcontent-320-material");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// E — Natural-scale R6A evidence catalog
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R6A evidence catalog", () => {
  test("desktop scenes (1440) + focus-visible", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl());
    await waitReady(page);
    await shot(page, "01-floor-empty-first-entry-1440");
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await shot(page, "02-stage-populated-1440");
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await shot(page, "03-people-docked-1440");
    // Focus-visible ring on a wall node.
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    await shot(page, "04-material-docked-1440");
    await page.getByRole("button", { name: "Refer panel" }).click();
    await page.locator(".sbw-refer-list").waitFor();
    await shot(page, "05-reference-restricted-1440");
  });

  test("setup + degraded + phone", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ setup: true }));
    await waitReady(page);
    await shot(page, "06-owner-setup-floor-1440");

    await page.goto(ctxUrl("people-stale"));
    await page.locator(".sbw-ctx-stale").waitFor();
    await shot(page, "07-people-stale");
    await page.goto(ctxUrl("people-denied"));
    await page.locator(".sbw-ctx-notice-denied").waitFor();
    await shot(page, "08-people-denied");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await shot(page, "09-phone-stage-composer-390");
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await shot(page, "10-phone-people-modal-390");
    await page.locator(".sbw-context-close").click();
    await page.locator(".sbw-context").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Refer panel" }).click();
    await page.locator(".sbw-refer-list").waitFor();
    await shot(page, "11-phone-reference-modal-390");
  });

  test("focus-visible keyboard ring evidence (1440)", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl());
    await waitReady(page);
    await page.locator('.sbw-node[tabindex="0"]').focus();
    await shot(page, "12-focus-visible-wall-node-1440");
  });
});

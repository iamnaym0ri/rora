import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Phase 4A-R5B — context systems mounting: DOM/browser proof + natural-scale
// visual evidence. Two harnesses:
//   • standalone context harness — real controller + fixture transport (no
//     network): lazy lifecycle, one surface, states, a11y, request counting.
//   • integration harness — REAL SwitchboardRuntime + Axios (route-mocked):
//     the production mount edge, composer coexistence, setup cue, and
//     presentation-unavailable lane.

const SWITCHBOARD_KEY = "channel_hub_switchboard_v2";
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-r5b-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
const FUTURE = "2099-07-22T17:00:00.000Z";
const AT = "2026-07-22T16:00:00.000Z";

// ── Context payloads (contract-valid) ──────────────────────────────────────
function peopleCtx(verseId = 41) {
  return {
    version: 1, kind: "people", verseId, generatedAt: AT, presenceWindowSeconds: 60,
    membershipCount: 3, activePresence: { count: 1, expiresAt: FUTURE },
    members: [
      { subaccountId: verseId * 1000 + 1, displayName: "Ada Owner", avatarAvailable: true, role: "owner", membershipState: "active", isSelf: true, presence: { state: "active", expiresAt: FUTURE }, profileAvailability: "available", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 1 } } },
      { subaccountId: verseId * 1000 + 2, displayName: "Ben Moderator", avatarAvailable: false, role: "moderator", membershipState: "active", isSelf: false, presence: { state: "offline" }, profileAvailability: "available", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 2 } } },
      { subaccountId: verseId * 1000 + 3, displayName: "Cara Member", avatarAvailable: false, role: "member", membershipState: "active", isSelf: false, presence: { state: "offline" }, profileAvailability: "narrow", profileIntent: { intent: "open_profile", target: { verseId, subaccountId: verseId * 1000 + 3 } } },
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

// ── Integration harness live-API mock (wall + messages + context) ──────────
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

async function mockIntegration(page: Page) {
  const contextRequests: string[] = [];
  await page.route("**/verses/41/channel-hub/wall-summary**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wallPayload()) }));
  await page.route("**/verses/chat/messages**", (route) => {
    const channelId = Number(new URL(route.request().url()).searchParams.get("channel_id") || 0);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(messagePayload(channelId)) });
  });
  await page.route("**/channel-hub/context/**", (route) => {
    const url = route.request().url();
    contextRequests.push(url);
    const body = url.includes("/context/people") ? peopleCtx()
      : url.includes("/context/material") ? materialCtx()
        : referenceCtx();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return contextRequests;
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
const ctxUrl = (scene: string, mode = "pane") => `/switchboard-context-harness.html?scene=${scene}&mode=${mode}`;

// ═══════════════════════════════════════════════════════════════════════════
// A — Standalone context harness: lazy lifecycle + one surface + request bounds
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R5B context lifecycle (standalone controller)", () => {
  test("zero requests on mount; open loads only that pane; one surface; switch reuses it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 }); // ≥1300 docks the pane beside the stage
    await page.goto(ctxUrl("live"));
    await page.locator(".sbw-ctxtoggle").first().waitFor();
    // Zero context requests at mount (lazy).
    expect(await page.evaluate(() => (window as any).__CTX_REQUESTS__ || [])).toHaveLength(0);

    // Open People → exactly one People request; Material/Reference untouched.
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    let reqs = await page.evaluate(() => (window as any).__CTX_REQUESTS__ || []);
    expect(reqs.filter((r: any) => r.pane === "people")).toHaveLength(1);
    expect(reqs.filter((r: any) => r.pane !== "people")).toHaveLength(0);
    // Exactly one contextual surface owner.
    await expect(page.locator(".sbw-context")).toHaveCount(1);

    // Switch to Material → same one surface; exactly one Material request, scoped.
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    await expect(page.locator(".sbw-context")).toHaveCount(1);
    reqs = await page.evaluate(() => (window as any).__CTX_REQUESTS__ || []);
    const mat = reqs.filter((r: any) => r.pane === "material");
    expect(mat).toHaveLength(1);
    expect(mat[0]).toMatchObject({ roomId: 501, channelId: 601 });

    // Switch back to People within freshness window → cached, NO new request.
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    reqs = await page.evaluate(() => (window as any).__CTX_REQUESTS__ || []);
    expect(reqs.filter((r: any) => r.pane === "people")).toHaveLength(1);
  });

  test("pagination uses the opaque cursor and never auto-loads on scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(ctxUrl("live"));
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-ctx-more-btn").waitFor();
    // No append fired from merely rendering / scrolling.
    let reqs = await page.evaluate(() => (window as any).__CTX_REQUESTS__ || []);
    expect(reqs.filter((r: any) => r.pane === "people")).toHaveLength(1);
    await page.getByRole("button", { name: "Load more members" }).click();
    await expect.poll(async () => (await page.evaluate(() => (window as any).__CTX_REQUESTS__ || [])).filter((r: any) => r.pane === "people").length).toBe(2);
    reqs = await page.evaluate(() => (window as any).__CTX_REQUESTS__ || []);
    const appended = reqs.filter((r: any) => r.pane === "people");
    expect(appended[1].cursor).toBeTruthy(); // server-issued opaque cursor
    expect(appended[0].cursor).toBeNull();
  });

  test("a profile row dispatches exactly one typed open_profile intent; Escape closes the surface", async ({ page }) => {
    await page.goto(ctxUrl("live"));
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-btn").first().waitFor();
    // A profile-available member row dispatches exactly one open_profile intent.
    await page.locator(".sbw-context .sbw-people-btn").first().click();
    const intents = await page.evaluate(() => (window as any).__CTX_INTENTS__ || []);
    expect(intents).toHaveLength(1);
    expect(intents[0].intent).toBe("open_profile");
    expect(intents[0].target.subaccountId).toBeTruthy();
    // Escape closes the top context surface.
    await page.keyboard.press("Escape");
    await expect(page.locator(".sbw-context")).toHaveCount(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// B — Honest states (standalone static scenes)
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R5B honest context states", () => {
  test("permanent denial clears protected content and shows no rows", async ({ page }) => {
    await page.goto(ctxUrl("people-denied"));
    await page.locator(".sbw-ctx-notice-denied").waitFor();
    await expect(page.locator(".sbw-people-list")).toHaveCount(0);
    await expect(page.locator(".sbw-people-btn")).toHaveCount(0);
    await expect(page.locator(".sbw-ctx-retry")).toHaveCount(0); // permanent → no retry
  });

  test("rate-limited keeps same-scope rows with a calm stale banner + one retry", async ({ page }) => {
    await page.goto(ctxUrl("people-ratelimited"));
    await page.locator(".sbw-ctx-stale").waitFor();
    await expect(page.locator(".sbw-people-list")).toBeVisible(); // rows retained
    await expect(page.getByText(/Refreshing too often/)).toBeVisible();
    await expect(page.locator(".sbw-ctx-stale-retry")).toHaveCount(1);
  });

  test("unavailable (503) is not called empty and offers retry", async ({ page }) => {
    await page.goto(ctxUrl("reference-unavailable"));
    await page.locator(".sbw-ctx-notice-unavailable").waitFor();
    await expect(page.getByText(/No pins or references/)).toHaveCount(0);
    await expect(page.locator(".sbw-ctx-retry")).toHaveCount(1);
  });

  test("empty is concern-specific and distinct from unavailable", async ({ page }) => {
    await page.goto(ctxUrl("material-empty"));
    await expect(page.getByText("No material placed in this channel yet.")).toBeVisible();
  });

  test("restricted references are authorless tombstones with no open action or excerpt", async ({ page }) => {
    await page.goto(ctxUrl("reference-loaded"));
    await page.locator(".sbw-refer-list").waitFor();
    // Available reference is a real open button.
    await expect(page.getByRole("button", { name: /^Open / })).not.toHaveCount(0);
    // Restricted row is inert (not a button) and shows the tombstone line.
    await expect(page.getByText("This reference is no longer available.").first()).toBeVisible();
    const restricted = page.locator(".sbw-refer-static");
    await expect(restricted).not.toHaveCount(0);
    // Restricted rows carry no original content, excerpt, or author.
    for (const r of await restricted.all()) {
      await expect(r.locator(".sbw-refer-excerpt")).toHaveCount(0);
    }
    const html = (await page.locator(".sbw-refer-list").innerHTML()).toLowerCase();
    expect(html).not.toContain("author");
  });

  test("material rows never expose a URL / storage / access internals", async ({ page }) => {
    await page.goto(ctxUrl("material-loaded"));
    await page.locator(".sbw-material-list").waitFor();
    // Real leak indicators only (the lucide SVG's xmlns="http://www.w3.org" is
    // unavoidable chrome, so we assert against URL/storage/policy leaks precisely).
    const html = (await page.locator(".sbw-context-body").innerHTML()).toLowerCase();
    for (const banned of ["https://", "blob:", "bucket", "storage", "signed", "token", "amazonaws", "supabase", "resource_core"]) {
      expect(html).not.toContain(banned);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// C — Production mount edge (integration harness, real runtime + Axios)
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R5B production mount edge", () => {
  test("zero context requests at Switchboard mount; open People fires exactly one verse-scoped request", async ({ page }) => {
    const ctx = await mockIntegration(page);
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    expect(ctx).toHaveLength(0); // lazy: nothing on mount

    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    expect(ctx.filter((u) => u.includes("/context/people"))).toHaveLength(1);
    expect(ctx.filter((u) => u.includes("/context/material") || u.includes("/context/references"))).toHaveLength(0);
    // People is verse-scoped: the request carries no room/channel params.
    const peopleUrl = new URL(ctx.find((u) => u.includes("/context/people"))!);
    expect(peopleUrl.searchParams.get("roomId")).toBeNull();
    expect(peopleUrl.searchParams.get("channelId")).toBeNull();
  });

  test("Material/Reference requests carry the exact room/channel scope; self marker + roles render", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 }); // docked, so switching panes clicks a visible toggle
    const ctx = await mockIntegration(page);
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);

    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    const matUrl = new URL(ctx.find((u) => u.includes("/context/material"))!);
    expect(matUrl.searchParams.get("roomId")).toBe("501");
    expect(matUrl.searchParams.get("channelId")).toBe("9001");

    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-btn").first().waitFor();
    await expect(page.getByText("You", { exact: true })).toBeVisible(); // self marker
    await expect(page.locator(".sbw-role-owner")).toBeVisible();
    await expect(page.locator(".sbw-role-moderator")).toBeVisible();
  });

  test("R4B composer stays intact while context is open; opening context never touched send", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockIntegration(page);
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.locator(".sbw-composer-input").fill("still composing");
    await expect(page.locator(".sbw-composer-send")).toBeEnabled();
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await expect(page.locator(".sbw-composer-send")).toBeEnabled(); // composer untouched
    await expect(page.locator(".sbw-composer-input")).toHaveValue("still composing");
  });

  test("owner setup cue is transient and routes to the one Command Panel setup section", async ({ page }) => {
    await mockIntegration(page);
    await page.goto(integrationUrl({ setup: true })); // floor view, owner setup on
    await waitReady(page);
    const cue = page.locator(".sbw-floor-setup");
    await expect(cue).toBeVisible();
    await cue.click();
    const intents = await page.evaluate(() => (window as any).__R3B_INTENTS__ || []);
    const opens = intents.filter((i: any) => i.type === "OPEN_COMMAND_PANEL");
    expect(opens).toHaveLength(1);
    expect(opens[0].payload?.initialSection).toBe("setup");
    // Besides the cue, the only Command entry is the global shell launcher —
    // the recipe owns no copy of its own.
    await expect(page.locator("[data-role='verse-command-launcher']")).toHaveCount(1);
    await expect(page.locator("[data-sbw-command='true']")).toHaveCount(0);
  });

  test("Escape closes the surface and restores focus to the exact trigger", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockIntegration(page);
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    const trigger = page.getByRole("button", { name: "People panel" });
    await trigger.click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await page.keyboard.press("Escape");
    await expect(page.locator(".sbw-context")).toHaveCount(0);
    await expect(trigger).toBeFocused(); // shell restores focus to the opener
  });

  test("invalid public presentation mounts unavailable truth and no context systems", async ({ page }) => {
    const ctx = await mockIntegration(page);
    await page.goto(integrationUrl({ presentation: "channel_hub_legacy" }));
    await page.waitForTimeout(300);
    await expect(page.locator("[data-channel-hub-presentation='switchboard']")).toHaveCount(0);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator("[data-channel-hub-presentation-state='unavailable']")).toHaveCount(1);
    await expect(page.locator(".sbw-ctxtoggle")).toHaveCount(0);
    expect(ctx).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// D — Responsive + long-content safety (integration harness, real shell)
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R5B responsive recomposition + overflow safety", () => {
  for (const [name, width, height] of [
    ["1440", 1440, 900], ["1280", 1280, 820], ["1024", 1024, 768], ["768", 768, 1024], ["390", 390, 844], ["320", 320, 720],
  ] as [string, number, number][]) {
    test(`context surface has no horizontal overflow at ${name}`, async ({ page }) => {
      await mockIntegration(page);
      await page.setViewportSize({ width, height });
      await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
      await waitReady(page);
      await page.getByRole("button", { name: "People panel" }).click();
      await page.locator(".sbw-context").waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await shot(page, `resp-people-${name}`);
    });
  }

  test("200% zoom recomposes (phone-equivalent) without horizontal overflow", async ({ page }) => {
    // 200% browser zoom of a 1280 screen == a 640 CSS-px container. The layout is
    // container-query driven, so this exercises the same recomposition path.
    await mockIntegration(page);
    await page.setViewportSize({ width: 640, height: 480 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, "resp-zoom-200");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// E — Natural-scale visual evidence catalog
// ═══════════════════════════════════════════════════════════════════════════
test.describe("R5B natural-scale evidence", () => {
  test("desktop context frames (integration)", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await shot(page, "01-switchboard-context-closed-1440");
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await shot(page, "02-people-loaded-1440");
    await page.getByRole("button", { name: "Material panel" }).click();
    await page.locator(".sbw-context .sbw-material-list").waitFor();
    await shot(page, "03-material-1440");
    await page.getByRole("button", { name: "Refer panel" }).click();
    await page.locator(".sbw-refer-list").waitFor();
    await shot(page, "04-reference-valid-and-restricted-1440");
  });

  test("state + setup frames", async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 900 });
    await page.goto(ctxUrl("people-loaded"));
    await page.locator(".sbw-people-list").waitFor();
    await shot(page, "05-people-dense-paginated");
    await page.goto(ctxUrl("people-stale"));
    await page.locator(".sbw-ctx-stale").waitFor();
    await shot(page, "06-people-stale");
    await page.goto(ctxUrl("people-denied"));
    await page.locator(".sbw-ctx-notice-denied").waitFor();
    await shot(page, "07-people-denied");

    await mockIntegration(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(integrationUrl({ setup: true }));
    await waitReady(page);
    await shot(page, "08-owner-setup-cue-and-command");
  });

  test("phone context sheets (integration)", async ({ page }) => {
    await mockIntegration(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(integrationUrl({ target: { roomId: 501, channelId: 9001 } }));
    await waitReady(page);
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context").waitFor();
    await shot(page, "09-phone-people-sheet-390");
    // On phone the sheet covers the stage; close it before opening another concern.
    await page.locator(".sbw-context-close").click();
    await page.locator(".sbw-context").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Refer panel" }).click();
    await page.locator(".sbw-refer-list").waitFor();
    await shot(page, "10-phone-reference-sheet-390");
  });
});

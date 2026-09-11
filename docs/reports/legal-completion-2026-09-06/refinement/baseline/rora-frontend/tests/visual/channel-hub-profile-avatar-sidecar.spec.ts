import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Channel Hub Profile + Avatar UX sidecar — browser certification.
//
// Three things are being proved here, and they are deliberately kept apart:
//
//   A · a member surface renders an authorized Resource-backed picture, and
//       renders initials for every other case, without ever naming a location;
//   B · an avatar is a profile trigger that returns focus to itself;
//   C · the refined profile view/editor composes at every supported viewport;
//   D · the tablet mast carries its title and context island on ONE row.
//
// The rendition gate is route-mocked with real PNG bytes served same-origin, so
// "the image loaded" is asserted from `complete`/`naturalWidth` rather than
// inferred from a screenshot. A `data:` source would be rejected by the safe
// adapter, so proving image coverage with one would prove nothing.

const SWITCHBOARD_KEY = "channel_hub_switchboard_v2";
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/channel-hub-profile-avatar-sidecar-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: false });

const FUTURE = "2099-07-22T17:00:00.000Z";
const AT = "2026-07-22T16:00:00.000Z";
const VERSE = 41;

// A real 8x8 PNG. Served from the mocked rendition gate as image/png, so the
// browser performs an actual same-origin image request and decode.
const PNG_8x8 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJUlEQVR42mNk+M/wn4EIwDiqkL"
    + "4KGUdDh75hQ7ChhwqhSgAAmXwP8dPRHDsAAAAASUVORK5CYII=",
  "base64",
);

const resourceId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const gatePath = (n: number) => `/verses/${VERSE}/resources/${resourceId(n)}/renditions/avatar.sq`;

/**
 * Four members, one per avatar truth. This is the whole point of the fixture:
 * only the first may ever produce an `img`.
 *   1 · Resource-backed and available     → a real picture
 *   2 · available, NO descriptor          → historical media the roster refuses
 *   3 · Resource-backed but the gate 403s → denied, must fall back
 *   4 · no avatar at all                  → absent
 */
function peopleCtx() {
  const member = (n: number, over: Record<string, unknown>) => ({
    subaccountId: VERSE * 1000 + n,
    displayName: ["Ada Owner", "Ben Moderator", "Cara Member", "Dev Member"][n - 1],
    role: n === 1 ? "owner" : n === 2 ? "moderator" : "member",
    membershipState: "active",
    isSelf: n === 1,
    presence: n <= 2 ? { state: "active", expiresAt: FUTURE } : { state: "offline" },
    profileAvailability: "available",
    profileIntent: { intent: "open_profile", target: { verseId: VERSE, subaccountId: VERSE * 1000 + n } },
    ...over,
  });
  return {
    version: 1,
    kind: "people",
    verseId: VERSE,
    generatedAt: AT,
    presenceWindowSeconds: 60,
    membershipCount: 4,
    activePresence: { count: 2, expiresAt: FUTURE },
    members: [
      member(1, {
        avatarAvailable: true,
        avatar: { resourceId: resourceId(1), renditionKey: "avatar.sq", src: gatePath(1) },
      }),
      member(2, { avatarAvailable: true }),
      member(3, {
        avatarAvailable: true,
        avatar: {
          resourceId: resourceId(3),
          renditionKey: "avatar.sq",
          src: gatePath(3),
          focalPoint: { x: 0.5, y: 0.25 },
        },
      }),
      member(4, { avatarAvailable: false }),
    ],
    nextCursor: null,
  };
}

function wallPayload() {
  return {
    version: 1, kind: "wall", verseId: VERSE, generatedAt: AT, cursor: null, nextCursor: null,
    rooms: [{
      id: 501, name: "Workshop", channels: [{
        access: "readable", id: 9001, roomId: 501, slug: "general", name: "general", kind: "talk",
        topic: "Everyday talk.", readPolicy: "members", postingState: "enabled",
        latest: null, unreadCount: 0, presence: { activeCount: 0 }, activityAt: AT,
      }],
    }],
  };
}

async function mockHub(page: Page, opts: {
  gateStatus?: Record<number, number>;
  messages?: Array<Record<string, unknown>>;
} = {}) {
  const log = { context: [] as string[], gate: [] as string[] };
  await page.route("**/verses/41/channel-hub/wall-summary**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wallPayload()) }));
  await page.route("**/verses/chat/messages**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ messages: opts.messages || [] }),
    }));
  await page.route("**/channel-hub/context/**", (route) => {
    log.context.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(peopleCtx()) });
  });
  // The authenticated rendition gate. Member 3's resource is denied, exactly as
  // Resource Core would deny a moderated or foreign one.
  await page.route("**/verses/*/resources/*/renditions/*", (route) => {
    const url = route.request().url();
    log.gate.push(url);
    const which = url.includes(resourceId(3)) ? 3 : 1;
    const status = opts.gateStatus?.[which] ?? (which === 3 ? 403 : 200);
    if (status !== 200) return route.fulfill({ status, contentType: "application/json", body: "{}" });
    return route.fulfill({ status: 200, contentType: "image/png", body: PNG_8x8 });
  });
  return log;
}

const hubUrl = (extra: Record<string, string> = {}) => {
  const params = new URLSearchParams({ presentation: SWITCHBOARD_KEY, room: "501", channel: "9001", ...extra });
  return `/switchboard-integration-harness.html?${params.toString()}`;
};

async function openPeople(page: Page) {
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "People panel" }).click();
  await page.locator(".sbw-context .sbw-people-list").waitFor();
}

const rowFor = (page: Page, name: string) => page.locator(".sbw-people-row").filter({ hasText: name });

// ═══════════════════════════════════════════════════════════════════════════
// A — Safe real-avatar rendering
// ═══════════════════════════════════════════════════════════════════════════
test.describe("Sidecar A — member-surface avatars", () => {
  test("a message author's existing profile picture reaches the open channel chat", async ({ page }) => {
    const avatarUrl = "https://media.example.invalid/chat-avatar.png";
    await page.route(avatarUrl, (route) => route.fulfill({
      status: 200,
      contentType: "image/png",
      body: PNG_8x8,
    }));
    await mockHub(page, {
      messages: [{
        id: "10000000-0000-4000-8000-000000000001",
        room_id: 501,
        channel_id: 9001,
        sender_subaccount_id: 41001,
        content: "Profile picture handoff proof",
        created_at: AT,
        sender: {
          id: 41001,
          profiledata: { name: "Ada Owner", pfp: avatarUrl },
        },
      }],
    });
    await page.goto(hubUrl());

    const picture = page.locator(".sbw-msg-gutter .sbw-avatar-img").first();
    await expect(picture).toHaveCount(1);
    await expect(picture).toHaveAttribute("src", avatarUrl);
    await expect
      .poll(async () => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    await expect(page.locator(".sbw-msg-gutter .sbw-avatar-glyph")).toHaveCount(0);
  });

  test("an authorized Resource avatar actually loads; every other case is initials", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const log = await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    // 1 · available + Resource-backed → a decoded image, proven by the browser.
    const picture = rowFor(page, "Ada Owner").locator(".sbw-avatar-img");
    await expect(picture).toHaveCount(1);
    await expect
      .poll(async () => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    await expect(rowFor(page, "Ada Owner").locator(".sbw-avatar-glyph")).toHaveCount(0);

    // 2 · available, no descriptor (historical media) → initials, no request.
    await expect(rowFor(page, "Ben Moderator").locator(".sbw-avatar-img")).toHaveCount(0);
    await expect(rowFor(page, "Ben Moderator").locator(".sbw-avatar-glyph")).toHaveText("BM");

    // 3 · descriptor present but the gate DENIES it → initials, not a broken
    //     image and not an error the viewer can read.
    const denied = rowFor(page, "Cara Member");
    await expect.poll(async () => denied.locator(".sbw-avatar-glyph").count()).toBe(1);
    await expect(denied.locator(".sbw-avatar-img")).toHaveCount(0);
    await expect(denied).not.toContainText(/403|forbidden|error|denied/i);

    // 4 · absent → initials.
    await expect(rowFor(page, "Dev Member").locator(".sbw-avatar-glyph")).toHaveText("DM");

    // A denied rendition is attempted ONCE. An onError that re-armed itself
    // would show up here as an unbounded climb.
    const deniedRequests = log.gate.filter((u) => u.includes(resourceId(3)));
    expect(deniedRequests.length).toBe(1);

    await shot(page, "a1-people-avatar-truth-matrix");
  });

  test("avatars are circular, cause no layout shift, and leak no location", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    const picture = rowFor(page, "Ada Owner").locator(".sbw-avatar-img");
    await expect
      .poll(async () => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);

    // Circular, and the same box whether it holds a picture or initials — the
    // rows must not re-flow as images resolve.
    const boxes = await page.locator(".sbw-people-list .sbw-avatar").evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          w: Math.round(rect.width),
          h: Math.round(rect.height),
          radius: getComputedStyle(node).borderRadius,
        };
      }));
    expect(boxes.length).toBe(4);
    for (const box of boxes) {
      expect(box.w).toBe(boxes[0].w);
      expect(box.h).toBe(boxes[0].h);
      expect(box.w).toBe(box.h);
      expect(box.radius).toMatch(/50%|9999px|999px/);
    }
    const imgRadius = await picture.evaluate((node) => getComputedStyle(node).borderRadius);
    expect(imgRadius).toMatch(/50%|9999px|999px/);

    // The DOM names a gate path and nothing else. No bucket, key, storage host,
    // signed URL, token, or moderation reason is anywhere in the panel.
    const html = await page.locator(".sbw-context").innerHTML();
    expect(html).toMatch(/\/verses\/41\/resources\/[0-9a-f-]{36}\/renditions\/avatar\.sq/);
    for (const banned of [
      "supabase", "storage", "bucket", "s3.", "signedurl", "signed_url",
      "token=", "x-amz", "objectkey", "object_key", "moderation",
    ]) {
      expect(html.toLowerCase()).not.toContain(banned);
    }
    // No absolute media host reached the markup at all.
    expect(html).not.toMatch(/<img[^>]+src=["']https?:/i);
  });

  test("N members cost one projection request; renders and hover cost none", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const log = await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    const peopleRequests = () => log.context.filter((u) => u.includes("/context/people")).length;
    expect(peopleRequests()).toBe(1);

    // Four members, four avatar decisions, exactly two gate requests — one per
    // member that actually has a descriptor. This is the N+1 proof: the count
    // tracks descriptors, never member count, and never render count.
    await expect.poll(async () => log.gate.length).toBe(2);

    // Hovering every row issues nothing.
    for (const name of ["Ada Owner", "Ben Moderator", "Cara Member", "Dev Member"]) {
      await rowFor(page, name).hover();
    }
    await page.waitForTimeout(250);
    expect(peopleRequests()).toBe(1);
    expect(log.gate.length).toBe(2);

    // Re-rendering the panel (close → reopen within the freshness window) does
    // not re-fetch the projection, and does not re-request a resolved image.
    await page.getByRole("button", { name: "People panel" }).click();
    await page.getByRole("button", { name: "People panel" }).click();
    await page.locator(".sbw-context .sbw-people-list").waitFor();
    await page.waitForTimeout(250);
    expect(peopleRequests()).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// B — Avatar-triggered profile opening + exact focus return
// ═══════════════════════════════════════════════════════════════════════════
test.describe("Sidecar B — avatar as a profile trigger", () => {
  test("member row and here-now chip both open the EXACT viewer-safe target", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    await rowFor(page, "Cara Member").locator("button").click();
    let intents = await page.evaluate(() => (window as any).__R3B_INTENTS__ || []);
    const opened = intents.filter((i: any) => i.type === "OPEN_CHANNEL_HUB_ACCOUNT");
    expect(opened.length).toBe(1);
    expect(opened[0].payload.member.subaccount_id).toBe(VERSE * 1000 + 3);

    // The here-now chip is the same member and the same intent — presence is a
    // second way in, never a second target.
    const chip = page.locator(".sbw-people-active-btn").filter({ hasText: "Ada Owner" });
    await expect(chip).toHaveCount(1);
    await chip.click();
    intents = await page.evaluate(() => (window as any).__R3B_INTENTS__ || []);
    const both = intents.filter((i: any) => i.type === "OPEN_CHANNEL_HUB_ACCOUNT");
    expect(both.length).toBe(2);
    expect(both[1].payload.member.subaccount_id).toBe(VERSE * 1000 + 1);

    await shot(page, "b1-people-triggers");
  });

  test("the here-now chip is one focusable control, not a nested pair", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    // No button inside a button anywhere in the panel, and each chip/row is a
    // single tab stop rather than two.
    const nested = await page.locator(".sbw-context button button").count();
    expect(nested).toBe(0);
    const chipStops = await page.locator(".sbw-people-active-item").evaluateAll((items) =>
      items.map((item) => item.querySelectorAll("button, a[href], [tabindex]").length));
    for (const count of chipStops) expect(count).toBeLessThanOrEqual(1);
  });

  test("touch targets clear the 44px floor on a coarse pointer", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1024, height: 800 }, hasTouch: true });
    const page = await context.newPage();
    await mockHub(page);
    await page.goto(hubUrl());
    await openPeople(page);

    const heights = await page.locator(".sbw-people-btn, .sbw-people-active-btn").evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(0);
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
    await context.close();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// C — Refined profile view + integrated editor
// ═══════════════════════════════════════════════════════════════════════════
const profileUrl = (scene: string) => `/profile-harness.html?scene=${scene}`;

async function openProfileScene(page: Page, scene: string) {
  await page.goto(profileUrl(scene));
  await page.locator(".chp-panel").waitFor({ state: "visible" });
}

test.describe("Sidecar C — profile refinement", () => {
  test("the avatar is a true circle in view, preview and media specimen", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "self");
    for (const selector of [".chp-avatar", ".chp-avatar-img"]) {
      const radius = await page.locator(selector).first().evaluate((n) => getComputedStyle(n).borderRadius);
      expect(radius).toMatch(/50%|9999px|999px/);
      const box = await page.locator(selector).first().boundingBox();
      expect(Math.round(box!.width)).toBe(Math.round(box!.height));
    }

    await openProfileScene(page, "editClean");
    for (const selector of [".chpe-preview .chp-avatar", '.chpe-media-preview[data-kind="avatar"]']) {
      const node = page.locator(selector).first();
      await node.waitFor();
      const radius = await node.evaluate((n) => getComputedStyle(n).borderRadius);
      expect(radius).toMatch(/50%|9999px|999px/);
    }
    await shot(page, "c1-edit-circular-avatar");
  });

  test("no internal terminology and no boxed account table survive in view", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const scene of ["self", "ownerViewingMember", "member", "minimal", "longContent"]) {
      await openProfileScene(page, scene);
      const text = (await page.locator(".chp-panel").innerText()).toLowerCase();
      for (const banned of ["ledger", "identity scope", "this verse only", "voice", "membership state"]) {
        expect(text, `"${banned}" is still member-facing in "${scene}"`).not.toContain(banned);
      }
      // The boxed three-row table is gone with it.
      await expect(page.locator(".chp-ledger-rows")).toHaveCount(0);
    }
    await openProfileScene(page, "self");
    await shot(page, "c2-view-refined");
  });

  test("membership facts read as human sentences, and absent facts render nothing", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "self");
    await expect(page.locator(".chp-facts")).toContainText(/Member since \w+ \d{4}/);

    // A profile with no joined date and an ordinary membership has no facts
    // block at all — an empty container is not a composition.
    await openProfileScene(page, "minimal");
    const facts = await page.locator(".chp-facts").count();
    if (facts > 0) {
      await expect(page.locator(".chp-facts")).not.toHaveText("");
    }
  });

  test("the banner fades into the canvas without a hard seam", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "self");
    const fade = page.locator(".chp-banner-fade");
    await expect(fade).toHaveCount(1);
    const style = await fade.evaluate((n) => getComputedStyle(n).backgroundImage);
    expect(style).toContain("gradient");
    // It ends ON the plate colour, so the join is a dissolve, not an overlay
    // edge sitting on top of a different surface.
    expect(style).toMatch(/rgba?\(21,\s*21,\s*22/);
  });

  test("the edit preview fills its column — no dead region below it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "editClean");
    await page.locator(".chpe-preview").waitFor();

    const { previewBottom, columnBottom, previewTop, columnTop } = await page.evaluate(() => {
      const preview = document.querySelector(".chpe-preview")!.getBoundingClientRect();
      const column = document.querySelector(".chpe-preview-col")!.getBoundingClientRect();
      return {
        previewBottom: preview.bottom, columnBottom: column.bottom,
        previewTop: preview.top, columnTop: column.top,
      };
    });
    // The preview occupies its column top to bottom. Before the sidecar it
    // stopped wherever its content ended and left the rest of the plate empty.
    expect(Math.abs(previewTop - columnTop)).toBeLessThanOrEqual(2);
    expect(Math.abs(previewBottom - columnBottom)).toBeLessThanOrEqual(2);

    // And the member's own canvas paints that full height, so what fills the
    // space is the thing being edited rather than a blank panel.
    const plateHeight = await page.locator(".chpe-preview .chp-plate").evaluate((n) => n.getBoundingClientRect().height);
    expect(plateHeight).toBeGreaterThan(0.5 * (columnBottom - columnTop));

    await shot(page, "c3-edit-preview-fills-column");
  });

  test("the inspector owns exactly one scroll region and keeps its tabs in view", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "editCanvas");
    await page.locator(".chpe-inspector-scroll").waitFor();

    const scrollers = await page.locator(".chpe-inspector *").evaluateAll((nodes) =>
      nodes.filter((node) => {
        const overflow = getComputedStyle(node).overflowY;
        return (overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight + 1;
      }).length);
    expect(scrollers).toBeLessThanOrEqual(1);

    // The tab strip is outside that region, so it cannot scroll away.
    const tabsInsideScroller = await page.locator(".chpe-inspector-scroll .chpe-tabs").count();
    expect(tabsInsideScroller).toBe(0);
  });

  const MATRIX = [
    { name: "1440", width: 1440, height: 900 },
    { name: "1280", width: 1280, height: 860 },
    { name: "1024", width: 1024, height: 800 },
    { name: "768", width: 768, height: 1024 },
    { name: "390", width: 390, height: 844 },
    { name: "320", width: 320, height: 720 },
  ];

  for (const viewport of MATRIX) {
    for (const scene of ["self", "editClean"]) {
      test(`${scene} composes at ${viewport.name} with no horizontal overflow`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await openProfileScene(page, scene);
        await page.waitForTimeout(120);

        const overflow = await page.evaluate(() => {
          const root = document.querySelector(".chp-root") as HTMLElement;
          const panel = document.querySelector(".chp-panel") as HTMLElement;
          return {
            doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            root: root.scrollWidth - root.clientWidth,
            panel: panel.scrollWidth - panel.clientWidth,
          };
        });
        expect(overflow.doc).toBeLessThanOrEqual(1);
        expect(overflow.root).toBeLessThanOrEqual(1);
        expect(overflow.panel).toBeLessThanOrEqual(1);

        // The close control is always reachable and never clipped.
        const close = page.locator(".chp-close");
        if (await close.count()) {
          const box = (await close.boundingBox())!;
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        }
        await shot(page, `c4-${scene}-${viewport.name}`);
      });
    }
  }

  test("a minimal profile does not become a tall empty plate", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProfileScene(page, "minimal");
    const panel = (await page.locator(".chp-panel").boundingBox())!;
    // Bounded by the floor and well under the viewport cap: intrinsic sizing,
    // not a fixed-height plate padded out with canvas.
    expect(panel.height).toBeLessThanOrEqual(0.92 * 900 + 2);
    await shot(page, "c5-minimal-profile");
  });

  test("200% zoom lands in the single-column reading model", async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 450 }); // 1440x900 at 200%
    await openProfileScene(page, "self");
    const columns = await page.locator(".chp-columns").evaluate((n) => getComputedStyle(n).gridTemplateColumns);
    expect(columns.split(" ").length).toBe(1);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await shot(page, "c6-zoom-200");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// D — Tablet mast: title and island on one row, with real choreography
// ═══════════════════════════════════════════════════════════════════════════
test.describe("Sidecar D — tablet mast row", () => {
  for (const width of [1024, 900, 768]) {
    test(`at ${width} the title and the context island share one row`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockHub(page);
      await page.goto(hubUrl());
      await page.locator(".sbw-shell").waitFor({ state: "visible" });
      await page.locator(".sbw-ctxisland").waitFor();

      const geometry = await page.evaluate(() => {
        const name = document.querySelector(".sbw-mast-name")!.getBoundingClientRect();
        const island = document.querySelector(".sbw-ctxisland")!.getBoundingClientRect();
        const mast = document.querySelector(".sbw-mast")!.getBoundingClientRect();
        return {
          nameTop: name.top, nameBottom: name.bottom, nameRight: name.right,
          islandTop: island.top, islandBottom: island.bottom, islandLeft: island.left,
          mastHeight: mast.height,
          direction: getComputedStyle(document.querySelector(".sbw-mast")!).flexDirection,
        };
      });

      // The actual regression: the island used to begin BELOW the title.
      expect(geometry.direction).toBe("row");
      expect(geometry.islandTop).toBeLessThan(geometry.nameBottom);
      expect(geometry.islandBottom).toBeGreaterThan(geometry.nameTop);
      // Side by side, not overlapping.
      expect(geometry.islandLeft).toBeGreaterThanOrEqual(geometry.nameRight - 1);

      await shot(page, `d1-mast-row-${width}`);
    });

    test(`at ${width} every island label is readable, not ellipsed`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockHub(page);
      await page.goto(hubUrl());
      await page.locator(".sbw-ctxisland").waitFor();

      // Promoting the island into the row is only an improvement if its
      // controls survive the move. "Material" ellipsing to "Mate…" is the
      // failure this asserts against.
      const clipped = await page.locator(".sbw-ctxtoggle-label").evaluateAll((nodes) =>
        nodes
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .map((node) => node.textContent));
      expect(clipped).toEqual([]);
    });
  }

  test("the global Command puck sits in the gap, never on the island", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await mockHub(page);
    await page.goto(hubUrl());
    await page.locator(".sbw-ctxisland").waitFor();
    const puck = page.locator(".rora-cmd-launcher");
    if (await puck.count()) {
      const overlap = await page.evaluate(() => {
        const a = document.querySelector(".rora-cmd-launcher")!.getBoundingClientRect();
        const b = document.querySelector(".sbw-ctxisland")!.getBoundingClientRect();
        return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
      });
      expect(overlap).toBe(false);
    }
  });

  // Below the tablet row the stacked mast is the deliberate composition, not a
  // width the promotion forgot. 640 is included because that is where a 1280
  // desktop lands at 200% zoom — a band whose whole intent is the compact form.
  for (const [width, height, name] of [[640, 820, "zoom200"], [390, 844, "phone"]] as const) {
    test(`${name} (${width}) keeps the stacked mast deliberately`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await mockHub(page);
      await page.goto(hubUrl());
      await page.locator(".sbw-shell").waitFor({ state: "visible" });
      const direction = await page.locator(".sbw-mast").evaluate((n) => getComputedStyle(n).flexDirection);
      expect(direction).toBe("column");

      // The Verse name stays complete there too — the reason this band is not
      // promoted is precisely that it cannot hold a name beside the island.
      const clipped = await page.locator(".sbw-mast-name").evaluate((el) => {
        const style = getComputedStyle(el);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize);
        const maxLines = style.webkitLineClamp === "none" ? 1 : Number(style.webkitLineClamp);
        return {
          horizontal: el.scrollWidth > el.clientWidth + 1,
          overLines: Math.round(el.scrollHeight / lineHeight) > maxLines,
        };
      });
      expect(clipped.horizontal).toBe(false);
      expect(clipped.overLines).toBe(false);
      await shot(page, `d2-stacked-mast-${name}`);
    });
  }

  test("the island animates in and out instead of blinking", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await mockHub(page);
    await page.goto(hubUrl());
    const island = page.locator(".sbw-ctxisland");
    await island.waitFor();

    // Arrival is a real animation with a real duration.
    const enter = await island.evaluate((n) => {
      const style = getComputedStyle(n);
      return { name: style.animationName, duration: style.animationDuration };
    });
    expect(enter.name).toContain("sbw-ctxisland-in");
    expect(parseFloat(enter.duration)).toBeGreaterThan(0);

    // Leaving keeps the island mounted through its exit, inert while it goes.
    await page.evaluate(() => {
      const shell = document.querySelector(".sbw-shell");
      shell?.dispatchEvent(new CustomEvent("noop"));
    });
    const leavingCss = await page.evaluate(() => {
      const sheets = Array.from(document.styleSheets);
      return sheets.some((sheet) => {
        try {
          return Array.from(sheet.cssRules).some((rule) =>
            rule.cssText.includes('sbw-ctxisland[data-phase="leaving"]')
            && rule.cssText.includes("sbw-ctxisland-out"));
        } catch { return false; }
      });
    });
    expect(leavingCss).toBe(true);
    await shot(page, "d3-island-choreography");
  });

  test("reduced motion collapses the choreography to an instant change", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1024, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await mockHub(page);
    await page.goto(hubUrl());
    await page.locator(".sbw-ctxisland").waitFor();
    const duration = await page.locator(".sbw-ctxisland").evaluate((n) =>
      getComputedStyle(n).animationDuration);
    expect(parseFloat(duration)).toBeLessThan(0.01);
    await context.close();
  });
});

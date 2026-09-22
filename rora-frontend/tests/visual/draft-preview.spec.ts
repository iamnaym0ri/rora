// Track A / A2a (R5) — the outreach draft preview renders AS THE REAL RECIPE.
//
// All nine layouts (3 recipes × 3 structural layouts) at a 390px phone and a
// 1440px desktop, against a mocked token route. For every one it asserts:
//   · the disclosure banner, with the brief's exact sentence;
//   · `noindex, nofollow` and `no-referrer` in the document head;
//   · the real layout root for the draft's layout key is mounted;
//   · structural placeholders are present;
//   · NO FAKE CONTENT: no work rows, featured cards, message rows, avatars
//     images or presence, and no digit anywhere in the recipe surface (so no
//     counts and no timestamps);
//   · Reader's scaffold topics render as labelled structure, never as works.
// Plus the unavailable page for an unreadable token, and a malformed token
// that must not reach the network at all.
//
// Screenshots land in DRAFT_PREVIEW_SHOTS_DIR when set (the A2a report uses
// them); otherwise in Playwright's own output directory.

import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { mockUnauthenticatedApi } from "./helpers";

const TOKEN = "Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4zAb7cDe0fGh2";
const EXPIRES = "2026-10-21T12:00:00.000Z";
const COMMUNITY = "Salt Line Writers";
const SHOTS = process.env.DRAFT_PREVIEW_SHOTS_DIR || "";
const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

function base(recipeKey: string, recipeLabel: string, layoutKey: string, surface: Record<string, unknown>, structure: Record<string, unknown>) {
  return {
    ok: true,
    draft: { communityName: COMMUNITY, recipeKey, recipeLabel, expiresAt: EXPIRES },
    verse: { id: 1, name: COMMUNITY, tagline: "Essays and field notes from a changing coast" },
    surface: { tone: "quiet", defaultSurface: "feed", navigationSkin: null, accentColor: null, designTokens: {}, ...surface },
    presentation: { layoutKey, presentationKey: null, surfaces: null },
    structure,
  };
}

const READER_TOPICS = ["Field Notes", "Survey Data", "Letters", "Oral Histories"];
const reader = (layoutKey: string) => base("editorial_journal.reader", "Reader", layoutKey,
  { archetype: "editorial_journal", styleProfile: "editorial", regionPolicyShape: "one_region" },
  {
    verseTitle: COMMUNITY,
    title: "The Salt Line",
    description: "An archive of essays and field notes about the eroding coast, filed by topic.",
    recipeLabel: "Reader",
    surfaceLabel: "Archive",
    topics: READER_TOPICS,
  });
const showcase = (layoutKey: string) => base("gallery_showcase.showcase_wall", "Showcase", layoutKey,
  { archetype: "gallery_showcase", styleProfile: "gallery", regionPolicyShape: "one_region" },
  {
    verseTitle: COMMUNITY,
    title: COMMUNITY,
    statement: "A wall for a photography collective that walks the same stretch of shore every week.",
    materialsLabel: "Materials",
  });
const channelHub = (layoutKey: string) => base("chat_community.channel_hub", "Channel Hub", layoutKey,
  { archetype: "chat_community", styleProfile: "community", regionPolicyShape: "four_region_chat" },
  {
    name: COMMUNITY,
    descriptor: "A writing circle moving out of a flat group chat into named rooms.",
    rooms: [
      {
        id: 1, name: "Start here", channels: [
          { access: "readable", id: 1, roomId: 1, slug: "welcome", name: "welcome", kind: "text", readPolicy: "members", postingState: "read_only", postingRestriction: "channel_policy", topic: "What this circle is for" },
          { access: "readable", id: 2, roomId: 1, slug: "announcements", name: "announcements", kind: "text", readPolicy: "members", postingState: "read_only", postingRestriction: "channel_policy" },
        ],
      },
      {
        id: 2, name: "Workshop", channels: [
          { access: "readable", id: 3, roomId: 2, slug: "drafts", name: "drafts", kind: "text", readPolicy: "members", postingState: "enabled", topic: "Share work in progress" },
          { access: "readable", id: 4, roomId: 2, slug: "critique", name: "critique", kind: "text", readPolicy: "members", postingState: "enabled" },
          { access: "locked", id: 5, roomId: 2 },
        ],
      },
    ],
  });

const CASES = [
  { key: "reader-ink-archive", payload: reader("reader.layout.ink_archive.v1"), root: '[data-reader-layout="ink_archive"]' },
  { key: "reader-reading-room", payload: reader("reader.layout.reading_room.v1"), root: '[data-reader-layout="reading_room"]' },
  { key: "reader-broadsheet", payload: reader("reader.layout.broadsheet.v1"), root: '[data-reader-layout="broadsheet"]' },
  { key: "showcase-home-rail", payload: showcase("showcase.layout.homeRail.v1"), root: '[data-showcase-layout-root="home-rail"]' },
  { key: "showcase-promenade", payload: showcase("showcase.layout.promenade.v1"), root: '[data-showcase-layout-root="promenade"]' },
  { key: "showcase-cabinet", payload: showcase("showcase.layout.cabinet.v1"), root: '[data-showcase-layout-root="cabinet"]' },
  { key: "channel-hub-switchboard", payload: channelHub("channel_hub.layout.switchboard.v1"), root: ".sbw-shell, .sbw" },
  { key: "channel-hub-stage-rail", payload: channelHub("channel_hub.layout.stage_forward_rail.v1"), root: "[class*='chxr']" },
  { key: "channel-hub-community-map", payload: channelHub("channel_hub.layout.community_map.v1"), root: "[class*='chxm']" },
];

async function mockPreview(page: Page, body: unknown, status = 200) {
  const calls: string[] = [];
  await mockUnauthenticatedApi(page);
  await page.route("**/verses/draft-preview/**", async (route) => {
    calls.push(route.request().url());
    await route.fulfill({
      status,
      contentType: "application/json",
      headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
      body: JSON.stringify(body),
    });
  });
  // Nothing else in a preview may reach a recipe runtime endpoint. Matched on
  // the API path only — Vite also serves source modules under `src/verses/`.
  await page.route((url) => url.pathname.startsWith("/verses/"), async (route) => {
    if (route.request().url().includes("/verses/draft-preview/")) return route.fallback();
    calls.push(`UNEXPECTED ${route.request().url()}`);
    return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  return calls;
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

async function assertPreviewContract(page: Page, rootSelector: string) {
  const banner = page.locator('[data-role="draft-preview-banner"]');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(`Prepared by Rora as a preview for ${COMMUNITY}. ${COMMUNITY} hasn't created or endorsed this space. This preview expires on October 21, 2026.`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  await expect(page.locator(rootSelector).first()).toBeVisible();
  expect(await page.locator("[data-draft-placeholder]").count()).toBeGreaterThan(0);

  const stage = page.locator(".dp-stage");
  // No fake content of any shape.
  for (const selector of [
    "article.rd-work", ".rd-featc", ".rd-workskel",          // Reader works, featured, skeletons
    ".sw-plate", ".sw-feat", ".sp-panel", ".sp-big", ".sc-rec", ".sc-lead", // Showcase works
    ".sbw-msg", "[data-message-id]", ".sbw-node-streamlist",  // Channel Hub messages
    ".rd-setup", "[data-role='showcase-setup']",              // owner setup
    "img",                                                   // no avatars or pictures
  ]) {
    expect(await stage.locator(selector).count(), selector).toBe(0);
  }
  // No count and no timestamp anywhere in the recipe surface. Decorative,
  // aria-hidden ornaments (a layout's folio numerals "01 02 03") are structure,
  // not figures, and are excluded.
  const text = await stage.evaluate((node) => {
    const clone = node.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return clone.textContent || "";
  });
  expect(text, "a digit in the recipe surface").not.toMatch(/\d/);
}

test.describe("outreach draft preview", () => {
  for (const viewport of VIEWPORTS) {
    for (const entry of CASES) {
      test(`${entry.key} @${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const calls = await mockPreview(page, entry.payload);
        await page.goto(`/p/${TOKEN}`);
        await expect(page.locator('[data-draft-preview-state="ready"]')).toBeVisible({ timeout: 30_000 });
        await page.waitForTimeout(400);
        await assertPreviewContract(page, entry.root);
        if (entry.key.startsWith("reader")) {
          // The scaffold topics are structure: they appear as topic shelves on
          // an index that is reachable, and never as a work row.
          const surface = page.locator(".dp-stage");
          const indexText = await surface.innerText();
          const wide = viewport.width >= 1000;
          if (entry.key !== "reader-broadsheet" && (wide || entry.key === "reader-ink-archive")) {
            for (const topic of READER_TOPICS) expect(indexText).toContain(topic);
          }
          expect(await surface.locator("article.rd-work").count()).toBe(0);
        }
        await shot(page, `${entry.key}-${viewport.name}`);
        expect(calls.filter((call) => call.startsWith("UNEXPECTED"))).toEqual([]);
      });
    }
  }

  test("a channel opens locally onto an empty, placeholder conversation", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const calls = await mockPreview(page, channelHub("channel_hub.layout.switchboard.v1"));
    await page.goto(`/p/${TOKEN}`);
    await expect(page.locator('[data-draft-preview-state="ready"]')).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /drafts/i }).first().click();
    await expect(page.locator('[data-draft-placeholder="channel-hub-channel"]')).toBeVisible();
    await expect(page.locator('[data-draft-placeholder="channel-hub-channel"]')).toContainText("Conversations in this channel will appear here.");
    await shot(page, "channel-hub-switchboard-channel-1440");
    expect(calls.filter((call) => call.startsWith("UNEXPECTED"))).toEqual([]);
  });

  for (const viewport of VIEWPORTS) {
    test(`an unreadable token shows the plain unavailable page @${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await mockPreview(page, { ok: false, code: "preview_unavailable", error: "This preview is no longer available." }, 404);
      await page.goto(`/p/${TOKEN}`);
      await expect(page.getByRole("heading", { name: "This preview is no longer available" })).toBeVisible();
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
      await expect(page.locator('[data-role="draft-preview-banner"]')).toHaveCount(0);
      await shot(page, `unavailable-${viewport.name}`);
    });
  }

  test("a malformed token never reaches the network", async ({ page }) => {
    const calls = await mockPreview(page, reader("reader.layout.ink_archive.v1"));
    await page.goto("/p/not-a-token");
    await expect(page.getByRole("heading", { name: "This preview is no longer available" })).toBeVisible();
    expect(calls).toEqual([]);
  });
});

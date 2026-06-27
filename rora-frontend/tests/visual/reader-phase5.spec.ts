// Reader Phase 5 browser acceptance smoke.
//
// This is a mocked-browser complement to the live Supabase proof. It exercises
// the real Reader runtime component at desktop and phone widths without needing
// a live authenticated app session.

import { expect, test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const READER_VERSE_ID = 990_501;
const READER_SLUG = "reader-phase5-browser";

function compileReaderFixture() {
  const config = {
    name: "Reader Browser Proof",
    slug: READER_SLUG,
    tagline: "A quiet archive for browser acceptance.",
    description: "A small Reader archive fixture for desktop and mobile testing.",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#c2a35e" },
    archetype: "editorial_journal",
    recipe: "reader",
    variant: "research_archive",
    recipeStarter: "research_archive",
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: READER_VERSE_ID });
  if (!compiled.valid) throw new Error(`Reader fixture compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`Reader fixture validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

const READER_PAYLOAD = compileReaderFixture();

const READER_WORKS = [
  {
    id: 8101,
    text: "This body-lite work proves the Reader View opens from the archive.",
    visibility: "public",
    createdAt: "2026-06-27T04:00:00.000Z",
    author: { displayName: "Visual User", username: "visual_user", pfp: "" },
    reader: {
      kind: "work",
      title: "Open Methods in Quiet Systems",
      excerpt: "A public working paper for the Reader browser proof.",
      topic: "Papers",
      topicKey: "papers",
      featured: true,
      publishedAt: "2026-06-27T04:00:00.000Z",
      resourceIds: ["res-link", "res-note"],
      coverResourceId: null,
      sourceLabel: "Working Paper",
    },
    metadata: {
      reader: {
        kind: "work",
        title: "Open Methods in Quiet Systems",
        excerpt: "A public working paper for the Reader browser proof.",
        topic: "Papers",
        topicKey: "papers",
        featured: true,
        publishedAt: "2026-06-27T04:00:00.000Z",
        resourceIds: ["res-link", "res-note"],
        coverResourceId: null,
        sourceLabel: "Working Paper",
      },
    },
  },
  {
    id: 8102,
    text: "Private draft body.",
    visibility: "private",
    createdAt: "2026-06-26T04:00:00.000Z",
    author: { displayName: "Visual User", username: "visual_user", pfp: "" },
    reader: {
      kind: "work",
      title: "Internal Draft",
      excerpt: "A private work used to check owner visibility labels.",
      topic: "Notes",
      topicKey: "notes",
      featured: false,
      publishedAt: "2026-06-26T04:00:00.000Z",
      resourceIds: [],
      coverResourceId: null,
      sourceLabel: "Draft",
    },
  },
];

const OWNER_RESOURCES = [
  {
    id: "res-link",
    resourceType: "link",
    title: "Source Link",
    description: "A public source link.",
    url: "https://example.com/source",
    visibility: "public",
    metadata: {},
  },
  {
    id: "res-note",
    resourceType: "text",
    title: "Member Note",
    description: "A members-only note.",
    url: null,
    visibility: "members",
    metadata: { body: "A note visible only to members." },
  },
];

type ReaderRole = "owner" | "member" | "visitor";

async function mockReaderApi(page: Page, role: ReaderRole = "owner") {
  const subAccId = role === "owner" ? 9001 : 9002;
  const works = role === "owner" ? READER_WORKS : READER_WORKS.filter((work) => work.visibility === "public");
  const resources = role === "owner" ? OWNER_RESOURCES : OWNER_RESOURCES.filter((r) => r.visibility === "public");

  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: READER_VERSE_ID }) }),
  );

  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: {
          ...READER_PAYLOAD,
          id: READER_VERSE_ID,
          verse_id: READER_VERSE_ID,
          slug: READER_SLUG,
          owner_user_id: 1001,
          member_count: 2,
          rooms: [],
          members: [],
        },
        manifest: READER_PAYLOAD.manifest,
        subAcc: role === "visitor" ? null : {
          id: subAccId,
          versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "reader_guest",
          membership: { role },
          profiledata: {
            username: role === "owner" ? "visual_user" : "reader_guest",
            name: role === "owner" ? "Visual User" : "Reader Guest",
          },
        },
      }),
    }),
  );

  await page.route(`**/verses/${READER_VERSE_ID}/recipeState`, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }),
    }),
  );

  await page.route("**/verses/feed/item**", (route: Route) => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get("postId");
    const post = works.find((work) => String(work.id) === String(id)) || works[0];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post }) });
  });

  await page.route("**/verses/feed**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: works, nextCursor: null }) }),
  );

  await page.route("**/verses/**/resources**", (route: Route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/access")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, access: { url: "https://example.com/source" } }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: role === "owner" } }),
    });
  });
}

async function openReader(page: Page, viewport: { width: number; height: number }, role: ReaderRole = "owner") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockReaderApi(page, role);
  await page.goto(`/verse/${READER_SLUG}/feed`);
  await waitForAppReady(page, ".rd");
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);
}

test.describe("Reader Phase 5 browser acceptance", () => {
  test("owner can understand the archive, open a work, and reach composer/references on desktop", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");

    await expect(page.locator('[data-role="masthead"]')).toContainText("Reader Browser Proof");
    await expect(page.locator(".rd-btn.primary", { hasText: "New work" })).toBeVisible();
    await expect(page.locator('[data-role="reader-setup"]')).toBeVisible();
    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");
    await expect(page.locator(".rd-railref", { hasText: "Source Link" }).first()).toBeVisible();

    await page.locator(".rd-latest").click();
    await expect(page.locator(".rd-readerview")).toContainText("Open Methods in Quiet Systems");
    await expect(page.locator(".rd-rv-related")).toContainText("Source Link");
    await page.locator(".rd-rv-back").click();

    await page.locator(".rd-nav button", { hasText: "References" }).click();
    await expect(page.locator('[data-role="references-head"]')).toContainText("References");
    await expect(page.locator(".rd-ref", { hasText: "Member Note" })).toBeVisible();

    await page.locator(".rd-btn.primary", { hasText: "New work" }).click();
    await expect(page.locator(".rd-compose")).toBeVisible();
    const publishButton = page.locator(".rd-btn.primary", { hasText: "Publish work" });
    await expect(publishButton).toBeDisabled();
    await page.locator(".rd-cinput.title").fill("Browser acceptance work");
    await expect(publishButton).toBeEnabled();
    await expectNoHorizontalOverflow(page);
  });

  test("member phone view hides owner controls and keeps Reader surfaces readable", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "member");

    await expect(page.locator(".rd-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    await expect(page.locator(".rd-railref", { hasText: "Source Link" }).first()).toBeVisible();
    await expect(page.locator(".rd-ref", { hasText: "Member Note" })).toHaveCount(0);

    await page.locator(".rd-work", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview")).toBeVisible();
    await expect(page.locator(".rd-rv-body")).toContainText("body-lite work");
    await expectNoHorizontalOverflow(page);
  });

  test("non-member visitor can read public archive content without owner controls", async ({ page }) => {
    await openReader(page, { width: 1280, height: 820 }, "visitor");

    await expect(page.locator('[data-role="masthead"]')).toContainText("Reader Browser Proof");
    await expect(page.locator(".rd-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");
    await expect(page.locator('[data-role="works-index"]')).not.toContainText("Internal Draft");
    await expect(page.locator(".rd-railref", { hasText: "Source Link" }).first()).toBeVisible();
    await expect(page.locator(".rd-railref", { hasText: "Member Note" })).toHaveCount(0);

    await page.locator(".rd-work", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Open Methods in Quiet Systems");
    await expectNoHorizontalOverflow(page);
  });
});

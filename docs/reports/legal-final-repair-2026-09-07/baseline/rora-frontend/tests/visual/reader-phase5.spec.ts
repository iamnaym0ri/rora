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
    updatedAt: "2026-06-27T04:00:00.000Z",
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
    updatedAt: "2026-06-26T04:00:00.000Z",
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
type ReaderMockOptions = {
  worksNextCursor?: string | null;
  nextWorks?: Array<Record<string, unknown>>;
  resourcesNextCursor?: string | null;
  nextResources?: Array<Record<string, unknown>>;
};

async function mockReaderApi(page: Page, role: ReaderRole = "owner", options: ReaderMockOptions = {}) {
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

  // Canonical Reader runtime boundary: browser role hints are deliberately
  // ignored by the component; capabilities and visibility come from these
  // server-shaped projections.
  await page.route(`**/verses/${READER_VERSE_ID}/reader/runtime`, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        runtime: {
          verseId: READER_VERSE_ID,
          recipeInstanceId: "reader-fixture-instance",
          identity: {
            title: "Reader Browser Proof",
            description: "A quiet archive for browser acceptance.",
            curator: { displayName: "Visual User", avatar: null, subaccountId: 9001 },
          },
          capabilities: {
            canManageWorks: role === "owner",
            canEditArchiveIdentity: role === "owner",
            canShare: true,
          },
        },
      }),
    }),
  );

  await page.route(`**/verses/${READER_VERSE_ID}/reader/works**`, (route: Route) => {
    const url = new URL(route.request().url());
    const itemMatch = url.pathname.match(/\/reader\/works\/(\d+)$/);
    if (itemMatch) {
      const work = works.find((entry) => String(entry.id) === itemMatch[1]);
      return route.fulfill({
        status: work ? 200 : 404,
        contentType: "application/json",
        body: JSON.stringify(work ? { ok: true, work } : { ok: false, error: "Work not found." }),
      });
    }
    const lifecycle = url.searchParams.get("lifecycle") || "active";
    const pageWorks = url.searchParams.get("cursor") ? (options.nextWorks || []) : works;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        works: lifecycle === "archived" ? [] : pageWorks,
        nextCursor: lifecycle === "archived" || url.searchParams.get("cursor") ? null : (options.worksNextCursor || null),
        meta: { countKind: "loaded", count: lifecycle === "archived" ? 0 : pageWorks.length },
      }),
    });
  });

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
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    if (pathname.endsWith("/access")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, access: { url: "https://example.com/source" } }),
      });
    }
    const pageResources = url.searchParams.get("cursor") ? (options.nextResources || []) : resources;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        resources: pageResources.map((resource) => ({ ...resource, status: "active", moderationStatus: "clean" })),
        nextCursor: url.searchParams.get("cursor") ? null : (options.resourcesNextCursor || null),
        meta: { countKind: "loaded", count: pageResources.length },
        viewer: { viewerCanManage: role === "owner" },
      }),
    });
  });
}

async function openReader(
  page: Page,
  viewport: { width: number; height: number },
  role: ReaderRole = "owner",
  options: ReaderMockOptions = {},
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockReaderApi(page, role, options);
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
    await expect(page.locator(".rd-mastbtn.primary", { hasText: "New work" })).toBeVisible();
    await expect(page.locator('[data-role="reader-setup"]')).toBeVisible();
    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");

    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Open Methods in Quiet Systems");
    await expect(page.locator(".rd-rv-related")).toContainText("Source Link");
    await page.locator(".rd-rv-back").click();

    await page.locator(".rd-nav button", { hasText: "References" }).click();
    await expect(page.getByRole("heading", { name: "References", exact: true })).toBeVisible();
    await expect(page.locator(".rd-ref", { hasText: "Member Note" })).toBeVisible();

    await page.locator(".rd-mastbtn.primary", { hasText: "New work" }).click();
    await expect(page.locator(".rd-compose")).toBeVisible();
    const publishButton = page.locator(".rd-btn.primary", { hasText: "Publish work" });
    await expect(publishButton).toBeDisabled();
    await page.locator(".rd-cinput.title").fill("Browser acceptance work");
    await expect(publishButton).toBeEnabled();
    await expectNoHorizontalOverflow(page);
  });

  test("member phone view hides owner controls and keeps Reader surfaces readable", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "member");

    await expect(page.locator(".rd-mastbtn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator(".rd-ref", { hasText: "Source Link" }).first()).toBeVisible();
    await expect(page.locator(".rd-ref", { hasText: "Member Note" })).toHaveCount(0);
    await page.locator(".rd-nav").getByRole("button", { name: "Archive", exact: true }).click();

    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview")).toBeVisible();
    await expect(page.locator(".rd-rv-body")).toContainText("body-lite work");
    await expectNoHorizontalOverflow(page);
  });

  test("owner create, edit, feature, archive, and restore use the typed runtime paths", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");

    let revision = 0;
    let current = JSON.parse(JSON.stringify(READER_WORKS[0]));
    let created: Record<string, unknown> | null = null;
    const operations: string[] = [];
    const nextRevision = () => `2026-06-27T04:00:${String(++revision).padStart(2, "0")}.000Z`;
    const withReader = (work: any, reader: Record<string, unknown>) => ({
      ...work,
      reader,
      metadata: { ...(work.metadata || {}), reader },
      updatedAt: nextRevision(),
    });

    await page.route("**/verses/aesthetic/posts/create", (route: Route) => {
      operations.push("create");
      const reader = {
        kind: "work", title: "Created through canonical runtime", excerpt: "", topic: "Notes",
        topicKey: "notes", featured: false, publishedAt: nextRevision(), resourceIds: [],
        coverResourceId: null, sourceLabel: "",
      };
      created = {
        id: 8200, body: "Created body", visibility: "public", reader,
        metadata: { reader }, author: { displayName: "Visual User" }, updatedAt: nextRevision(),
      };
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true, postId: 8200 }) });
    });

    await page.route(`**/verses/${READER_VERSE_ID}/reader/works/**`, (route: Route) => {
      const url = new URL(route.request().url());
      const segments = url.pathname.split("/").filter(Boolean);
      const workId = segments[segments.indexOf("works") + 1];
      const operation = segments[segments.indexOf("works") + 2] || "";
      if (route.request().method() === "GET") {
        const work = workId === "8200" ? created : current;
        return route.fulfill({ status: work ? 200 : 404, contentType: "application/json", body: JSON.stringify({ ok: !!work, work }) });
      }
      const payload = route.request().postDataJSON();
      if (route.request().method() === "PATCH") {
        operations.push("edit");
        const reader = { ...current.reader, ...(payload.changes?.reader || {}) };
        current = withReader({
          ...current,
          body: payload.changes?.body,
          visibility: payload.changes?.visibility,
        }, reader);
      } else if (operation === "feature") {
        operations.push("feature");
        current = withReader(current, { ...current.reader, featured: payload.featured === true });
      } else if (operation === "archive") {
        operations.push("archive");
        current = withReader(current, { ...current.reader, featured: false, archivedAt: nextRevision() });
      } else if (operation === "restore") {
        operations.push("restore");
        const reader = { ...current.reader, featured: false };
        delete reader.archivedAt;
        current = withReader(current, reader);
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, work: current }) });
    });

    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.locator(".rd-cinput.title").fill("Created through canonical runtime");
    await page.getByRole("button", { name: "Publish work" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Created through canonical runtime");
    await page.locator(".rd-rv-back").click();

    const originalRow = page.locator(".rd-work", { hasText: "Open Methods in Quiet Systems" });
    await originalRow.getByRole("button", { name: /^Edit\b/ }).click();
    await page.locator(".rd-cinput.title").fill("Edited Methods in Quiet Systems");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Edited Methods in Quiet Systems");
    await page.locator(".rd-rv-back").click();

    const editedRow = page.locator(".rd-work", { hasText: "Edited Methods in Quiet Systems" });
    await editedRow.getByRole("button", { name: /^Unfeature\b/ }).click();
    await expect(editedRow.getByRole("button", { name: /^Feature\b/ })).toBeVisible();
    await editedRow.getByRole("button", { name: /^Archive\b/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Archive work" }).click();
    await expect(page.locator(".rd-work", { hasText: "Edited Methods in Quiet Systems" })).toHaveCount(0);

    await page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true }).click();
    const archivedRow = page.locator(".rd-work", { hasText: "Edited Methods in Quiet Systems" });
    await archivedRow.getByRole("button", { name: /^Restore\b/ }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Restore work" }).click();
    await expect(archivedRow).toHaveCount(0);
    expect(operations).toEqual(["create", "edit", "feature", "archive", "restore"]);
  });

  test("URL history and dirty draft guard preserve state until explicit discard", async ({ page }) => {
    await openReader(page, { width: 1280, height: 820 }, "owner");

    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page).toHaveURL(/work=8101/);
    await page.goBack();
    await expect(page.locator(".rd-readerview")).toHaveCount(0);

    await page.getByRole("button", { name: "New work", exact: true }).click();
    await page.locator(".rd-cinput.title").fill("Draft that must survive navigation");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    const guard = page.getByRole("alertdialog", { name: "Discard unsaved work?" });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Keep draft" }).click();
    await expect(page.locator(".rd-cinput.title")).toHaveValue("Draft that must survive navigation");

    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Discard unsaved work?" })
      .getByRole("button", { name: "Discard draft" }).click();
    await expect(page).toHaveURL(/section=references/);
    await expect(page.getByRole("heading", { name: "References", exact: true })).toBeVisible();
  });

  test("work and reference paging append beyond the first loaded page", async ({ page }) => {
    const pagedReader = {
      ...READER_WORKS[0],
      id: 8103,
      reader: { ...READER_WORKS[0].reader, title: "Second Page Work", featured: false },
      metadata: {
        reader: { ...READER_WORKS[0].reader, title: "Second Page Work", featured: false },
      },
    };
    const pagedResource = {
      id: "res-page-two",
      resourceType: "link",
      title: "Second Page Reference",
      description: "Loaded from the next bound Resource page.",
      url: "https://example.com/page-two",
      visibility: "public",
      metadata: {},
    };
    await openReader(page, { width: 1280, height: 820 }, "owner", {
      worksNextCursor: "works-next",
      nextWorks: [pagedReader],
      resourcesNextCursor: "resources-next",
      nextResources: [pagedResource],
    });

    await page.getByRole("button", { name: "Load more works" }).click();
    await expect(page.locator(".rd-work", { hasText: "Second Page Work" })).toBeVisible();
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await page.getByRole("button", { name: "Load more references" }).click();
    await expect(page.locator(".rd-ref", { hasText: "Second Page Reference" })).toBeVisible();
  });

  test("non-member visitor can read public archive content without owner controls", async ({ page }) => {
    await openReader(page, { width: 1280, height: 820 }, "visitor");

    await expect(page.locator('[data-role="masthead"]')).toContainText("Reader Browser Proof");
    await expect(page.locator(".rd-mastbtn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    await expect(page.locator('[data-role="works-index"]')).toContainText("Open Methods in Quiet Systems");
    await expect(page.locator('[data-role="works-index"]')).not.toContainText("Internal Draft");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator(".rd-ref", { hasText: "Source Link" }).first()).toBeVisible();
    await expect(page.locator(".rd-ref", { hasText: "Member Note" })).toHaveCount(0);
    await page.locator(".rd-nav").getByRole("button", { name: "Archive", exact: true }).click();

    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await expect(page.locator(".rd-readerview")).toContainText("Open Methods in Quiet Systems");
    await expectNoHorizontalOverflow(page);
  });
});

import { fileURLToPath } from "node:url";
// READER DEEP RECON (part B) — targeted structural probes.
// Temporary recon harness; fixture-only; measures, does not gate.

import { test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(HERE, "../../test-results/recipe-era/self-verse-variant-layer/reader/reader-deep-recon-evidence");
const VERSE_ID = 990_778;
const SLUG = "reader-deep-recon-b";
const out: Record<string, unknown>[] = [];

function payload() {
  const cfg = {
    name: "The Ink Archive", slug: SLUG, tagline: "A quiet archive.", description: "A quiet archive.",
    tone: "archival", privacy: "public", hero: { type: "palette", value: "#c2a35e" },
    archetype: "editorial_journal", recipe: "reader", variant: "research_archive", recipeStarter: "research_archive",
  };
  const c = compiler.compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  return compiler.validateCompiledPayload("aesthetic_club", c.payload).payload;
}
const PAYLOAD = payload();

const LONG = "A Note With An Extremely Long Reference Label That Should Truncate Rather Than Overflow The Rail Instead Of Bleeding";
const RESOURCES = [
  { id: "r1", resourceType: "pdf", title: LONG, description: "A long description that also needs to stay inside its row and not collide with the visibility badge column.", url: null, visibility: "members", metadata: {} },
  { id: "r2", resourceType: "link", title: "Short", description: "Short desc.", url: "https://example.com", visibility: "public", metadata: {} },
];
const READER = { kind: "work", title: "W", excerpt: "E", topic: "Papers", topicKey: "papers", featured: false, publishedAt: "2026-06-20T10:00:00.000Z", resourceIds: ["r1", "r2"], coverResourceId: null, sourceLabel: "" };
const WORKS = [{ id: 1, text: "Body.", visibility: "public", createdAt: READER.publishedAt, author: { displayName: "E. M.", username: "em", pfp: "" }, reader: READER, metadata: { reader: READER } }];

async function mock(page: Page) {
  await page.route("**/verses/resolve/**", (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) }));
  await page.route("**/verses/enter/**", (r: Route) => r.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      verse: { ...PAYLOAD, id: VERSE_ID, verse_id: VERSE_ID, slug: SLUG, owner_user_id: 1001, member_count: 2, rooms: [], members: [] },
      manifest: PAYLOAD.manifest,
      subAcc: { id: 9001, versetype: "self_verse", username: "visual_user", membership: { role: "owner" }, profiledata: { username: "visual_user", name: "E. M." } },
    }),
  }));
  await page.route(`**/verses/${VERSE_ID}/recipeState`, (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) }));
  await page.route("**/verses/feed/item**", (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post: WORKS[0] }) }));
  await page.route("**/verses/feed**", (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: WORKS, nextCursor: null }) }));
  await page.route("**/verses/**/resources**", (r: Route) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: RESOURCES, viewer: { viewerCanManage: true } }) }));
}

async function open(page: Page, w: number, h: number) {
  await page.setViewportSize({ width: w, height: h });
  await mockAuthenticatedApi(page);
  await mock(page);
  await page.goto(`/verse/${SLUG}/feed`);
  await waitForAppReady(page, ".rd");
}

test("label truncation + row overflow", async ({ page }) => {
  await open(page, 1440, 900);
  const rail = await page.evaluate(() => {
    const r = document.querySelector<HTMLElement>(".rd-railref");
    const t = document.querySelector<HTMLElement>(".rd-railref .t");
    const railBox = document.querySelector<HTMLElement>(".rd-rail");
    if (!r || !t || !railBox) return null;
    const cs = getComputedStyle(t);
    return {
      railWidth: Math.round(railBox.getBoundingClientRect().width),
      rowWidth: Math.round(r.getBoundingClientRect().width),
      labelWidth: Math.round(t.getBoundingClientRect().width),
      labelRight: Math.round(t.getBoundingClientRect().right),
      railRight: Math.round(railBox.getBoundingClientRect().right),
      labelDisplay: cs.display,
      labelOverflow: cs.overflow,
      labelTextOverflow: cs.textOverflow,
      escapesRail: t.getBoundingClientRect().right > railBox.getBoundingClientRect().right + 1,
    };
  });
  out.push({ probe: "rail-reference-label", ...(rail || {}) });

  await page.locator(".rd-nav button", { hasText: "References" }).click();
  const shelf = await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>(".rd-ref");
    const info = document.querySelector<HTMLElement>(".rd-ref .info");
    const t = document.querySelector<HTMLElement>(".rd-ref .info .t");
    const d = document.querySelector<HTMLElement>(".rd-ref .info .d");
    const act = document.querySelector<HTMLElement>(".rd-ref .act");
    if (!row || !info || !t || !d) return null;
    return {
      rowWidth: Math.round(row.getBoundingClientRect().width),
      infoDisplay: getComputedStyle(info).display,
      titleDisplay: getComputedStyle(t).display,
      descDisplay: getComputedStyle(d).display,
      titleAndDescSameLine: Math.abs(t.getBoundingClientRect().top - d.getBoundingClientRect().top) < 2,
      titleRight: Math.round(t.getBoundingClientRect().right),
      actLeft: act ? Math.round(act.getBoundingClientRect().left) : null,
      titleCollidesWithAct: act ? t.getBoundingClientRect().right > act.getBoundingClientRect().left : null,
      titleTruncated: t.scrollWidth > t.clientWidth + 1,
    };
  });
  out.push({ probe: "shelf-reference-row", ...(shelf || {}) });

  // reading view attached-reference rows use the same markup
  await page.locator(".rd-nav button", { hasText: "Archive" }).click();
  await page.locator(".rd-work").first().click();
  await page.locator(".rd-readerview").waitFor();
  const rv = await page.evaluate(() => {
    const t = document.querySelector<HTMLElement>(".rd-rv-related .rd-ref .info .t");
    const d = document.querySelector<HTMLElement>(".rd-rv-related .rd-ref .info .d");
    if (!t || !d) return null;
    return { sameLine: Math.abs(t.getBoundingClientRect().top - d.getBoundingClientRect().top) < 2, titleDisplay: getComputedStyle(t).display };
  });
  out.push({ probe: "reading-view-reference-row", ...(rv || {}) });
});

test("feed request shape + hidden pagination", async ({ page }) => {
  const requests: string[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  page.on("request", (r) => { const u = r.url(); if (u.includes("/verses/feed") || u.includes("/resources")) requests.push(`${r.method()} ${u.replace(/^https?:\/\/[^/]+/, "")}`); });
  await mock(page);
  await page.goto(`/verse/${SLUG}/feed`);
  await waitForAppReady(page, ".rd");
  await page.waitForTimeout(1200);
  out.push({ probe: "network", requests });
});

test("paper mode unstyled selectors", async ({ page }) => {
  await open(page, 1440, 900);
  await page.locator(".rd-work").first().click();
  await page.locator(".rd-seg.sm button", { hasText: "Paper" }).click();
  await page.waitForTimeout(200);
  const paper = await page.evaluate(() => {
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const info = (s: string) => { const el = q(s); if (!el) return null; const cs = getComputedStyle(el); return { sel: s, color: cs.color, background: cs.backgroundColor, borderColor: cs.borderColor }; };
    return [
      info(".rd-readerview.paper"),
      info(".rd-readerview.paper .rd-sec h2"),
      info(".rd-readerview.paper .rd-ref"),
      info(".rd-readerview.paper .rd-ref .info .t"),
      info(".rd-readerview.paper .rd-ref .ic"),
      info(".rd-readerview.paper .rd-ghostbtn"),
      info(".rd-readerview.paper .rd-seg"),
      info(".rd-readerview.paper .rd-vis.members"),
    ].filter(Boolean);
  });
  out.push({ probe: "paper-mode-tokens", paper });
});

test("write part-B evidence", async () => {
  fs.writeFileSync(path.join(EVIDENCE_DIR, "measurements-b.json"), JSON.stringify({ generatedAt: new Date().toISOString(), source: "fixture-only", probes: out }, null, 2));
});

import { fileURLToPath } from "node:url";
// READER DEEP RECON — fixture-only UI/UX, responsive and accessibility evidence.
//
// TEMPORARY RECON HARNESS (docs/parking3.md §6, §9, §11). It renders the REAL
// Reader runtime (readerArchiveBlock + ReaderView + ReaderComposer +
// ReaderReferenceShelf) against a mocked API at every required viewport,
// surface and content/system state, then writes:
//   - PNG frames to docs/reports/.../reader-deep-recon-evidence/
//   - a machine-readable findings JSON (contrast, touch targets, overflow, axe)
//
// It NEVER touches production data. All content is deterministic synthetic
// fixture content. It asserts nothing that would fail the suite — it MEASURES
// and records, because this is a recon, not a gate.

import { test, Page, Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  HERE,
  "../../test-results/recipe-era/self-verse-variant-layer/reader/reader-deep-recon-evidence",
);
const FRAMES_DIR = path.join(EVIDENCE_DIR, "frames");
fs.mkdirSync(FRAMES_DIR, { recursive: true });

const VERSE_ID = 990_777;
const SLUG = "reader-deep-recon";

type Frame = {
  file: string;
  viewport: string;
  surface: string;
  state: string;
  viewer: string;
  source: "fixture";
};
const frames: Frame[] = [];
const measurements: Record<string, unknown>[] = [];

function record(m: Record<string, unknown>) {
  measurements.push(m);
}

// ── Fixture data ───────────────────────────────────────────────────────────
function compileFixture(overrides: Record<string, unknown> = {}) {
  const config = {
    name: "The Ink Archive",
    slug: SLUG,
    tagline: "A quiet archive of essays, papers and the sources behind them.",
    description: "A quiet archive of essays, papers and the sources behind them.",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#c2a35e" },
    archetype: "editorial_journal",
    recipe: "reader",
    variant: "research_archive",
    recipeStarter: "research_archive",
    ...overrides,
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: VERSE_ID });
  if (!compiled.valid) throw new Error(`compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

// The compiler caps name at 40 chars and tagline at 100 chars (validator.cjs),
// so "long content" for identity fields means EXACTLY the compiler ceiling —
// that is the worst case a real Reader can ever present.
const LONG_NAME = "Provisional Marginalia Working Archive"; // 38
const LONG_DESC =
  "An overlong archival descriptor used to prove wrapping and measure at every single breakpoint."; // 95

const PAYLOAD = compileFixture();
const PAYLOAD_LONG = compileFixture({ name: LONG_NAME, tagline: LONG_DESC, description: LONG_DESC });

const AUTHOR = { displayName: "E. Marchetti", username: "emarchetti", pfp: "" };

function work(
  id: number,
  title: string,
  topic: string,
  opts: Partial<{
    excerpt: string;
    body: string;
    featured: boolean;
    visibility: string;
    resourceIds: string[];
    sourceLabel: string;
    publishedAt: string;
  }> = {},
) {
  const reader = {
    kind: "work",
    title,
    excerpt: opts.excerpt ?? `A short abstract introducing “${title}”.`,
    topic,
    topicKey: topic.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    featured: opts.featured ?? false,
    publishedAt: opts.publishedAt ?? "2026-06-20T10:00:00.000Z",
    resourceIds: opts.resourceIds ?? [],
    coverResourceId: null,
    sourceLabel: opts.sourceLabel ?? "",
  };
  return {
    id,
    text: opts.body ?? "First paragraph of the body-lite.\n\nSecond paragraph with a little more text so the reading measure is exercised properly at every viewport width.",
    visibility: opts.visibility ?? "public",
    createdAt: reader.publishedAt,
    author: AUTHOR,
    reader,
    metadata: { reader },
  };
}

const LONG_TITLE =
  "On The Persistence Of Marginalia In Distributed Archives: A Provisional Account Of Nine Field Seasons";

const WORKS_HEALTHY = [
  work(9001, "Open Methods in Quiet Systems", "Papers", {
    featured: true,
    resourceIds: ["res-pdf", "res-link"],
    sourceLabel: "Working Paper, Vol. 2",
    publishedAt: "2026-06-28T10:00:00.000Z",
  }),
  work(9002, LONG_TITLE, "Literature", {
    excerpt:
      "A deliberately long abstract used to prove the excerpt clamps and wraps rather than overflowing the card at narrow widths; it runs on for several clauses so that the two-line and multi-line cases are both exercised.",
    featured: true,
    publishedAt: "2026-06-26T10:00:00.000Z",
  }),
  work(9003, "Notes Toward a Reference Practice", "Notes", {
    resourceIds: ["res-note"],
    publishedAt: "2026-06-24T10:00:00.000Z",
  }),
  work(9004, "Field Season Nine: Reports", "Reports", { publishedAt: "2026-06-22T10:00:00.000Z" }),
  work(9005, "Internal Draft (not public)", "Notes", {
    visibility: "private",
    publishedAt: "2026-06-21T10:00:00.000Z",
  }),
  work(9006, "Members-only Working Note", "Sources", {
    visibility: "followers",
    publishedAt: "2026-06-20T10:00:00.000Z",
  }),
];

const WORKS_DENSE = Array.from({ length: 40 }, (_, i) =>
  work(9100 + i, `Dense Archive Entry Number ${i + 1}`, ["Papers", "Sources", "Notes", "Literature", "Reports"][i % 5], {
    featured: i % 9 === 0,
    publishedAt: new Date(Date.UTC(2026, 5, 1 + (i % 28), 10)).toISOString(),
  }),
);

const WORKS_SINGLE = [work(9200, "The Only Work In This Archive", "Papers")];

const RESOURCES_FULL = [
  { id: "res-pdf", resourceType: "pdf", title: "Primary Source Paper (1974 reprint)", description: "The full paper, scanned.", url: null, visibility: "public", metadata: {} },
  { id: "res-link", resourceType: "link", title: "Source Link", description: "External reference.", url: "https://example.com/source", visibility: "public", metadata: {} },
  { id: "res-note", resourceType: "text", title: "A Note With An Extremely Long Reference Label That Should Truncate Rather Than Overflow The Rail", description: "", url: null, visibility: "members", metadata: { body: "Body of the note.\n\nSecond paragraph." } },
  { id: "res-file", resourceType: "file", title: "Supporting Dataset", description: "CSV of the field measurements.", url: null, visibility: "owner_only", metadata: {} },
  { id: "res-img", resourceType: "image", title: "Plate 4", description: "", url: null, visibility: "public", metadata: {} },
];

type Scenario = {
  role: "owner" | "member" | "visitor";
  works?: unknown[];
  resources?: unknown[];
  payload?: unknown;
  setupTasks?: unknown[];
  feedStatus?: number;
  feedDelayMs?: number;
  resourcesDelayMs?: number;
};

async function mockReader(page: Page, s: Scenario) {
  const role = s.role;
  const payload = s.payload ?? PAYLOAD;
  const works = s.works ?? WORKS_HEALTHY;
  const resources = s.resources ?? RESOURCES_FULL;

  await page.route("**/verses/resolve/**", (r: Route) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) }));

  await page.route("**/verses/enter/**", (r: Route) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: { ...(payload as object), id: VERSE_ID, verse_id: VERSE_ID, slug: SLUG, owner_user_id: 1001, member_count: 12, rooms: [], members: [] },
        manifest: (payload as { manifest: unknown }).manifest,
        subAcc: role === "visitor" ? null : {
          id: role === "owner" ? 9001 : 9002,
          versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "reader_guest",
          membership: { role },
          profiledata: { username: role === "owner" ? "visual_user" : "reader_guest", name: role === "owner" ? "E. Marchetti" : "Reader Guest" },
        },
      }),
    }));

  await page.route(`**/verses/${VERSE_ID}/recipeState`, (r: Route) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ recipe_state: { setup_tasks: s.setupTasks ?? [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }),
    }));

  await page.route("**/verses/feed/item**", (r: Route) => {
    const id = new URL(r.request().url()).searchParams.get("postId");
    const post = (works as { id: number }[]).find((w) => String(w.id) === String(id)) || works[0];
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post }) });
  });

  await page.route("**/verses/feed**", async (r: Route) => {
    if (s.feedDelayMs) await new Promise((res) => setTimeout(res, s.feedDelayMs));
    if (s.feedStatus && s.feedStatus >= 400) {
      return r.fulfill({ status: s.feedStatus, contentType: "application/json", body: JSON.stringify({ error: "This archive is temporarily unavailable." }) });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: works, nextCursor: null }) });
  });

  await page.route("**/verses/**/resources**", async (r: Route) => {
    if (s.resourcesDelayMs) await new Promise((res) => setTimeout(res, s.resourcesDelayMs));
    const pathname = new URL(r.request().url()).pathname;
    if (pathname.endsWith("/access")) {
      return r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ ok: false, error: "forbidden" }) });
    }
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: role === "owner" } }),
    });
  });

  await page.route("**/verses/aesthetic/posts/**", (r: Route) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, postId: 9001 }) }));
}

const VIEWPORTS: Record<string, { width: number; height: number; zoom?: number }> = {
  "1440": { width: 1440, height: 950 },
  "1280": { width: 1280, height: 860 },
  "1024": { width: 1024, height: 800 },
  "768": { width: 768, height: 1024 },
  "390": { width: 390, height: 844 },
  "320": { width: 320, height: 720 },
  // 200% zoom equivalent: half the CSS viewport at 2x DPR-independent scale
  zoom_200: { width: 720, height: 475, zoom: 2 },
};

async function open(page: Page, vp: keyof typeof VIEWPORTS, s: Scenario) {
  const v = VIEWPORTS[vp];
  await page.setViewportSize({ width: v.width, height: v.height });
  await mockAuthenticatedApi(page);
  await mockReader(page, s);
  await page.goto(`/verse/${SLUG}/feed`);
  if (v.zoom) await page.evaluate((z) => { document.documentElement.style.zoom = String(z); }, v.zoom);
  await waitForAppReady(page, ".rd");
}

async function shot(page: Page, name: string, meta: Omit<Frame, "file" | "source">) {
  const file = `${name}.png`;
  await page.screenshot({ path: path.join(FRAMES_DIR, file), fullPage: true });
  frames.push({ file, source: "fixture", ...meta });
}

// ── Probes ─────────────────────────────────────────────────────────────────
async function probeOverflow(page: Page, label: string) {
  const m = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  record({ kind: "overflow", label, ...m, overflows: m.scroll > m.client + 1 });
}

/** Measure computed contrast for every text node class we care about. */
async function probeContrast(page: Page, label: string) {
  const results = await page.evaluate(() => {
    function parse(c: string): [number, number, number, number] {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return [0, 0, 0, 1];
      const p = m[1].split(",").map((x) => parseFloat(x.trim()));
      return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]];
    }
    function over(fg: [number, number, number, number], bg: [number, number, number, number]) {
      const a = fg[3];
      return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1] as [number, number, number, number];
    }
    function lum(c: [number, number, number, number]) {
      const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    }
    function effectiveBg(el: Element): [number, number, number, number] {
      let node: Element | null = el;
      let acc: [number, number, number, number] | null = null;
      while (node) {
        const bg = parse(getComputedStyle(node).backgroundColor);
        if (bg[3] > 0) { acc = acc ? over(acc, bg) : bg; if (bg[3] >= 1) break; }
        node = node.parentElement;
      }
      return acc && acc[3] >= 1 ? acc : [10, 9, 8, 1];
    }
    const selectors = [
      ".rd-mast .desc", ".rd-mast .line", ".rd-sec h2", ".rd-work .topline",
      ".rd-work .excerpt", ".rd-work .foot", ".rd-latest .excerpt", ".rd-latest .foot",
      ".rd-featc .ex", ".rd-featc .foot", ".rd-author .who .bio", ".rd-author .who .role",
      ".rd-stat .k", ".rd-railref .t", ".rd-railref .ty", ".rd-ref .info .d",
      ".rd-chip", ".rd-nav button", ".rd-alink", ".rd-state", ".rd-task .lab",
      ".rd-rv-meta", ".rd-rv-head .deck", ".rd-rv-body", ".rd-empty p",
      ".rd-shelf-tab", ".rd-ghostbtn", ".rd-cfield .cl", ".rd-cfield .cl .opt",
    ];
    const out: Record<string, unknown>[] = [];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      const fg = parse(cs.color);
      const bg = effectiveBg(el);
      const c = over(fg, bg);
      const L1 = lum(c), L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const px = parseFloat(cs.fontSize);
      const bold = parseInt(cs.fontWeight, 10) >= 700;
      const large = px >= 24 || (px >= 18.66 && bold);
      out.push({
        selector: sel, color: cs.color, fontSize: px, fontWeight: cs.fontWeight,
        ratio: Math.round(ratio * 100) / 100, large,
        passAA: ratio >= (large ? 3 : 4.5),
      });
    }
    return out;
  });
  record({ kind: "contrast", label, results });
}

async function probeTouchTargets(page: Page, label: string) {
  const results = await page.evaluate(() => {
    const out: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    document.querySelectorAll<HTMLElement>(".rd button, .rd [role='button'], .rd a").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const key = `${el.className}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        cls: el.className, w: Math.round(r.width), h: Math.round(r.height),
        under44: r.height < 44 || r.width < 44,
        under24: r.height < 24 || r.width < 24,
        text: (el.textContent || "").trim().slice(0, 40),
      });
    });
    return out;
  });
  record({ kind: "touch", label, results });
}

async function probeFocusVisibility(page: Page, label: string) {
  const results = await page.evaluate(() => {
    const out: Record<string, unknown>[] = [];
    const targets = [".rd-nav button", ".rd-btn.primary", ".rd-iconbtn", ".rd-chip", ".rd-work", ".rd-railref", ".rd-alink", ".rd-shelf-tab"];
    for (const sel of targets) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) continue;
      el.focus();
      const cs = getComputedStyle(el);
      out.push({
        selector: sel,
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        outlineColor: cs.outlineColor,
        boxShadow: cs.boxShadow,
        hasAuthoredFocusRing: cs.outlineStyle !== "none" || cs.boxShadow !== "none",
      });
      el.blur();
    }
    return out;
  });
  record({ kind: "focus", label, results });
}

async function probeSemantics(page: Page, label: string) {
  const results = await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll(".rd h1,.rd h2,.rd h3,.rd h4"))
      .map((h) => ({ tag: h.tagName, text: (h.textContent || "").trim().slice(0, 60) }));
    const landmarks = Array.from(document.querySelectorAll(".rd main,.rd nav,.rd aside,.rd header,.rd section,.rd article"))
      .map((el) => ({ tag: el.tagName, label: el.getAttribute("aria-label") || "" }));
    const tablists = Array.from(document.querySelectorAll(".rd [role='tablist']")).map((tl) => ({
      label: tl.getAttribute("aria-label") || "",
      children: tl.children.length,
      childrenWithTabRole: Array.from(tl.children).filter((c) => c.getAttribute("role") === "tab").length,
      childrenWithAriaSelected: Array.from(tl.children).filter((c) => c.hasAttribute("aria-selected")).length,
    }));
    const nestedInteractive = Array.from(document.querySelectorAll(".rd [role='button']"))
      .map((el) => ({ cls: (el as HTMLElement).className, nested: el.querySelectorAll("button,a,input").length }))
      .filter((x) => x.nested > 0);
    return { headings, landmarks, tablists, nestedInteractive };
  });
  record({ kind: "semantics", label, ...results });
}

async function probeAxe(page: Page, label: string) {
  const res = await new AxeBuilder({ page }).include(".rd").analyze();
  record({
    kind: "axe",
    label,
    violations: res.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) })),
    allCount: res.violations.length,
  });
}

// ── Tests ──────────────────────────────────────────────────────────────────
test.describe.configure({ mode: "serial" });

test("A. archive/home across every viewport (owner, healthy)", async ({ page }) => {
  for (const vp of Object.keys(VIEWPORTS)) {
    await open(page, vp as keyof typeof VIEWPORTS, { role: "owner" });
    await shot(page, `archive-owner-${vp}`, { viewport: vp, surface: "archive/home", state: "healthy populated", viewer: "owner" });
    await probeOverflow(page, `archive-owner-${vp}`);
    if (vp === "1440") {
      await probeContrast(page, "archive-owner-1440");
      await probeFocusVisibility(page, "archive-owner-1440");
      await probeSemantics(page, "archive-owner-1440");
      await probeAxe(page, "archive-owner-1440");
    }
    if (vp === "390") {
      await probeTouchTargets(page, "archive-owner-390");
      await probeAxe(page, "archive-owner-390");
    }
  }
});

test("B. reading view across every viewport", async ({ page }) => {
  for (const vp of Object.keys(VIEWPORTS)) {
    await open(page, vp as keyof typeof VIEWPORTS, { role: "owner" });
    await page.locator(".rd-latest").click();
    await page.locator(".rd-readerview").waitFor();
    await shot(page, `reading-${vp}`, { viewport: vp, surface: "reading/work view", state: "with attached references", viewer: "owner" });
    await probeOverflow(page, `reading-${vp}`);
    if (vp === "1440") {
      await probeContrast(page, "reading-1440");
      await probeAxe(page, "reading-1440");
      // reading measure
      const measure = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>(".rd-rv-body p");
        if (!el) return null;
        const cs = getComputedStyle(el);
        const w = el.getBoundingClientRect().width;
        const ch = parseFloat(cs.fontSize) * 0.5;
        return { widthPx: Math.round(w), fontSize: cs.fontSize, lineHeight: cs.lineHeight, approxCharsPerLine: Math.round(w / ch) };
      });
      record({ kind: "reading-measure", label: "reading-1440", measure });
    }
  }
});

test("C. paper reading mode", async ({ page }) => {
  await open(page, "1440", { role: "owner" });
  await page.locator(".rd-latest").click();
  await page.locator(".rd-seg.sm button", { hasText: "Paper" }).click();
  await shot(page, "reading-paper-1440", { viewport: "1440", surface: "reading/work view (Paper)", state: "paper mode", viewer: "owner" });
  await probeContrast(page, "reading-paper-1440");
  await probeAxe(page, "reading-paper-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "reading-paper-390", { viewport: "390", surface: "reading/work view (Paper)", state: "paper mode", viewer: "owner" });
});

test("D. references shelf + about", async ({ page }) => {
  for (const vp of ["1440", "768", "390"] as const) {
    await open(page, vp, { role: "owner" });
    await page.locator(".rd-nav button", { hasText: "References" }).click();
    await shot(page, `references-${vp}`, { viewport: vp, surface: "References", state: "5 resources, all types", viewer: "owner" });
    await probeOverflow(page, `references-${vp}`);
    if (vp === "1440") { await probeContrast(page, `references-1440`); await probeAxe(page, "references-1440"); await probeSemantics(page, "references-1440"); }
    await page.locator(".rd-nav button", { hasText: "About" }).click();
    await shot(page, `about-${vp}`, { viewport: vp, surface: "About/author", state: "owner", viewer: "owner" });
    await probeOverflow(page, `about-${vp}`);
  }
});

test("E. references empty + filter-empty", async ({ page }) => {
  await open(page, "1440", { role: "owner", resources: [] });
  await page.locator(".rd-nav button", { hasText: "References" }).click();
  await shot(page, "references-empty-1440", { viewport: "1440", surface: "References", state: "no references", viewer: "owner" });
  await open(page, "1440", { role: "owner", resources: [RESOURCES_FULL[1]] });
  await page.locator(".rd-nav button", { hasText: "References" }).click();
  await page.locator(".rd-shelf-tab", { hasText: "Notes" }).click();
  await shot(page, "references-filter-empty-1440", { viewport: "1440", surface: "References", state: "zero-result filter", viewer: "owner" });
});

test("F. composer / new work", async ({ page }) => {
  for (const vp of ["1440", "768", "390"] as const) {
    await open(page, vp, { role: "owner" });
    await page.locator(".rd-btn.primary", { hasText: "New work" }).click();
    await page.locator(".rd-compose").waitFor();
    await shot(page, `composer-empty-${vp}`, { viewport: vp, surface: "new work/editor", state: "empty, publish disabled", viewer: "owner" });
    await probeOverflow(page, `composer-empty-${vp}`);
    if (vp === "1440") {
      await probeContrast(page, "composer-1440");
      await probeAxe(page, "composer-1440");
      // validation error state
      await page.locator(".rd-cinput.title").fill("A title, then cleared");
      await page.locator(".rd-cinput.abstract").fill("Content that must survive a validation error.");
      await page.locator(".rd-cinput.title").fill("   ");
      const disabled = await page.locator(".rd-btn.primary", { hasText: "Publish work" }).isDisabled();
      record({ kind: "composer-validation", label: "blank-title", publishDisabled: disabled });
      await shot(page, "composer-invalid-1440", { viewport: "1440", surface: "new work/editor", state: "blank title (validation)", viewer: "owner" });
    }
  }
});

test("G. empty archive (first-use) + single work + dense", async ({ page }) => {
  for (const vp of ["1440", "768", "390"] as const) {
    await open(page, vp, { role: "owner", works: [], resources: [] });
    await shot(page, `empty-owner-${vp}`, { viewport: vp, surface: "archive/home", state: "first-use empty archive", viewer: "owner" });
    await probeOverflow(page, `empty-owner-${vp}`);
  }
  await open(page, "1440", { role: "visitor", works: [], resources: [] });
  await shot(page, "empty-visitor-1440", { viewport: "1440", surface: "archive/home", state: "empty archive", viewer: "public visitor" });

  await open(page, "1440", { role: "owner", works: WORKS_SINGLE });
  await shot(page, "single-work-1440", { viewport: "1440", surface: "archive/home", state: "one work", viewer: "owner" });

  for (const vp of ["1440", "390"] as const) {
    await open(page, vp, { role: "owner", works: WORKS_DENSE });
    await shot(page, `dense-${vp}`, { viewport: vp, surface: "archive/home", state: "40-work dense archive", viewer: "owner" });
    await probeOverflow(page, `dense-${vp}`);
    const counts = await page.evaluate(() => ({
      rows: document.querySelectorAll(".rd-work").length,
      chips: document.querySelectorAll(".rd-chip").length,
      featured: document.querySelectorAll(".rd-featc").length,
      statWorks: document.querySelector(".rd-stat .v")?.textContent,
    }));
    record({ kind: "dense", label: `dense-${vp}`, ...counts });
  }
});

test("H. long name/description/title overflow", async ({ page }) => {
  for (const vp of ["1440", "768", "390", "320"] as const) {
    await open(page, vp, { role: "owner", payload: PAYLOAD_LONG });
    await shot(page, `long-content-${vp}`, { viewport: vp, surface: "archive/home", state: "long archive name + description + long work title", viewer: "owner" });
    await probeOverflow(page, `long-content-${vp}`);
    const clip = await page.evaluate(() => {
      const nm = document.querySelector<HTMLElement>(".rd-chrome .nm");
      const h1 = document.querySelector<HTMLElement>(".rd-mast h1");
      return {
        chromeNameClipped: nm ? nm.scrollWidth > nm.clientWidth + 1 : null,
        mastheadOverflow: h1 ? h1.scrollWidth > h1.clientWidth + 1 : null,
      };
    });
    record({ kind: "long-content", label: `long-${vp}`, ...clip });
  }
});

test("I. setup strip states", async ({ page }) => {
  await open(page, "1440", { role: "owner", works: [], resources: [], setupTasks: [] });
  await shot(page, "setup-0of7-1440", { viewport: "1440", surface: "setup/readiness", state: "0 of 7 complete, empty archive", viewer: "owner" });
  const setup = await page.evaluate(() => {
    const strip = document.querySelector<HTMLElement>('[data-role="reader-setup"]');
    const page = document.querySelector<HTMLElement>(".rd-page");
    return {
      stripHeight: strip ? Math.round(strip.getBoundingClientRect().height) : null,
      pageHeight: page ? Math.round(page.getBoundingClientRect().height) : null,
      taskCount: document.querySelectorAll(".rd-task").length,
    };
  });
  record({ kind: "setup", label: "setup-0of7", ...setup });

  // Real state present (3 works, 5 references, a featured work) but no persisted
  // completion → proves completion is click-derived, not state-derived.
  await open(page, "1440", { role: "owner", setupTasks: [] });
  const stale = await page.evaluate(() => ({
    progressText: document.querySelector(".rd-setup .pg")?.textContent?.trim() || null,
    works: document.querySelectorAll(".rd-work").length,
    featured: document.querySelectorAll(".rd-featc").length,
    references: document.querySelectorAll(".rd-railref").length,
  }));
  record({ kind: "setup-truthfulness", label: "populated-archive-with-empty-checklist", ...stale });
  await shot(page, "setup-stale-1440", { viewport: "1440", surface: "setup/readiness", state: "populated archive, checklist still 0/7", viewer: "owner" });

  await open(page, "1440", { role: "owner", setupTasks: [{ task_key: "publish-first-work", completed_at: "2026-07-01T00:00:00Z" }] });
  await shot(page, "setup-partial-1440", { viewport: "1440", surface: "setup/readiness", state: "1 of 7 complete", viewer: "owner" });
});

test("J. loading, error, and restricted-resource states", async ({ page }) => {
  await open(page, "1440", { role: "owner", feedStatus: 503 });
  await shot(page, "error-feed-1440", { viewport: "1440", surface: "archive/home", state: "recoverable feed error", viewer: "owner" });
  await probeAxe(page, "error-feed-1440");

  // loading (screenshot the intermediate state)
  const v = VIEWPORTS["1440"];
  await page.setViewportSize({ width: v.width, height: v.height });
  await mockAuthenticatedApi(page);
  await mockReader(page, { role: "owner", feedDelayMs: 4000, resourcesDelayMs: 4000 });
  await page.goto(`/verse/${SLUG}/feed`);
  await page.locator(".rd").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(600);
  await shot(page, "loading-1440", { viewport: "1440", surface: "archive/home", state: "loading works + references", viewer: "owner" });
  const loadingCopy = await page.evaluate(() => Array.from(document.querySelectorAll(".rd-state")).map((e) => e.textContent?.trim()));
  record({ kind: "loading", label: "loading-1440", copy: loadingCopy });

  // restricted resource open (403 from access endpoint)
  await open(page, "1440", { role: "owner" });
  await page.locator(".rd-nav button", { hasText: "References" }).click();
  await page.locator(".rd-ref", { hasText: "Primary Source Paper" }).click();
  await page.waitForTimeout(400);
  await shot(page, "resource-denied-1440", { viewport: "1440", surface: "References", state: "resource access denied (403)", viewer: "owner" });
  const toast = await page.locator(".rd-toast").textContent().catch(() => null);
  record({ kind: "resource-denied", label: "403", toast });
});

test("K. text-note overlay: focus trap / escape / restore", async ({ page }) => {
  await open(page, "1440", { role: "owner" });
  await page.locator(".rd-nav button", { hasText: "References" }).click();
  const trigger = page.locator(".rd-ref", { hasText: "A Note With An Extremely Long" });
  await trigger.click();
  await page.locator(".rd-note").waitFor();
  await shot(page, "note-overlay-1440", { viewport: "1440", surface: "text-note overlay", state: "open", viewer: "owner" });
  const overlay = await page.evaluate(() => {
    const el = document.querySelector(".rd-note");
    return {
      role: el?.getAttribute("role") || null,
      ariaModal: el?.getAttribute("aria-modal") || null,
      ariaLabel: el?.getAttribute("aria-label") || el?.getAttribute("aria-labelledby") || null,
      focusInsideOnOpen: !!el && el.contains(document.activeElement),
      activeElement: document.activeElement?.className || document.activeElement?.tagName || null,
    };
  });
  record({ kind: "overlay", label: "text-note", ...overlay });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const afterEscape = await page.evaluate(() => ({ stillOpen: !!document.querySelector(".rd-note") }));
  record({ kind: "overlay-escape", label: "text-note", ...afterEscape });
  await shot(page, "note-overlay-after-escape-1440", { viewport: "1440", surface: "text-note overlay", state: "after Escape keypress", viewer: "owner" });
});

test("L. keyboard journey + focus visibility", async ({ page }) => {
  await open(page, "1440", { role: "owner" });
  const journey: Record<string, unknown>[] = [];
  for (let i = 0; i < 22; i += 1) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName, cls: el.className?.toString().slice(0, 60),
        text: (el.textContent || "").trim().slice(0, 32),
        outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
        boxShadow: cs.boxShadow === "none" ? null : cs.boxShadow.slice(0, 60),
        visible: r.width > 0 && r.height > 0,
      };
    });
    journey.push({ step: i + 1, ...(info || {}) });
  }
  record({ kind: "keyboard-journey", label: "archive-1440", journey });
  await shot(page, "keyboard-focus-1440", { viewport: "1440", surface: "archive/home", state: "keyboard focus (22 tabs)", viewer: "owner" });
});

test("M. reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "1440", { role: "owner" });
  await shot(page, "reduced-motion-1440", { viewport: "1440", surface: "archive/home", state: "prefers-reduced-motion: reduce", viewer: "owner" });
  const anim = await page.evaluate(() => {
    const out: Record<string, unknown>[] = [];
    document.querySelectorAll<HTMLElement>(".rd *").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.transitionDuration !== "0s" && cs.transitionDuration !== "") {
        out.push({ cls: el.className?.toString().slice(0, 40), transition: cs.transitionDuration });
      }
    });
    const uniq = new Map<string, unknown>();
    out.forEach((o) => uniq.set(String(o.cls), o));
    return Array.from(uniq.values()).slice(0, 25);
  });
  record({ kind: "reduced-motion", label: "archive-1440", stillTransitioning: anim });
  await page.emulateMedia({ reducedMotion: null });
});

test("N. member and public-visitor projections", async ({ page }) => {
  for (const role of ["member", "visitor"] as const) {
    await open(page, "1440", { role, works: WORKS_HEALTHY.filter((w) => w.visibility === "public"), resources: RESOURCES_FULL.filter((r) => r.visibility === "public") });
    await shot(page, `archive-${role}-1440`, { viewport: "1440", surface: "archive/home", state: "public projection", viewer: role });
    const controls = await page.evaluate(() => ({
      newWork: document.querySelectorAll(".rd-btn.primary").length,
      setup: document.querySelectorAll('[data-role="reader-setup"]').length,
      featureButtons: Array.from(document.querySelectorAll(".rd-alink")).filter((b) => /Feature/i.test(b.textContent || "")).length,
      addReference: Array.from(document.querySelectorAll(".rd-sec .more")).filter((b) => /Add reference/i.test(b.textContent || "")).length,
      visibilityBadges: document.querySelectorAll(".rd-vis").length,
    }));
    record({ kind: "projection", label: role, ...controls });
  }
  // Owner sees non-public works badged
  await open(page, "1440", { role: "owner" });
  const ownerBadges = await page.evaluate(() => ({
    visibilityBadges: document.querySelectorAll(".rd-vis").length,
    privateBadges: document.querySelectorAll(".rd-vis.private").length,
    memberBadges: document.querySelectorAll(".rd-vis.members").length,
  }));
  record({ kind: "projection", label: "owner", ...ownerBadges });
});

test("Z. write evidence index", async () => {
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "measurements.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), source: "fixture-only", measurements }, null, 2),
  );
  fs.writeFileSync(
    path.join(EVIDENCE_DIR, "frames.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), frames }, null, 2),
  );
});

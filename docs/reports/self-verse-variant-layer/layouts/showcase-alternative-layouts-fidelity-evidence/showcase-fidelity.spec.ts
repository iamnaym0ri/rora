/* Showcase alternative layouts — fidelity audit, PRODUCTION capture.
 *
 * Read-only recon. Mounts the REAL ShowcaseHost + registry-selected production
 * roots over the existing mocked-network fixture, at the same seven certified
 * targets and the same states as `capture-design-spec.mjs`, and records the
 * matching geometry ledger plus one screenshot per (layout, state, target).
 *
 * It changes no production module, rewrites no existing evidence directory, and
 * asserts nothing — the audit's verdict comes from the recorded ledger.
 */
import { test, Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openShowcase, WORKS, FixtureWork } from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "production-after");
const LEDGER = path.join(HERE, "ledger", "production-geometry-after.ndjson");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });

const LAYOUTS = [
  { key: "promenade", id: "showcase.layout.promenade.v1", root: ".sp-root" },
  { key: "cabinet", id: "showcase.layout.cabinet.v1", root: ".sc-root" },
];
const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1024", width: 1024, height: 768 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 720 },
  { name: "zoom200", width: 720, height: 450 },
];
const ALL_TARGET_STATES = ["emptyOwner", "setupPartial", "wall"];
const WIDE_STATES = [
  "works", "series", "seriesSel", "materials", "artist", "work", "discPop",
  "composeNew", "public", "member", "dense", "media", "denied", "loading", "fatal", "setupDone",
];
const WIDE_TARGETS = ["1440", "768", "390"];

const DENSE: FixtureWork[] = Array.from({ length: 24 }, (_, i) => {
  const base = WORKS[i % WORKS.length];
  return { ...base, id: 9000 + i, showcase: { ...base.showcase, featured: i === 0, title: `${base.showcase.title} #${i + 1}` } };
});

interface Plan {
  role: "owner" | "member" | "visitor";
  works?: FixtureWork[];
  onboarding?: boolean;
  query?: string;
  discussion?: { id: string; parentId: string | null; text: string; createdAt: string; author: { subaccountId: string; displayName: string; avatar: null; isOwner: boolean } }[];
  after?: (page: Page) => Promise<void>;
  breakWorks?: boolean;
  stallRuntime?: boolean;
}

const COMMENT = (id: string, parentId: string | null, text: string) => ({
  id, parentId, text, createdAt: "2026-08-10T09:00:00.000Z",
  author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
});

// Each entry holds the production side of the SAME state the design harness shows.
const PLANS: Record<string, Plan> = {
  emptyOwner: { role: "owner", works: [], onboarding: true },
  setupPartial: { role: "owner", onboarding: true },
  wall: { role: "owner", onboarding: false },
  setupDone: { role: "owner", onboarding: false },
  works: { role: "owner", onboarding: false, query: "?sw=works" },
  series: { role: "owner", onboarding: false, query: "?sw=series" },
  seriesSel: { role: "owner", onboarding: false, query: "?sw=series&series=tidewrack" },
  materials: { role: "owner", onboarding: false, query: "?sw=materials" },
  artist: { role: "owner", onboarding: false, query: "?sw=about" },
  work: { role: "owner", onboarding: false, query: "?work=8101" },
  discPop: {
    role: "owner", onboarding: false, query: "?work=8102",
    discussion: [COMMENT("c1", null, "The salt line reads beautifully in person."), COMMENT("c2", "c1", "Thank you — it took three winters.")],
  },
  composeNew: {
    role: "owner", onboarding: false, query: "?sw=works",
    after: async (page) => { await page.getByRole("button", { name: /New work/ }).first().click(); await page.waitForTimeout(400); },
  },
  public: { role: "visitor", onboarding: false },
  member: { role: "member", onboarding: false },
  dense: { role: "owner", onboarding: false, works: DENSE, query: "?sw=works" },
  media: { role: "owner", onboarding: false, query: "?sw=works" },
  denied: { role: "member", onboarding: false, query: "?work=999999" },
  loading: { role: "owner", onboarding: false, stallRuntime: true },
  fatal: { role: "owner", onboarding: false, breakWorks: true },
};

async function readGeometry(page: Page, rootSel: string) {
  return page.evaluate((rootSel) => {
    const sw = document.querySelector<HTMLElement>(".sw");
    const root = document.querySelector<HTMLElement>(rootSel);
    const origin = sw ? sw.getBoundingClientRect() : { left: 0, top: 0 } as DOMRect;
    const r1 = (n: number) => Math.round(n * 10) / 10;
    const box = (sel: string, ctx: ParentNode | null = root) => {
      const el = ctx?.querySelector<HTMLElement>(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        x: r1(r.left - origin.left), y: r1(r.top - origin.top), w: r1(r.width), h: r1(r.height),
        fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0].replace(/["']/g, ""),
        fontWeight: cs.fontWeight, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing,
        overflowX: cs.overflowX, overflowY: cs.overflowY, position: cs.position, zIndex: cs.zIndex,
      };
    };
    const texts = (sel: string, ctx: ParentNode | null = root) => [...(ctx?.querySelectorAll(sel) || [])].map((e) => (e as HTMLElement).innerText.trim()).slice(0, 24);
    const all = [...(root?.querySelectorAll<HTMLElement>("*") || [])];
    const verticalScrollers = all
      .filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2)
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
    const verticallyClipped = all
      .filter((e) => getComputedStyle(e).overflowY === "hidden" && e.scrollHeight > e.clientHeight + 4)
      .map((e) => ({ el: `${e.tagName}.${String(e.className).slice(0, 40)}`, lost: e.scrollHeight - e.clientHeight }));

    // setup bubble ↔ layout identity collision
    // After realignment the onboarding surface is layout-owned; before it was the
    // host-pinned bubble. Measure whichever one this build renders.
    const bubble = document.querySelector<HTMLElement>('[data-role="showcase-setup"]');
    const identity = root?.querySelector<HTMLElement>(".sp-trail, .sc-title") || null;
    let collision: null | { overlapW: number; overlapH: number; area: number; identityArea: number; covered: number } = null;
    if (bubble && identity) {
      const b = bubble.getBoundingClientRect(); const i = identity.getBoundingClientRect();
      const ow = Math.max(0, Math.min(b.right, i.right) - Math.max(b.left, i.left));
      const oh = Math.max(0, Math.min(b.bottom, i.bottom) - Math.max(b.top, i.top));
      const ia = i.width * i.height;
      collision = { overlapW: r1(ow), overlapH: r1(oh), area: r1(ow * oh), identityArea: r1(ia), covered: ia ? Math.round((ow * oh / ia) * 100) : 0 };
    }
    // what the setup bubble sits on top of at its own centre
    const hangTop = bubble ? (() => {
      const b = bubble.getBoundingClientRect();
      const under = document.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        .map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 32)}`).slice(0, 5);
      return { box: { x: r1(b.left), y: r1(b.top), w: r1(b.width), h: r1(b.height) }, under };
    })() : null;

    return {
      mains: root?.querySelectorAll("main").length ?? 0,
      h1: texts("h1"), h2: texts("h2"),
      headerBox: box(".sp-lintel, .sc-mast"),
      headerText: (root?.querySelector<HTMLElement>(".sp-lintel, .sc-mast"))?.innerText.replace(/\s+/g, " ").trim().slice(0, 240) || "",
      identityBox: box(".sp-trail, .sc-title"),
      titleBox: box("[data-showcase-destination-heading], .sp-wall-text h1, .sc-record-copy h2"),
      buttons: [...(root?.querySelectorAll<HTMLElement>("button") || [])]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 40),
      emptyState: box(".sw-empty"),
      emptyText: (root?.querySelector<HTMLElement>(".sw-empty"))?.innerText.replace(/\s+/g, " ").trim().slice(0, 200) || "",
      scrollOwner: box("[data-showcase-scroll-owner]"),
      scrollOwnerMetrics: (() => {
        const el = root?.querySelector<HTMLElement>("[data-showcase-scroll-owner]");
        if (!el) return null;
        return { clientH: el.clientHeight, scrollH: el.scrollHeight, clientW: el.clientWidth, scrollW: el.scrollWidth, lostPx: Math.max(0, el.scrollHeight - el.clientHeight) };
      })(),
      verticalScrollers, verticallyClipped,
      setupBubble: hangTop, identityCollision: collision,
      docOverflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      swRect: sw ? { w: r1(origin.width as number), h: r1(origin.height as number) } : null,
    };
  }, rootSel);
}

for (const layout of LAYOUTS) {
  const plan: [string, typeof TARGETS[number]][] = [];
  for (const s of ALL_TARGET_STATES) for (const t of TARGETS) plan.push([s, t]);
  for (const s of WIDE_STATES) for (const t of TARGETS.filter((x) => WIDE_TARGETS.includes(x.name))) plan.push([s, t]);

  for (const [stateId, target] of plan) {
    test(`${layout.key} · ${stateId} · ${target.name}`, async ({ page }) => {
      const p = PLANS[stateId];
      if (p.stallRuntime) {
        await page.route("**/showcase/runtime**", async (route) => { await new Promise((r) => setTimeout(r, 15_000)); await route.abort(); });
      }
      try {
        await openShowcase(page, target, {
          role: p.role, layoutKey: layout.id, onboarding: p.onboarding,
          ...(p.works ? { works: p.works } : {}), ...(p.discussion ? { discussion: p.discussion } : {}),
        }, p.query || "");
      } catch { /* loading/fatal states deliberately never settle */ }
      if (p.breakWorks) {
        await page.route("**/showcase/works**", (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Works could not be loaded." }) }));
        await page.reload();
        await page.waitForSelector(".sw", { timeout: 30_000 });
        await page.waitForTimeout(900);
      }
      await page.waitForTimeout(p.stallRuntime ? 900 : 700);
      if (p.after) { try { await p.after(page); } catch { /* control absent in this projection */ } }

      const geo = await readGeometry(page, layout.root);
      const file = `${layout.key}-${stateId}-${target.name}.png`;
      await page.screenshot({ path: path.join(OUT, file) });
      fs.appendFileSync(LEDGER, JSON.stringify({ side: "production", layout: layout.key, state: stateId, target: target.name, w: target.width, h: target.height, file, ...geo }) + "\n");
    });
  }
}

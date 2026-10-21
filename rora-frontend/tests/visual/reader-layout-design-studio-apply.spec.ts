// Reader alternative layouts — Design Studio Apply → automatic reload closure.
//
// This suite exercises the REAL Apply path end to end. Nothing is injected and
// no fixture state is mutated directly:
//
//   real Command Panel (Ctrl+K → `design:studio`)
//     → real `DesignStudioRuntimeHost` / `DesignStudioRuntime`
//     → real `designStudioClientCore` transport (`POST /design-studio/dry-run`,
//       `POST /design-studio/apply`)
//     → real `createDesignStudioApplyConvergence`
//     → real close + `window.location.reload()`
//     → real Verse bootstrap → `recipeState` → `readerLayoutRegistry` → one root
//
// Only the HTTP boundary is mocked, exactly as every other Reader browser suite
// mocks it. The server mock behaves like the real one: `apply` commits, and the
// NEXT `recipeState` projects the committed presentation — which is what makes
// "the appearance visibly applied after an automatic reload" a real assertion
// rather than a restatement of the request body.
//
// Proven for all three layouts, with `reader.layout.ink_archive.v1` as control:
//   1. exactly one automatic Verse refresh / reprojection;
//   2. no manual browser refresh;
//   3. `recipeState.layoutKey` preserved;
//   4. the same selected layout returns;
//   5. the exact `section`, `topic` and `work` URL coordinates survive;
//   6. the new appearance values are visibly applied;
//   7. no second Reader runtime, and no duplicated requests or timers.

import { expect, test, type Page, type Route } from "@playwright/test";
import fs from "node:fs";
import { commandTextContrast } from "../fixtures/verse-b6-contrast.mjs";
import path from "node:path";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockReaderApi, SLUG, VERSE_ID } from "./reader-stabilization.fixture";
import { READER_DESIGN_STUDIO_BINDING, READER_DESIGN_STUDIO_BINDING_V2 } from "../../src/main/utils/channelHubDesignAuthority.js";
import { makeReaderV2ContractSnapshot } from "../../src/designStudio/core/recipes/reader/readerShapeContractV2.mjs";
import {
  READER_PRESET_KEYS_V2,
  getReaderPresetV2,
  resolveReaderPresentationV2,
} from "../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs";
import { makeReaderContractSnapshot } from "../../src/designStudio/core/recipes/reader/readerShapeContract.mjs";
import { READER_PRESETS, resolveReaderPresentation } from "../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs";
import { createEmptyPresentationOverrides } from "../../src/designStudio/core/logic/presentationOverridesSchema.mjs";

const LAYOUT = {
  ink: "reader.layout.ink_archive.v1",
  room: "reader.layout.reading_room.v1",
  broad: "reader.layout.broadsheet.v1",
} as const;

const ROOT_SELECTOR: Record<keyof typeof LAYOUT, string> = {
  ink: ".rd-ink",
  room: ".rd-reading-room",
  broad: ".rd-broadsheet",
};

// `top_mast.mastBackground` is the coordinate whose PLACEMENT differs most
// between the three layouts, so it is the sharpest possible probe: the same
// approved value has to land on the canonical mast, the Reading Room's index
// head and the Broadsheet ribbon respectively.
const MAST_TARGET: Record<keyof typeof LAYOUT, string> = {
  ink: ".rd-chrome",
  room: ".ra-ihead",
  broad: ".rb-ribbon",
};

const ALL_ROOTS = Object.values(ROOT_SELECTOR).join(", ");
const APPLIED_MAST = "#2B1D46";

// A deep link carrying all three semantic coordinates at once.
const DEEP_QUERY = "?section=archive&topic=papers&work=9001";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  process.env.RORA_EVIDENCE_DIR ? `${process.env.RORA_EVIDENCE_DIR}/design-apply` : "../docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-implementation-evidence/reader-layout-design-studio-apply",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "measurements.ndjson");
function record(entry: Record<string, unknown>) {
  fs.appendFileSync(EVIDENCE_FILE, `${JSON.stringify(entry)}\n`);
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: false });

function json(route: Route, body: unknown) {
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
}

const STUDIO_DESCRIPTOR = Object.freeze({
  status: "available",
  owner: "design_studio",
  intent: { type: "OPEN_DESIGN_STUDIO", verseId: VERSE_ID },
  binding: { ...READER_DESIGN_STUDIO_BINDING_V2 },
});

/** The bound presentation BEFORE Apply — a real frozen preset, resolved. */
function basePresentation() {
  return resolveReaderPresentationV2(getReaderPresetV2(READER_PRESET_KEYS_V2[1]));
}

type ApplyHarness = {
  recipeStateRequests: () => number;
  applyRequests: () => number;
  applyPayloads: () => unknown[];
  documentLoads: () => number;
  readerRuntimeRequests: () => number;
  committed: () => boolean;
};

async function mountVerse(page: Page, layoutKey: string, version = "V2", width = 1440, presetIndex = 1): Promise<ApplyHarness> {
  const binding = version === "V1" ? READER_DESIGN_STUDIO_BINDING : READER_DESIGN_STUDIO_BINDING_V2;
  const descriptor = { ...STUDIO_DESCRIPTOR, binding };
  const contract = version === "V1" ? makeReaderContractSnapshot() : makeReaderV2ContractSnapshot();
  const initialPresentation = version === "V1" ? resolveReaderPresentation(READER_PRESETS[presetIndex]) : resolveReaderPresentationV2(getReaderPresetV2(READER_PRESET_KEYS_V2[presetIndex]));
  const nextPresentation = { ...initialPresentation, top_mast: { ...initialPresentation.top_mast, mastBackground: APPLIED_MAST } };
  await page.setViewportSize({ width, height: width < 600 ? 832 : 900 });
  await mockAuthenticatedApi(page);
  await mockReaderApi(page, "owner", { layoutKey, ...(width < 600 ? {verseTitle:"Official Studio name"} : {}) } as never);

  let committed = false;
  let recipeStateRequests = 0;
  let applyRequests = 0;
  const applyPayloads: unknown[] = [];
  let documentLoads = 0;
  let readerRuntimeRequests = 0;

  page.on("request", (request) => {
    // A DOCUMENT navigation request is the only thing that counts as a reload.
    // `framenavigated` also fires for same-document history updates, and the
    // Reader writes `section` / `topic` / `work` through exactly those — so it
    // would report the URL coordinates as reloads.
    if (
      request.resourceType() === "document"
      && request.isNavigationRequest()
      && request.frame() === page.mainFrame()
    ) documentLoads += 1;
    try {
      if (new URL(request.url()).pathname.endsWith("/reader/runtime")) readerRuntimeRequests += 1;
    } catch { /* opaque */ }
  });

  // Registered AFTER the shared fixture so it wins (Playwright runs route
  // handlers last-registered-first). It behaves like the real server: the
  // layout coordinate is untouched by Apply, and the presentation it projects
  // changes only once the Apply has committed.
  await page.route(`**/verses/${VERSE_ID}/recipeState`, (route) => {
    recipeStateRequests += 1;
    return json(route, {
      recipe_state: {
        setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [],
        // Design Studio never writes this coordinate, so the SAME value is
        // projected before and after the Apply.
        layoutKey,
        presentation: { surfaces: committed ? nextPresentation : initialPresentation },
        design_studio: descriptor,
      },
    });
  });

  await page.route(`**/verses/${VERSE_ID}/design-studio/bootstrap`, (route) => json(route, {
    version: "design_studio_bootstrap_v1",
    status: "available",
    verseId: VERSE_ID,
    recipeInstanceId: "reader-apply-fixture-instance",
    configRevision: committed ? 3 : 2,
    binding,
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    command: descriptor,
    registryCompatibility: { controlRegistryVersion: "1", previewRegistryVersion: "1" },
    targetAuthority: { version: "presentation_target_authority_v1", pageLimit: 50 },
    resourceAuthority: {
      controlKey: "resource.image.v1",
      descriptor: "stable_resource_id_only",
      listPath: `/verses/${VERSE_ID}/resources`,
    },
  }));
  await page.route(`**/verses/${VERSE_ID}/design-studio/targets**`, (route) => json(route, {
    version: "presentation_target_page_v1", items: [], nextCursor: null,
  }));
  await page.route(`**/verses/${VERSE_ID}/design-studio/dry-run`, (route) => json(route, {
    status: "ready", dryRun: true, blocking: false, operationCount: 1,
    affectedSurfaces: ["top_mast"], affectedTargets: ["verse"], diagnostics: [],
  }));
  await page.route(`**/verses/${VERSE_ID}/design-studio/apply`, (route) => {
    applyRequests += 1;
    applyPayloads.push(route.request().postDataJSON());
    // The commit is what makes the NEXT bootstrap project the new appearance.
    committed = true;
    return json(route, {
      status: "accepted", replayed: false, configRevision: 3,
      overrideDocument: createEmptyPresentationOverrides(contract),
    });
  });

  return {
    recipeStateRequests: () => recipeStateRequests,
    applyRequests: () => applyRequests,
    applyPayloads: () => applyPayloads,
    documentLoads: () => documentLoads,
    readerRuntimeRequests: () => readerRuntimeRequests,
    committed: () => committed,
  };
}

/** The painted mast/ribbon/index-head colour plus the projected token. */
async function measureAppearance(page: Page, target: string) {
  return page.evaluate((selector) => {
    const root = document.querySelector<HTMLElement>("[data-reader-surface='true']")!;
    const el = document.querySelector<HTMLElement>(selector);
    return {
      token: root.style.getPropertyValue("--rdz-mast-bg").trim(),
      bound: root.getAttribute("data-design-bound"),
      layoutAttr: root.getAttribute("data-reader-layout"),
      painted: el ? getComputedStyle(el).backgroundColor : null,
      roots: document.querySelectorAll(".rd-ink, .rd-reading-room, .rd-broadsheet").length,
      surfaces: document.querySelectorAll("[data-reader-surface='true']").length,
      mains: document.querySelectorAll("main#rd-main").length,
      launchers: document.querySelectorAll('[data-role="verse-command-launcher"]').length,
    };
  }, target);
}

for (const version of ["V1", "V2"]) for (const key of ["ink", "room", "broad"] as const) {
  test(`Design Studio ${version} Apply auto-refreshes ${key} once and keeps layout, URL and runtime`, async ({ page }) => {
    const harness = await mountVerse(page, LAYOUT[key], version);

    await page.goto(`/verse/${SLUG}/feed${DEEP_QUERY}`);
    await waitForAppReady(page, ".rd");
    await expect(page.locator(ROOT_SELECTOR[key])).toHaveCount(1, { timeout: 30_000 });
    // The deep link opened the work, so all three coordinates are live.
    await expect(page.locator(".rd-readerview")).toBeVisible();

    const urlBefore = page.url();
    const before = await measureAppearance(page, MAST_TARGET[key]);
    const documentLoadsBefore = harness.documentLoads();
    const runtimeRequestsBefore = harness.readerRuntimeRequests();
    expect(before.bound, `${key} must start bound`).toBe("true");
    expect(before.token, `${key} must start on the base preset`).not.toBe(APPLIED_MAST);
    await shot(page, `${version}-${key}-before-apply`);

    /* ── the REAL Apply path ─────────────────────────────────────────── */

    // The global Command Panel by its global hotkey. (The launcher puck carries
    // a permanent drift animation, so clicking it is not a stable action.)
    await page.keyboard.press("Control+K");
    const input = page.locator('[data-role="command-panel-input"]').first();
    await expect(input).toBeVisible();
    await input.fill("Design Studio");
    await page.locator('[data-command-id="design:studio"]').click();
    await expect(page.locator("[data-studio-root]")).toBeVisible({ timeout: 30_000 });

    // The Studio offers exactly the twelve frozen appearance coordinates and no
    // layout control. Asserted on the CONTROL SET rather than on visible text:
    // the fixture archive is itself named "The Ink Archive", so a text scan
    // would report the archive's own name as a layout offer.
    await page.locator('button[data-section="reader_shell"]').click();
    // `__presets__` is the Studio's own preset tab, not a recipe surface.
    const sections = await page.locator("[data-studio-root] button[data-section]")
      .evaluateAll((els) => els
        .map((e) => e.getAttribute("data-section")!)
        .filter((key) => !key.startsWith("__"))
        .sort());
    expect(sections, "the eight frozen surfaces, unchanged").toEqual([
      "archive_identity", "curator_card", ...(version === "V2" ? ["discussion"] : []), "featured_work",
      "reader_shell", "top_mast", "topic_rail", "works",
    ]);
    const properties = new Set<string>();
    for (const section of sections) {
      await page.locator(`button[data-section="${section}"]`).click();
      for (const key of await page.locator("[data-studio-root] .dsx-prop[data-property]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-property")!))) {
        properties.add(key);
      }
    }
    expect([...properties].sort(), "exactly the twelve editable coordinates").toEqual([
      "cardBackground", "curatorNameFontFamily", ...(version === "V2" ? ["discussionBackground"] : []),
      "displayNameColor", "displayNameFontFamily", "displayNameScale",
      "interfaceFontFamily", "mastBackground", "railBackground",
      "readerBackground", "verseTitleColor", "workTitleFontFamily",
    ]);
    // …and no layout identifier is reachable anywhere inside the Studio.
    const studioMarkup = await page.locator("[data-studio-root]").innerHTML();
    expect(studioMarkup.includes("reader.layout."), "no layout id in Design Studio").toBe(false);

    await page.locator('button[data-section="top_mast"]').click();
    await page.locator('.dsx-prop[data-property="mastBackground"] .stc-hex input').fill(APPLIED_MAST);
    await page.locator(".dsx-bar .dsx-btn.primary").click();

    // A marker that only a real DOCUMENT reload can clear. This is the direct
    // evidence that the Verse re-bootstrapped by itself; the test never calls
    // `page.reload()` anywhere.
    await page.evaluate(() => { (window as unknown as Record<string, unknown>).__rdApplyProbe = "before"; });
    await page.getByRole("button", { name: "Confirm and apply" }).click();
    // The probe is gone once the document has been replaced. A destroyed
    // execution context is the same signal mid-navigation, so it counts as
    // "cleared" rather than as an error.
    await expect
      .poll(async () => {
        try {
          return await page.evaluate(
            () => (window as unknown as Record<string, unknown>).__rdApplyProbe ?? null);
        } catch {
          return null;
        }
      }, { timeout: 30_000 })
      .toBeNull();

    /* ── the Verse reconciles on its own ─────────────────────────────── */

    await waitForAppReady(page, ".rd");
    await expect(page.locator(ROOT_SELECTOR[key])).toHaveCount(1, { timeout: 30_000 });
    // Let any duplicate reload or second runtime mount reveal itself.
    await page.waitForTimeout(1500);

    const after = await measureAppearance(page, MAST_TARGET[key]);
    const urlAfter = page.url();
    record({
      layout: LAYOUT[key], urlBefore, urlAfter, before, after,
      applyRequests: harness.applyRequests(),
      documentLoads: harness.documentLoads() - documentLoadsBefore,
      runtimeRequestsAfterReload: harness.readerRuntimeRequests() - runtimeRequestsBefore,
      recipeStateRequests: harness.recipeStateRequests(),
    });

    // 1 + 2. Exactly ONE automatic refresh, and no manual one: the test never
    // calls `page.reload()`, and only one main-frame navigation occurred.
    expect(harness.applyRequests(), `${key}: exactly one Apply`).toBe(1);
    expect(
      harness.documentLoads() - documentLoadsBefore,
      `${key}: exactly one automatic document reload`,
    ).toBe(1);

    // 3 + 4. The layout coordinate survived and the SAME root came back.
    expect(after.layoutAttr, `${key}: layout preserved`).toBe(before.layoutAttr);
    expect(after.roots, `${key}: exactly one layout root`).toBe(1);
    expect(await page.evaluate((all) => document.querySelectorAll(all).length, ALL_ROOTS)).toBe(1);

    // 5. The exact semantic URL coordinates survived the reload.
    expect(urlAfter, `${key}: URL coordinates preserved`).toBe(urlBefore);
    for (const coordinate of ["section=archive", "topic=papers", "work=9001"]) {
      expect(urlAfter, `${key}: ${coordinate} preserved`).toContain(coordinate);
    }
    await expect(page.locator(".rd-readerview")).toBeVisible();

    // 6. The new appearance is visibly applied — the projected token carries the
    //    approved value and the painted surface actually changed.
    expect(after.bound, `${key}: still bound`).toBe("true");
    expect(after.token.toUpperCase(), `${key}: projected mast token`).toBe(APPLIED_MAST);
    expect(after.painted, `${key}: ${MAST_TARGET[key]} must paint`).toBeTruthy();
    expect(after.painted, `${key}: painted mast surface changed`).not.toBe(before.painted);

    // 7. One runtime, one surface, one main, one launcher — no duplication.
    expect(after.surfaces, `${key}: one Reader surface`).toBe(1);
    expect(after.mains, `${key}: one main landmark`).toBe(1);
    expect(after.launchers, `${key}: one Command launcher`).toBe(1);
    expect(
      harness.readerRuntimeRequests() - runtimeRequestsBefore,
      `${key}: exactly one runtime resolution after the reload`,
    ).toBe(1);

    // Nothing about a layout was ever sent to Design Studio.
    expect(JSON.stringify(harness.applyPayloads()).includes("reader.layout.")).toBe(false);

    await shot(page, `${version}-${key}-after-apply`);
  });
}

// Tool chrome is checked separately from recipe-owned draft specimens.
test.describe('Reader Studio Preview readability', () => {
  test.use({ isMobile: true, hasTouch: true });
  for (const version of ['V1', 'V2']) for (const preset of [0, 1]) for (const scale of [100, 200]) {
    test(`preview ${version} ${preset} ${scale}`, async ({ page }) => {
      await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      await mountVerse(page, LAYOUT.ink, version, 384, preset);
      await page.goto(`/verse/${SLUG}/feed`); await waitForAppReady(page, '.rd');
      await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
      await page.locator('[data-role="command-panel-input"]').fill('Design Studio');
      await page.locator('[data-command-id="design:studio"]').click();
      const studio = page.locator('.rd-studio-page');
      await expect(studio.locator('.dsx-stage')).toBeVisible();
      await page.evaluate(s => document.documentElement.style.setProperty('-webkit-text-size-adjust', `${s}%`), scale);
      const measure = () => studio.locator('.dsx-stage').evaluate(el => {
        const frame = el.getBoundingClientRect();
        const selectors = '.dsx-truth,.dsx-scope,.dsx-tools .dsx-tool';
        return { outer: scrollY, boxes: [...el.querySelectorAll(selectors)].map(node => {
          const rect = node.getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(node);
          const text = range.getBoundingClientRect();
          return { label: node.textContent, width: node.clientWidth, scrollWidth: node.scrollWidth,
            outside: rect.left < frame.left - 1 || rect.right > frame.right + 1,
            textOutside: text.left < rect.left - 1 || text.right > rect.right + 1,
            height: rect.height };
        }) };
      });
      const result = await measure();
      record({ kind: 'preview-readability', version, preset, scale, ...result });
      await shot(page, `preview-${version}-${preset}-${scale}`);
      expect(result.outer).toBe(0);
      for (const box of result.boxes) {
        expect(box.outside, box.label).toBe(false);
        expect(box.textOutside, box.label).toBe(false);
        expect(box.scrollWidth, box.label).toBeLessThanOrEqual(box.width + 1);
      }
      await expect(studio.locator('.dsx-scope')).toContainText('Entire Verse');
      const tools = studio.locator('.dsx-tools .dsx-tool');
      const stateValue = tools.nth(1).locator('.cv');
      expect(await stateValue.evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); return r.getClientRects().length; })).toBe(1);
      // Exercise the actual lists: responsive presentation must not remove a choice.
      for (const [index, title] of [[0, 'Preview frame'], [1, 'Preview state'], [2, 'Specimen zoom']] as const) {
        await tools.nth(index).click();
        const list = studio.getByRole('listbox', { name: title });
        await expect(list).toBeVisible();
        const contrast = await list.evaluate((el, fn) => (0, eval)('('+fn+')')(el), commandTextContrast.toString());
        expect(contrast.failures.filter(row => !row.disabled), title).toEqual([]);
        const bounds = await list.evaluate(el => {
          const box = el.getBoundingClientRect(), frame = el.closest('.rd-studio-page')!.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, frame: frame.toJSON() };
        });
        expect(bounds.left, title).toBeGreaterThanOrEqual(bounds.frame.left);
        expect(bounds.right, title).toBeLessThanOrEqual(bounds.frame.right);
        expect(bounds.top, title).toBeGreaterThanOrEqual(bounds.frame.top);
        expect(bounds.bottom, title).toBeLessThanOrEqual(bounds.frame.bottom);
        const options = list.getByRole('option');
        expect(await options.count()).toBeGreaterThan(1);
        await options.last().click();
        await expect(list).toHaveCount(0);
      }
      await studio.getByRole('button', { name: 'Open design map', exact: true }).click();
      await expect(studio.locator('button[data-section="top_mast"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await studio.getByRole('button', { name: 'Close Design Studio', exact: true }).click();
      await expect(studio).toHaveCount(0);
    });
  }
});

test.describe('Reader Studio phone sweep', () => {
  test.use({isMobile:true,hasTouch:true});
  for (const presetIndex of [0,1]) for(const scale of [100,200]) test(`chrome ${presetIndex} ${scale}`, async({page})=>{
    await mountVerse(page,LAYOUT.ink,'V2',384,presetIndex);
    await page.goto(`/verse/${SLUG}/feed`);await waitForAppReady(page,'.rd');
    await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
    await page.locator('[data-role="command-panel-input"]').fill('Design Studio');
    await page.locator('[data-command-id="design:studio"]').click();
    const root=page.locator('.rd-studio-page');await expect(root).toBeVisible();await expect(root.locator('.dsx-verse-name')).toHaveText('Official Studio name');
    await page.evaluate(s=>document.documentElement.style.setProperty('-webkit-text-size-adjust',s+'%'),scale);
    const headerBounds = async()=>root.locator('.dsx-head').evaluate(el=>{
      const frame=el.getBoundingClientRect();return [...el.querySelectorAll('button,.dsx-verse-name')].filter(e=>e.getBoundingClientRect().height).map(e=>({label:e.textContent||e.getAttribute('aria-label'),rect:e.getBoundingClientRect().toJSON(),frame:frame.toJSON()}));
    });
    for(const height of [474,832]){
      await page.setViewportSize({width:384,height});await page.waitForTimeout(300);
      for(const box of await headerBounds()) {expect(box.rect.top).toBeGreaterThanOrEqual(box.frame.top);expect(box.rect.bottom).toBeLessThanOrEqual(box.frame.bottom+1);}
    }
    await page.getByRole('tab',{name:'Presets',exact:true}).click();
    const measures=[];
    for(const section of ['reader_shell','top_mast','archive_identity','works','featured_work','topic_rail','curator_card','discussion']){
      await page.getByRole('button',{name:'Open design map'}).click();
      await page.locator(`button[data-section="${section}"]`).click();
      await page.getByRole('tab',{name:'Edit',exact:true}).click();
      const result=await root.evaluate((el,fn)=>{
        const contrast=(0,eval)('('+fn+')')(el);
        contrast.failures=contrast.failures.filter(r=>!r.disabled&&!r.chain.some(a=>/dsx-preview|dsx-sr|dsx-specbox/.test(a.class)));
        const frame=el.getBoundingClientRect();
        const boxes=[...el.querySelectorAll('button,input,select,h1,h2,h3')].filter(e=>e.getBoundingClientRect().width>1&&!e.closest('.dsx-preview,.dsx-specbox')).map(e=>({label:e.getAttribute('aria-label')||e.textContent,rect:e.getBoundingClientRect().toJSON()}));
        return {contrast,boxes,outside:boxes.filter(b=>b.rect.left<frame.left-1||b.rect.right>frame.right+1),outer:scrollY};
      },commandTextContrast.toString());
      measures.push({section,...result});
      expect.soft(result.contrast.failures,JSON.stringify(result.contrast.failures.map(x=>({text:x.text,ratio:x.ratio})))).toEqual([]);
      expect.soft(result.outside).toEqual([]);expect(result.outer).toBe(0);
    }
    fs.writeFileSync(path.join(EVIDENCE_DIR,`phone-${presetIndex}-${scale}.json`),JSON.stringify(measures,null,2));
    await shot(page,`phone-${presetIndex}-${scale}`);
  });
});


test.describe('Reader Studio pending and denied states',()=>{
 test.use({isMobile:true,hasTouch:true});
 for(const preset of [0,1])for(const scale of [100,200])test(`notice ${preset} ${scale}`,async({page})=>{
  await mountVerse(page,LAYOUT.ink,'V2',384,preset);
  let release;const ready=new Promise(r=>release=r);let attempts=0;
  await page.route(`**/verses/${VERSE_ID}/design-studio/bootstrap`,async route=>{attempts++;await ready;return route.fulfill({status:403,json:{code:'FORBIDDEN',message:'You cannot edit this Verse.'}});});
  await page.goto(`/verse/${SLUG}/feed`);await waitForAppReady(page,'.rd');
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();await page.locator('[data-role="command-panel-input"]').fill('Design Studio');await page.locator('[data-command-id="design:studio"]').click();
  await page.evaluate(s=>document.documentElement.style.setProperty('-webkit-text-size-adjust',s+'%'),scale);
  const root=page.locator('.rd-studio-page');await expect(root.getByRole('heading')).toHaveText('Opening Design Studio');await expect(root.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0);
  release();await expect(root.getByRole('heading')).toHaveText('Design Studio is unavailable');await expect(root).toContainText('You cannot edit this Verse.');expect(attempts).toBe(1);
  const measure=await root.evaluate((el,fn)=>{const contrast=(0,eval)('('+fn+')')(el),frame=el.getBoundingClientRect();return {contrast,outer:scrollY,overflow:[...el.querySelectorAll('h2,p,button')].filter(e=>e.getBoundingClientRect().right>frame.right+1||e.getBoundingClientRect().left<frame.left-1).map(e=>e.textContent)}} ,commandTextContrast.toString());
  expect(measure.contrast.failures).toEqual([]);expect(measure.overflow).toEqual([]);expect(measure.outer).toBe(0);
  fs.writeFileSync(path.join(EVIDENCE_DIR,`notice-${preset}-${scale}.json`),JSON.stringify(measure,null,2));await shot(page,`notice-${preset}-${scale}`);
  await root.getByRole('button',{name:'Close',exact:true}).click();await expect(root).toHaveCount(0);
 });
});

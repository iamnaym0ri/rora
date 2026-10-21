#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SHOWCASE_CANONICAL_LAYOUT,
  SHOWCASE_LAYOUT,
  SHOWCASE_LAYOUT_ENTRIES,
  SHOWCASE_LAYOUT_ERROR,
  SHOWCASE_LAYOUT_FLAG_KEY,
  SHOWCASE_LAYOUT_FLAG_NAMESPACE,
  SHOWCASE_LAYOUT_UNRECOGNIZED,
  isRegisteredShowcaseLayout,
  resolveShowcaseLayoutSelection,
  showcaseLayoutIds,
  showcaseLayoutRuntimeFlags,
  validateShowcaseLayoutSelection,
} from "../verseArch/showcase/layoutSelection.js";
import { projectRecipeStateLayout, recipeSupportsStructuralLayout } from "../verseArch/recipeLayoutSelection.js";
import {
  SHOWCASE_CANONICAL_LAYOUT as CLIENT_CANONICAL,
  SHOWCASE_LAYOUT as CLIENT_LAYOUT,
  SHOWCASE_LAYOUT_CATALOG as CLIENT_CATALOG,
  isRegisteredShowcaseLayoutId,
  showcaseLayoutIdFromProjection,
} from "../../rora-frontend/src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const read = (relative) => fs.readFileSync(path.join(repo, relative), "utf8");
const identity = { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall", recipeVersion: "1" };
const instance = (layoutId, overrides = {}) => ({
  id: "44444444-4444-4444-8444-444444444444",
  verse_id: 44,
  archetype_key: "gallery_showcase",
  recipe_key: "showcase_wall",
  status: "active",
  runtime_flags: layoutId === undefined ? {} : { showcase: { layoutId } },
  ...overrides,
});

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed += 1; process.stdout.write(`  ✓ ${name}\n`); }
  catch (error) { failed += 1; process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`); }
}

test("server and client register the exact same three layouts", () => {
  assert.deepEqual(showcaseLayoutIds(), CLIENT_CATALOG.map((entry) => entry.id));
  assert.deepEqual(showcaseLayoutIds(), [
    "showcase.layout.homeRail.v1",
    "showcase.layout.promenade.v1",
    "showcase.layout.cabinet.v1",
  ]);
  assert.deepEqual(SHOWCASE_LAYOUT, CLIENT_LAYOUT);
  assert.equal(SHOWCASE_CANONICAL_LAYOUT, CLIENT_CANONICAL);
  assert.deepEqual(SHOWCASE_LAYOUT_ENTRIES.map(({ id, label, summary, canonical }) => ({ id, label, summary, canonical })),
    CLIENT_CATALOG.map(({ id, label, summary, canonical }) => ({ id, label, summary, canonical })));
});

test("only absence compatibility-defaults to Home Rail", () => {
  for (const absent of [undefined, null, ""]) {
    assert.equal(validateShowcaseLayoutSelection({ ...identity, requestedLayoutId: absent }).layoutId, SHOWCASE_CANONICAL_LAYOUT);
    assert.equal(showcaseLayoutIdFromProjection(absent), CLIENT_CANONICAL);
  }
  assert.equal(showcaseLayoutIdFromProjection(SHOWCASE_LAYOUT_UNRECOGNIZED), SHOWCASE_LAYOUT_UNRECOGNIZED);
});

test("all registered ids validate and all other semantic ids fail closed", () => {
  for (const id of showcaseLayoutIds()) {
    assert.equal(isRegisteredShowcaseLayout(id), true);
    assert.equal(isRegisteredShowcaseLayoutId(id), true);
    assert.deepEqual(validateShowcaseLayoutSelection({ ...identity, requestedLayoutId: id }), { ok: true, layoutId: id });
  }
  const unknown = validateShowcaseLayoutSelection({ ...identity, requestedLayoutId: "showcase.layout.secret.v1" });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, SHOWCASE_LAYOUT_ERROR.UNKNOWN);
  for (const hostile of ["../root.jsx", "showcase.layout.cabinet.v1 ", "reader.layout.broadsheet.v1", {}, 7]) {
    assert.equal(validateShowcaseLayoutSelection({ ...identity, requestedLayoutId: hostile }).ok, false);
  }
});

test("a Showcase layout cannot be applied to another recipe", () => {
  const out = validateShowcaseLayoutSelection({
    archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "1",
    requestedLayoutId: SHOWCASE_LAYOUT.CABINET,
  });
  assert.equal(out.ok, false);
  assert.equal(out.code, SHOWCASE_LAYOUT_ERROR.WRONG_RECIPE);
});

test("the existing runtime_flags coordinate persists only active Showcase instances", () => {
  const flags = showcaseLayoutRuntimeFlags({ ...identity, layoutId: SHOWCASE_LAYOUT.PROMENADE,
    instanceStatus: "active", isPredefined: false, isSynthetic: false });
  assert.deepEqual(flags, { [SHOWCASE_LAYOUT_FLAG_NAMESPACE]: { [SHOWCASE_LAYOUT_FLAG_KEY]: SHOWCASE_LAYOUT.PROMENADE } });
  assert.deepEqual(showcaseLayoutRuntimeFlags({ ...identity, layoutId: SHOWCASE_LAYOUT.PROMENADE,
    instanceStatus: "archived", isPredefined: false, isSynthetic: false }), {});
});

test("durable reads default absent values and bound corrupt values", () => {
  assert.equal(resolveShowcaseLayoutSelection({ instance: instance() }), SHOWCASE_CANONICAL_LAYOUT);
  assert.equal(resolveShowcaseLayoutSelection({ instance: instance(SHOWCASE_LAYOUT.CABINET) }), SHOWCASE_LAYOUT.CABINET);
  assert.equal(resolveShowcaseLayoutSelection({ instance: instance("attacker-controlled") }), SHOWCASE_LAYOUT_UNRECOGNIZED);
  assert.deepEqual(projectRecipeStateLayout(instance(SHOWCASE_LAYOUT.PROMENADE)), { layoutKey: SHOWCASE_LAYOUT.PROMENADE });
  assert.equal(recipeSupportsStructuralLayout(identity), true);
});

test("one host owns runtime and roots contain presentation only", () => {
  const host = read("rora-frontend/src/blocks/features/showcase/ShowcaseHost.jsx");
  assert.equal((host.match(/useShowcaseRuntime\s*\(/g) || []).length, 1);
  assert.match(host, /resolveShowcaseLayoutRoot\(layoutId\)/);
  for (const name of ["ShowcaseHomeRailRoot", "ShowcasePromenadeRoot", "ShowcaseCabinetRoot"]) {
    const source = read(`rora-frontend/src/blocks/features/showcase/roots/${name}.jsx`);
    assert.doesNotMatch(source, /useShowcaseRuntime|axios|createVerseResourcesClient|useVerse\s*\(/);
  }
  const registry = read("rora-frontend/src/blocks/features/showcase/presentation/showcaseLayoutRegistry.js");
  assert.match(registry, /ROOTS = new Map/);
  assert.match(registry, /ShowcaseLayoutUnavailable/);
  assert.doesNotMatch(registry, /import\s*\(/);
});

test("Creator, create writer, generic projection, and public wall use the durable coordinate", () => {
  const creator = read("rora-frontend/src/pages/VerseCreatorFlow.jsx");
  const service = read("backend-logic/verseArch/verseService.js");
  const publicService = read("backend-logic/verseArch/recipes/showcaseRuntimeService.js");
  assert.match(creator, /data-testid="showcase-layout-selector"/);
  assert.match(creator, /recipeLayout: showcaseLayout/);
  assert.match(service, /showcaseLayoutRuntimeFlags\(/);
  assert.match(service, /layoutKey: projectRecipeStateLayout\(recipeInstance\)\.layoutKey/);
  assert.match(publicService, /layoutKey: resolveShowcaseLayoutSelection\(\{ instance: context\.instance \}\)/);
});

test("discussion capabilities, canonical public query, and generation guards reach the surface", () => {
  const runtime = read("rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js");
  const workView = read("rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx");
  const discussion = read("rora-frontend/src/blocks/features/showcase/ShowcaseDiscussion.jsx");
  const capabilities = read("rora-frontend/src/components/discussion/commentCapabilities.js");
  const controller = read("rora-frontend/src/components/discussion/useCommentController.js");
  // Since f0509e35 (B4, 2026-10-16) the discussion capabilities are read by the
  // shared native comment controller, not by this hook. The guarantee is the
  // same: a native resource can comment or reply only when the server's own
  // `capabilities` say exactly true, and an unavailable discussion resets both.
  assert.match(capabilities, /resource\.native \? \{ canComment: response\?\.capabilities\?\.canComment === true, canReply: response\?\.capabilities\?\.canReply === true \}/);
  assert.match(controller, /setCapabilities\(commentCapabilities\(resource, response\.data\)\)/);
  assert.match(controller, /disposition\.unavailable\) \{ setRows\(\[\]\); setCursor\(null\); setCapabilities\(\{ canComment: false, canReply: false \}\)/);
  assert.match(discussion, /<NativeWorkDiscussion coordinate=\{coordinate\}/);
  assert.match(workView, /discussion\?\.available \? <ShowcaseDiscussion coordinate=\{discussion\}/);
  assert.match(runtime, /window\.location\.pathname\}\$\{window\.location\.search/);
  assert.match(runtime, /collectionGenerationRef/);
  assert.match(runtime, /AbortController/);
});

process.stdout.write(`\nShowcase layout selection contract — ${passed}/${passed + failed} passed\n`);
if (failed) process.exit(1);

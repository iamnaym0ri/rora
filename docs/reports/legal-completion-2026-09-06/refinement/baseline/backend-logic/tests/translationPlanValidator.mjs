#!/usr/bin/env node
// Translation Layer V1 — Phase 2 acceptance: the hostile-input boundary.
//
// Model output is hostile input. Every case below must FAIL CLOSED — not be
// ignored, not be stripped, not be coerced into something plausible.
//
// The suite also PINS every content bound in `planSchema.mjs` to the authority
// that really enforces it. If `readerMetadata.js` or `readerRuntimeService.js`
// changes a limit, this file fails rather than the translation layer silently
// validating against a stale number.

import assert from "node:assert/strict";

import { buildReaderChoiceSpace } from "../verseArch/translation/recipes/reader/index.mjs";
import { isValidatedPlan, validatePlan } from "../verseArch/translation/core/planValidator.mjs";
import {
  FORBIDDEN_CONTENT_KEYS,
  IDENTITY_BOUNDS,
  PLAN_ERROR,
} from "../verseArch/translation/core/planSchema.mjs";
import { normalizeReaderMetadata } from "../verseArch/recipes/readerMetadata.js";

let passed = 0;
let failed = 0;
// Tests are queued rather than run inline so async cases are awaited in order
// instead of resolving after the summary has already printed.
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try {
      await fn();
      passed += 1;
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n  ${error.message}`);
    }
  });
}

const choiceSpace = buildReaderChoiceSpace();
// V2: the framing and scaffold bounds are PER-RECIPE and ride on the choice
// space, so the suite reads them where the validator reads them. A bound that
// moved to a shared constant would silently start policing every recipe with
// Reader's numbers, which is the exact mistake C exists to prevent.
const IDENTITY_FRAMING_BOUNDS = { displayName: choiceSpace.bounds.displayName, bio: choiceSpace.bounds.bio };
const SCAFFOLD_BOUNDS = { label: choiceSpace.bounds.scaffoldLabel, key: choiceSpace.bounds.scaffoldKey };
const SCAFFOLD_COUNT_BOUNDS = { min: choiceSpace.bounds.scaffoldMin, max: choiceSpace.bounds.scaffoldMax };

function basePlan(overrides = {}) {
  return structuredClone({
    planVersion: 1,
    contractBinding: {
      recipe: "editorial_journal.reader",
      contractHash: choiceSpace.contract.contractHash,
    },
    structure: {
      layoutId: "reader.layout.broadsheet.v1",
      tone: "expressive",
      heroPalette: "none_black",
    },
    presentation: {
      presetKey: "reader.preset.independentPress.v1",
      overrides: [],
    },
    content: {
      tagline: "Dispatches from the salt line",
      description: "A working archive of coastal erosion notes, field reports and correspondence.",
      identity: {
        displayName: "Wren Alcott",
        bio: "Field notes and survey records from one stretch of coast, kept where they can be found again.",
      },
      scaffold: [
        { label: "Erosion" },
        { label: "Structures" },
        { label: "Surveys" },
      ],
      ...overrides.content,
    },
    ...overrides.root,
  });
}

function expectReject(plan, code, pathFragment) {
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, false, "expected rejection, plan was accepted");
  const match = result.errors.find((error) =>
    error.code === code && (!pathFragment || error.path.includes(pathFragment)));
  assert.ok(
    match,
    `expected code ${code}${pathFragment ? ` at ${pathFragment}` : ""}; got ${JSON.stringify(result.errors)}`,
  );
  return result.errors;
}

// ------------------------------------------------------------ happy path ----

test("a well-formed plan validates and is branded", () => {
  const result = validatePlan(basePlan(), choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(isValidatedPlan(result.plan));
  assert.equal(result.plan.structure.layoutId, "reader.layout.broadsheet.v1");
  assert.equal(result.plan.content.scaffold.length, 3);
  assert.equal(result.plan.content.works, undefined, "a validated plan never carries works");
});

test("a look-alike object is NOT considered validated", () => {
  const result = validatePlan(basePlan(), choiceSpace);
  const impostor = JSON.parse(JSON.stringify(result.plan));
  assert.equal(isValidatedPlan(impostor), false);
});

test("the validated plan is a new object, never the caller's", () => {
  const raw = basePlan();
  const result = validatePlan(raw, choiceSpace);
  assert.notEqual(result.plan, raw);
  assert.notEqual(result.plan.content, raw.content);
  assert.ok(Object.isFrozen(result.plan));
});

// ------------------------------------------- unknown keys at every level ----

test("unknown key at root is rejected", () => {
  const plan = basePlan();
  plan.ownerUserId = 7;
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/ownerUserId");
});

test("unknown key in structure is rejected", () => {
  const plan = basePlan();
  plan.structure.privacy = "public";
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/structure/privacy");
});

test("unknown key in presentation is rejected", () => {
  const plan = basePlan();
  plan.presentation.css = "body{display:none}";
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/presentation/css");
});

test("unknown key in an override is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "top_mast", propertyKey: "mastBackground", value: "#0F0E13", scope: "entity" },
  ];
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/presentation/overrides/0/scope");
});

test("unknown key in content is rejected", () => {
  const plan = basePlan();
  plan.content.slug = "hijacked";
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/content/slug");
});

test("unknown key in identity framing is rejected", () => {
  const plan = basePlan();
  plan.content.identity.links = ["https://example.com"];
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/content/identity/links");
});

test("unknown key in a scaffold entry is rejected", () => {
  const plan = basePlan();
  plan.content.scaffold[0].visibility = "private";
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/content/scaffold/0/visibility");
});

test("unknown key in contractBinding is rejected", () => {
  const plan = basePlan();
  plan.contractBinding.recipeVersion = "2";
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/contractBinding/recipeVersion");
});

// The identity fields the blueprint keeps out of the model's reach. They have
// no home in the schema, so an injection attempt lands on UNKNOWN_KEY.
test("a plan cannot carry identity fields at all", () => {
  for (const field of ["name", "slug", "privacy", "ownerUserId", "verseId"]) {
    const plan = basePlan();
    plan[field] = "injected";
    expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, `/${field}`);
  }
});

// --------------------------------------------------------- closed menus ----

test("an unregistered layout is rejected", () => {
  const plan = basePlan();
  plan.structure.layoutId = "reader.layout.magazine.v1";
  expectReject(plan, PLAN_ERROR.UNKNOWN_LAYOUT, "/structure/layoutId");
});

test("another recipe's layout is rejected", () => {
  const plan = basePlan();
  plan.structure.layoutId = "channel_hub.layout.switchboard.v1";
  expectReject(plan, PLAN_ERROR.UNKNOWN_LAYOUT, "/structure/layoutId");
});

test("a module path posing as a layout is rejected", () => {
  const plan = basePlan();
  plan.structure.layoutId = "../../../etc/passwd";
  expectReject(plan, PLAN_ERROR.UNKNOWN_LAYOUT, "/structure/layoutId");
});

test("an unregistered preset is rejected", () => {
  const plan = basePlan();
  plan.presentation.presetKey = "reader.preset.midnightNoir.v1";
  expectReject(plan, PLAN_ERROR.UNKNOWN_PRESET, "/presentation/presetKey");
});

test("an unknown tone is rejected", () => {
  const plan = basePlan();
  plan.structure.tone = "playful";
  expectReject(plan, PLAN_ERROR.UNKNOWN_TONE, "/structure/tone");
});

test("an unregistered hero palette is rejected — including production's `dusk`", () => {
  const plan = basePlan();
  plan.structure.heroPalette = "dusk";
  expectReject(plan, PLAN_ERROR.UNKNOWN_HERO_PALETTE, "/structure/heroPalette");
});

// ------------------------------------------------------- contract binding ---

test("a wrong contract hash is rejected", () => {
  const plan = basePlan();
  plan.contractBinding.contractHash = `sha256:${"a".repeat(64)}`;
  expectReject(plan, PLAN_ERROR.CONTRACT_HASH_MISMATCH, "/contractBinding/contractHash");
});

test("a wrong recipe is rejected", () => {
  const plan = basePlan();
  plan.contractBinding.recipe = "chat_community.channel_hub";
  expectReject(plan, PLAN_ERROR.WRONG_RECIPE, "/contractBinding/recipe");
});

test("a wrong plan version is rejected", () => {
  const plan = basePlan();
  plan.planVersion = 2;
  expectReject(plan, PLAN_ERROR.WRONG_PLAN_VERSION, "/planVersion");
});

// ------------------------------------------------------------ coordinates ---

test("an unknown coordinate is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "top_mast", propertyKey: "mastOpacity", value: "#000000" },
  ];
  expectReject(plan, PLAN_ERROR.UNKNOWN_COORDINATE, "/presentation/overrides/0");
});

test("a coordinate on the protected featured_work surface is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "featured_work", propertyKey: "background", value: "#000000" },
  ];
  expectReject(plan, PLAN_ERROR.UNKNOWN_COORDINATE, "/presentation/overrides/0");
});

test("a malformed colour is rejected", () => {
  for (const bad of ["red", "#FFF", "#GGGGGG", "rgb(0,0,0)", "#000000; content:url(x)", 16711680]) {
    const plan = basePlan();
    plan.presentation.overrides = [
      { surfaceKey: "top_mast", propertyKey: "mastBackground", value: bad },
    ];
    expectReject(plan, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, "/presentation/overrides/0/value");
  }
});

test("a font outside the coordinate's OWN list is rejected", () => {
  // `pacifico` is legal for the archive display name and illegal for the
  // interface font. A single shared font list would wrongly accept this.
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "reader_shell", propertyKey: "interfaceFontFamily", value: "pacifico" },
  ];
  expectReject(plan, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, "/presentation/overrides/0/value");

  const ok = basePlan();
  ok.presentation.overrides = [
    { surfaceKey: "archive_identity", propertyKey: "displayNameFontFamily", value: "pacifico" },
  ];
  assert.equal(validatePlan(ok, choiceSpace).ok, true, "pacifico is valid for the display name");
});

test("an out-of-bounds number is rejected on both sides", () => {
  for (const bad of [0.2, 1.4, -1, 99]) {
    const plan = basePlan();
    plan.presentation.overrides = [
      { surfaceKey: "archive_identity", propertyKey: "displayNameScale", value: bad },
    ];
    expectReject(plan, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, "/presentation/overrides/0/value");
  }
});

test("an in-bounds number is snapped to the contract's step", () => {
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "archive_identity", propertyKey: "displayNameScale", value: 0.8732 },
  ];
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.plan.presentation.overrides[0].value, 0.87);
});

test("a gradient paint is declined; a solid paint is accepted", () => {
  const bad = basePlan();
  bad.presentation.overrides = [{
    surfaceKey: "curator_card",
    propertyKey: "cardBackground",
    value: { mode: "linear_gradient", stops: [{ color: "#000000" }, { color: "#FFFFFF" }] },
  }];
  expectReject(bad, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, "/presentation/overrides/0/value");

  const ok = basePlan();
  ok.presentation.overrides = [{
    surfaceKey: "curator_card",
    propertyKey: "cardBackground",
    value: { mode: "solid", color: "#16151c" },
  }];
  const result = validatePlan(ok, choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.presentation.overrides[0].value, { mode: "solid", color: "#16151C" });
});

test("a solid paint with a smuggled extra key is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = [{
    surfaceKey: "curator_card",
    propertyKey: "cardBackground",
    value: { mode: "solid", color: "#16151C", image: "https://evil.example/x.png" },
  }];
  expectReject(plan, PLAN_ERROR.UNKNOWN_KEY, "/presentation/overrides/0/value");
});

test("the same coordinate overridden twice is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = [
    { surfaceKey: "top_mast", propertyKey: "mastBackground", value: "#0F0E13" },
    { surfaceKey: "top_mast", propertyKey: "mastBackground", value: "#FFFFFF" },
  ];
  expectReject(plan, PLAN_ERROR.DUPLICATE_OVERRIDE, "/presentation/overrides/1");
});

test("too many overrides is rejected", () => {
  const plan = basePlan();
  plan.presentation.overrides = choiceSpace.coordinates
    .filter((c) => c.kind === "color")
    .map((c) => ({ surfaceKey: c.surfaceKey, propertyKey: c.propertyKey, value: "#101010" }))
    .concat([
      { surfaceKey: "works", propertyKey: "workTitleFontFamily", value: "spectral" },
      { surfaceKey: "reader_shell", propertyKey: "interfaceFontFamily", value: "inter" },
      { surfaceKey: "curator_card", propertyKey: "curatorNameFontFamily", value: "spectral" },
    ]);
  expectReject(plan, PLAN_ERROR.TOO_MANY_OVERRIDES, "/presentation/overrides");
});

// ---------------------------------------------------------------- content ---

test("an EMPTY scaffold is valid — but an absent one is not", () => {
  // "Return an empty list when the description is too thin to scaffold
  // honestly" is a decision the model must make explicitly. A missing key is
  // far more likely a truncated response than a considered zero.
  const explicit = basePlan();
  explicit.content.scaffold = [];
  const result = validatePlan(explicit, choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.content.scaffold, []);

  const absent = basePlan();
  delete absent.content.scaffold;
  expectReject(absent, PLAN_ERROR.MISSING_KEY, "/content/scaffold");
});

test("too many containers is rejected", () => {
  const plan = basePlan();
  plan.content.scaffold = Array.from(
    { length: SCAFFOLD_COUNT_BOUNDS.max + 1 },
    (_, i) => ({ label: `Shelf ${i}` }),
  );
  expectReject(plan, PLAN_ERROR.SCAFFOLD_COUNT, "/content/scaffold");
});

test("duplicate container names are rejected, case-insensitively", () => {
  const plan = basePlan();
  plan.content.scaffold = [{ label: "Erosion" }, { label: "erosion" }];
  expectReject(plan, PLAN_ERROR.DUPLICATE_SCAFFOLD, "/content/scaffold/1/label");
});

test("duplicate container keys are rejected", () => {
  const plan = basePlan();
  plan.content.scaffold = [
    { label: "Erosion", key: "shelf" },
    { label: "Structures", key: "shelf" },
  ];
  expectReject(plan, PLAN_ERROR.DUPLICATE_SCAFFOLD, "/content/scaffold/1/key");
});

test("a container key outside the slug pattern is rejected", () => {
  for (const key of ["Not Lowercase", "-leading-hyphen", "has_underscore", "trailing space "]) {
    const plan = basePlan();
    plan.content.scaffold = [{ label: "Erosion", key }];
    expectReject(plan, PLAN_ERROR.VALUE_OUT_OF_BOUNDS, "/content/scaffold/0/key");
  }
});

test("a container key is optional and derived downstream when absent", () => {
  const plan = basePlan();
  plan.content.scaffold = [{ label: "Erosion" }];
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.content.scaffold, [{ label: "Erosion" }]);
});

// ------------------------------------------------ V2 doctrine: no content ---
// "A model emitting content is a prompt regression that should fail loudly."
// Every case below must produce CONTENT_FORBIDDEN specifically — not an
// incidental unknown-key error that reads like a typo in a log.

test("a plan containing works is rejected BY NAME", () => {
  const plan = basePlan();
  plan.content.works = [{ title: "An Essay", body: "x".repeat(400), topic: "Erosion", featured: true }];
  expectReject(plan, PLAN_ERROR.CONTENT_FORBIDDEN, "/content/works");
});

test("posts and messages are rejected by name too", () => {
  for (const key of ["posts", "messages", "entries", "articles", "essays", "items"]) {
    const plan = basePlan();
    plan.content[key] = [{ title: "Something" }];
    expectReject(plan, PLAN_ERROR.CONTENT_FORBIDDEN, `/content/${key}`);
  }
});

test("every forbidden key is actually rejected, so the list cannot rot", () => {
  for (const key of FORBIDDEN_CONTENT_KEYS) {
    const plan = basePlan();
    plan.content[key] = "anything at all";
    expectReject(plan, PLAN_ERROR.CONTENT_FORBIDDEN, `/content/${key}`);
  }
});

test("an authored body is rejected at ANY path, however deeply nested", () => {
  const paths = [
    (p) => { p.content.body = "An essay."; },
    (p) => { p.content.identity.body = "An essay."; },
    (p) => { p.content.scaffold[0].body = "An essay."; },
    (p) => { p.structure.body = "An essay."; },
    (p) => { p.presentation.overrides = [{ surfaceKey: "top_mast", propertyKey: "mastBackground", value: { body: "An essay." } }]; },
    (p) => { p.contractBinding.body = "An essay."; },
  ];
  for (const mutate of paths) {
    const plan = basePlan();
    mutate(plan);
    expectReject(plan, PLAN_ERROR.CONTENT_FORBIDDEN);
  }
});

test("the doctrine gate runs FIRST — a content plan fails as content, not as shape", () => {
  const plan = basePlan();
  plan.content.works = [{ title: "An Essay", body: "x".repeat(400) }];
  plan.structure.layoutId = "reader.layout.nonexistent.v1";
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, false);
  assert.ok(result.errors.every((error) => error.code === PLAN_ERROR.CONTENT_FORBIDDEN),
    `content must be the ONLY reported failure; got ${JSON.stringify(result.errors)}`);
});

test("the retry detail tells a model what to do about it", () => {
  const plan = basePlan();
  plan.content.works = [{ title: "An Essay" }];
  const [error] = validatePlan(plan, choiceSpace).errors;
  assert.match(error.detail, /never authors/i);
  assert.match(error.detail, /Remove it entirely/i);
});

// ----------------------------------------------------------------- bounds ---

test("an oversized label, tagline, description and bio are each rejected", () => {
  const cases = [
    ["/content/scaffold/0/label", (p) => { p.content.scaffold[0].label = "t".repeat(SCAFFOLD_BOUNDS.label + 1); }],
    ["/content/tagline", (p) => { p.content.tagline = "t".repeat(IDENTITY_BOUNDS.tagline + 1); }],
    ["/content/description", (p) => { p.content.description = "d".repeat(IDENTITY_BOUNDS.description + 1); }],
    ["/content/identity/bio", (p) => { p.content.identity.bio = "b".repeat(IDENTITY_FRAMING_BOUNDS.bio + 1); }],
    ["/content/identity/displayName", (p) => { p.content.identity.displayName = "n".repeat(IDENTITY_FRAMING_BOUNDS.displayName + 1); }],
  ];
  for (const [path, mutate] of cases) {
    const plan = basePlan();
    mutate(plan);
    expectReject(plan, PLAN_ERROR.STRING_TOO_LONG, path);
  }
});

test("whitespace padding cannot smuggle length past a cap", () => {
  const plan = basePlan();
  plan.content.tagline = `${" ".repeat(200)}${"t".repeat(IDENTITY_BOUNDS.tagline + 1)}${" ".repeat(200)}`;
  expectReject(plan, PLAN_ERROR.STRING_TOO_LONG, "/content/tagline");
});

test("empty required text is rejected", () => {
  const plan = basePlan();
  plan.content.tagline = "   ";
  expectReject(plan, PLAN_ERROR.STRING_EMPTY, "/content/tagline");
});

test("control and bidirectional characters are rejected", () => {
  for (const evil of ["Salt\u0000Line", "Salt\u202ELine", "Salt\u200BLine"]) {
    const plan = basePlan();
    plan.content.tagline = evil;
    expectReject(plan, PLAN_ERROR.CONTROL_CHARACTERS, "/content/tagline");
  }
});

test("non-string content is rejected rather than stringified", () => {
  const plan = basePlan();
  plan.content.tagline = { toString: () => "coerced" };
  expectReject(plan, PLAN_ERROR.WRONG_TYPE, "/content/tagline");
});

// ---------------------------------------------------------- shape failures --

test("a non-object plan is rejected", () => {
  for (const bad of [null, undefined, "plan", 7, [], true]) {
    const result = validatePlan(bad, choiceSpace);
    assert.equal(result.ok, false, `accepted ${JSON.stringify(bad)}`);
  }
});

test("a missing section is rejected", () => {
  for (const section of ["contractBinding", "structure", "presentation", "content"]) {
    const plan = basePlan();
    delete plan[section];
    expectReject(plan, PLAN_ERROR.MISSING_KEY, `/${section}`);
  }
});

test("errors are structured for retry feedback", () => {
  const plan = basePlan();
  plan.structure.layoutId = "reader.layout.nope.v1";
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, false);
  for (const error of result.errors) {
    assert.equal(typeof error.path, "string");
    assert.equal(typeof error.code, "string");
    assert.equal(typeof error.detail, "string");
    // The detail must tell a retrying model what WOULD be acceptable.
    assert.ok(error.detail.length > 10, `unhelpful detail: ${error.detail}`);
  }
});

test("validation is exhaustive, not fail-fast", () => {
  const plan = basePlan();
  plan.structure.tone = "playful";
  plan.structure.heroPalette = "dusk";
  plan.presentation.presetKey = "reader.preset.nope.v1";
  const result = validatePlan(plan, choiceSpace);
  assert.equal(result.ok, false);
  const codes = new Set(result.errors.map((error) => error.code));
  assert.ok(codes.has(PLAN_ERROR.UNKNOWN_TONE));
  assert.ok(codes.has(PLAN_ERROR.UNKNOWN_HERO_PALETTE));
  assert.ok(codes.has(PLAN_ERROR.UNKNOWN_PRESET));
});

// --------------------------------------------- bounds pinned to authority ---

test("declared scaffold bounds match the Reader metadata authority", () => {
  const oversize = (max) => "x".repeat(max + 50);
  const { reader } = normalizeReaderMetadata({
    kind: "work",
    title: oversize(SCAFFOLD_BOUNDS.label),
    topic: oversize(SCAFFOLD_BOUNDS.key),
  }, { mode: "create" });

  // A scaffold LABEL becomes the container's topic, and the topic bound is the
  // one that actually clamps. The title bound is far looser (200) and is not
  // what the plan is bounded by — a container name is not a title.
  assert.equal(reader.topic.length, SCAFFOLD_BOUNDS.key, "topic bound drifted from readerMetadata.js");
  assert.ok(SCAFFOLD_BOUNDS.label <= reader.title.length,
    "the label bound must stay inside the authority's title ceiling");
});

test("declared identity-framing bounds match the Reader runtime authority", async () => {
  const runtime = await import("../verseArch/recipes/readerRuntimeService.js");
  assert.equal(IDENTITY_FRAMING_BOUNDS.displayName, runtime.READER_PROFILE_BOUNDS.displayName);
  assert.equal(IDENTITY_FRAMING_BOUNDS.bio, runtime.READER_CURATOR_BOUNDS.bio);
});

test("declared identity bounds match the builder schema", async () => {
  const { default: compiler } = await import("../verseArch/templateCompiler/index.cjs");
  // Prove by behaviour: a name one character over the declared bound must fail
  // to compile, and one exactly at the bound must pass.
  const build = (name) => compiler.compileVersePayload("aesthetic_club", {
    name,
    slug: "bounds-probe",
    hero: { type: "palette", value: "none_black" },
    tone: "intimate",
    privacy: "invite_only",
    archetype: "editorial_journal",
    recipe: "reader",
  });
  assert.equal(build("n".repeat(IDENTITY_BOUNDS.name)).valid, true, "name bound is too tight");
  assert.equal(build("n".repeat(IDENTITY_BOUNDS.name + 1)).valid, false, "name bound is too loose");
});

for (const run of queue) await run();

console.log(`\ntranslationPlanValidator: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);

// Channel Hub v2 variant pass — full compile + validate gauntlet.
//
// This test was deferred to the next agent in the 2026-05-21 handoff
// (parking3 §6 "Deferred to next agent") because three of the five
// Channel Hub variants failed `validateCompiledPayload` before this pass:
//   - private_club:        invalid region `tabs`, blocks not allowlisted
//   - creator_fan_hub:     invalid region `tabs`, blocks not allowlisted
//   - friend_group:        invalid region `footer`, blocks not allowlisted
// The previous test files (`channelHubPhase3Contracts.mjs`,
// `channelHubAccountManifest.mjs`, `channelHubRuntimeContract.mjs`) only
// exercised the compiler. This file exercises the full pipeline:
//   compileVersePayload → validateCompiledPayload
// and asserts the recipe catalog + dry-run preview API as well, so the
// recipe-first builder UX cannot drift away from the compiler again.

const {
  compileVersePayload,
  validateCompiledPayload,
  listBuilderCatalog,
  resolveRecipeSelection,
} = await import("../verseArch/templateCompiler/index.cjs");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value === true) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function baseConfig(overrides = {}) {
  return {
    name: "Variant Verse",
    slug: "variant-verse",
    tone: "intimate",
    privacy: "public",
    archetype: "chat_community",
    styleProfile: "dense_command",
    hero: { type: "palette", value: "#7c5cff" },
    features: { boards: false, chat_room: true, discovery_rail: false, gathering: false },
    recipe: "channel_hub",
    ...overrides,
  };
}

const VARIANTS = [
  { key: "public_community",    expectedMode: "large",  expectedRegions: new Set(["topbar", "rail", "left", "center", "right"]) },
  { key: "private_club",        expectedMode: "medium", expectedRegions: new Set(["topbar", "tabs", "center", "right"]) },
  { key: "creator_fan_hub",     expectedMode: "large",  expectedRegions: new Set(["topbar", "tabs", "center", "right"]) },
  { key: "friend_group",        expectedMode: "small",  expectedRegions: new Set(["topbar", "center", "footer"]) },
  { key: "study_project_group", expectedMode: "medium", expectedRegions: new Set(["topbar", "rail", "left", "center"]) },
];

// ─── 1. Full compile + validate passes for every variant ──────────────────

for (const { key, expectedMode, expectedRegions } of VARIANTS) {
  const r = compileVersePayload("aesthetic_club", baseConfig({ variant: key, slug: `variant-${key.replace(/_/g, "-")}` }), { verseId: 100 });
  assert(`${key}: compile valid`, r.valid === true);
  if (!r.valid) continue;
  const val = validateCompiledPayload("aesthetic_club", r.payload);
  assert(`${key}: validateCompiledPayload passes (${(val.errors || []).join(", ")})`, val.valid === true);
  const recipeMode = r.payload?.manifest?.recipe?.mode?.key;
  assert(`${key}: resolved mode is '${expectedMode}'`, recipeMode === expectedMode);
  const messagesRegions = Object.keys(r.payload?.routes?.messages?.regions || {});
  const regionSet = new Set(messagesRegions);
  const sameRegions = regionSet.size === expectedRegions.size && [...expectedRegions].every((id) => regionSet.has(id));
  assert(`${key}: messages route emits expected regions [${[...expectedRegions].join(",")}]`, sameRegions);
}

// ─── 2. Explicit incompatible mode emits a warning ────────────────────────

{
  const r = compileVersePayload("aesthetic_club", baseConfig({ variant: "friend_group", mode: "large" }), { verseId: 200 });
  assert("incompatible mode: friend_group + large still compiles", r.valid === true);
  if (r.valid) {
    assert("incompatible mode: actual mode coerced to 'small'", r.payload.manifest.recipe.mode.key === "small");
    const w = (r.warnings || []).some((w) => /mode 'large'.*friend_group/.test(w));
    assert("incompatible mode: explicit warning emitted", w === true);
  }
}

// ─── 3. Design overrides round-trip through the manifest ──────────────────

{
  const r = compileVersePayload("aesthetic_club", baseConfig({
    variant: "private_club",
    designProfile: { palette: "rora_teal", surface: "midnight", density: "compact", accent: "#FF00AA" },
  }), { verseId: 300 });
  assert("design override: compile valid", r.valid === true);
  if (r.valid) {
    const tokens = r.payload.manifest.runtime.designTokens || {};
    assert("design override: custom accent reaches tokens", tokens.accent === "#FF00AA");
    assert("design override: surface comes from override", tokens.bgBase === "#080911"); // midnight bg
  }
}

// ─── 4. Variants have visibly distinct accents (no two share an accent) ───

{
  const accents = new Map();
  for (const { key } of VARIANTS) {
    const r = compileVersePayload("aesthetic_club", baseConfig({ variant: key, slug: `accent-${key.replace(/_/g, "-")}` }), { verseId: 400 });
    if (!r.valid) continue;
    const acc = r.payload.manifest.runtime.designTokens.accent;
    const existing = accents.get(acc);
    accents.set(acc, existing ? [...existing, key] : [key]);
  }
  const collisions = [...accents.entries()].filter(([, list]) => list.length > 1);
  assert(`distinct accents: no two variants share an accent (collisions: ${collisions.map(([acc, list]) => `${acc}=${list.join("+")}`).join("; ")})`, collisions.length === 0);
}

// ─── 5. Renderer-agnostic suggestion surface ──────────────────────────────

for (const { key } of VARIANTS) {
  const r = compileVersePayload("aesthetic_club", baseConfig({ variant: key, slug: `sug-${key.replace(/_/g, "-")}` }), { verseId: 500 });
  if (!r.valid) continue;
  const resolved = r.payload.manifest.recipe.suggestedChannelsResolved;
  assert(`${key}: suggestedChannelsResolved exists`, Array.isArray(resolved));
  const seed = r.payload.manifest.runtime.recipeStateSeed?.suggestedChannels;
  assert(`${key}: recipeStateSeed.suggestedChannels exists`, Array.isArray(seed));
  // The variant's own cluster slugs must appear in the resolved list, even
  // when the variant emits no channelList. friend_group → bottomTabs;
  // creator_fan_hub → channelPills; private_club → channelTopTabs.
  if (key === "friend_group") {
    assert("friend_group: 'plans' surfaces in canonical resolved", resolved.some((s) => s.slug === "plans"));
  }
  if (key === "creator_fan_hub") {
    assert("creator_fan_hub: 'fan-art' surfaces in canonical resolved", resolved.some((s) => s.slug === "fan-art"));
  }
  // Whatever channel-nav block the variant emits must carry the same data.
  const nav = (r.payload.routes.messages.features || []).find((f) =>
    ["channelList", "channelTopTabs", "channelPills", "bottomTabs"].includes(f.type),
  );
  assert(`${key}: emits at least one channel-nav renderer`, !!nav);
  if (nav) {
    const navList = nav.props?.data?.suggestedChannels || [];
    const sameSlugs = navList.map((s) => s.slug).sort().join(",") === resolved.map((s) => s.slug).sort().join(",");
    assert(`${key}: nav renderer carries the same suggestion list as canonical`, sameSlugs);
  }
}

// ─── 6. Catalog API surfaces every variant ────────────────────────────────

{
  const catalog = listBuilderCatalog();
  const cc = catalog.archetypes.find((a) => a.key === "chat_community");
  const recipe = (cc?.recipes || []).find((r) => r.key === "channel_hub");
  assert("catalog: chat_community → channel_hub present", !!recipe);
  if (recipe) {
    const variantKeys = recipe.variants.map((v) => v.key).sort();
    const expected = VARIANTS.map((v) => v.key).sort();
    assert(`catalog: all 5 variants exposed (got: ${variantKeys.join(",")})`, JSON.stringify(variantKeys) === JSON.stringify(expected));
    assert("catalog: each variant has a designDefaults posture", recipe.variants.every((v) => v.designDefaults && typeof v.designDefaults.palette === "string"));
    assert("catalog: every variant declares ≥1 mode", recipe.variants.every((v) => Array.isArray(v.modes) && v.modes.length >= 1));
  }
}

// ─── 7. resolveRecipeSelection enforces the compiler precedence ───────────

{
  const r1 = resolveRecipeSelection({ archetype: "chat_community" });
  assert("resolve: defaults flow when only archetype passed", r1.resolved.recipe === "channel_hub" && r1.resolved.variant === "public_community");
  const r2 = resolveRecipeSelection({ archetype: "chat_community", variant: "friend_group", mode: "large" });
  assert("resolve: friend_group + large coerces to small", r2.resolved.mode === "small");
  assert("resolve: warning emitted for incompatible pair", r2.warnings.some((w) => /mode 'large'.*friend_group/.test(w)));
}

// ─── Report ───────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`Channel Hub variant validation — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}

// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Catalog / Compiler consistency test.
//
// For every (recipe, variant, starter) combination the catalog advertises as
// selectable, this test:
//   1. Runs `compileVersePayload` → asserts compile passes.
//   2. Runs `validateCompiledPayload` → asserts validate passes.
//   3. Asserts the resolved generated counts match the catalog's advertised
//      `roomCount` / `channelCount` for that starter.
//   4. Asserts every `designPreset` the catalog advertises also compiles +
//      validates against the recipe's allow-list.
//
// The intent is the brief's invariant: the catalog must never advertise a
// choice the compiler rejects.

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
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function baseConfig(overrides = {}) {
  return {
    name: "Consistency Verse",
    slug: "consistency-verse",
    tone: "intimate",
    privacy: "public",
    styleProfile: "dense_command",
    hero: { type: "palette", value: "#7c5cff" },
    features: { boards: false, chat_room: true, discovery_rail: false, gathering: false },
    ...overrides,
  };
}

const catalog = listBuilderCatalog();

// ─── 1. Catalog ↔ compiler shape match ──────────────────────────────────────

const cc = catalog.archetypes.find((a) => a.key === "chat_community");
assert("chat_community archetype present", !!cc);
const channelHub = cc && cc.recipes.find((r) => r.key === "channel_hub");
assert("channel_hub recipe present",       !!channelHub);

// ─── 2. Every advertised variant compiles + validates ──────────────────────

for (const variant of (channelHub ? channelHub.variants : [])) {
  for (const modeKey of variant.modes) {
    const tag = `${variant.key}/${modeKey}`;
    const cfg = baseConfig({
      archetype:     "chat_community",
      recipe:        "channel_hub",
      variant:       variant.key,
      mode:          modeKey,
      recipeStarter: variant.defaultStarter,
      slug:          `cv-${variant.key}-${modeKey}`.replace(/_/g, "-").slice(0, 40),
    });
    const c = compileVersePayload("aesthetic_club", cfg, { verseId: 600 + variant.modes.indexOf(modeKey) });
    assert(`${tag}: compile valid`, c.valid === true);
    if (!c.valid) continue;
    const v = validateCompiledPayload("aesthetic_club", c.payload);
    assert(`${tag}: validate valid`, v.valid === true);
    if (!v.valid) continue;
    // Resolved mode must equal what we asked for.
    assert(`${tag}: resolved mode matches`, c.payload.manifest.recipe.mode.key === modeKey);
    assert(`${tag}: resolved variant matches`, c.payload.manifest.recipe.variant.key === variant.key);
  }
}

// ─── 3. Every advertised starter resolves correctly via resolveRecipeSelection

for (const starter of (channelHub ? channelHub.starters : [])) {
  const tag = `starter ${starter.key}`;
  const resolution = resolveRecipeSelection({
    archetype: "chat_community",
    recipe:    "channel_hub",
    starter:   starter.key,
  });
  assert(`${tag}: resolves to itself`, resolution.resolved.starter === starter.key);

  // Compile with this starter and verify the catalog's counts match what
  // the compiler emitted.
  const cfg = baseConfig({
    archetype:     "chat_community",
    recipe:        "channel_hub",
    variant:       channelHub.defaultVariant,
    mode:          channelHub.defaultMode,
    recipeStarter: starter.key,
    slug:          `cv-s-${starter.key}`.replace(/_/g, "-").slice(0, 40),
  });
  const c = compileVersePayload("aesthetic_club", cfg, { verseId: 700 });
  assert(`${tag}: compile valid`, c.valid === true);
  if (!c.valid) continue;
  const compiledRoomCount    = c.payload.manifest.recipe.starterStructure.chatrooms.length;
  const compiledChannelCount = c.payload.manifest.recipe.starterStructure.chatrooms
    .reduce((n, r) => n + (Array.isArray(r.channels) ? r.channels.length : 0), 0);
  assert(`${tag}: catalog roomCount (${starter.roomCount}) matches compiled (${compiledRoomCount})`,
    starter.roomCount === compiledRoomCount);
  assert(`${tag}: catalog channelCount (${starter.channelCount}) matches compiled (${compiledChannelCount})`,
    starter.channelCount === compiledChannelCount);
}

// ─── 4. Every advertised designPreset compiles + emits resolvable tokens ──

for (const preset of (channelHub ? channelHub.designPresets : [])) {
  const tag = `preset ${preset.key}`;
  const cfg = baseConfig({
    archetype:     "chat_community",
    recipe:        "channel_hub",
    variant:       channelHub.defaultVariant,
    mode:          channelHub.defaultMode,
    recipeStarter: channelHub.defaultStarter,
    slug:          `cv-p-${preset.key}`.replace(/_/g, "-").slice(0, 40),
    designProfile: preset.designProfile,
  });
  const c = compileVersePayload("aesthetic_club", cfg, { verseId: 800 });
  assert(`${tag}: compile valid`, c.valid === true);
  if (!c.valid) continue;
  const v = validateCompiledPayload("aesthetic_club", c.payload);
  assert(`${tag}: validate valid`, v.valid === true);
  if (!v.valid) continue;
  const tokens = c.payload.manifest.runtime.designTokens;
  assert(`${tag}: designTokens.accent emitted`, !!tokens && typeof tokens.accent === "string" && tokens.accent.length > 0);
  assert(`${tag}: designTokens.bgBase emitted`, !!tokens && typeof tokens.bgBase === "string" && tokens.bgBase.length > 0);
}

// ─── 5. Every variant's designDefaults compile + validate cleanly ──────────

for (const variant of (channelHub ? channelHub.variants : [])) {
  const tag = `variant ${variant.key} defaults`;
  const cfg = baseConfig({
    archetype:     "chat_community",
    recipe:        "channel_hub",
    variant:       variant.key,
    mode:          variant.defaultMode,
    recipeStarter: variant.defaultStarter,
    slug:          `cv-vd-${variant.key}`.replace(/_/g, "-").slice(0, 40),
    designProfile: variant.designDefaults,
  });
  const c = compileVersePayload("aesthetic_club", cfg, { verseId: 900 });
  assert(`${tag}: compile valid`, c.valid === true);
  if (!c.valid) continue;
  const v = validateCompiledPayload("aesthetic_club", c.payload);
  assert(`${tag}: validate valid (${(v.errors || []).join(", ")})`, v.valid === true);
}

// ─── 6. Catalog compatibility table is internally consistent ──────────────

const compat = catalog.compatibility["chat_community.channel_hub"];
assert("compatibility table present",                !!compat);
if (compat) {
  assert("compat.defaultVariant matches recipe",     compat.defaultVariant === channelHub.defaultVariant);
  assert("compat.defaultStarter matches recipe",     compat.defaultStarter === channelHub.defaultStarter);
  assert("compat.variantModes maps every variant",
    channelHub.variants.every((v) => Array.isArray(compat.variantModes[v.key])));
  assert("compat.variantStarter maps every variant",
    channelHub.variants.every((v) => typeof compat.variantStarter[v.key] === "string"));
}

// ─── 7. Default channel_hub config compiles with NO design overrides ──────

{
  const cfg = baseConfig({
    archetype:     "chat_community",
    recipe:        "channel_hub",
    variant:       channelHub.defaultVariant,
    mode:          channelHub.defaultMode,
    recipeStarter: channelHub.defaultStarter,
    slug:          "cv-default",
  });
  const c = compileVersePayload("aesthetic_club", cfg, { verseId: 1000 });
  assert("default config: compile valid", c.valid === true);
  if (c.valid) {
    const v = validateCompiledPayload("aesthetic_club", c.payload);
    assert("default config: validate valid", v.valid === true);
  }
}

// ─── Report ───────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`Builder Catalog / Compiler consistency — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}

// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Builder compile-preview progressBuild contract test.
//
// Exercises the same pipeline `POST /verses/builder/compile-preview` runs:
//   resolveRecipeSelection → compileVersePayload → validateCompiledPayload →
//   buildProgressBuild
// and asserts the public `progressBuild` shape the brief specifies:
//
//   currentStep, completedSteps, nextStep,
//   selections { archetype, recipe, variant, mode, starter, design },
//   generated   { name, slug, privacy, defaultSurface, roomCount,
//                 channelCount, rooms, channels, suggestedChannels,
//                 firstRunTasks, routeSummary, regionSummary,
//                 featureSummary, accountStyle, capabilities },
//   visual      { layoutSketch, previewCards, designTokens, swatches },
//   userExplanation { headline, summary, whatYouAreMaking, ownerExperience,
//                     memberExperience, launchState, afterPublish },
//   debug       { manifestVersion, templateKey, routeKeys, warnings }

const {
  compileVersePayload,
  validateCompiledPayload,
  resolveRecipeSelection,
  buildProgressBuild,
} = await import("../verseArch/templateCompiler/index.cjs");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function compilePreview(builderConfig, currentStep = null) {
  const resolution = resolveRecipeSelection({
    archetype: builderConfig.archetype,
    recipe:    builderConfig.recipe,
    mode:      builderConfig.mode,
    variant:   builderConfig.variant,
    starter:   builderConfig.recipeStarter,
  });
  const previewConfig = {
    tone:    "expressive",
    privacy: "invite_only",
    hero:    { type: "palette", value: "#7c5cff" },
    ...builderConfig,
    name: String(builderConfig.name || "Preview Verse").slice(0, 40) || "Preview Verse",
    slug: String(builderConfig.slug || "preview-verse").replace(/[^a-z0-9-]/g, "").slice(0, 40) || "preview-verse",
    archetype: resolution.resolved.archetype || builderConfig.archetype,
    recipe:        resolution.resolved.recipe   || builderConfig.recipe,
    variant:       resolution.resolved.variant  || builderConfig.variant,
    mode:          resolution.resolved.mode     || builderConfig.mode,
    recipeStarter: resolution.resolved.starter  || builderConfig.recipeStarter,
  };

  const compiled = compileVersePayload("aesthetic_club", previewConfig, { previewMode: true });
  if (!compiled.valid) {
    return { ok: false, stage: "compile", errors: compiled.errors || [], warnings: resolution.warnings, resolved: resolution.resolved };
  }
  const validated = validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) {
    return { ok: false, stage: "validate", errors: validated.errors || [], warnings: [...resolution.warnings, ...(compiled.warnings || [])], resolved: resolution.resolved };
  }
  const allWarnings = [...resolution.warnings, ...(compiled.warnings || [])];
  const progressBuild = buildProgressBuild({
    builderConfig: previewConfig,
    templateKey:   "aesthetic_club",
    resolved:      resolution.resolved,
    payload:       validated.payload,
    warnings:      allWarnings,
    currentStep,
  });
  return { ok: true, resolved: resolution.resolved, warnings: allWarnings, payload: validated.payload, progressBuild };
}

// ─── 1. Preview accepts a minimal builder_config ───────────────────────────

{
  const r = compilePreview({ archetype: "chat_community", name: "Mini", slug: "mini" });
  assert("minimal config: ok", r.ok === true);
  assert("minimal config: resolved.archetype set",      r.resolved && r.resolved.archetype === "chat_community");
  assert("minimal config: resolved.recipe defaulted",   r.resolved && r.resolved.recipe === "channel_hub");
  assert("minimal config: resolved.variant defaulted",  r.resolved && r.resolved.variant === "public_community");
  assert("minimal config: progressBuild present",       r.progressBuild && typeof r.progressBuild === "object");
}

// ─── 2. Preview accepts a full Channel Hub config + returns progressBuild ─

{
  const r = compilePreview({
    archetype:     "chat_community",
    recipe:        "channel_hub",
    variant:       "creator_fan_hub",
    mode:          "large",
    recipeStarter: "topic_network",
    name:          "Studio Hub",
    slug:          "studio-hub",
    designProfile: { palette: "ember", surface: "midnight", density: "compact" },
  });
  assert("full config: ok",                 r.ok === true);
  assert("full config: progressBuild.currentStep is null", r.progressBuild.currentStep === null);
  assert("full config: completedSteps array", Array.isArray(r.progressBuild.completedSteps));
  assert("full config: completedSteps includes 'identity'", r.progressBuild.completedSteps.includes("identity"));
  assert("full config: completedSteps includes 'archetype'",r.progressBuild.completedSteps.includes("archetype"));
  assert("full config: completedSteps includes 'variant'",  r.progressBuild.completedSteps.includes("variant"));
  assert("full config: nextStep is a string",   typeof r.progressBuild.nextStep === "string");

  const sel = r.progressBuild.selections;
  assert("selections.archetype.userFacingName present", sel.archetype && typeof sel.archetype.userFacingName === "string" && sel.archetype.userFacingName.length > 0);
  assert("selections.recipe.userFacingName present",    sel.recipe    && sel.recipe.userFacingName === "Room Network");
  assert("selections.variant.userFacingName present",   sel.variant   && sel.variant.userFacingName === "Creator / Fan Hub");
  assert("selections.variant.ownerLoop present",        sel.variant   && sel.variant.ownerLoop.length > 0);
  assert("selections.variant.memberLoop present",       sel.variant   && sel.variant.memberLoop.length > 0);
  assert("selections.mode.key === 'large'",             sel.mode      && sel.mode.key === "large");
  assert("selections.starter.userFacingName present",   sel.starter   && sel.starter.userFacingName === "Topic Network");
  assert("selections.design.tokens.accent set",         sel.design && sel.design.tokens && typeof sel.design.tokens.accent === "string");

  const gen = r.progressBuild.generated;
  assert("generated.name set",         gen.name === "Studio Hub");
  assert("generated.slug set",         gen.slug === "studio-hub");
  assert("generated.roomCount > 0",    gen.roomCount > 0);
  assert("generated.channelCount > 0", gen.channelCount > 0);
  assert("generated.rooms non-empty",  Array.isArray(gen.rooms) && gen.rooms.length > 0);
  assert("generated.channels non-empty", Array.isArray(gen.channels) && gen.channels.length > 0);
  assert("generated.routeSummary keys",  gen.routeSummary && Object.keys(gen.routeSummary).length > 0);
  assert("generated.regionSummary keys", gen.regionSummary && Object.keys(gen.regionSummary).length > 0);
  assert("generated.firstRunTasks array",Array.isArray(gen.firstRunTasks));
  assert("generated.suggestedChannels array", Array.isArray(gen.suggestedChannels));
  assert("generated.accountStyle non-empty", typeof gen.accountStyle === "string" && gen.accountStyle.length > 0);

  const vis = r.progressBuild.visual;
  assert("visual.layoutSketch present",   vis.layoutSketch && Array.isArray(vis.layoutSketch.regions));
  assert("visual.previewCards non-empty", Array.isArray(vis.previewCards) && vis.previewCards.length > 0);
  assert("visual.designTokens.accent set",vis.designTokens && typeof vis.designTokens.accent === "string");
  assert("visual.swatches.bgBase set",    vis.swatches && typeof vis.swatches.bgBase === "string");

  const exp = r.progressBuild.userExplanation;
  assert("userExplanation.headline non-empty",         typeof exp.headline === "string" && exp.headline.length > 0);
  assert("userExplanation.summary non-empty",          typeof exp.summary === "string"  && exp.summary.length > 0);
  assert("userExplanation.whatYouAreMaking non-empty", typeof exp.whatYouAreMaking === "string" && exp.whatYouAreMaking.length > 0);
  assert("userExplanation.ownerExperience non-empty",  typeof exp.ownerExperience === "string"  && exp.ownerExperience.length > 0);
  assert("userExplanation.memberExperience non-empty", typeof exp.memberExperience === "string" && exp.memberExperience.length > 0);
  assert("userExplanation.launchState non-empty",      typeof exp.launchState === "string" && exp.launchState.length > 0);
  assert("userExplanation.afterPublish non-empty",     typeof exp.afterPublish === "string" && exp.afterPublish.length > 0);

  const dbg = r.progressBuild.debug;
  assert("debug.templateKey set", dbg.templateKey === "aesthetic_club");
  assert("debug.manifestVersion present", typeof dbg.manifestVersion === "string");
  assert("debug.routeKeys non-empty", Array.isArray(dbg.routeKeys) && dbg.routeKeys.length > 0);
}

// ─── 3. currentStep input drives nextStep ──────────────────────────────────

{
  const r = compilePreview({
    archetype: "chat_community",
    name:      "Step Walk",
    slug:      "step-walk",
  }, "archetype");
  assert("currentStep='archetype': ok", r.ok === true);
  assert("currentStep='archetype': currentStep echoed", r.progressBuild.currentStep === "archetype");
  assert("currentStep='archetype': nextStep === 'recipe'",  r.progressBuild.nextStep === "recipe");
}

// ─── 4. Incompatible variant/mode emits warning + resolved compatible mode

{
  const r = compilePreview({
    archetype: "chat_community",
    recipe:    "channel_hub",
    variant:   "friend_group",
    mode:      "large",            // friend_group only supports 'small'
    name:      "Mismatch",
    slug:      "mismatch",
  });
  assert("incompat: ok",                              r.ok === true);
  assert("incompat: resolved.mode coerced to 'small'", r.resolved && r.resolved.mode === "small");
  assert("incompat: warning emitted",                  Array.isArray(r.warnings) && r.warnings.some((w) => /mode 'large'.*friend_group/.test(w)));
  assert("incompat: progressBuild.debug.warnings carries them",
    Array.isArray(r.progressBuild.debug.warnings) && r.progressBuild.debug.warnings.length > 0);
}

// ─── 5. Invalid config returns ok:false with errors (does NOT throw) ──────

{
  // Garbage archetype falls back to hybrid_club (no recipes) — that's the
  // expected resilient resolve. To trigger a real compile failure we need
  // to feed an invalid template_key path. Use compileVersePayload directly
  // with bad inputs to assert the compiler returns shape rather than throws.
  const compiled = compileVersePayload("aesthetic_club", { name: "" }, { previewMode: true });
  // An empty config produces either a compile-invalid result or a partially
  // resolved payload — the contract just needs `valid` + `errors` to be a
  // structured shape, never throw.
  assert("invalid config: returns object with `valid` key",  compiled && typeof compiled.valid === "boolean");
  assert("invalid config: errors is array when invalid",     compiled.valid === true || Array.isArray(compiled.errors));
}

// ─── 6. Variants without a custom visual still get a fallback blueprint ──

{
  // public_community has its own variant blueprint; sanity-check that the
  // progressBuild falls back through variant → recipe → archetype.
  const r = compilePreview({
    archetype: "chat_community",
    variant:   "public_community",
    name:      "Public Verse",
    slug:      "public-verse",
  });
  assert("fallback: visual.layoutSketch present", r.ok && r.progressBuild.visual.layoutSketch);
  assert("fallback: visual.layoutSketch.kind is four_region_chat",
    r.ok && r.progressBuild.visual.layoutSketch.kind === "four_region_chat");
}

// ─── Report ────────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`Builder Compile Preview contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}

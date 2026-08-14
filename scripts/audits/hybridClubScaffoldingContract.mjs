#!/usr/bin/env node
/**
 * Hybrid Club (Phase 8A) scaffolding contract.
 *
 * Executable contract for the `hybrid_club` archetype + its two sibling
 * soft-presence recipes, `hearth` and `open_hours`. Proves the scaffolding is
 * safe WITHOUT the Prompt Engine / Ambient / Trace / Cadence mechanics (those
 * are later phases).
 *
 * Pure / no database connectivity: every case runs against the compiler,
 * catalog, and the certified canonical instance-reference layer using
 * synthetic builder configs + verse-row literals.
 *
 * Run: node scripts/audits/hybridClubScaffoldingContract.mjs
 *
 * See: docs/blueprint.md, docs/parkingLot.md (Phase 8A brief),
 *      docs/reports/self-verse-recipe-construction/phase-08a-hybrid-club-scaffolding-report.md
 */

const {
  compileVersePayload,
  validateCompiledPayload,
  listBuilderCatalog,
  listRecipeOptions,
  resolveRecipeSelection,
} = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");

const {
  ARCHETYPE_DEFINITIONS,
  getRecipeDefinition,
} = await import("../../backend-logic/verseArch/templateCompiler/diversityCatalog.cjs");

const {
  buildVerseInstanceRefFromVerseRow,
  buildVerseRouteTarget,
  SELF_VERSE_TEMPLATE_KEY,
} = await import("../../backend-logic/verseArch/shared/verseInstanceRef.js");

let passed = 0;
let failed = 0;
const failures = [];

function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}
function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function baseConfig(recipe, overrides = {}) {
  return {
    name: `HC ${recipe}`,
    slug: `hc-${recipe.replace(/_/g, "-")}`,
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe,
    hero: { type: "palette", value: "#e8a24a" },
    ...overrides,
  };
}

// Compile a recipe and (optionally) build the canonical instance ref so the
// recipeInstanceId portion of identity (a DB-assigned id) can be exercised the
// repo-native way — through the certified verseInstanceRef layer, not invented
// by the compiler.
function compileRecipe(recipe, overrides = {}, verseId = 5100) {
  const cfg = baseConfig(recipe, overrides);
  const c = compileVersePayload("aesthetic_club", cfg, { verseId });
  return { cfg, c };
}

function instanceRef(cfg, payload, verseId, recipeKey) {
  const row = {
    verse_id: verseId,
    slug: cfg.slug,
    template_key: "aesthetic_club",
    is_predefined: false,
    compiled_payload: payload,
    builder_config: cfg,
  };
  const recipeInstance = { id: `ri-${recipeKey}-1`, recipe_key: recipeKey, archetype_key: "hybrid_club" };
  return buildVerseInstanceRefFromVerseRow(row, { recipeInstance, source: "verse_row" });
}

const catalog = listBuilderCatalog({ includeCreationRetired: true });
const hybridCatalog = catalog.archetypes.find((a) => a.key === "hybrid_club");

// ════════════════════════════════════════════════════════════════════════
// Case 1 — Archetype registration
// ════════════════════════════════════════════════════════════════════════
ok("1: hybrid_club exists in archetype catalog", !!ARCHETYPE_DEFINITIONS.hybrid_club);
ok("1: hybrid_club exposed via builder catalog", !!hybridCatalog);
ok("1: hybrid_club is distinct from chat_community",
  ARCHETYPE_DEFINITIONS.hybrid_club && ARCHETYPE_DEFINITIONS.chat_community
  && ARCHETYPE_DEFINITIONS.hybrid_club !== ARCHETYPE_DEFINITIONS.chat_community);
ok("1: hybrid_club is distinct from aesthetic_club (template key, not an archetype)",
  SELF_VERSE_TEMPLATE_KEY === "aesthetic_club" && !ARCHETYPE_DEFINITIONS.aesthetic_club);
ok("1: hybrid_club owns no concrete auth/profile/subaccount/moderation systems",
  ["auth", "profile", "subaccount", "subaccounts", "moderation", "accounts"]
    .every((k) => !(k in ARCHETYPE_DEFINITIONS.hybrid_club)));
ok("1: hybrid_club now carries a recipes table", !!ARCHETYPE_DEFINITIONS.hybrid_club.recipes);

// ════════════════════════════════════════════════════════════════════════
// Case 2 — Recipe registration
// ════════════════════════════════════════════════════════════════════════
const hearthDef = getRecipeDefinition("hybrid_club", "hearth");
const openHoursDef = getRecipeDefinition("hybrid_club", "open_hours");
ok("2: hearth recipe exists", !!hearthDef);
ok("2: open_hours recipe exists", !!openHoursDef);
ok("2: hearth belongs to hybrid_club", !!ARCHETYPE_DEFINITIONS.hybrid_club.recipes.hearth);
ok("2: open_hours belongs to hybrid_club", !!ARCHETYPE_DEFINITIONS.hybrid_club.recipes.open_hours);
ok("2: hearth + open_hours are NOT under chat_community",
  !getRecipeDefinition("chat_community", "hearth") && !getRecipeDefinition("chat_community", "open_hours"));
const catalogRecipeKeys = (hybridCatalog?.recipes || []).map((r) => r.key);
ok("2: both recipes available in builder catalog",
  catalogRecipeKeys.includes("hearth") && catalogRecipeKeys.includes("open_hours"));
ok("2: hearth has metadata (label/userFacingName/defaults)",
  hearthDef.label && hearthDef.userFacingName && hearthDef.defaultMode && hearthDef.defaultVariant);
ok("2: open_hours has metadata (label/userFacingName/defaults)",
  openHoursDef.label && openHoursDef.userFacingName && openHoursDef.defaultMode && openHoursDef.defaultVariant);
ok("2: hearth has mode + variant definitions", !!hearthDef.modes && !!hearthDef.variants);
ok("2: open_hours has mode + variant definitions", !!openHoursDef.modes && !!openHoursDef.variants);

// ════════════════════════════════════════════════════════════════════════
// Case 3 — Hearth manifest contract
// ════════════════════════════════════════════════════════════════════════
{
  const verseId = 5101;
  const { cfg, c } = compileRecipe("hearth", {}, verseId);
  ok("3: hearth compiles", c.valid === true);
  const v = validateCompiledPayload("aesthetic_club", c.payload);
  ok("3: hearth compiled payload validates", v.valid === true);
  const m = c.payload.manifest;
  eq("3: archetype=hybrid_club", m.runtime.archetype, "hybrid_club");
  eq("3: recipe=hearth", m.recipe.key, "hearth");
  eq("3: default mode=intimate", m.recipe.mode.key, "intimate");
  eq("3: default variant=cozy", m.recipe.variant.key, "cozy");
  eq("3: slug present", m.identity.slug, cfg.slug);
  ok("3: verseId present (payload.id is the numeric verse_id)", c.payload.id === verseId);
  ok("3: default surface present + route-safe", m.runtime.defaultSurface === "feed" && !!c.payload.routes.feed);
  ok("3: navigationSkin ∈ {single-room, lobby}",
    ["single-room", "lobby"].includes(m.runtime.navigationModel));
  ok("3: cadence binding ABSENT (Hearth)", !(m.recipe.primitiveBindings && m.recipe.primitiveBindings.cadence));
  ok("3: prompt binding alwaysOn=true (Hearth)", m.recipe.primitiveBindings.prompt.alwaysOn === true);
  ok("3: ambient kind = mood (Hearth)", m.recipe.primitiveBindings.ambient.kind === "mood");
  eq("3: regionPolicy shape = single_room", m.runtime.regionPolicy.shape, "single_room");
  ok("3: NO channel rails / channel tabs in region policy",
    m.runtime.regionPolicy.regions.every((r) => !["channel-list", "chatroom-rail", "room-list", "member-list"].includes(r.role)));
  ok("3: NO channel-hub blocks in the lounge route",
    c.payload.routes.feed.features.every((f) => !["chatroomRail", "channelList", "channelStage", "feed", "chat", "chatLobby"].includes(f.type)));
  ok("3: lounge route is verseIdentity + hybridClubLounge only",
    c.payload.routes.feed.features.map((f) => f.type).sort().join(",") === "hybridClubLounge,verseIdentity");
  ok("3: capabilities have NO chat/boards/discovery",
    m.capabilities.chatRoom === false && m.capabilities.boards === false && m.capabilities.discoveryRail === false);
  // PHASE 2 — the Prompt Engine is now live: the lounge block fetches the live
  // prompt by verseId (behavior.promptEngine) and renders NO manifest-baked
  // prompt ROW from its props (the seed lives under recipe.primitiveBindings,
  // never as a renderable row). This replaces the Phase-8A scaffold assertion.
  ok("3: lounge block is Prompt-Engine live (fetches live prompt by verseId, not scaffold)",
    c.payload.routes.feed.features.find((f) => f.type === "hybridClubLounge")?.props?.behavior?.promptEngine === true);
  ok("3: lounge renders NO manifest-baked prompt ROW (seed is not a render fixture)",
    !JSON.stringify(c.payload.routes.feed.features.find((f) => f.type === "hybridClubLounge")?.props?.data || {}).includes("smallest good thing"));

  // recipeInstanceId via the certified canonical identity layer.
  const ref = instanceRef(cfg, c.payload, verseId, "hearth");
  ok("3: canonical ref carries verseId", ref.verseId === verseId);
  ok("3: canonical ref carries slug", ref.slug === cfg.slug);
  ok("3: canonical ref carries recipeInstanceId", ref.recipeInstanceId === "ri-hearth-1");
  eq("3: canonical ref recipeKey=hearth", ref.recipeKey, "hearth");
  eq("3: canonical ref archetype=hybrid_club", ref.archetype, "hybrid_club");
}

// ════════════════════════════════════════════════════════════════════════
// Case 4 — Open Hours manifest contract
// ════════════════════════════════════════════════════════════════════════
{
  const verseId = 5102;
  const { cfg, c } = compileRecipe("open_hours", {}, verseId);
  ok("4: open_hours compiles", c.valid === true);
  const v = validateCompiledPayload("aesthetic_club", c.payload);
  ok("4: open_hours compiled payload validates", v.valid === true);
  const m = c.payload.manifest;
  eq("4: archetype=hybrid_club", m.runtime.archetype, "hybrid_club");
  eq("4: recipe=open_hours", m.recipe.key, "open_hours");
  eq("4: default mode=club", m.recipe.mode.key, "club");
  eq("4: default variant=daily_ritual", m.recipe.variant.key, "daily_ritual");
  eq("4: slug present", m.identity.slug, cfg.slug);
  ok("4: verseId present", c.payload.id === verseId);
  ok("4: default surface present + route-safe", m.runtime.defaultSurface === "feed" && !!c.payload.routes.feed);
  ok("4: navigationSkin ∈ {single-room, lobby}",
    ["single-room", "lobby"].includes(m.runtime.navigationModel));
  ok("4: cadence binding PRESENT as config/placeholder",
    !!(m.recipe.primitiveBindings && m.recipe.primitiveBindings.cadence && Array.isArray(m.recipe.primitiveBindings.cadence.seed)));
  ok("4: prompt binding alwaysOn=false (Open Hours)", m.recipe.primitiveBindings.prompt.alwaysOn === false);
  ok("4: ambient kind = theme (Open Hours)", m.recipe.primitiveBindings.ambient.kind === "theme");
  eq("4: regionPolicy shape = single_room", m.runtime.regionPolicy.shape, "single_room");
  ok("4: NO channel rails / channel tabs in region policy",
    m.runtime.regionPolicy.regions.every((r) => !["channel-list", "chatroom-rail", "room-list", "member-list"].includes(r.role)));
  ok("4: NO channel-hub blocks in the lounge route",
    c.payload.routes.feed.features.every((f) => !["chatroomRail", "channelList", "channelStage", "feed", "chat", "chatLobby"].includes(f.type)));
  // PHASE 2+ — Open Hours lounge is Prompt-Engine live too. PHASE 5 adds Cadence:
  // the lounge now carries cadence as a behavior flag + owner-facing seed/config
  // (cadenceSeed / suggestedRituals), but NEVER a live ritual/prompt RENDER row —
  // those are fetched live by verseId from /open-hours/today.
  ok("4: lounge block is Prompt-Engine live (fetches live prompt by verseId)",
    c.payload.routes.feed.features.find((f) => f.type === "hybridClubLounge")?.props?.behavior?.promptEngine === true);
  ok("4: Open Hours lounge carries cadence as CONFIG/seed only — no live ritual render row", (() => {
    const l = c.payload.routes.feed.features.find((f) => f.type === "hybridClubLounge");
    const d = l?.props?.data || {};
    return l?.props?.behavior?.cadence === true
      && d.cadenceSeed && typeof d.cadenceSeed.promptText === "string"
      && d.liveRitual === undefined && d.livePrompt === undefined;
  })());

  const ref = instanceRef(cfg, c.payload, verseId, "open_hours");
  ok("4: canonical ref carries verseId + slug + recipeInstanceId",
    ref.verseId === verseId && ref.slug === cfg.slug && ref.recipeInstanceId === "ri-open_hours-1");
  eq("4: canonical ref recipeKey=open_hours", ref.recipeKey, "open_hours");
}

// ════════════════════════════════════════════════════════════════════════
// Case 5 — Mode / variant guard
// ════════════════════════════════════════════════════════════════════════
{
  eq("5: Hearth modes are intimate/open_house only",
    Object.keys(getRecipeDefinition("hybrid_club", "hearth").modes).sort(), ["intimate", "open_house"].sort());
  eq("5: Hearth variants are cozy/studio/salon only",
    Object.keys(getRecipeDefinition("hybrid_club", "hearth").variants).sort(), ["cozy", "salon", "studio"]);
  eq("5: Open Hours modes are club/broadcast only",
    Object.keys(getRecipeDefinition("hybrid_club", "open_hours").modes).sort(), ["broadcast", "club"]);
  eq("5: Open Hours variants are daily_ritual/weekly_club/standup only",
    Object.keys(getRecipeDefinition("hybrid_club", "open_hours").variants).sort(), ["daily_ritual", "standup", "weekly_club"]);

  // invalid mode rejected → coerced to recipe default + warning
  const badMode = compileRecipe("hearth", { mode: "banana", slug: "hc-hearth-badmode" });
  eq("5: invalid mode coerced to default (intimate)", badMode.c.payload.manifest.recipe.mode.key, "intimate");
  ok("5: invalid mode emits a warning",
    (badMode.c.warnings || []).some((w) => /mode 'banana'/.test(w)));

  // invalid variant rejected → coerced to recipe default + warning
  const badVariant = compileRecipe("hearth", { variant: "nope", slug: "hc-hearth-badvar" });
  eq("5: invalid variant coerced to default (cozy)", badVariant.c.payload.manifest.recipe.variant.key, "cozy");
  ok("5: invalid variant emits a warning",
    (badVariant.c.warnings || []).some((w) => /variant 'nope'/.test(w)));

  // Hearth cannot accept a cadence-required variant (Hearth has no cadence at all).
  ok("5: Hearth declares no cadence binding (cannot become a scheduler)",
    !getRecipeDefinition("hybrid_club", "hearth").primitiveBindings.cadence);
  const hearthCompiled = compileRecipe("hearth", { slug: "hc-hearth-nocad" });
  ok("5: compiled Hearth never emits a cadence binding",
    !(hearthCompiled.c.payload.manifest.recipe.primitiveBindings.cadence));

  // Open Hours cannot be compiled as a Hearth mode → coerced to club + warning
  const ohHearthMode = compileRecipe("open_hours", { mode: "intimate", slug: "hc-oh-hearthmode" });
  eq("5: Open Hours rejects Hearth mode 'intimate' → coerced to club",
    ohHearthMode.c.payload.manifest.recipe.mode.key, "club");
  ok("5: Open Hours wrong-mode emits a warning",
    (ohHearthMode.c.warnings || []).some((w) => /mode 'intimate'/.test(w)));

  // resolveRecipeSelection agrees (builder preview path cannot drift)
  const rs = resolveRecipeSelection(
    { archetype: "hybrid_club", recipe: "open_hours", mode: "intimate" },
    { includeCreationRetired: true },
  );
  eq("5: resolveRecipeSelection coerces Open Hours intimate → club", rs.resolved.mode, "club");
}

// ════════════════════════════════════════════════════════════════════════
// Case 6 — Route safety
// ════════════════════════════════════════════════════════════════════════
for (const recipe of ["hearth", "open_hours"]) {
  const verseId = recipe === "hearth" ? 5103 : 5104;
  const { cfg, c } = compileRecipe(recipe, { slug: `hc-route-${recipe.replace(/_/g, "-")}` }, verseId);
  const ref = instanceRef(cfg, c.payload, verseId, recipe);
  const route = buildVerseRouteTarget(ref);
  ok(`6 (${recipe}): route uses slug`, route.pathname && route.pathname.startsWith(`/verse/${cfg.slug}`));
  ok(`6 (${recipe}): route is safe`, route.safe === true);
  ok(`6 (${recipe}): route never equals /verse/aesthetic_club`, route.pathname !== "/verse/aesthetic_club");
  ok(`6 (${recipe}): route does not use templateKey as identity`, !route.pathname.includes("aesthetic_club"));
  ok(`6 (${recipe}): route state carries verseId`, route.state && route.state.verseId === verseId);
  ok(`6 (${recipe}): default-surface route is safe`, route.pathname === `/verse/${cfg.slug}/feed`);
  ok(`6 (${recipe}): slug is not the template key`, cfg.slug !== "aesthetic_club");
}

// ════════════════════════════════════════════════════════════════════════
// Case 7 — Design Primitive slice
// ════════════════════════════════════════════════════════════════════════
{
  const APPROVED_SLICE = new Set(["palette", "accent", "surface", "density", "typography", "navigationSkin", "emptyState", "banner"]);
  for (const recipe of ["hearth", "open_hours"]) {
    const def = getRecipeDefinition("hybrid_club", recipe);
    ok(`7 (${recipe}): designPrimitive (allowedDesignControls) exists`, !!def.allowedDesignControls);
    ok(`7 (${recipe}): controls bounded to approved slice`,
      Object.keys(def.allowedDesignControls).every((k) => APPROVED_SLICE.has(k)));
    eq(`7 (${recipe}): navigationSkin bound to single-room/lobby only`,
      def.allowedDesignControls.navigationSkin.slice().sort(), ["lobby", "single-room"]);
  }
  // variant defaults resolve into concrete tokens (no raw CSS literals needed)
  const hearth = compileRecipe("hearth", { slug: "hc-design-hearth" });
  const ht = hearth.c.payload.manifest.runtime.designTokens;
  ok("7: variant defaults resolve to design tokens", !!ht && !!ht.accent && !!ht.bgBase && !!ht.fontBody);
  eq("7: cozy variant accent resolves to #e8a24a", ht.accent, "#e8a24a");
  eq("7: designTokens.navigationSkin = single-room", ht.navigationSkin, "single-room");
  // ambient token binding is reserved/declared, NOT active yet (no live tint)
  ok("7: ambient binding only DECLARED (primitiveBindings.ambient present)",
    !!hearth.c.payload.manifest.recipe.primitiveBindings.ambient);
  ok("7: ambient NOT yet active (runtime carries no live ambient token override)",
    !("ambientState" in hearth.c.payload.manifest.runtime) && !("ambientTokens" in hearth.c.payload.manifest.runtime));
}

// ════════════════════════════════════════════════════════════════════════
// Case 8 — No new social mechanics yet
// ════════════════════════════════════════════════════════════════════════
{
  for (const recipe of ["hearth", "open_hours"]) {
    const { c } = compileRecipe(recipe, { slug: `hc-mech-${recipe.replace(/_/g, "-")}` });
    const blob = JSON.stringify(c.payload);
    // No live tables referenced as data/endpoints.
    for (const tbl of ["verse_prompts", "verse_prompt_responses", "verse_ambient_state", "verse_presence_traces", "verse_cadences"]) {
      ok(`8 (${recipe}): payload does not reference live table '${tbl}'`, !blob.includes(tbl));
    }
    // PHASE 5 — the cadence READ endpoint (/open-hours/today) is wired, but no
    // cadence CRUD endpoints (/cadences, /rituals) are baked into the compiled
    // manifest — those URLs are constructed client-side from verseId.
    ok(`8 (${recipe}): no cadence CRUD endpoints baked into the manifest`,
      !/\/cadences|\/rituals/.test(blob));
    // primitiveBindings.seed is a description, surfaced under the recipe block —
    // NOT a render-time fixture in a route feature.
    const lounge = c.payload.routes.feed.features.find((f) => f.type === "hybridClubLounge");
    // PHASE 6 — Prompt Engine, Hearth Core, Hearth GA, Open Hours Cadence, and
    // Open Hours GA are live. Preserves the Phase-2/3/4/5 intent (no
    // manifest-baked live rows); cadence/GA are behavior flags + config, never
    // live render rows in the manifest.
    ok(`8 (${recipe}): lounge prompt + Hearth Core + Hearth GA are live (Phase 6), not a fixture`,
      lounge?.props?.behavior?.promptEngine === true
        && lounge?.props?.behavior?.hearthCore === true
        && lounge?.props?.behavior?.hearthGA === true
        && lounge?.props?.behavior?.phase === "6");
    ok(`8 (${recipe}): cadence behavior flag matches recipe (open_hours only)`,
      lounge?.props?.behavior?.cadence === (recipe === "open_hours"));
    ok(`8 (${recipe}): Open Hours GA behavior flag matches recipe (open_hours only)`,
      lounge?.props?.behavior?.openHoursGA === (recipe === "open_hours"));
  }
}

// ════════════════════════════════════════════════════════════════════════
// Case 9 — Existing repairs remain green (in-audit smoke; full audits re-run separately)
// ════════════════════════════════════════════════════════════════════════
{
  // Channel Hub recipe untouched.
  const chatCommunity = catalog.archetypes.find((a) => a.key === "chat_community");
  const channelHub = chatCommunity?.recipes?.find((r) => r.key === "channel_hub");
  ok("9: chat_community.channel_hub still present", !!channelHub);
  eq("9: channel_hub default variant unchanged", channelHub?.defaultVariant, "public_community");
  ok("9: channel_hub still uses a rails navigation skin (unchanged)",
    catalog.compatibility["chat_community.channel_hub"] != null);
  // channel_hub still compiles + is NOT a single-room recipe.
  const ch = compileVersePayload("aesthetic_club", {
    name: "CH", slug: "hc-ch-smoke", tone: "electric", privacy: "public",
    archetype: "chat_community", recipe: "channel_hub", variant: "public_community", mode: "large",
    hero: { type: "palette", value: "#3DD1B3" },
  }, { verseId: 5109 });
  ok("9: channel_hub still compiles", ch.valid === true);
  eq("9: channel_hub region shape stays four_region_chat", ch.payload.manifest.runtime.regionPolicy.shape, "four_region_chat");
  // Identity layer still refuses to route a self-verse by its template key.
  const badRef = buildVerseInstanceRefFromVerseRow(
    { verse_id: 5110, slug: "aesthetic_club", template_key: "aesthetic_club", is_predefined: false },
    { source: "verse_row" },
  );
  const badRoute = buildVerseRouteTarget(badRef);
  ok("9: identity layer refuses /verse/aesthetic_club", badRoute.safe === false && badRoute.pathname !== "/verse/aesthetic_club");
}

// ─── Summary ────────────────────────────────────────────────────────────────
process.stdout.write("\nHybrid Club Scaffolding Contract (Phase 8A)\n");
process.stdout.write(`  passed: ${passed}\n`);
process.stdout.write(`  failed: ${failed}\n`);
if (failures.length) {
  process.stdout.write("\nFailures:\n");
  for (const f of failures) process.stdout.write(`  ${f}\n`);
}
process.stdout.write(failed === 0 ? "\nCONTRACT_RESULT=PASS\n" : "\nCONTRACT_RESULT=FAIL\n");
process.exit(failed === 0 ? 0 : 1);

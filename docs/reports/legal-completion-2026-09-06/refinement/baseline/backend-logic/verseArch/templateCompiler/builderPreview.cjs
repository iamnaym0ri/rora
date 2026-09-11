'use strict';

// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Builder Preview / progressBuild
//
// Turns a compiled+validated payload into the public `progressBuild`
// contract the frontend renders alongside the creator steps. The contract
// is the *public* shape — `payloadPreview` stays as debug, but the frontend
// should never have to walk the raw manifest to explain the build.
//
// The brief defines (catalog brief §3.5):
//   {
//     currentStep,
//     completedSteps,
//     nextStep,
//     selections: { archetype, recipe, variant, mode, starter, design },
//     generated: { name, slug, privacy, defaultSurface, roomCount,
//                  channelCount, rooms, channels, suggestedChannels,
//                  firstRunTasks, routeSummary, regionSummary,
//                  featureSummary, accountStyle, capabilities },
//     visual: { layoutSketch, previewCards, designTokens, swatches },
//     userExplanation: { headline, summary, whatYouAreMaking,
//                        ownerExperience, memberExperience, launchState,
//                        afterPublish },
//     debug: { manifestVersion, templateKey, routeKeys, warnings },
//   }
//
// `buildProgressBuild` accepts the same inputs the preview handler already
// has — the compiled payload, the resolution result, the requested step,
// and the user's builder_config — and returns the full progressBuild.

const {
  ARCHETYPE_PRESENTATION,
  RECIPE_PRESENTATION,
  VARIANT_PRESENTATION,
  STARTER_PRESENTATION,
} = require('./builderPresentationCatalog.cjs');

const STEP_ORDER = Object.freeze([
  'identity',
  'archetype',
  'recipe',
  'variant',
  'mode',
  'starter',
  'design',
  'review',
]);

function clone(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function computeCompletedSteps(builderConfig, resolved) {
  const cfg = builderConfig || {};
  const completed = [];
  if (cfg.name && String(cfg.name).trim()) completed.push('identity');
  if (resolved.archetype) completed.push('archetype');
  if (resolved.recipe)    completed.push('recipe');
  if (resolved.variant)   completed.push('variant');
  if (resolved.mode)      completed.push('mode');
  if (resolved.starter)   completed.push('starter');
  if (cfg.designProfile && Object.keys(cfg.designProfile).length > 0) completed.push('design');
  return completed;
}

function pickNextStep(currentStep, completed) {
  if (currentStep) {
    const idx = STEP_ORDER.indexOf(currentStep);
    if (idx >= 0 && idx + 1 < STEP_ORDER.length) return STEP_ORDER[idx + 1];
  }
  for (const step of STEP_ORDER) {
    if (!completed.includes(step)) return step;
  }
  return 'review';
}

// Selection objects: small, decorated forms of the resolved choices that
// carry user-facing copy so the frontend doesn't have to look anything up.

function selectionForArchetype(key) {
  if (!key) return null;
  const pres = ARCHETYPE_PRESENTATION[key] || {};
  return {
    key,
    userFacingName:   pres.userFacingName   || key,
    shortDescription: pres.shortDescription || '',
    visual:           pres.visual ? clone(pres.visual) : null,
  };
}

function selectionForRecipe(key) {
  if (!key) return null;
  const pres = RECIPE_PRESENTATION[key] || {};
  return {
    key,
    userFacingName:   pres.userFacingName   || key,
    shortDescription: pres.shortDescription || '',
    visual:           pres.visual ? clone(pres.visual) : null,
  };
}

function selectionForVariant(key) {
  if (!key) return null;
  const pres = VARIANT_PRESENTATION[key] || {};
  return {
    key,
    userFacingName:   pres.userFacingName   || key,
    shortDescription: pres.shortDescription || '',
    useCase:          pres.useCase          || '',
    ownerLoop:        pres.ownerLoop        || '',
    memberLoop:       pres.memberLoop       || '',
    visual:           pres.visual ? clone(pres.visual) : null,
  };
}

function selectionForStarter(key) {
  if (!key) return null;
  const pres = STARTER_PRESENTATION[key] || {};
  return {
    key,
    userFacingName:   pres.userFacingName   || key,
    shortDescription: pres.shortDescription || '',
    bestFor:          pres.bestFor || '',
    visual:           pres.visual ? clone(pres.visual) : null,
  };
}

function selectionForMode(modeNode) {
  if (!modeNode) return null;
  return {
    key: modeNode.key,
    label: modeNode.label || modeNode.key,
    densityDefault: modeNode.densityDefault || null,
    navigationSkin: modeNode.navigationSkin || null,
    maxStarterChannels: modeNode.maxStarterChannels || null,
  };
}

function selectionForDesign(designProfile, designTokens) {
  return {
    profile: designProfile ? clone(designProfile) : null,
    tokens:  designTokens  ? clone(designTokens)  : null,
  };
}

// Generated summary: what the compile actually produced. The frontend
// renders this in the "Verse being built" side panel. Everything is
// declarative — no compiler internals, no manifest paths.

function summarizeGenerated(builderConfig, payload) {
  const manifest = payload && payload.manifest ? payload.manifest : {};
  const recipe   = manifest.recipe || null;
  const runtime  = manifest.runtime || {};
  const routes   = payload && payload.routes ? payload.routes : {};

  const starter = recipe && recipe.starterStructure ? recipe.starterStructure : null;
  const rooms = starter && Array.isArray(starter.chatrooms)
    ? starter.chatrooms.map((room) => ({
        slug:      room.slug,
        name:      room.name,
        isPrivate: room.isPrivate === true,
        topic:     room.topic || '',
        channels:  Array.isArray(room.channels) ? room.channels.length : 0,
      }))
    : [];

  // Channels flattened (room.slug + channel.slug); the frontend can group
  // them back per room from `rooms[]` if it wants to, but a flat list is
  // easier to render in a side panel.
  const channels = starter && Array.isArray(starter.chatrooms)
    ? starter.chatrooms.flatMap((room) =>
        Array.isArray(room.channels)
          ? room.channels.map((c) => ({
              room:        room.slug,
              slug:        c.slug,
              name:        c.name,
              kind:        c.kind,
              writePolicy: c.writePolicy,
            }))
          : [],
      )
    : [];

  // routeSummary: per-route region IDs the compiler emitted, with the route's
  // feature types. `regions` reads as "[topbar, rail, left, center, right]"
  // so the frontend can visualize the layout shape.
  const routeSummary = {};
  const regionSummary = {};
  const featureSummary = {};
  for (const [routeKey, route] of Object.entries(routes)) {
    const regionIds = Object.keys((route && route.regions) || {});
    routeSummary[routeKey] = { regionCount: regionIds.length };
    regionSummary[routeKey] = regionIds;
    featureSummary[routeKey] = (route && Array.isArray(route.features) ? route.features : [])
      .map((f) => ({ type: f.type, region: f.region || null }));
  }

  return {
    name:    String(builderConfig.name || ''),
    slug:    String(builderConfig.slug || ''),
    privacy: String(builderConfig.privacy || ''),
    defaultSurface: runtime.defaultSurface || null,
    roomCount:    rooms.length,
    channelCount: channels.length,
    rooms,
    channels,
    suggestedChannels: Array.isArray(recipe && recipe.suggestedChannelsResolved)
      ? recipe.suggestedChannelsResolved.map(clone)
      : [],
    firstRunTasks: Array.isArray(recipe && recipe.firstRunTasks) ? recipe.firstRunTasks.map(clone) : [],
    routeSummary,
    regionSummary,
    featureSummary,
    accountStyle:   runtime && runtime.channelHubAccount ? runtime.channelHubAccount.style || null : null,
    capabilities:   manifest.capabilities ? clone(manifest.capabilities) : null,
    navigationModel:runtime.navigationModel || null,
    regionPolicyShape: runtime.regionPolicy ? runtime.regionPolicy.shape || null : null,
    visibilityPosture: recipe && recipe.variant ? recipe.variant.visibilityPosture || null : null,
  };
}

function summarizeVisual(payload, archetypeKey, recipeKey, variantKey, starterKey) {
  const manifest = payload && payload.manifest ? payload.manifest : {};
  const runtime  = manifest.runtime || {};
  const recipe   = manifest.recipe || null;

  // Layout sketch prefers the most-specific presentation (variant → recipe →
  // archetype). The frontend draws this without knowing the recipe.
  const variantPres = variantKey && VARIANT_PRESENTATION[variantKey];
  const recipePres  = recipeKey  && RECIPE_PRESENTATION[recipeKey];
  const archPres    = archetypeKey && ARCHETYPE_PRESENTATION[archetypeKey];
  const layoutSketch = (variantPres && variantPres.visual && variantPres.visual.layoutSketch)
    || (recipePres && recipePres.visual && recipePres.visual.layoutSketch)
    || (archPres   && archPres.visual && archPres.visual.layoutSketch)
    || null;

  const previewCards = (variantPres && variantPres.visual && variantPres.visual.previewCards)
    || (recipePres && recipePres.visual && recipePres.visual.previewCards)
    || (archPres   && archPres.visual && archPres.visual.previewCards)
    || [];

  const designTokens = recipe && recipe.designTokens
    ? clone(recipe.designTokens)
    : (runtime.designTokens ? clone(runtime.designTokens) : null);

  // Swatch: the small accent + surface preview the design step renders.
  const swatches = designTokens
    ? {
        accent:       designTokens.accent      || null,
        accentSoft:   designTokens.accentSoft  || null,
        accentStrong: designTokens.accentStrong|| null,
        bgBase:       designTokens.bgBase      || null,
        bgRail:       designTokens.bgRail      || null,
        bgStage:      designTokens.bgStage     || null,
        textBase:     designTokens.textBase    || null,
      }
    : null;

  return {
    layoutSketch: layoutSketch ? clone(layoutSketch) : null,
    previewCards: Array.isArray(previewCards) ? previewCards.map(clone) : [],
    designTokens,
    swatches,
    // starterRooms: a small per-room sketch for the "what will launch with"
    // visual. The frontend can render this without consulting the manifest.
    starterRooms: (starterKey && recipe && recipe.starterStructure && Array.isArray(recipe.starterStructure.chatrooms))
      ? recipe.starterStructure.chatrooms.map((room) => ({
          slug:     room.slug,
          name:     room.name,
          glyph:    room.glyph || (room.name || room.slug || '').slice(0, 1).toUpperCase(),
          accent:   room.accent || null,
          isPrivate:room.isPrivate === true,
          channels: (room.channels || []).map((c) => ({ slug: c.slug, name: c.name, kind: c.kind })),
        }))
      : [],
  };
}

function buildUserExplanation({ archetypeKey, recipeKey, variantKey, starterKey, generated }) {
  const archPres    = archetypeKey && ARCHETYPE_PRESENTATION[archetypeKey];
  const recipePres  = recipeKey    && RECIPE_PRESENTATION[recipeKey];
  const variantPres = variantKey   && VARIANT_PRESENTATION[variantKey];
  const starterPres = starterKey   && STARTER_PRESENTATION[starterKey];

  const archName    = (archPres    && archPres.userFacingName)    || archetypeKey || '';
  const recipeName  = (recipePres  && recipePres.userFacingName)  || recipeKey    || '';
  const variantName = (variantPres && variantPres.userFacingName) || variantKey   || '';
  const starterName = (starterPres && starterPres.userFacingName) || starterKey   || '';

  const headline = variantName
    ? `${variantName} — ${recipeName || archName}`
    : (recipeName ? `${recipeName} (${archName})` : archName);

  // summary: one-sentence framing of what's being made.
  let summary = '';
  if (variantPres && variantPres.shortDescription) summary = variantPres.shortDescription;
  else if (recipePres && recipePres.shortDescription) summary = recipePres.shortDescription;
  else if (archPres && archPres.shortDescription) summary = archPres.shortDescription;

  const whatYouAreMaking = variantPres && variantPres.longDescription
    ? variantPres.longDescription
    : (recipePres && recipePres.longDescription ? recipePres.longDescription : (archPres && archPres.longDescription ? archPres.longDescription : ''));

  const ownerExperience  = (variantPres && variantPres.ownerLoop)  || '';
  const memberExperience = (variantPres && variantPres.memberLoop) || '';

  // launchState: a concrete description of what the Verse looks like at
  // publish, derived from variant emptyStatePromise + the starter's room/
  // channel layout.
  let launchState = '';
  if (variantPres && variantPres.emptyStatePromise) launchState = variantPres.emptyStatePromise;
  else if (starterPres && starterPres.longDescription) launchState = starterPres.longDescription;
  // PHASE 5A — soft-presence recipes are single-room: never surface "0 rooms /
  // 0 channels" as the launch summary. Translate the room/channel structure
  // into plain single-room language; only Channel-Hub-style room networks get
  // the room/channel count tail.
  const isSingleRoom = !!generated && (
    generated.navigationModel === 'single-room'
    || generated.regionPolicyShape === 'single_room'
    || (recipeKey && generated.roomCount === 0 && generated.channelCount === 0)
  );
  if (generated && generated.roomCount && generated.channelCount) {
    const roomNoun = generated.roomCount === 1 ? 'room' : 'rooms';
    const chanNoun = generated.channelCount === 1 ? 'channel' : 'channels';
    const tail = ` Launches with ${generated.roomCount} ${roomNoun} and ${generated.channelCount} ${chanNoun}.`;
    launchState = launchState ? `${launchState}${tail}` : tail.trim();
  } else if (isSingleRoom) {
    const tail = ' Launches as a single room — no channels, no thread network.';
    launchState = launchState ? `${launchState}${tail}` : tail.trim();
  }

  const afterPublish = (variantPres && variantPres.populatedStatePromise) || '';

  return {
    headline,
    summary,
    whatYouAreMaking,
    ownerExperience,
    memberExperience,
    launchState,
    afterPublish,
    starterExplanation: (starterPres && starterPres.longDescription) || '',
  };
}

function buildDebug({ payload, templateKey, warnings }) {
  const manifest = payload && payload.manifest ? payload.manifest : {};
  return {
    // Compiler emits the manifest spec version as `manifestVersion` (not
    // `version`). Surface it through both keys so debug consumers can read
    // whichever they expect.
    manifestVersion: manifest.manifestVersion || manifest.version || null,
    templateKey:     templateKey || null,
    routeKeys:       payload && payload.routes ? Object.keys(payload.routes) : [],
    warnings:        Array.isArray(warnings) ? warnings.slice() : [],
  };
}

// ─── Public buildProgressBuild ──────────────────────────────────────────────

function buildProgressBuild({
  builderConfig,
  templateKey,
  resolved,
  payload,
  warnings,
  currentStep,
} = {}) {
  const config = builderConfig || {};
  const res    = resolved      || {};
  const archetypeKey = res.archetype || null;
  const recipeKey    = res.recipe    || null;
  const variantKey   = res.variant   || null;
  const starterKey   = res.starter   || null;
  const modeKey      = res.mode      || null;

  const manifest = payload && payload.manifest ? payload.manifest : {};
  const recipe   = manifest.recipe || null;
  const runtime  = manifest.runtime || {};

  const generated = summarizeGenerated(config, payload);
  const visual    = summarizeVisual(payload, archetypeKey, recipeKey, variantKey, starterKey);
  const userExplanation = buildUserExplanation({
    archetypeKey, recipeKey, variantKey, starterKey, generated,
  });

  const completedSteps = computeCompletedSteps(config, res);
  const nextStep = pickNextStep(currentStep, completedSteps);

  const selections = {
    archetype: selectionForArchetype(archetypeKey),
    recipe:    selectionForRecipe(recipeKey),
    variant:   selectionForVariant(variantKey),
    mode:      selectionForMode(recipe && recipe.mode ? recipe.mode : (modeKey ? { key: modeKey } : null)),
    starter:   selectionForStarter(starterKey),
    design:    selectionForDesign(recipe && recipe.designProfile, runtime.designTokens || (recipe && recipe.designTokens) || null),
  };

  return {
    currentStep: currentStep || null,
    completedSteps,
    nextStep,
    selections,
    generated,
    visual,
    userExplanation,
    debug: buildDebug({ payload, templateKey, warnings }),
  };
}

module.exports = {
  buildProgressBuild,
  STEP_ORDER,
};

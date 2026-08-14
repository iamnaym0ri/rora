'use strict';

// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Builder Catalog Merger
//
// Combines compiler truth (diversityCatalog.cjs + compiler design tokens)
// with user-facing presentation metadata (builderPresentationCatalog.cjs)
// into the versioned shape served by `GET /verses/builder/catalog`.
//
// The frontend reads this exact shape, so adding a new recipe later only
// requires (a) a new entry in diversityCatalog + (b) a new entry in
// builderPresentationCatalog. No React conditionals.
//
// Contract (catalog v2):
//
//   {
//     version: "2",
//     updatedAt: "<iso-or-build-time>",
//     archetypes: [
//       {
//         key, label, userFacingName, shortDescription, longDescription,
//         purpose, bestUse, audience, primaryJob, emotionalPosture,
//         examples: [...],
//         menu: { eyebrow, title, subtitle, badge, cardTone, recommendedFor, avoidIf },
//         visual: { thumbnailKind, icon, accent, swatch, layoutSketch, previewCards },
//         defaults: { styleProfile, surface, feedFamily, layoutPreset, navbarPreset, useDrawer, features },
//         hasRecipes,
//         recipeRoadmap,
//         recipes: [
//           {
//             key, label, userFacingName, shortDescription, longDescription,
//             primaryJob, audience, productPromise, coreBehaviors, bestFor, notFor,
//             examples, menu, visual,
//             defaultMode, defaultVariant, defaultStarter,
//             modes, variants, starters,
//             designControls, designPresets, compatibility,
//           }
//         ],
//       }
//     ],
//     styleProfiles: [...],
//     designOptions: {
//       palettes: [...], surfaces: [...], densities: [...], typography: [...],
//       railStyles: [...], channelRowStyles: [...], memberRailStyles: [...],
//       navigationSkins: [...], accountStyles: [...],
//     },
//     designPresets: [...],
//     defaultSurfaces: [...],
//     compatibility: { ... lookup helpers ... },
//   }

const {
  ARCHETYPE_DEFINITIONS,
  STYLE_PROFILE_DEFINITIONS,
  STYLE_PROFILE_IDS,
  DEFAULT_SURFACE_IDS,
  listArchetypeOptions: listArchetypeCompilerOptions,
  listRecipeOptions:    listRecipeCompilerOptions,
} = require('./diversityCatalog.cjs');

const { DESIGN_TOKEN_TABLES } = require('./compiler.cjs');

const {
  ARCHETYPE_PRESENTATION,
  RECIPE_PRESENTATION,
  CAPABILITY_VOCABULARY,
  VARIANT_PRESENTATION,
  STARTER_PRESENTATION,
  DESIGN_PALETTE_PRESENTATION,
  DESIGN_SURFACE_PRESENTATION,
  DESIGN_DENSITY_PRESENTATION,
  DESIGN_TYPOGRAPHY_PRESENTATION,
  DESIGN_RAIL_PRESENTATION,
  DESIGN_CHANNEL_ROW_PRESENTATION,
  DESIGN_MEMBER_RAIL_PRESENTATION,
  DESIGN_NAVIGATION_SKIN_PRESENTATION,
  DESIGN_ACCOUNT_STYLE_PRESENTATION,
  DESIGN_PRESET_PRESENTATION,
  RECIPE_ROADMAP,
} = require('./builderPresentationCatalog.cjs');

const CATALOG_VERSION = '2';
// `updatedAt` is computed once at module load. The catalog is deterministic
// data so we can use the process boot time as an immutable cache key; any
// real change requires a redeploy.
const CATALOG_UPDATED_AT = new Date().toISOString();

// ─── Small helpers ──────────────────────────────────────────────────────────

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.values(obj).forEach(deepFreeze);
    return Object.freeze(obj);
  }
  return obj;
}

function clone(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

// Convert snake_case → "Title Case With Spaces" as a defensive fallback when
// presentation metadata is missing. The catalog completeness test rejects any
// label that still looks like snake_case, so this only kicks in for new keys
// that haven't been given user-facing copy yet.
function titleCaseFromKey(key) {
  return String(key || '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

// ─── Variant materializer ───────────────────────────────────────────────────

function materializeVariant(recipeKey, variantKey, compilerVariant) {
  const pres = VARIANT_PRESENTATION[variantKey] || {};
  const recipeDef = getRecipeDef(recipeKey);
  const variantDef = recipeDef && recipeDef.variants && recipeDef.variants[variantKey];

  return {
    key: variantKey,
    label: compilerVariant.label || titleCaseFromKey(variantKey),
    userFacingName:        pres.userFacingName        || compilerVariant.label || titleCaseFromKey(variantKey),
    shortDescription:      pres.shortDescription      || '',
    longDescription:       pres.longDescription       || '',
    useCase:               pres.useCase               || '',
    bestFor:               pres.bestFor               || '',
    notFor:                pres.notFor                || '',
    audience:              pres.audience              || '',
    examples:              Array.isArray(pres.examples) ? pres.examples.map(clone) : [],
    ownerLoop:             pres.ownerLoop             || '',
    memberLoop:            pres.memberLoop            || '',
    emptyStatePromise:     pres.emptyStatePromise     || '',
    populatedStatePromise: pres.populatedStatePromise || '',
    suggestedChannelsExplanation: pres.suggestedChannelsExplanation || '',
    visualIdentityExplanation:    pres.visualIdentityExplanation    || '',
    defaultMode:           compilerVariant.defaultMode || null,
    modes:                 Array.isArray(compilerVariant.modes) ? compilerVariant.modes.slice() : [],
    defaultStarter:        compilerVariant.defaultStarter || null,
    visibilityPosture:     compilerVariant.visibilityPosture || null,
    designDefaults:        compilerVariant.designDefaults ? clone(compilerVariant.designDefaults) : null,
    designPresets:         (pres.designPresets && Array.isArray(pres.designPresets)) ? pres.designPresets.slice() : [],
    suggestedCluster:      Array.isArray(compilerVariant.suggestedCluster) ? compilerVariant.suggestedCluster.map(clone) : [],
    readerTopics:          Array.isArray(compilerVariant.readerTopics) ? compilerVariant.readerTopics.slice() : [],
    showcaseTopics:        Array.isArray(compilerVariant.showcaseTopics) ? compilerVariant.showcaseTopics.slice() : [],
    sectionPresets:        Array.isArray(compilerVariant.sectionPresets) ? compilerVariant.sectionPresets.slice() : [],
    materialsLabel:        compilerVariant.materialsLabel || null,
    libraryLabel:          compilerVariant.libraryLabel || null,
    channelHubAccount:     compilerVariant.channelHubAccount ? clone(compilerVariant.channelHubAccount) : null,
    menu:                  pres.menu  ? clone(pres.menu)  : null,
    visual:                pres.visual ? clone(pres.visual) : null,
    previewBlueprint:      pres.visual ? clone(pres.visual) : null,
    compatibility: {
      modes:    Array.isArray(compilerVariant.modes) ? compilerVariant.modes.slice() : [],
      starters: variantDef && variantDef.defaultStarter ? [variantDef.defaultStarter] : [],
    },
  };
}

// ─── Starter materializer ───────────────────────────────────────────────────

function materializeStarter(recipeKey, starterKey, compilerStarter) {
  const pres = STARTER_PRESENTATION[starterKey] || {};
  const recipeDef = getRecipeDef(recipeKey);
  const starterDef = recipeDef && recipeDef.starters && recipeDef.starters[starterKey];

  const rooms = Array.isArray(starterDef && starterDef.chatrooms)
    ? starterDef.chatrooms.map((room) => ({
        slug:      String(room.slug || ''),
        name:      String(room.name || room.slug || ''),
        isPrivate: room.isPrivate === true,
        topic:     String(room.topic || ''),
        channelCount: Array.isArray(room.channels) ? room.channels.length : 0,
        channels: Array.isArray(room.channels)
          ? room.channels.map((c) => ({
              slug:        String(c.slug || ''),
              name:        String(c.name || c.slug || ''),
              kind:        String(c.kind || 'text'),
              writePolicy: String(c.writePolicy || 'members'),
            }))
          : [],
      }))
    : [];

  const sampleContent = rooms.length
    ? rooms.map((room) => ({
        room: room.name,
        channels: room.channels.map((c) => `#${c.slug || c.name}`),
      }))
    : [];

  const firstRunTasks = Array.isArray(starterDef && starterDef.firstRunTasks)
    ? starterDef.firstRunTasks.map(clone)
    : [];

  return {
    key: starterKey,
    label: compilerStarter.label || titleCaseFromKey(starterKey),
    userFacingName:   pres.userFacingName   || compilerStarter.label || titleCaseFromKey(starterKey),
    shortDescription: pres.shortDescription || compilerStarter.description || '',
    longDescription:  pres.longDescription  || compilerStarter.description || '',
    bestFor:          pres.bestFor          || '',
    roomCount:        compilerStarter.roomCount    || rooms.length,
    channelCount:     compilerStarter.channelCount || rooms.reduce((n, r) => n + r.channelCount, 0),
    rooms,
    suggestedChannels: Array.isArray(compilerStarter.suggestedChannels)
      ? compilerStarter.suggestedChannels.map(clone)
      : [],
    firstRunTasks,
    readerTopics: Array.isArray(compilerStarter.readerTopics)
      ? compilerStarter.readerTopics.slice()
      : [],
    showcaseTopics: Array.isArray(compilerStarter.showcaseTopics)
      ? compilerStarter.showcaseTopics.slice()
      : [],
    sectionPresets: Array.isArray(compilerStarter.sectionPresets)
      ? compilerStarter.sectionPresets.slice()
      : [],
    materialsLabel: compilerStarter.materialsLabel || null,
    libraryLabel: compilerStarter.libraryLabel || null,
    sampleContent,
    menu:             pres.menu   ? clone(pres.menu)   : null,
    visual:           pres.visual ? clone(pres.visual) : null,
    previewBlueprint: pres.visual ? clone(pres.visual) : null,
    compatibility: {
      variants: (() => {
        const recipeDef2 = getRecipeDef(recipeKey);
        if (!recipeDef2 || !recipeDef2.variants) return [];
        return Object.entries(recipeDef2.variants)
          .filter(([, v]) => v.defaultStarter === starterKey)
          .map(([k]) => k);
      })(),
    },
  };
}

function getRecipeDef(recipeKey) {
  for (const archKey of Object.keys(ARCHETYPE_DEFINITIONS)) {
    const arch = ARCHETYPE_DEFINITIONS[archKey];
    if (arch.recipes && arch.recipes[recipeKey]) return arch.recipes[recipeKey];
  }
  return null;
}

// ─── Capability resolution (dynamic recipe contract — parkingLot §4.7/§5) ───

// Map of compiler-level signals → canonical capability keys, used only as the
// Layer 4 safe fallback when a recipe has not declared `capabilities` in its
// presentation metadata. A future recipe therefore still produces a non-empty,
// label-resolved support-systems list instead of an empty panel.
function deriveCapabilitiesFromDef(recipeDef) {
  const out = [];
  const pb = (recipeDef && recipeDef.primitiveBindings) || {};
  if (pb.prompt)  out.push('promptEngine');
  if (pb.ambient) out.push('ambientMood');
  if (pb.trace)   out.push('presenceTraces');
  if (pb.cadence) out.push('cadence', 'scheduler', 'archive');
  const shape = recipeDef && recipeDef.regionPolicy && recipeDef.regionPolicy.shape;
  if (shape && shape !== 'single_room') out.push('roomsChannels');
  // Owner control + design are universal to every self-verse recipe, so even a
  // recipe with no def (an unknown/future recipe) resolves a non-empty,
  // label-safe support-systems list rather than an empty panel.
  out.push('moderation', 'analytics', 'designControls', 'commandPanelSetup');
  // de-dup while preserving order
  return out.filter((k, i) => out.indexOf(k) === i);
}

// Resolve an array of capability keys into user-facing support-system entries.
// Unknown keys are humanized via titleCaseFromKey so user copy is never a raw
// snake_case token, satisfying the Layer 4 missing-metadata safety rule.
function resolveSupportSystems(capabilityKeys) {
  return (Array.isArray(capabilityKeys) ? capabilityKeys : [])
    .filter((k) => typeof k === 'string' && k.trim())
    .map((key) => {
      const v = CAPABILITY_VOCABULARY[key] || {};
      return {
        key,
        label:       v.label || titleCaseFromKey(key),
        description: v.description || '',
        category:    v.category || 'other',
      };
    });
}

// ─── Recipe materializer ────────────────────────────────────────────────────

function materializeRecipe(archetypeKey, compilerRecipe) {
  const recipeKey = compilerRecipe.key;
  const pres = RECIPE_PRESENTATION[recipeKey] || {};
  const recipeDef = ARCHETYPE_DEFINITIONS[archetypeKey] && ARCHETYPE_DEFINITIONS[archetypeKey].recipes
    ? ARCHETYPE_DEFINITIONS[archetypeKey].recipes[recipeKey]
    : null;

  const modes = Array.isArray(compilerRecipe.modes)
    ? compilerRecipe.modes.map((m) => ({
        ...clone(m),
        userFacingName: m.label || titleCaseFromKey(m.key),
      }))
    : [];

  const variants = Array.isArray(compilerRecipe.variants)
    ? compilerRecipe.variants.map((v) => materializeVariant(recipeKey, v.key, v))
    : [];

  const starters = Array.isArray(compilerRecipe.starters)
    ? compilerRecipe.starters.map((s) => materializeStarter(recipeKey, s.key, s))
    : [];

  // designControls + designPresets: read from the recipe's allow-list and
  // pair each option with its user-facing copy + token map.
  const designControls = compilerRecipe.allowedDesignControls
    ? buildDesignControls(compilerRecipe.allowedDesignControls)
    : {};

  const designPresets = buildDesignPresets(compilerRecipe.allowedDesignControls);

  // PHASE 5A — capability vocabulary → support systems. Prefer the recipe's
  // declared `capabilities` (presentation metadata); fall back to a set derived
  // from the compiler recipe def so an undeclared/future recipe still resolves
  // a non-empty, label-safe support-systems list (Layer 4 safety).
  const capabilities = (Array.isArray(pres.capabilities) && pres.capabilities.length)
    ? pres.capabilities.slice()
    : deriveCapabilitiesFromDef(recipeDef);
  const supportSystems = resolveSupportSystems(capabilities);

  return {
    key: recipeKey,
    label: compilerRecipe.label || titleCaseFromKey(recipeKey),
    userFacingName:   pres.userFacingName   || compilerRecipe.userFacingName || compilerRecipe.label || titleCaseFromKey(recipeKey),
    shortDescription: pres.shortDescription || '',
    longDescription:  pres.longDescription  || '',
    primaryJob:       pres.primaryJob       || '',
    audience:         pres.audience         || '',
    productPromise:   pres.productPromise   || '',
    coreBehaviors:    Array.isArray(pres.coreBehaviors) ? pres.coreBehaviors.slice() : [],
    bestFor:          pres.bestFor          || '',
    notFor:           pres.notFor           || '',
    examples:         Array.isArray(pres.examples) ? pres.examples.map(clone) : [],
    menu:             pres.menu   ? clone(pres.menu)   : null,
    visual:           pres.visual ? clone(pres.visual) : null,
    // PHASE 5A — structural/surface truth so the creator derives the default
    // surface from recipe truth (never forcing "messages" for a single-room
    // recipe) and branches soft-presence copy without hardcoding recipe keys.
    defaultSurfaceKey:   compilerRecipe.defaultSurfaceKey   || null,
    defaultSurfaceLabel: compilerRecipe.defaultSurfaceLabel || null,
    navigationModel:     compilerRecipe.navigationModel     || null,
    shellKind:           compilerRecipe.shellKind           || null,
    structureType:       compilerRecipe.structureType       || 'multi_region',
    capabilities,
    supportSystems,
    defaultMode:      compilerRecipe.defaultMode    || null,
    defaultVariant:   compilerRecipe.defaultVariant || null,
    defaultStarter:   compilerRecipe.defaultStarter || null,
    modes,
    variants,
    starters,
    designControls,
    designPresets,
    passGates:        recipeDef && recipeDef.passGates ? clone(recipeDef.passGates) : null,
    compatibility: {
      // Each variant → modes it supports + its default starter; helps the
      // builder filter options as the user steps through.
      variantModes: variants.reduce((acc, v) => { acc[v.key] = v.modes; return acc; }, {}),
      variantStarter: variants.reduce((acc, v) => { acc[v.key] = v.defaultStarter; return acc; }, {}),
    },
  };
}

// ─── Archetype materializer ─────────────────────────────────────────────────

function materializeArchetype(compilerArch) {
  const archetypeKey = compilerArch.key;
  const pres = ARCHETYPE_PRESENTATION[archetypeKey] || {};
  const archDef = ARCHETYPE_DEFINITIONS[archetypeKey];

  const recipes = compilerArch.recipes && compilerArch.recipes.length
    ? compilerArch.recipes.map((r) => materializeRecipe(archetypeKey, r))
    : [];

  return {
    key: archetypeKey,
    label: compilerArch.label || titleCaseFromKey(archetypeKey),
    userFacingName:   pres.userFacingName   || compilerArch.label || titleCaseFromKey(archetypeKey),
    shortDescription: pres.shortDescription || compilerArch.purpose || '',
    longDescription:  pres.longDescription  || compilerArch.purpose || '',
    purpose:          compilerArch.purpose  || '',
    bestUse:          pres.bestUse          || compilerArch.bestUse || '',
    audience:         pres.audience         || '',
    primaryJob:       pres.primaryJob       || '',
    emotionalPosture: pres.emotionalPosture || '',
    examples:         Array.isArray(pres.examples) ? pres.examples.map(clone) : [],
    menu:             pres.menu   ? clone(pres.menu)   : null,
    visual:           pres.visual ? clone(pres.visual) : null,
    defaults: {
      styleProfile: compilerArch.defaultStyleProfile || null,
      surface:      compilerArch.defaultSurface      || null,
      feedFamily:   compilerArch.defaultFeedFamily   || null,
      layoutPreset: compilerArch.defaultLayoutPreset || null,
      navbarPreset: compilerArch.defaultNavbarPreset || null,
      useDrawer:    compilerArch.defaultUseDrawer === true,
      features:     compilerArch.defaultFeatures ? clone(compilerArch.defaultFeatures) : null,
    },
    hasRecipes: !!compilerArch.hasRecipes,
    recipes,
    recipeRoadmap: RECIPE_ROADMAP[archetypeKey] ? clone(RECIPE_ROADMAP[archetypeKey]) : { plannedCount: 0, planned: [] },
  };
}

// ─── Design option builders ─────────────────────────────────────────────────

function buildPaletteOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.palettes).map(([key, tokens]) => {
    const pres = DESIGN_PALETTE_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      accent:      tokens.accent       || null,
      accentSoft:  tokens.accentSoft   || null,
      accentStrong:tokens.accentStrong || null,
      bestFor:     pres.bestFor || '',
    };
  });
}

function buildSurfaceOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.surfaces).map(([key, tokens]) => {
    const pres = DESIGN_SURFACE_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      bgBase:     tokens.bgBase     || null,
      bgRail:     tokens.bgRail     || null,
      bgStage:    tokens.bgStage    || null,
      bgElevated: tokens.bgElevated || null,
      textBase:   tokens.textBase   || null,
      bestFor:    pres.bestFor || '',
    };
  });
}

function buildDensityOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.densities).map(([key, tokens]) => {
    const pres = DESIGN_DENSITY_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      densityRow:      tokens.densityRow      || null,
      densityRowTouch: tokens.densityRowTouch || null,
      bestFor:    pres.bestFor || '',
    };
  });
}

function buildTypographyOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.typography).map(([key, tokens]) => {
    const pres = DESIGN_TYPOGRAPHY_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      fontDisplay: tokens.fontDisplay || null,
      fontBody:    tokens.fontBody    || null,
      bestFor:     pres.bestFor || '',
    };
  });
}

function buildRailStyleOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.railStyles).map(([key, tokens]) => {
    const pres = DESIGN_RAIL_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      railBorder: tokens.railBorder || null,
      railShadow: tokens.railShadow || null,
      bestFor:    pres.bestFor || '',
    };
  });
}

function buildChannelRowStyleOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.channelRowStyles).map(([key, tokens]) => {
    const pres = DESIGN_CHANNEL_ROW_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      channelRowRadius: tokens.channelRowRadius || null,
      channelRowPad:    tokens.channelRowPad    || null,
      bestFor:    pres.bestFor || '',
    };
  });
}

function buildMemberRailStyleOptions() {
  return Object.entries(DESIGN_TOKEN_TABLES.memberRailStyles).map(([key, tokens]) => {
    const pres = DESIGN_MEMBER_RAIL_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      memberRailLayout: tokens.memberRailLayout || null,
      memberRowGap:     tokens.memberRowGap     || null,
      bestFor:    pres.bestFor || '',
    };
  });
}

function buildNavigationSkinOptions() {
  return DESIGN_TOKEN_TABLES.navigationSkins.map((key) => {
    const pres = DESIGN_NAVIGATION_SKIN_PRESENTATION[key] || {};
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      bestFor:     pres.bestFor || '',
    };
  });
}

function buildAccountStyleOptions() {
  return Object.entries(DESIGN_ACCOUNT_STYLE_PRESENTATION).map(([key, pres]) => ({
    key,
    label: pres.label || titleCaseFromKey(key),
    description: pres.description || '',
    bestFor:     pres.bestFor || '',
  }));
}

function buildDesignPresets(allowedDesignControls) {
  const allowed = allowedDesignControls && typeof allowedDesignControls === 'object' ? allowedDesignControls : null;
  return Object.entries(DESIGN_TOKEN_TABLES.presets).map(([key, profile]) => {
    const pres = DESIGN_PRESET_PRESENTATION[key] || {};
    // If the recipe declares an allow-list, intersect the preset against it.
    // The compiler does the same drop on apply; mirroring it here keeps the
    // catalog from advertising a preset that would be partially dropped.
    let safeProfile = clone(profile);
    if (allowed) {
      const filtered = {};
      for (const [k, v] of Object.entries(safeProfile)) {
        const spec = allowed[k];
        if (Array.isArray(spec) && spec.includes(v)) filtered[k] = v;
        else if (spec && typeof spec === 'object' && spec.type) filtered[k] = v;
        // Drop unknown controls silently — same as compiler.
      }
      safeProfile = filtered;
    }
    // previewTokens: a small swatch the builder can render without compiling.
    const paletteKey = safeProfile.palette;
    const surfaceKey = safeProfile.surface;
    const palette = paletteKey && DESIGN_TOKEN_TABLES.palettes[paletteKey];
    const surface = surfaceKey && DESIGN_TOKEN_TABLES.surfaces[surfaceKey];
    const previewTokens = {
      accent:    palette ? palette.accent    : null,
      bgBase:    surface ? surface.bgBase    : null,
      bgRail:    surface ? surface.bgRail    : null,
      bgStage:   surface ? surface.bgStage   : null,
      textBase:  surface ? surface.textBase  : null,
    };
    return {
      key,
      label: pres.label || titleCaseFromKey(key),
      description: pres.description || '',
      designProfile: safeProfile,
      previewTokens,
      bestFor:     pres.bestFor || '',
    };
  });
}

function buildDesignControls(allowedDesignControls) {
  // Per-recipe view of the allowed design controls — same shape the compiler
  // gates against, plus the user-facing option list per control so the
  // builder can render the design step without consulting designOptions.
  const out = {};
  for (const [control, spec] of Object.entries(allowedDesignControls || {})) {
    if (Array.isArray(spec)) {
      out[control] = { kind: 'enum', allowed: spec.slice() };
    } else if (spec && typeof spec === 'object' && spec.type) {
      out[control] = { kind: spec.type };
    }
  }
  return out;
}

// ─── Public listBuilderCatalog ──────────────────────────────────────────────

function listBuilderCatalog({ includeCreationRetired = false } = {}) {
  const compilerArchetypes = listArchetypeCompilerOptions({ includeCreationRetired }).map((arch) => ({
    ...arch,
    recipes: listRecipeCompilerOptions(arch.key, { includeCreationRetired }),
  }));

  const archetypes = compilerArchetypes.map(materializeArchetype);

  const styleProfiles = STYLE_PROFILE_IDS.map((id) => ({
    key: id,
    label: STYLE_PROFILE_DEFINITIONS[id].label,
  }));

  const designOptions = {
    palettes:         buildPaletteOptions(),
    surfaces:         buildSurfaceOptions(),
    densities:        buildDensityOptions(),
    typography:       buildTypographyOptions(),
    railStyles:       buildRailStyleOptions(),
    channelRowStyles: buildChannelRowStyleOptions(),
    memberRailStyles: buildMemberRailStyleOptions(),
    navigationSkins:  buildNavigationSkinOptions(),
    accountStyles:    buildAccountStyleOptions(),
  };

  const designPresets = buildDesignPresets(null);

  // compatibility: small cross-reference tables the frontend can use to
  // filter without walking the recipe tree.
  const compatibility = {};
  for (const arch of archetypes) {
    for (const recipe of arch.recipes) {
      compatibility[`${arch.key}.${recipe.key}`] = {
        defaultVariant: recipe.defaultVariant,
        defaultStarter: recipe.defaultStarter,
        defaultMode:    recipe.defaultMode,
        variantModes:   recipe.compatibility.variantModes,
        variantStarter: recipe.compatibility.variantStarter,
      };
    }
  }

  // PHASE 5A — capability vocabulary exposed at the top level so Phase 5B can
  // render a generic Support Systems panel and a capability-driven fallback
  // preview by looking up any recipe.capabilities[] key here.
  const capabilityVocabulary = {};
  for (const [key, v] of Object.entries(CAPABILITY_VOCABULARY)) {
    capabilityVocabulary[key] = { key, ...clone(v) };
  }

  return {
    version: CATALOG_VERSION,
    updatedAt: CATALOG_UPDATED_AT,
    archetypes,
    styleProfiles,
    designOptions,
    designPresets,
    defaultSurfaces: DEFAULT_SURFACE_IDS.slice(),
    capabilityVocabulary,
    compatibility,
  };
}

module.exports = {
  listBuilderCatalog,
  CATALOG_VERSION,
  // PHASE 5A — exported for the soft-presence / dynamic-recipe contract test so
  // a synthetic future recipe can be materialized in isolation and asserted
  // safe (no null/undefined/raw-key user copy). Not part of the public API.
  _internal: { materializeRecipe, materializeVariant, materializeStarter, resolveSupportSystems, deriveCapabilitiesFromDef },
};

'use strict';

// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (authoring engine)
// Policy: Single-template self-verse authoring engine. Compiles a builderConfig into a `compiled_payload` consumed by the runtime renderer.
// Phase 5 (manifest evolution): the compiler now emits a structured
//   `payload.manifest` block. Every feature-prop `verseType` is derived from
//   `manifest.verseType` instead of being hardcoded in this file. The
//   manifest is the canonical declaration the kernel and frontend consume
//   via ensureManifest()/useVerseManifest().
// Future-phase repair: Phase 9 (builder expansion) replaces the single-template gate; Phase 6 (modules) populates `manifest.behaviors`.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_MANIFEST_CONTRACT_DECISION.md

const {
  BUILDER_CONFIG_SCHEMA,
  TONE_DEFAULTS,
  BLOCK_ALLOWLIST,
  NAVBAR_ITEM_TYPES,
  NAVBAR_DEFAULT_SLOTS,
  FEED_CONTENT_FAMILIES,
  FEED_FAMILY_DEFAULTS,
  LAYOUT_PRESETS,
} = require('./templates/aesthetic_club.cjs');
const {
  DEFAULT_SURFACE_IDS,
  getArchetypeDefinition,
  getStyleProfileDefinition,
  getRecipeDefinition,
} = require('./diversityCatalog.cjs');
const {
  evaluateRecipeCreationEligibility,
} = require('./recipeCreationPolicy.cjs');
const {
  CONTRACT_VERSION: COMMAND_PANEL_CONTRACT_VERSION,
  buildCommandPanelCapabilities,
} = require('./commandPanelContract.cjs');

// PHASE-6: behaviors live in `manifest.behaviors`. The compiler reads
// canonical defaults from the registry and routes chat presence and
// drawer-promotion derivation through the declared policies, so no
// behavior literal is ever inlined in this file.
const {
  getBehaviorPolicyDefaults,
} = require('./behaviorContract.cjs');

// PHASE-10B: self-verses now declare their own runtime namespace. The
// compiler stamps `manifest.verseType = 'self_verse'` and threads that
// value through every feature prop, so the substrate boundary in
// `verseContentSubstrate.js` and the predefined Aesthetics block family
// continue to receive only the predefined `'aesthetics'` literal from
// their own seeded code paths. This constant is the single source.
const SELF_VERSE_NAMESPACE = 'self_verse';

// ─── PHASE 7.2 §5.4 — the writer for `runtime.commandPanel.enabled` ─────────
//
// WHAT IT READS. A recipe may declare `commandPanel: { enabled: false }` in the
// catalog to opt itself out of the panel entirely — the use the original slot
// comment named ("predefined Verses that don't want a panel"). Anything else,
// including the absence of a declaration, is `true`.
//
// WHY IT IS A RECIPE DECLARATION AND NOT AN OWNER CONTROL, measured:
//
//   * a self-verse SEALS the browser Back button — `verseNav.jsx` parks a
//     history guard and re-parks it on every popstate;
//   * `commandPanelBlock.jsx` holds the ONLY `EXIT_VERSE` control in
//     self-verse chrome (the other three live in the main shell drawer, the
//     main navbar and the aesthetic phone topbar, none of which mounts here);
//   * `selfVerseCommandLauncher.jsx` returns `null` when the panel is
//     disabled, and Cmd/Ctrl+K opens the same refused panel.
//
// So on a self-verse, `enabled: false` means A MEMBER WITH NO WAY OUT. An owner
// toggle for that is not a capability an owner would want; it is a footgun with
// a settings row.
//
// AND THE GUARD IS STRUCTURAL, NOT ADVISORY. This function REFUSES the opt-out
// for any manifest whose block mode seals Back, so a recipe that declares
// `enabled: false` and is then used for a self-verse gets a panel anyway rather
// than a trapped member. A future non-self-verse compiler path passing its own
// `blockMode` gets the declaration honoured, which is the case the field was
// invented for.
function resolveCommandPanelEnabled({ recipe, blockMode }) {
  const declared = recipe && recipe.commandPanel
    ? recipe.commandPanel.enabled
    : undefined;
  if (declared !== false) return true;
  // The refusal, and it is loud rather than silent: a recipe author who opts a
  // sealed-Back surface out has made a mistake worth seeing in the logs, and a
  // silently-ignored declaration is the same defect class this repair closes.
  if (blockMode === SELF_VERSE_NAMESPACE) {
    console.warn(
      '[compiler] runtime.commandPanel.enabled=false refused for a self_verse manifest: '
      + 'the panel holds the only EXIT_VERSE control and browser Back is sealed.',
    );
    return true;
  }
  return false;
}

// ──────────────────────────────────────────────────────────────────────────
// Public entry
// ──────────────────────────────────────────────────────────────────────────

function compileVersePayload(templateKey, builderConfig, options) {
  // Phase-9 owns the single-template-gate replacement. Today only
  // 'aesthetic_club' is accepted; the manifest's `family` field records the
  // template lineage so consumers can read it without re-checking templateKey.
  if (templateKey !== 'aesthetic_club') {
    return { valid: false, errors: [`Unknown template: ${templateKey}`] };
  }

  // PHASE-10B: optional dispatch identity. When the caller knows the
  // numeric `verse_id` (verse update path, post-insert restamp), the
  // compiler emits `payload.id = verseId`. When `verseId` is absent
  // (preview / pre-publish), the compiler falls back to the slug and
  // marks `payload.previewMode = true`. The slug remains declaratively
  // available at `manifest.identity.slug`.
  const compileOpts = (options && typeof options === 'object') ? options : {};
  if (compileOpts.enforceCreationEligibility === true) {
    const eligibility = evaluateRecipeCreationEligibility(builderConfig);
    if (!eligibility.eligible) {
      return {
        valid: false,
        code: eligibility.code,
        errors: [eligibility.message],
        eligibility,
      };
    }
  }
  const compileVerseId =
    compileOpts.verseId != null && Number.isFinite(Number(compileOpts.verseId))
      ? Number(compileOpts.verseId)
      : null;
  const compilePreviewMode =
    compileOpts.previewMode === true || compileVerseId == null;

  const validation = validateConfig(BUILDER_CONFIG_SCHEMA, builderConfig);
  if (!validation.valid) return { valid: false, errors: validation.errors };

  const warnings = [];

  // ── Resolve V2 inputs with defaults ────────────────────────────────────
  const archetype = getArchetypeDefinition(builderConfig.archetype);
  const styleProfile = getStyleProfileDefinition(builderConfig.styleProfile, builderConfig.archetype);

  // PHASE 11UX — Recipe overlay resolution. The recipe (if any) augments
  // the archetype with a richer regionPolicy, starter structure, and
  // recipe-bound behavior policy hints. Unknown recipes fall back to the
  // base archetype + warning so partial deploys never crash a compile.
  const recipeKey = (typeof builderConfig.recipe === 'string' && builderConfig.recipe)
    ? builderConfig.recipe
    : null;
  const recipe = recipeKey ? getRecipeDefinition(builderConfig.archetype, recipeKey) : null;
  if (recipeKey && !recipe) {
    warnings.push(`recipe '${recipeKey}' not declared on archetype '${builderConfig.archetype}'; falling back to base archetype policy`);
  }
  // PHASE 8A (Hybrid Club) — Soft-presence recipes (Hearth / Open Hours)
  // declare a single-room structural contract via `shellKind`. When set, the
  // compiler suppresses the legacy feed/boards/chat features inherited from
  // the base archetype and emits a single-room lounge route instead. This is
  // what keeps a hybrid_club Verse a single inhabited room rather than the
  // base archetype's three_region console.
  const isSoftPresenceRecipe = !!(recipe && recipe.shellKind === 'single-room');
  const isReaderRecipe = !!(recipe && builderConfig.archetype === 'editorial_journal' && recipeKey === 'reader');
  const isShowcaseRecipe = !!(recipe && builderConfig.archetype === 'gallery_showcase' && recipeKey === 'showcase_wall');
  const isCollectionAtlasRecipe = !!(recipe && builderConfig.archetype === 'boards_collections' && recipeKey === 'collection_atlas');
  const isDiscoveryLoopRecipe = !!(recipe && builderConfig.archetype === 'media_social' && recipeKey === 'discovery_loop');
  // PHASE 11UX Phase 3 — Variant + Mode resolution. The compiler accepts
  // `builderConfig.variant` and `builderConfig.mode` and gates them to
  // values the recipe declares. The variant supplies starter/visibility
  // defaults; the mode supplies density/navigation-skin defaults. A
  // declared variant that lists supported modes wins over an owner mode
  // pick that is incompatible (the safe direction — see §9.4 "Variant
  // settings cannot silently change mode").
  const variantKey = (recipe && recipe.variants && typeof builderConfig.variant === 'string'
    && recipe.variants[builderConfig.variant])
    ? builderConfig.variant
    : (recipe && recipe.defaultVariant && recipe.variants && recipe.variants[recipe.defaultVariant]
        ? recipe.defaultVariant
        : null);
  const variant = variantKey && recipe.variants ? recipe.variants[variantKey] : null;
  // Warn whenever a requested variant is not a declared variant key — even when
  // it silently coerces to the recipe default. This mirrors the mode warning
  // below and `resolveRecipeSelection`, so the compiler and the builder-preview
  // path agree that an out-of-range variant was rejected (not honored).
  const requestedVariantInvalid =
    typeof builderConfig.variant === 'string'
    && builderConfig.variant
    && !(recipe && recipe.variants && recipe.variants[builderConfig.variant]);
  if (requestedVariantInvalid) {
    warnings.push(`variant '${builderConfig.variant}' not declared on recipe '${recipeKey}'; using '${variantKey || 'none'}'`);
  }

  const requestedMode = typeof builderConfig.mode === 'string' && builderConfig.mode
    ? builderConfig.mode
    : null;
  let modeKey = null;
  if (recipe && recipe.modes) {
    if (variant && Array.isArray(variant.modes) && variant.modes.length) {
      // Variant gates allowed modes. Owner mode pick must be one of them;
      // otherwise we use the variant default. This enforces "variant
      // cannot silently change mode" by rejecting an out-of-range pick.
      modeKey = (requestedMode && variant.modes.includes(requestedMode))
        ? requestedMode
        : (variant.defaultMode && recipe.modes[variant.defaultMode]
            ? variant.defaultMode
            : variant.modes[0]);
      if (requestedMode && !variant.modes.includes(requestedMode)) {
        warnings.push(`mode '${requestedMode}' not allowed for variant '${variantKey}'; using '${modeKey}'`);
      }
    } else {
      modeKey = (requestedMode && recipe.modes[requestedMode])
        ? requestedMode
        : (recipe.defaultMode && recipe.modes[recipe.defaultMode]
            ? recipe.defaultMode
            : Object.keys(recipe.modes)[0] || null);
      if (requestedMode && !recipe.modes[requestedMode]) {
        warnings.push(`mode '${requestedMode}' not declared on recipe '${recipeKey}'; using '${modeKey}'`);
      }
    }
  }
  const mode = modeKey && recipe && recipe.modes ? recipe.modes[modeKey] : null;

  // Starter resolution: explicit `recipeStarter` > variant default > recipe default.
  const explicitStarter = recipe && recipe.starters && recipe.starters[builderConfig.recipeStarter]
    ? builderConfig.recipeStarter
    : null;
  const variantStarter = variant && variant.defaultStarter && recipe.starters && recipe.starters[variant.defaultStarter]
    ? variant.defaultStarter
    : null;
  const recipeStarterKey = recipe
    ? (explicitStarter
        || variantStarter
        || recipe.defaultStarter
        || Object.keys(recipe.starters || {})[0]
        || null)
    : null;
  const recipeStarter = recipe && recipeStarterKey ? recipe.starters[recipeStarterKey] : null;

  // PHASE 11UX Phase 3 — Design Primitive v1. Validate the owner's
  // designProfile against the recipe's allowedDesignControls; drop bad
  // controls with warnings; layer over the variant designDefaults so
  // each Verse minted from the same recipe + variant still gets the
  // variant's coherent look unless the owner overrides specific controls.
  const designResolution = resolveDesignProfile({
    builderProfile: builderConfig.designProfile,
    recipe,
    variant,
    mode,
  });
  designResolution.warnings.forEach((w) => warnings.push(w));
  const designProfile = designResolution.resolvedProfile;
  const designTokens = designResolution.tokens;

  // PHASE 8A (Hybrid Club) — Anti-Channel-Hub-drift guard (blueprint E1/E2,
  // §4.8). A soft-presence recipe may only navigate via single-room | lobby.
  // If anything (owner override, mode default, stale token) resolved the
  // navigation skin to a channel-rail family, force it back to the recipe's
  // declared single-room model and record a warning. This guarantees a
  // hybrid_club recipe can never emit rails / channel-tabs / a channel rail.
  if (isSoftPresenceRecipe && designTokens) {
    const recipeNavDefault = (recipe && recipe.defaultNavigationModel) || 'single-room';
    if (!HYBRID_CLUB_NAV_SKINS.includes(designTokens.navigationSkin)) {
      warnings.push(
        `navigationSkin '${designTokens.navigationSkin}' is not allowed for hybrid_club recipe '${recipeKey}'; ` +
        `forcing '${recipeNavDefault}' (single-room recipes reject rails/channel-tabs)`,
      );
      designTokens.navigationSkin = recipeNavDefault;
      if (designProfile && designProfile.navigationSkin && !HYBRID_CLUB_NAV_SKINS.includes(designProfile.navigationSkin)) {
        designProfile.navigationSkin = recipeNavDefault;
      }
    }
  }

  const features = isSoftPresenceRecipe || isReaderRecipe || isShowcaseRecipe || isCollectionAtlasRecipe || isDiscoveryLoopRecipe
    // Single-room soft-presence recipes own no feed/boards/chat/discovery
    // surfaces. Suppressing them here removes the messages/board routes and
    // every side-region block, so the only route is the single-room lounge.
    // Reader, Showcase Wall, Collection Atlas, and Discovery Loop own one-region recipe
    // surfaces; stale builder configs must not re-enable generic feed, boards,
    // chat, discovery, or gathering around those recipe shells.
    ? { boards: false, chat_room: false, discovery_rail: false, gathering: false }
    : {
        boards:         archetype.defaultFeatures.boards === true,
        chat_room:      archetype.defaultFeatures.chat_room === true,
        discovery_rail: archetype.defaultFeatures.discovery_rail === true,
        gathering:      archetype.defaultFeatures.gathering === true,
        ...(builderConfig.features && typeof builderConfig.features === 'object'
          ? builderConfig.features
          : {}),
      };

  const resolvedTone = TONE_DEFAULTS[builderConfig.tone]
    ? builderConfig.tone
    : archetype.defaultTone;
  const tone = TONE_DEFAULTS[resolvedTone] || TONE_DEFAULTS.expressive;

  const feedFamily = isReaderRecipe
    ? 'text_only'
    : isShowcaseRecipe
      ? 'image_dominant'
    : isCollectionAtlasRecipe
      ? 'text_image'
    : isDiscoveryLoopRecipe
      ? 'image_dominant'
    : FEED_CONTENT_FAMILIES.includes(builderConfig.feedFamily)
    ? builderConfig.feedFamily
    : archetype.defaultFeedFamily;
  const feedDefaults = isCollectionAtlasRecipe
    ? { ...FEED_FAMILY_DEFAULTS[feedFamily], layoutFamily: 'masonry', focusMode: 'contextual' }
    : FEED_FAMILY_DEFAULTS[feedFamily];
  const feedCompositionMode =
    feedFamily === 'text_image' && (builderConfig.feedCompositionMode === 'text_first' || builderConfig.feedCompositionMode === 'image_first')
      ? builderConfig.feedCompositionMode
      : null;

  const layoutPreset = isReaderRecipe || isShowcaseRecipe || isCollectionAtlasRecipe || isDiscoveryLoopRecipe
    ? 'one_region'
    : LAYOUT_PRESETS.includes(builderConfig.layoutPreset)
    ? builderConfig.layoutPreset
    : archetype.defaultLayoutPreset;
  const useDrawer =
    builderConfig.useDrawer === true
      ? true
      : builderConfig.useDrawer === false
      ? false
      : archetype.defaultUseDrawer === true;
  const navbarPreset = isReaderRecipe || isShowcaseRecipe || isCollectionAtlasRecipe || isDiscoveryLoopRecipe
    ? 'quiet'
    :
    typeof builderConfig.navbarPreset === 'string' && builderConfig.navbarPreset
      ? builderConfig.navbarPreset
      : archetype.defaultNavbarPreset;
  const feedSort = isReaderRecipe || isShowcaseRecipe || isCollectionAtlasRecipe || isDiscoveryLoopRecipe
    ? 'latest'
    : builderConfig.feedSort === 'latest' || builderConfig.feedSort === 'trending'
    ? builderConfig.feedSort
    : archetype.defaultFeedSort;
  const defaultSurfaceCandidate = isSoftPresenceRecipe
    // The lounge (Hearth) / today (Open Hours) maps onto a repo-native,
    // route-safe surface key — never a template key, never an invented key.
    ? (DEFAULT_SURFACE_IDS.includes(recipe.defaultSurfaceKey) ? recipe.defaultSurfaceKey : 'feed')
    : isReaderRecipe
      ? (DEFAULT_SURFACE_IDS.includes(recipe.defaultSurfaceKey) ? recipe.defaultSurfaceKey : 'feed')
    : isShowcaseRecipe
      ? (DEFAULT_SURFACE_IDS.includes(recipe.defaultSurfaceKey) ? recipe.defaultSurfaceKey : 'feed')
    : isCollectionAtlasRecipe
      ? (DEFAULT_SURFACE_IDS.includes(recipe.defaultSurfaceKey) ? recipe.defaultSurfaceKey : 'board')
    : isDiscoveryLoopRecipe
      ? (DEFAULT_SURFACE_IDS.includes(recipe.defaultSurfaceKey) ? recipe.defaultSurfaceKey : 'feed')
    : (DEFAULT_SURFACE_IDS.includes(builderConfig.defaultSurface)
        ? builderConfig.defaultSurface
        : archetype.defaultSurface);

  const navbarSlots = compileNavbarSlots(builderConfig?.navbar?.slots, { useDrawer, warnings });

  // PHASE 11UX — Starter chatrooms take priority when a recipe starter is
  // chosen. Owners can still pre-declare chatRooms[]; the starter merges in
  // for any rooms the owner did not explicitly list (matched by slug/name).
  // PHASE 11UX — When a recipe starter is in play, skip the legacy
  // placeholder fallback so the starter's rooms aren't shadowed by a stray
  // `main` room. Owners who explicitly declare rooms still get them merged
  // on top of the starter (their entries win on slug/name collision).
  const builderRoomsRaw = recipeStarter
    ? (Array.isArray(builderConfig.chatRooms)
        ? normalizeChatRooms(builderConfig.chatRooms).filter(r => r.name !== 'main' || builderConfig.chatRooms.some(x => x && x.name === 'main'))
        : [])
    : normalizeChatRooms(builderConfig.chatRooms);
  const chatRooms = recipeStarter
    ? mergeStarterChatrooms(builderRoomsRaw, recipeStarter)
    : builderRoomsRaw;
  const primaryChatRoomName = chatRooms[0]?.name || 'main';

  // PHASE-5: build the manifest first. Every feature-prop `verseType` below
  // derives from `manifest.verseType` (single source). The manifest is the
  // canonical declarative truth the runtime kernel attaches via
  // ensureManifest(ctx) and the frontend exposes via useVerseManifest().
  // PHASE 10B-A2 Task 4 — owner-supplied behavior policy overrides.
  // builder_config.behaviorOverrides is `{ [behaviorId]: { policy: {...} } }`
  // (or, for backwards compatibility with handlers that send a flat shape,
  // `{ [behaviorId]: {...policyFields} }`). The compiler folds these into
  // archetype defaults at emission time. Validator rejects unknown ids.
  const behaviorOverrides = normalizeBehaviorOverrides(builderConfig.behaviorOverrides);

  const manifest = buildManifest({
    templateKey,
    builderConfig,
    feedFamily,
    feedDefaults,
    feedCompositionMode,
    layoutPreset,
    useDrawer,
    features,
    archetype,
    styleProfile,
    defaultSurface: defaultSurfaceCandidate,
    navbarPreset,
    feedSort,
    behaviorOverrides,
    recipeKey,
    recipe,
    recipeStarterKey,
    recipeStarter,
    // PHASE 11UX Phase 3 — pass through the resolved mode/variant +
    // design tokens so the manifest carries declarative truth for the
    // runtime + the recipe-state hydration path.
    modeKey,
    mode,
    variantKey,
    variant,
    designProfile,
    designTokens,
  });
  const verseTypeNs = manifest.verseType;
  const feedUi = buildFeedUi({ tone, styleProfile, feedFamily });
  const shell = styleProfile.shell;

  // ── Build feature blocks ───────────────────────────────────────────────
  const verseIdentityFeature = {
    type:   'verseIdentity',
    order:  0,
    region: 'topbar',
    props: {
      ui: {
        title:       builderConfig.name,
        tagline:     builderConfig.tagline  || '',
        heroType:    builderConfig.hero.type,
        heroValue:   builderConfig.hero.value,
        accentColor: builderConfig.accent_color || null,
      },
      data: {
        verseId:   null,
        // PHASE-5: derived from manifest.verseType (single source). The
        // hardcoded 'aesthetics' literal is retired; `verseTypeNs` reads
        // from the manifest declared at the top of compileVersePayload.
        verseType: verseTypeNs,
      },
    },
  };
  verseIdentityFeature.props.ui = withShellUi(verseIdentityFeature.props.ui, shell, 'identity');

  const navbarFeature = {
    type:   'navbar',
    order:  1,
    region: 'topbar',
    props: {
      ui: {
        title:      builderConfig.name,
        subtitle:   builderConfig.tagline || null,
        verseType:  verseTypeNs,
        userSearch: {
          enabled:     true,
          limit:       8,
          debounceMs:  200,
          placeholder: 'Search members...',
          verseType:   verseTypeNs,
        },
      },
      // V2 typed slot container
      slots: navbarSlots,
    },
  };
  navbarFeature.props.ui = withShellUi(navbarFeature.props.ui, shell, 'nav');

  const feedFeature = {
    type:   'feed',
    order:  2,
    region: 'center',
    props: {
      data: { verseType: verseTypeNs },
      ui: withShellUi(feedUi, shell, 'feed'),
      behavior: {
        verseType:           verseTypeNs,
        endpoint:            '/verses/feed',
        autoFetch:           true,
        limit:               20,
        // V2 — feed family contract
        contentFamily:       feedFamily,
        defaultLayoutFamily: feedDefaults.layoutFamily,
        defaultFocusMode:    feedDefaults.focusMode,
        compositionMode:     feedCompositionMode,
      },
    },
  };

  // PHASE-6: drawer item promotion is policy-driven. The list of nav-item
  // types eligible for promotion is sourced from the declared
  // `navigation.drawer` behavior policy on the manifest, not a literal
  // inside the helper.
  const navDrawerPolicy = pickBehaviorPolicy(manifest.behaviors, 'navigation.drawer');
  const drawerFeature = useDrawer
    ? {
        type:   'verseDrawer',
        order:  10,
        region: 'left',
        props: {
          ui: { title: builderConfig.name },
          items: extractDrawerItemsFromNavbarSlots(navbarSlots, navDrawerPolicy.promoteTypes),
        },
      }
    : null;
  if (drawerFeature) {
    drawerFeature.props.ui = withShellUi(drawerFeature.props.ui, shell, 'sidebar');
  }

  // Side-region features (only meaningful for three_region preset)
  const aestheticDiscoveryFeature = features.discovery_rail
    ? {
        type:   'aestheticDiscovery',
        order:  3,
        region: 'left',
        props: {
          data: { verseType: verseTypeNs },
          ui:   withShellUi({ density: tone.layout.density }, shell, 'sidebar'),
          behavior: {
            discoveryLimit: 12,
            endpoints: {
              discovery:     '/verses/aesthetic/discovery',
              historyList:   '/verses/aesthetic/history',
              search:        '/verses/aesthetic/search',
              historyDelete: '/verses/aesthetic/history/delete',
            },
          },
        },
      }
    : null;

  const grungeBoardFeature = features.boards
    ? {
        type:   'grungeBoard',
        order:  4,
        region: 'right',
        props: {
          variant: 'compact',
          ui:   withShellUi({ title: features.boards ? 'Boards' : 'Collections' }, shell, 'board'),
          data: { verseType: verseTypeNs },
        },
      }
    : null;

  const chatPresence = pickBehaviorPolicy(manifest.behaviors, 'chat.presence');
  const chatLobbyFeature = features.chat_room
    ? {
        type:   'chatLobby',
        order:  4,
        region: 'left',
        props: {
          ui: withShellUi({
            title: 'Rooms',
            subtitle: 'Live room roster and message entry point.',
          }, shell, 'sidebar'),
        },
      }
    : null;
  const chatroomMembersFeature = features.chat_room
    ? {
        type:   'chatroomMembers',
        order:  5,
        region: 'right',
        props: {
          data: { verseType: verseTypeNs },
          ui: withShellUi({
            title: 'Active now',
            subtitle: `#${primaryChatRoomName}`,
          }, shell, 'sidebar'),
          behavior: {
            verseType:   verseTypeNs,
            channelKey:  primaryChatRoomName,
            pollMs:      chatPresence.pollMs,
            heartbeatMs: chatPresence.heartbeatMs,
            windowSec:   60,
            limit:       40,
          },
        },
      }
    : null;

  // PHASE 8A (Hybrid Club) — Single-room lounge block. Carries scaffold
  // DESCRIPTORS only (recipe identity, variant/mode, primitive-binding shapes,
  // seeded setup checklist + suggested objects). It is NOT fed any live
  // prompt/mood/cadence rows — the frontend renders shell placeholders + the
  // current user's own presence from useVerse(). Live rows arrive in 8B+.
  const hybridClubLoungeFeature = isSoftPresenceRecipe
    ? {
        type:   'hybridClubLounge',
        order:  2,
        region: 'center',
        props: {
          ui: withShellUi({
            title:        builderConfig.name,
            subtitle:     builderConfig.tagline || '',
            recipeLabel:  recipe.userFacingName || recipe.label || recipeKey,
            surfaceLabel: recipe.defaultSurfaceLabel || null,
          }, shell, 'feed'),
          data: {
            recipeKey,
            verseType:       verseTypeNs,
            archetype:       'hybrid_club',
            mode:            modeKey || null,
            variant:         variantKey || null,
            navigationSkin:  (designTokens && designTokens.navigationSkin) || 'single-room',
            isOpenHours:     recipeKey === 'open_hours',
            // Scaffold descriptors (NOT live rows).
            ambientKind:      (recipe.primitiveBindings && recipe.primitiveBindings.ambient && recipe.primitiveBindings.ambient.kind) || null,
            ambientSeedLabel: (recipe.primitiveBindings && recipe.primitiveBindings.ambient && recipe.primitiveBindings.ambient.seed && recipe.primitiveBindings.ambient.seed.label)
              || (variant && variant.starterMood) || (variant && variant.starterTheme) || null,
            promptAlwaysOn:   !!(recipe.primitiveBindings && recipe.primitiveBindings.prompt && recipe.primitiveBindings.prompt.alwaysOn),
            cadencePresent:   !!(recipe.primitiveBindings && recipe.primitiveBindings.cadence),
            traceKinds:       (recipe.primitiveBindings && recipe.primitiveBindings.trace && Array.isArray(recipe.primitiveBindings.trace.kinds))
              ? recipe.primitiveBindings.trace.kinds.slice() : [],
            // PHASE 2 (Prompt Engine) — the lounge block now renders the LIVE
            // prompt from verse_prompts by verseId. These are shape CONFIG (what
            // input affordance to show) + owner-only SUGGESTIONS (accept→create a
            // real row). The seed prompt itself is NEVER passed here as a live
            // row; the block fetches the live row from /verses/:id/prompts/lounge.
            promptShapesAllowed: (recipe.primitiveBindings && recipe.primitiveBindings.prompt && Array.isArray(recipe.primitiveBindings.prompt.shapesAllowed))
              ? recipe.primitiveBindings.prompt.shapesAllowed.slice() : ['one_tap', 'word', 'short_text'],
            promptMaxOptions:    (recipe.primitiveBindings && recipe.primitiveBindings.prompt && recipe.primitiveBindings.prompt.maxOptions) || 4,
            suggestedPrompts:    (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.starterPrompts))
              ? recipe.suggestedObjects.starterPrompts.map((p) => ({ text: String(p.text || ''), shape: String(p.shape || 'short_text') }))
              : [],
            // PHASE 3 (Hearth Core) — the Mood Band + Trace Stream now render
            // LIVE ambient/trace rows fetched by verseId from /hearth/lounge.
            // These are owner-only SUGGESTIONS (accept→set a real mood row) +
            // member trace affordances + the recency window. The seeded mood /
            // owner trace are NEVER passed here as live rows; the block fetches
            // live state from /verses/:id/hearth/lounge.
            suggestedMoods:      (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.starterMoods))
              ? recipe.suggestedObjects.starterMoods.map((m) => ({ label: String(m.label || ''), warmth: (m.warmth != null ? Number(m.warmth) : null) }))
              : [],
            traceIdeas:          (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.traceIdeas))
              ? recipe.suggestedObjects.traceIdeas.map((t) => ({ kind: String(t.kind || 'check_in'), label: String(t.label || '') }))
              : [],
            // PHASE 4 (Hearth GA) — suggested soft drops are CONFIG only.
            // Accepting one calls the Soft Composer path and creates a real
            // verse_hearth_drops row; these suggestions are never rendered as
            // live room activity.
            suggestedDrops:      (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.dropIdeas))
              ? recipe.suggestedObjects.dropIdeas.map((d) => ({
                  kind: String(d.kind || 'note'),
                  label: String(d.label || ''),
                  body: String(d.body || ''),
                  url: d.url ? String(d.url) : null,
                }))
              : [],
            traceWindowHours:    (recipe.primitiveBindings && recipe.primitiveBindings.trace && recipe.primitiveBindings.trace.windowHours) || 48,
            // PHASE 6 (Open Hours GA) — the Open Hours Today surface renders
            // the LIVE ritual prompt + countdown + This Week schedule + archive
            // + streaks + featured-response state fetched by verseId from
            // /open-hours/today. These remain config/suggestions only; live
            // rows are never manifest-baked.
            cadenceSeed:         (recipe.primitiveBindings && recipe.primitiveBindings.cadence && Array.isArray(recipe.primitiveBindings.cadence.seed) && recipe.primitiveBindings.cadence.seed[0])
              ? {
                  recurrence:   String(recipe.primitiveBindings.cadence.seed[0].recurrence || 'daily'),
                  openTime:     String(recipe.primitiveBindings.cadence.seed[0].openTime || '18:00'),
                  durationHours: recipe.primitiveBindings.cadence.seed[0].durationHours != null ? Number(recipe.primitiveBindings.cadence.seed[0].durationHours) : 4,
                  timezone:     String(recipe.primitiveBindings.cadence.seed[0].timezone || 'UTC'),
                  promptText:   String((recipe.primitiveBindings.cadence.seed[0].promptTemplate && recipe.primitiveBindings.cadence.seed[0].promptTemplate.text) || 'Three words for today.'),
                  shape:        String((recipe.primitiveBindings.cadence.seed[0].promptTemplate && recipe.primitiveBindings.cadence.seed[0].promptTemplate.shape) || 'word'),
                }
              : null,
            suggestedRituals:    (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.starterRituals))
              ? recipe.suggestedObjects.starterRituals.map((r) => ({ text: String(r.text || ''), shape: String(r.shape || 'word') }))
              : [],
            cadenceTemplates:    (recipe.suggestedObjects && Array.isArray(recipe.suggestedObjects.cadenceTemplates))
              ? recipe.suggestedObjects.cadenceTemplates.map((c) => ({
                  recurrence: String(c.recurrence || 'daily'),
                  openTime: String(c.openTime || '18:00'),
                  durationHours: c.durationHours != null ? Number(c.durationHours) : 4,
                  days: Array.isArray(c.days) ? c.days.slice() : [],
                }))
              : [],
            setupChecklist:   Array.isArray(recipe.setupChecklist)
              ? recipe.setupChecklist.map((t) => ({ key: String(t.key || ''), label: String(t.label || ''), hint: String(t.hint || ''), intent: String(t.intent || ''), phase: t.phase ? String(t.phase) : null }))
              : [],
          },
          behavior: {
            // PHASE 6 — Prompt Engine, Hearth Core, Hearth GA, Open Hours
            // Cadence, and Open Hours GA are live. Hearth fetches live prompt
            // rows from /prompts/lounge + /hearth/lounge; Open Hours fetches
            // the live ritual + countdown + This Week + archive/streak/feature
            // state from /open-hours/today by verseId.
            scaffold:         false,
            phase:            '6',
            promptEngine:     true,
            hearthCore:       true,
            hearthGA:         true,
            cadence:          recipeKey === 'open_hours',
            openHoursGA:      recipeKey === 'open_hours',
            loungeEndpoint:   '/prompts/lounge',
            hearthEndpoint:   '/hearth/lounge',
            openHoursEndpoint: '/open-hours/today',
            verseType:        verseTypeNs,
          },
        },
      }
    : null;

  const readerTopicPresets = isReaderRecipe
    ? (
        Array.isArray(recipeStarter?.readerTopics) && recipeStarter.readerTopics.length
          ? recipeStarter.readerTopics
          : (Array.isArray(variant?.readerTopics) ? variant.readerTopics : [])
      ).map((topic) => String(topic || '')).filter(Boolean)
    : [];

  const showcaseTopicPresets = isShowcaseRecipe
    ? (
        Array.isArray(recipeStarter?.showcaseTopics) && recipeStarter.showcaseTopics.length
          ? recipeStarter.showcaseTopics
          : (Array.isArray(variant?.showcaseTopics) ? variant.showcaseTopics : [])
      ).map((topic) => String(topic || '')).filter(Boolean)
    : [];
  const showcaseMaterialsLabel = isShowcaseRecipe
    ? String(recipeStarter?.materialsLabel || variant?.materialsLabel || 'Materials')
    : null;
  const collectionAtlasSectionPresets = isCollectionAtlasRecipe
    ? (
        Array.isArray(recipeStarter?.sectionPresets) && recipeStarter.sectionPresets.length
          ? recipeStarter.sectionPresets
          : (Array.isArray(variant?.sectionPresets) ? variant.sectionPresets : [])
      ).map((section) => String(section || '')).filter(Boolean)
    : [];
  const collectionAtlasLibraryLabel = isCollectionAtlasRecipe
    ? String(recipeStarter?.libraryLabel || variant?.libraryLabel || 'Source Library')
    : null;
  const discoveryLoopBinding = isDiscoveryLoopRecipe && recipe.primitiveBindings && recipe.primitiveBindings.discoveryLoop
    ? recipe.primitiveBindings.discoveryLoop
    : null;
  const discoveryLoopLanes = discoveryLoopBinding && Array.isArray(discoveryLoopBinding.lanes)
    ? discoveryLoopBinding.lanes.map((lane) => ({
        key: String(lane.key || ''),
        label: String(lane.label || lane.key || ''),
        reason: String(lane.reason || ''),
      })).filter((lane) => lane.key && lane.label)
    : [];
  const discoveryLoopFeatures = discoveryLoopBinding && discoveryLoopBinding.features
    ? JSON.parse(JSON.stringify(discoveryLoopBinding.features))
    : {
        personalization: false,
        adaptiveSignals: false,
        mediaVectorFeatures: false,
      };

  const ownerSetupFeature = isReaderRecipe
    ? {
        type:   'ownerSetup',
        order:  1,
        region: 'center',
        props: {
          ui: {
            title: 'Start this Reader',
          },
          behavior: {
            recipe: 'reader',
          },
        },
      }
    : null;

  const readerArchiveFeature = isReaderRecipe
    ? {
        type:   'readerArchive',
        order:  2,
        region: 'center',
        props: {
          ui: withShellUi({
            // `title` stays the OFFICIAL Verse name — canonical Verse identity,
            // rendered in the Reader's top mast, owned by the Command/Verse
            // identity path.
            title:        builderConfig.name,
            // The ARCHIVE DISPLAY NAME is separate archive content, edited
            // through the Reader's "Edit archive identity" flow and free to
            // differ from the Verse name. It lives beside the archive
            // description on the same canonical config owner, so no second
            // title store is introduced; when unset it falls back to the Verse
            // name, which is exactly what every existing archive renders today.
            archiveDisplayName:
              (builderConfig.reader && builderConfig.reader.displayName) || builderConfig.name,
            subtitle:     readerArchiveDescription(builderConfig),
            recipeLabel:  recipe.userFacingName || recipe.label || 'Reader',
            surfaceLabel: recipe.defaultSurfaceLabel || 'Archive',
          }, shell, 'feed'),
          data: {
            recipeKey: 'reader',
            verseType: verseTypeNs,
            archetype: 'editorial_journal',
            mode: modeKey || null,
            variant: variantKey || null,
            starter: recipeStarterKey || null,
            topicPresets: readerTopicPresets,
            suggestedObjects: recipe.suggestedObjects
              ? JSON.parse(JSON.stringify(recipe.suggestedObjects))
              : null,
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.reader',
          },
          behavior: {
            recipe: 'reader',
            endpoint: '/verses/feed',
            autoFetch: true,
            contentFamily: feedFamily,
            defaultLayoutFamily: feedDefaults.layoutFamily,
            defaultFocusMode: feedDefaults.focusMode,
            sort: feedSort,
          },
        },
      }
    : null;

  const showcaseWallFeature = isShowcaseRecipe
    ? {
        type:   'showcaseWall',
        order:  2,
        region: 'center',
        props: {
          ui: withShellUi({
            // `title` stays the OFFICIAL Verse name — canonical Verse identity,
            // owned by the Command/Verse identity path.
            title:        builderConfig.name,
            // The WALL DISPLAY NAME and the wall STATEMENT are the recipe's own
            // durable identity, and they now have exactly ONE canonical owner:
            // `builder_config` through Config Core, compiled into the feature the
            // renderer already reads. `builder_config.showcase` was previously an
            // allowlisted owner surface that nothing consumed — an apparent
            // authority whose writes were no-ops. Consuming it here retires that
            // competing writer instead of introducing a second identity store,
            // and both fields fall back to exactly what every existing wall
            // renders today.
            wallDisplayName:
              (builderConfig.showcase && builderConfig.showcase.title) || builderConfig.name,
            subtitle:     builderConfig.tagline || builderConfig.description || '',
            recipeLabel:  recipe.userFacingName || recipe.label || 'Showcase Wall',
            surfaceLabel: recipe.defaultSurfaceLabel || 'The Wall',
            materialsLabel: showcaseMaterialsLabel,
          }, shell, 'feed'),
          data: {
            recipeKey: 'showcase_wall',
            verseType: verseTypeNs,
            archetype: 'gallery_showcase',
            mode: modeKey || null,
            variant: variantKey || null,
            starter: recipeStarterKey || null,
            topicPresets: showcaseTopicPresets,
            materialsLabel: showcaseMaterialsLabel,
            suggestedObjects: recipe.suggestedObjects
              ? JSON.parse(JSON.stringify(recipe.suggestedObjects))
              : null,
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.showcase',
          },
          behavior: {
            recipe: 'showcase_wall',
            endpoint: '/verses/feed',
            autoFetch: true,
            contentFamily: feedFamily,
            defaultLayoutFamily: feedDefaults.layoutFamily,
            defaultFocusMode: feedDefaults.focusMode,
            sort: feedSort,
            featuredWorks: true,
            seriesFilters: true,
            materialsShelf: true,
            socialEngagementChrome: false,
          },
        },
      }
    : null;

  const collectionAtlasFeature = isCollectionAtlasRecipe
    ? {
        type:   'collectionAtlas',
        order:  2,
        region: 'center',
        props: {
          ui: withShellUi({
            title:        builderConfig.name,
            subtitle:     builderConfig.tagline || builderConfig.description || '',
            recipeLabel:  recipe.userFacingName || recipe.label || 'Collection Atlas',
            surfaceLabel: recipe.defaultSurfaceLabel || 'Atlas',
            variantLabel: variant?.label || null,
            libraryLabel: collectionAtlasLibraryLabel,
          }, shell, 'feed'),
          data: {
            recipeKey: 'collection_atlas',
            verseType: verseTypeNs,
            archetype: 'boards_collections',
            archetypeKey: 'boards_collections',
            mode: modeKey || null,
            variant: variantKey ? {
              key: variantKey,
              label: variant?.label || variantKey,
            } : null,
            starter: recipeStarterKey || null,
            starterLabel: recipeStarter?.label || null,
            sectionPresets: collectionAtlasSectionPresets,
            libraryLabel: collectionAtlasLibraryLabel,
            suggestedObjects: recipe.suggestedObjects
              ? JSON.parse(JSON.stringify(recipe.suggestedObjects))
              : null,
            setupTasks: Array.isArray(manifest.recipe?.firstRunTasks)
              ? manifest.recipe.firstRunTasks.map((t) => ({ ...t }))
              : [],
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.collectionAtlas',
            projectionKey: 'collectionAtlas',
            feedV2: {
              contentFamily: 'text_image',
              layoutFamily: 'masonry',
              focusMode: 'contextual',
            },
            defaultSurface: 'board',
            sourceLibraryEnabled: true,
            sectionFiltersEnabled: true,
            tagFiltersEnabled: true,
            featuredEntriesEnabled: true,
            pinnedEntriesEnabled: true,
            savedImport: false,
            socialEngagementChrome: false,
          },
          behavior: {
            recipe: 'collection_atlas',
            endpoint: '/verses/feed',
            autoFetch: false,
            contentFamily: feedFamily,
            defaultLayoutFamily: feedDefaults.layoutFamily,
            defaultFocusMode: feedDefaults.focusMode,
            sort: feedSort,
            sourceShelf: true,
            sectionFilters: true,
            tagFilters: true,
            featuredEntries: true,
            pinnedEntries: true,
            savedImport: false,
            socialEngagementChrome: false,
          },
        },
      }
    : null;

  const discoveryLoopFeature = isDiscoveryLoopRecipe
    ? {
        type:   'discoveryLoop',
        order:  2,
        region: 'center',
        props: {
          ui: withShellUi({
            title:        builderConfig.name,
            subtitle:     builderConfig.tagline || builderConfig.description || '',
            recipeLabel:  recipe.userFacingName || recipe.label || 'Discovery Loop',
            surfaceLabel: recipe.defaultSurfaceLabel || 'Discover',
            variantLabel: variant?.label || null,
          }, shell, 'feed'),
          data: {
            recipeKey: 'discovery_loop',
            verseType: verseTypeNs,
            archetype: 'media_social',
            archetypeKey: 'media_social',
            mode: modeKey || null,
            variant: variantKey ? {
              key: variantKey,
              label: variant?.label || variantKey,
              defaultLane: variant?.defaultLane || null,
              emphasis: variant?.emphasis || null,
            } : null,
            starter: recipeStarterKey || null,
            starterLabel: recipeStarter?.label || null,
            starterPackSlug: recipe.starterPackSlug || recipeStarter?.starterPackSlug || null,
            setupTasks: Array.isArray(manifest.recipe?.firstRunTasks)
              ? manifest.recipe.firstRunTasks.map((t) => ({ ...t }))
              : [],
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.discoveryLoop',
            projectionKey: 'discoveryLoop',
            feedV2: {
              contentFamily: 'image_dominant',
              layoutFamily: 'masonry',
              focusMode: 'gallery',
            },
            defaultSurface: 'feed',
            defaultSurfaceLabel: recipe.defaultSurfaceLabel || 'Discover',
            lanes: discoveryLoopLanes,
            facets: Array.isArray(discoveryLoopBinding?.facets)
              ? discoveryLoopBinding.facets.slice()
              : [],
            safeCopyLabels: discoveryLoopBinding?.safeCopyLabels
              ? JSON.parse(JSON.stringify(discoveryLoopBinding.safeCopyLabels))
              : null,
            endpoints: discoveryLoopBinding?.endpoints
              ? JSON.parse(JSON.stringify(discoveryLoopBinding.endpoints))
              : { feed: '/verses/feed' },
            features: discoveryLoopFeatures,
            commandPanelCapabilities: recipe.commandPanelCapabilities
              ? JSON.parse(JSON.stringify(recipe.commandPanelCapabilities))
              : null,
            suggestedObjects: recipe.suggestedObjects
              ? JSON.parse(JSON.stringify(recipe.suggestedObjects))
              : null,
            socialEngagementChrome: true,
            transparentRanking: true,
            personalization: false,
            adaptiveSignals: false,
            mediaVectorFeatures: false,
          },
          behavior: {
            recipe: 'discovery_loop',
            endpoint: '/verses/feed',
            autoFetch: false,
            contentFamily: feedFamily,
            defaultLayoutFamily: feedDefaults.layoutFamily,
            defaultFocusMode: feedDefaults.focusMode,
            sort: feedSort,
            lanes: discoveryLoopLanes.map((lane) => lane.key),
            resourceShelf: true,
            promptLabels: true,
            tagFilters: true,
            featuredPosts: true,
            pinnedPosts: true,
            socialSignals: true,
            socialEngagementChrome: true,
            transparentRanking: true,
            personalization: false,
            adaptiveSignals: false,
            mediaVectorFeatures: false,
          },
        },
      }
    : null;

  // ── Assemble the feed/lounge route by recipe + layout preset ────────────
  const feedRoute = isSoftPresenceRecipe
    ? {
        // Single inhabited room: topbar identity + a lounge body. No feed,
        // no rails, no channel list, no side regions.
        id:      builderConfig.slug,
        layout:  buildStackLayout(styleProfile?.route || {}),
        regions: { topbar: {}, center: {} },
        features: [
          cloneFeature(verseIdentityFeature, { region: 'topbar', order: 0 }),
          hybridClubLoungeFeature,
        ].filter(Boolean),
      }
    : isReaderRecipe
      ? {
          // Reader archive is a single full-bleed recipe surface (Verse.jsx
          // renders `readerArchive` chrome-less via SELF_VERSE_BLEED_BLOCKS).
          // The block owns its own top chrome, masthead, owner setup strip
          // (manifest.recipe.firstRunTasks), and every section — so the route
          // emits ONLY the archive, with no generic navbar / identity hero /
          // standalone owner-setup strip stacked above it. Owner setup data
          // still rides on the manifest for the block to render.
          id:      builderConfig.slug,
          layout:  buildStackLayout(styleProfile?.route || {}),
          regions: { center: {} },
          features: [
            readerArchiveFeature,
          ].filter(Boolean),
        }
    : isShowcaseRecipe
      ? {
          // Showcase Wall is a single full-bleed recipe surface. Phase 2
          // emits the dedicated runtime shell only; the finished wall UI
          // belongs to Phase 3.
          id:      builderConfig.slug,
          layout:  buildStackLayout(styleProfile?.route || {}),
          regions: { center: {} },
          features: [
            showcaseWallFeature,
          ].filter(Boolean),
        }
    : isCollectionAtlasRecipe
      ? {
          // Collection Atlas is surfaced primarily at /board, but the feed
          // route remains a non-generic alias so stale/default navigation never
          // lands on grungeBoard or recent-post rails for this recipe.
          id:      builderConfig.slug,
          layout:  buildStackLayout(styleProfile?.route || {}),
          regions: { center: {} },
          features: [
            collectionAtlasFeature,
          ].filter(Boolean),
        }
    : isDiscoveryLoopRecipe
      ? {
          // Discovery Loop owns the media_social /feed surface. It must never
          // inherit the base generic feed, aesthetic discovery rail, boards, or
          // chat lobby when the recipe is active.
          id:      builderConfig.slug,
          layout:  buildStackLayout(styleProfile?.route || {}),
          regions: { center: {} },
          features: [
            discoveryLoopFeature,
          ].filter(Boolean),
        }
    : assembleFeedRoute({
        routeMode: archetype.feedRouteMode,
        layoutPreset,
        tone,
        styleProfile,
        builderConfig,
        verseIdentityFeature,
        navbarFeature,
        feedFeature,
        drawerFeature,
        aestheticDiscoveryFeature,
        grungeBoardFeature,
        chatLobbyFeature,
        chatroomMembersFeature,
      });

  const profileRoute = buildProfileRoute({
    builderConfig,
    verseTypeNs,
    styleProfile,
    shell,
    layoutPreset,
  });

  const settingsRoute = buildSettingsRoute({
    builderConfig,
    styleProfile,
    shell,
  });

  const messagesRoute = features.chat_room
    ? buildMessagesRoute({
        routeMode: archetype.messagesRouteMode,
        layoutPreset,
        tone,
        styleProfile,
        builderConfig,
        navbarFeature,
        verseIdentityFeature,
        chatLobbyFeature,
        chatroomMembersFeature,
        chatPresence,
        primaryChatRoomName,
        verseTypeNs,
        recipe,
        recipeStarter,
        recipeStarterKey,
        chatRooms,
        // PHASE 11UX Phase 3 — variant supplies an extra suggested cluster
        // that the recipe blends with the starter's own suggestions. The
        // memberRailStyle / channelRowStyle from designTokens are passed
        // so the block can apply the resolved layout without re-resolving.
        variantKey,
        variant,
        mode,
        designTokens,
      })
    : null;

  const boardRoute = isCollectionAtlasRecipe
    ? {
        id:      builderConfig.slug,
        layout:  buildStackLayout(styleProfile?.route || {}),
        regions: { center: {} },
        features: [
          cloneFeature(collectionAtlasFeature, { region: 'center', order: 2 }),
        ].filter(Boolean),
      }
    : features.boards
      ? buildBoardRoute({
        routeMode: archetype.boardRouteMode,
        layoutPreset,
        styleProfile,
        builderConfig,
        verseIdentityFeature,
        navbarFeature,
        grungeBoardFeature,
        feedFeature,
        aestheticDiscoveryFeature,
        chatLobbyFeature,
      })
      : null;

  const routes = {
    feed:     feedRoute,
    profile:  profileRoute,
    settings: settingsRoute,
    ...(messagesRoute ? { messages: messagesRoute } : {}),
    ...(boardRoute ? { board: boardRoute } : {}),
  };

  // PHASE-5: stamp the surfaces inventory after route assembly. The manifest
  // declares the route keys so consumers can read declared truth instead of
  // walking `payload.routes` keys.
  manifest.surfaces = Object.keys(routes);
  manifest.runtime.defaultSurface = routes[defaultSurfaceCandidate]
    ? defaultSurfaceCandidate
    : (routes.feed ? 'feed' : manifest.surfaces[0] || 'feed');

  // ── The Verse's own pictures ────────────────────────────────────────────
  //
  // Hero, background and search cover are owner-set values that live in
  // `builderConfig.showcase`, and until now the compiler dropped them. That was
  // invisible while `verses.builder_config` was also the read model — every
  // reader fell back to it. A canonical Verse froze that column (VL018), so an
  // owner's upload landed in `verse_configs`, the panel reported success, and
  // nothing displayed it anywhere: not the Verse, not the Overview card, not
  // the browse rail.
  //
  // Carrying them here fixes both halves at once. `compiled_payload` is stamped
  // co-transactionally on BOTH lanes, so every reader resolving through
  // `resolveHeroFromParts` sees the current picture; and the media gate
  // (`media_value_references_v1`) scans this same column to decide whether an
  // uploaded object may be delivered at all, so the object stops being orphaned.
  //
  // They ride the first feed feature's `props.ui` because that is where the
  // compiled hero already lives and where every existing reader and projection
  // already looks — see verseArch/shared/verseHeroImage.js.
  stampShowcaseVisuals(routes, builderConfig);

  const payload = {
    // PHASE-10B: `payload.id` is now the numeric `verse_id` whenever
    // the caller knows it (publish / post-insert restamp / verse-update
    // recompile). For preview / pre-publish dry-compiles the slug is
    // emitted instead and `payload.previewMode = true` is stamped so
    // the runtime knows this payload is not yet wired to a verse row.
    // The slug always remains available at `manifest.identity.slug`.
    id:          compileVerseId != null ? compileVerseId : builderConfig.slug,
    previewMode: compilePreviewMode,
    name:        builderConfig.name,
    tone:        builderConfig.tone,
    routes,
    // V2 — declared chat rooms; the frontend can also discover them via GET /verses/:id/rooms
    chatRooms,
    // PHASE-5: canonical declarative truth for this verse. Read by
    // ensureManifest(ctx) on the backend and useVerseManifest() on the
    // frontend. See docs/self-verse-rebuild/phase-5/.
    manifest,
  };

  return { valid: true, payload, warnings };
}

// ──────────────────────────────────────────────────────────────────────────
// PHASE-5: Manifest builder
// ──────────────────────────────────────────────────────────────────────────

function buildManifest({
  templateKey,
  builderConfig,
  feedFamily,
  feedDefaults,
  feedCompositionMode,
  layoutPreset,
  useDrawer,
  features,
  archetype,
  styleProfile,
  defaultSurface,
  navbarPreset,
  feedSort,
  behaviorOverrides,
  recipeKey,
  recipe,
  recipeStarterKey,
  recipeStarter,
  modeKey,
  mode,
  variantKey,
  variant,
  designProfile,
  designTokens,
}) {
  const structuralNavigationSkin =
    (variant && variant.designDefaults && variant.designDefaults.navigationSkin)
      ? String(variant.designDefaults.navigationSkin)
      : ((mode && mode.navigationSkin)
          ? String(mode.navigationSkin)
          : ((designTokens && designTokens.navigationSkin)
              ? String(designTokens.navigationSkin)
              : null));

  return {
    manifestVersion: '1',
    kind:            'self-verse',
    family:          templateKey,
    verseType:       SELF_VERSE_NAMESPACE,
    // The owner surface this payload was compiled FROM.
    //
    // A canonical Verse keeps its authoritative surface in `verse_configs` and
    // its `verses.builder_config` frozen at cutover (VL018), so a reader
    // holding a `verses` row has no way to see what the owner actually set —
    // it reads the pre-cutover snapshot and shows stale values. Carrying the
    // surface here gives every reader the current one WITHOUT a second query,
    // which matters because the readers that need it most are list projections
    // over dozens of Verses at once.
    //
    // Which copy wins is not guessed from the values: `manifest.configAuthority`
    // says whether this payload's surface or the row's column is authoritative.
    // See verseArch/shared/verseOwnerSurface.js.
    builderSurface: JSON.parse(JSON.stringify(builderConfig || {})),
    identity: {
      slug: builderConfig.slug,
      name: builderConfig.name,
      tone: builderConfig.tone,
    },
    privacy: builderConfig.privacy,
    // PHASE 11UX — Recipe identity. Self-verse-only field; predefined
    // manifests omit it. Frontend reads `manifest.recipe.key` to gate
    // recipe-scoped CSS and block selection. The starterStructure is the
    // immutable description of the chatrooms/channels the owner accepted
    // at create time. Owner-mutable fields (rename, add/remove channels)
    // live on the live data tables (verse_chat_rooms, +composite channelKey),
    // not on the manifest, so the manifest stays declarative.
    recipe: recipe ? {
      key:             recipeKey,
      label:           recipe.label || recipeKey,
      displayName:     recipe.displayName || recipe.userFacingName || recipe.label || recipeKey,
      userFacingName:  recipe.userFacingName || recipe.label || recipeKey,
      starter:         recipeStarterKey,
      // PHASE 11UX Phase 3 — Mode/Variant declarative carry. Each entry
      // exposes the resolved key + the relevant defaults so block code
      // and the recipe-state hydrate can read them without re-resolving.
      mode: modeKey ? {
        key:           modeKey,
        label:         (mode && mode.label) || modeKey,
        densityDefault: (mode && mode.densityDefault) || null,
        navigationSkin: (mode && mode.navigationSkin) || null,
        maxStarterChannels: (mode && Number.isFinite(Number(mode.maxStarterChannels)))
          ? Number(mode.maxStarterChannels)
          : null,
      } : null,
      variant: variantKey ? {
        key:               variantKey,
        label:             (variant && variant.label) || variantKey,
        visibilityPosture: (variant && variant.visibilityPosture) || null,
        modes:             Array.isArray(variant && variant.modes) ? variant.modes.slice() : [],
        defaultMode:       (variant && variant.defaultMode) || null,
        suggestedCluster:  Array.isArray(variant && variant.suggestedCluster)
          ? variant.suggestedCluster.map((s) => ({
              slug:   String(s.slug || ''),
              kind:   String(s.kind || 'text'),
              reason: String(s.reason || ''),
            }))
          : [],
        readerTopics: Array.isArray(variant && variant.readerTopics)
          ? variant.readerTopics.map((t) => String(t || '')).filter(Boolean)
          : [],
        showcaseTopics: Array.isArray(variant && variant.showcaseTopics)
          ? variant.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
          : [],
        sectionPresets: Array.isArray(variant && variant.sectionPresets)
          ? variant.sectionPresets.map((t) => String(t || '')).filter(Boolean)
          : [],
        materialsLabel: variant && variant.materialsLabel ? String(variant.materialsLabel) : null,
        libraryLabel: variant && variant.libraryLabel ? String(variant.libraryLabel) : null,
      } : null,
      // PHASE 11UX Phase 3 — Cleaned designProfile (the inputs the
      // builder accepted) and the resolved designTokens (the CSS vars
      // the runtime will stamp). Two Verses minted from the same recipe
      // can carry different design tokens and render visibly distinct
      // without any block code changes.
      designProfile: designProfile && Object.keys(designProfile).length ? designProfile : null,
      designTokens:  designTokens || null,
      allowedDesignControls: recipe.allowedDesignControls
        ? JSON.parse(JSON.stringify(recipe.allowedDesignControls))
        : null,
      // PHASE 11UX v2 — First-run owner checklist. Read by OwnerSetupBlock.
      // The recipe is a CORE not a fixed flow; tasks are starter-overridable
      // per gap report §8.1 + core spec §3.6.
      firstRunTasks: buildFirstRunTasks(recipe, recipeStarter),
      // Channel Hub v2 variant pass — canonical resolved suggested-channel
      // list. The route assembly threads this exact array into whatever
      // navigation renderer the variant emits (channelList / channelTopTabs
      // / channelPills / bottomTabs). Variants that emit no channel-nav
      // renderer at all still surface their suggestions through this field
      // (and through `runtime.recipeStateSeed.suggestedChannels` below) so
      // a recipe-state subscriber, owner setup block, or drawer can offer
      // accept-to-create without re-resolving the variant cluster.
      suggestedChannelsResolved: buildResolvedSuggestedChannels(recipeStarter, variant),
      // PHASE 8A (Hybrid Club) — soft-presence scaffolding fields. Emitted
      // only for shellKind==='single-room' recipes; channel_hub leaves these
      // null/absent so its contract is unchanged.
      shellKind: recipe.shellKind || null,
      defaultSurfaceLabel: recipe.defaultSurfaceLabel || null,
      navigationModel: recipe.shellKind === 'single-room'
        ? ((designTokens && designTokens.navigationSkin) || recipe.defaultNavigationModel || 'single-room')
        : null,
      // primitiveBindings — CONFIG + SEED placeholders ONLY. `seed` describes
      // rows the instance-creation service writes LIVE in later phases
      // (Prompt/Ambient/Trace/Cadence). The compiler never bakes a renderable
      // prompt/mood/cadence row, and the frontend never renders from here.
      primitiveBindings: recipe.primitiveBindings
        ? JSON.parse(JSON.stringify(recipe.primitiveBindings))
        : null,
      // Setup checklist + suggested objects scaffold (§4.10 / §4.11) — config
      // entries only; uncompletable placeholders until the mechanics ship.
      setupChecklist: Array.isArray(recipe.setupChecklist)
        ? recipe.setupChecklist.map((t) => ({
            key:    String(t.key || ''),
            label:  String(t.label || ''),
            hint:   String(t.hint || ''),
            intent: String(t.intent || ''),
            done:   t.done === true,
            phase:  t.phase ? String(t.phase) : null,
          }))
        : null,
      suggestedObjects: recipe.suggestedObjects
        ? JSON.parse(JSON.stringify(recipe.suggestedObjects))
        : null,
      starterStructure: recipeStarter ? {
        chatrooms: (recipeStarter.chatrooms || []).map((r) => ({
          slug:       String(r.slug || ''),
          name:       String(r.name || r.slug || ''),
          glyph:      String(r.glyph || (r.name || r.slug || 'R').slice(0, 1).toUpperCase()),
          accent:     String(r.accent || '#7c5cff'),
          topic:      String(r.topic || ''),
          isPrivate:  r.isPrivate === true,
          rolePolicy: r.rolePolicy ? String(r.rolePolicy) : 'public',
          channels:   (r.channels || []).map((c) => ({
            slug:        String(c.slug || ''),
            name:        String(c.name || c.slug || ''),
            kind:        String(c.kind || 'text'),
            topic:       String(c.topic || ''),
            writePolicy: String(c.writePolicy || 'members'),
            readPolicy:  String(c.readPolicy || 'members'),
            postingMode: String(c.postingMode || 'free'),
          })),
        })),
        suggestedChannels: (recipeStarter.suggestedChannels || []).map((s) => ({
          slug:   String(s.slug || ''),
          kind:   String(s.kind || 'text'),
          reason: String(s.reason || ''),
        })),
        readerTopics: Array.isArray(recipeStarter.readerTopics)
          ? recipeStarter.readerTopics.map((t) => String(t || '')).filter(Boolean)
          : [],
        showcaseTopics: Array.isArray(recipeStarter.showcaseTopics)
          ? recipeStarter.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
          : [],
        sectionPresets: Array.isArray(recipeStarter.sectionPresets)
          ? recipeStarter.sectionPresets.map((t) => String(t || '')).filter(Boolean)
          : [],
        materialsLabel: recipeStarter.materialsLabel ? String(recipeStarter.materialsLabel) : null,
        libraryLabel: recipeStarter.libraryLabel ? String(recipeStarter.libraryLabel) : null,
      } : null,
    } : null,
    runtime: {
      // PHASE 10B-A3 Task 2 — explicit block-mode declaration. Frontend
      // `useVerseBlockMode()` reads this; predefined manifests omit the
      // field, falling through to 'predefined'.
      blockMode: 'self_verse',
      archetype: archetype.label ? builderConfig.archetype || 'hybrid_club' : 'hybrid_club',
      styleProfile: builderConfig.styleProfile || styleProfile.label.toLowerCase().replace(/\s+/g, '_'),
      defaultSurface,
      feedFamily,
      feedLayoutFamily:   feedDefaults.layoutFamily,
      feedFocusMode:      feedDefaults.focusMode,
      feedCompositionMode,
      layoutPreset,
      useDrawer:          useDrawer === true,
      navbarPreset:       navbarPreset || null,
      // PHASE-10B-A2 Task 2: per-archetype region orchestration policy
      // sourced from `diversityCatalog.cjs`. Each region carries its
      // role, priority, density, and the block roles it accepts. The
      // shared data hints describe what sibling regions can rely on
      // being already loaded. Verse.jsx stamps a slug of `shape`
      // onto `verse-surface` as `data-region-policy` for selectors.
      // PHASE 11UX — When a recipe overlay declares its own regionPolicy,
      // it replaces the archetype base. The overlay shape (e.g.
      // 'four_region_chat') flows through to the data attribute and gates
      // the recipe-specific CSS scope.
      regionPolicy: buildRegionPolicy(archetype, recipe),
      // PHASE 11UX v2 — Theme tokens (default skin). Surface concern per
      // core spec §3.3; emitted as defaults so the recipe ships a coherent
      // look while remaining open to per-Verse override.
      // PHASE 11UX Phase 3 — When Design Primitive v1 emits resolved
      // tokens (channel_hub today), they replace the default skin so the
      // verse renders the owner's chosen design. The default skin is the
      // fallback when no designTokens are emitted (legacy/predefined).
      themeTokens: designTokens || buildThemeTokens(recipe, styleProfile, archetype),
      designTokens: designTokens || null,
      // PHASE 11UX v2 — Navigation model slot (core contract P0a-11). Only
      // 'rails' ships in this pass; the field exists so alternate renderers
      // ('tabs' / 'constellation' / 'bottom-tabs') are pluggable without
      // recipe changes. Default to 'rails' for channel_hub.
      // PHASE 11UX Phase 3 — designTokens.navigationSkin wins when set so
      // the variant/mode skin reaches the renderer without a second pick.
      navigationModel: structuralNavigationSkin
        ? structuralNavigationSkin
        : (recipe && recipe.defaultNavigationModel
            ? String(recipe.defaultNavigationModel)
            : (recipeKey === 'channel_hub' ? 'rails' : null)),
      // PHASE 11UX v2 — Setup completion + support state placeholders.
      // setupComplete is recomputed server-side from verse_setup_tasks and
      // patched onto the runtime payload at hydrate. supportState is a
      // visibility hook per core contract #11; real plumbing tracked in
      // P1.1 (documented blocker in completion plan §13).
      setupComplete: false,
      supportState:  { chat: 'ok', presence: 'ok' },
      // PHASE 11UX Phase 4 — Adaptive Verse Command Panel slot. The
      // runtime panel is global today (commandRegistry.js derives
      // commands from manifest + recipeState), but the slot exists so
      // future recipes can declare custom command groups without
      // shipping new frontend code.
      //
      // ─── PHASE 7.2 §5.4 — `enabled` NOW HAS A WRITER ──────────────
      //
      // 7.1 §F4 L4: this emitted a hardcoded `true`, both readers
      // honoured it correctly, and nothing could ever set it false — so
      // the panel's disabled branch was unreachable. A contract field
      // nothing can set is the shape of slow mode, which is the defect
      // this program named its spine after.
      //
      // The brief offered two closures — give it a writer, or delete the
      // readers — and said to take the cheaper one. MEASURED, DELETION
      // IS NOT THE CHEAPER ONE, and the brief's "both readers" is an
      // undercount:
      //
      //   * EIGHT read sites across six frontend files, not two;
      //   * `COMMAND_REASON.PANEL_DISABLED`, which would be orphaned;
      //   * and the certification matrix's `panelEnabled` axis, which
      //     is 1,512 of its 3,024 declared cases. Those are not dead
      //     code — they are FROZEN EVIDENCE that the disabled branch
      //     behaves correctly, and deleting the readers would delete
      //     half the matrix and force a regeneration of the one
      //     baseline the freeze exists to protect.
      //
      // So: a writer. It is a RECIPE-LEVEL DECLARATION and deliberately
      // not an owner control, because an owner control here would ship a
      // trap. See `resolveCommandPanelEnabled` for the invariant that
      // makes that structural rather than advisory.
      //
      // PHASE 11UX command-panel-upgrade — parking2 §3.3 turned the slot
      // into a real contract: groups[] declare ordering, capabilities{}
      // declare which families the recipe wants exposed, and `style`
      // names the visual treatment so non-channel-hub recipes can opt
      // into a different shell (e.g. 'rora_admin'). Recipes still ship
      // no live command payloads here — runtime providers build them
      // from manifest + recipeState + role at render time.
      commandPanel: {
        contractVersion: COMMAND_PANEL_CONTRACT_VERSION,
        enabled:    resolveCommandPanelEnabled({ recipe, blockMode: 'self_verse' }),
        hotkey:     'mod+k',
        style:      'rora_admin',
        recipeKey,
        archetype:  builderConfig.archetype || (archetype && archetype.label ? archetype.label : null),
        groups: [
          { key: 'navigation',    label: 'Navigation',    priority: 10 },
          { key: 'communication', label: 'Communication', priority: 20 },
          { key: 'resources',     label: 'Resources',     priority: 23 },
          { key: 'recipe',        label: 'Recipe controls',priority: 25 },
          { key: 'owner',         label: 'Owner controls',priority: 30 },
          { key: 'moderation',    label: 'Moderation',    priority: 40 },
          { key: 'support',       label: 'Support',       priority: 50 },
          { key: 'stats',         label: 'Stats',         priority: 60 },
          { key: 'design',        label: 'Design',        priority: 70 },
          { key: 'setup',         label: 'Setup',         priority: 80 },
          { key: 'verse',         label: 'Verse',         priority: 90 },
          { key: 'diagnostics',   label: 'Diagnostics',   priority: 95 },
        ],
        capabilities: buildCommandPanelCapabilities(recipeKey, recipe),
      },
      // PHASE 11UX Phase 4 — Design Primitive preset list. The design
      // sheet uses this to render an "Apply preset" dropdown; each
      // preset compiles into a recipe-safe designProfile fragment.
      designPresets: listDesignPresets(),
      // Channel Hub subaccount policy. Resolved per variant; the owner
      // may override `style` within `allowedAccountStyles` via the Design
      // sheet (compiler drops the override if it isn't permitted). The
      // overlay reads `runtime.channelHubAccount` to drive required/optional
      // fields, caps, identifier mode, and which card style to render.
      // Omitted for non-channel_hub recipes so the FE falls back to a
      // compact minimum.
      channelHubAccount: buildChannelHubAccountPolicy({
        recipeKey,
        variant,
        designProfile,
      }),
      // Channel Hub v2 variant pass — recipe-state hydration seed. The
      // frontend recipe-state slice reads this on first paint so members
      // see the variant's suggested-channel cluster even before the live
      // recipeState fetch resolves. Renderer-agnostic by design: this is
      // the same array the channelList / channelTopTabs / channelPills /
      // bottomTabs blocks consume via `props.data.suggestedChannels`.
      recipeStateSeed: recipeKey ? {
        suggestedChannels: buildResolvedSuggestedChannels(recipeStarter, variant),
      } : null,
    },
    capabilities: {
      boards:        features.boards === true,
      chatRoom:      features.chat_room === true,
      discoveryRail: features.discovery_rail === true,
      gathering:     features.gathering === true,
    },
    // surfaces is stamped after route assembly in compileVersePayload
    surfaces:  [],
    // PHASE-6: declared behavior policies. Each entry is registered in
    // behaviorContract.cjs and validated by the manifest validator.
    behaviors: buildBehaviors({ features, archetype, feedSort, behaviorOverrides, recipe }),
  };
}

// PHASE-6: build the manifest's behaviors from the registry. Defaults
// flow from `behaviorContract.cjs::getBehaviorPolicyDefaults`. Behaviors
// gated by capability (e.g. chat.presence) are only declared when the
// capability is enabled, keeping the manifest tight.
function buildBehaviors({ features, archetype, feedSort, behaviorOverrides, recipe }) {
  const ovr = behaviorOverrides || {};
  // PHASE 10B-A2 Task 4 — folder for the per-id override policy. Owners
  // submit `{ behaviors: { 'feed.sort': { defaultSort: 'latest', allowedSorts: ['latest'] } } }`
  // and the compiler folds it on top of the archetype-derived defaults.
  // Validator rejects unknown ids and bad policies.
  const apply = (id, basePolicy) => {
    const o = ovr[id];
    if (!o || typeof o !== 'object') return basePolicy;
    return { ...basePolicy, ...o };
  };

  const out = [
    {
      id:     'feed.sort',
      kind:   'policy',
      policy: apply('feed.sort', {
        ...getBehaviorPolicyDefaults('feed.sort'),
        defaultSort: feedSort,
        allowedSorts: Array.isArray(archetype.allowedSorts) && archetype.allowedSorts.length
          ? archetype.allowedSorts.slice()
          : getBehaviorPolicyDefaults('feed.sort').allowedSorts,
      }),
    },
    {
      id:     'navigation.drawer',
      kind:   'policy',
      policy: apply('navigation.drawer', {
        ...getBehaviorPolicyDefaults('navigation.drawer'),
        promoteTypes: Array.isArray(archetype.drawerPromoteTypes) && archetype.drawerPromoteTypes.length
          ? archetype.drawerPromoteTypes.slice()
          : getBehaviorPolicyDefaults('navigation.drawer').promoteTypes,
      }),
    },
    {
      id:     'feed.contentEmphasis',
      kind:   'policy',
      policy: apply('feed.contentEmphasis', {
        ...getBehaviorPolicyDefaults('feed.contentEmphasis'),
        ...(archetype.feedEmphasis || {}),
      }),
    },
    {
      id:     'feed.discoveryPosture',
      kind:   'policy',
      policy: apply('feed.discoveryPosture', {
        ...getBehaviorPolicyDefaults('feed.discoveryPosture'),
        ...(archetype.discoveryPosture || {}),
        ...(features.discovery_rail ? {} : { rail: 'off', maxItems: 0 }),
      }),
    },
    {
      id:     'member.onboardingPosture',
      kind:   'policy',
      policy: apply('member.onboardingPosture', {
        ...getBehaviorPolicyDefaults('member.onboardingPosture'),
        ...(archetype.onboardingPosture || {}),
      }),
    },
    // PHASE 10B-A3 Task 3 — verse-wide policy emissions. Each one is
    // emitted unconditionally on every self-verse manifest so the
    // owner control room, member-facing surfaces, and the moderation
    // hooks have a deterministic policy to read. Archetype catalog
    // entries may provide overrides under matching keys; owners can
    // override per-id via behaviorOverrides (validator-gated).
    {
      id:     'verse.healthPosture',
      kind:   'policy',
      policy: apply('verse.healthPosture', {
        ...getBehaviorPolicyDefaults('verse.healthPosture'),
        ...(archetype.healthPosture || {}),
      }),
    },
    {
      id:     'verse.maintenancePosture',
      kind:   'policy',
      policy: apply('verse.maintenancePosture', {
        ...getBehaviorPolicyDefaults('verse.maintenancePosture'),
        ...(archetype.maintenancePosture || {}),
      }),
    },
    {
      id:     'verse.errorRecovery',
      kind:   'policy',
      policy: apply('verse.errorRecovery', {
        ...getBehaviorPolicyDefaults('verse.errorRecovery'),
        ...(archetype.errorRecovery || {}),
      }),
    },
    {
      id:     'verse.ownerGuidance',
      kind:   'policy',
      policy: apply('verse.ownerGuidance', {
        ...getBehaviorPolicyDefaults('verse.ownerGuidance'),
        ...(archetype.ownerGuidance || {}),
      }),
    },
    {
      id:     'verse.growthPosture',
      kind:   'policy',
      policy: apply('verse.growthPosture', {
        ...getBehaviorPolicyDefaults('verse.growthPosture'),
        ...(archetype.growthPosture || {}),
      }),
    },
    {
      id:     'verse.integrityPosture',
      kind:   'policy',
      policy: apply('verse.integrityPosture', {
        ...getBehaviorPolicyDefaults('verse.integrityPosture'),
        ...(archetype.integrityPosture || {}),
      }),
    },
  ];
  if (features.boards) {
    out.push({
      id:     'board.ordering',
      kind:   'policy',
      policy: apply('board.ordering', {
        ...getBehaviorPolicyDefaults('board.ordering'),
        ...(archetype.boardOrdering || {}),
      }),
    });
  }
  if (features.chat_room) {
    out.push({
      id:     'community.conversationPosture',
      kind:   'policy',
      policy: apply('community.conversationPosture', {
        ...getBehaviorPolicyDefaults('community.conversationPosture'),
        ...(archetype.conversationPosture || {}),
      }),
    });
    out.push({
      id:     'chat.presence',
      kind:   'policy',
      policy: apply('chat.presence', {
        ...getBehaviorPolicyDefaults('chat.presence'),
        ...(recipe && recipe.chatPresence ? recipe.chatPresence : {}),
      }),
    });
    // PHASE 11UX — Recipe-bound chat behaviors. Only emitted when a
    // recipe overlay supplies hints (channel_hub today). Owner-mutable
    // through validator-gated behaviorOverrides like every other policy.
    if (recipe) {
      out.push({
        id:     'chat.unread',
        kind:   'policy',
        policy: apply('chat.unread', {
          ...getBehaviorPolicyDefaults('chat.unread'),
          ...(recipe.chatUnread || {}),
        }),
      });
      out.push({
        id:     'chat.invite',
        kind:   'policy',
        policy: apply('chat.invite', {
          ...getBehaviorPolicyDefaults('chat.invite'),
          ...(recipe.chatInvite || {}),
        }),
      });
    }
  }
  return out;
}

// PHASE 10B-A2 Task 4 — normalize whatever shape the persisted
// `builder_config.behaviorOverrides` carries into a flat
// `{ [behaviorId]: {...policyFields} }` map. Accepts both the
// canonical shape and a `{ policy: {...} }` wrapper.
function normalizeBehaviorOverrides(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [id, val] of Object.entries(raw)) {
    if (!val || typeof val !== 'object') continue;
    if (val.policy && typeof val.policy === 'object') {
      out[id] = { ...val.policy };
    } else {
      out[id] = { ...val };
    }
  }
  return out;
}

// PHASE 10B-A2 Task 2 — assemble the manifest's regionPolicy from the
// archetype catalog. Returns a frozen-shape object the validator can
// reason about (shape + regions + accepted block roles + shared data
// hints). Falls back to a one-region "primary-content" stub when the
// archetype catalog has no policy declared, so the manifest is never
// null. Verse.jsx and any block consumer should read this through
// `manifest.runtime.regionPolicy` rather than redirecting through the
// archetype id.
function buildRegionPolicy(archetype, recipe) {
  // PHASE 11UX — Recipe overlay wins over archetype base when present.
  // Each region still carries id/role/priority/density so blocks and the
  // frontend layout dispatcher can reason about the policy uniformly.
  const declared = (recipe && recipe.regionPolicy && typeof recipe.regionPolicy === 'object')
    ? recipe.regionPolicy
    : (archetype && archetype.regionPolicy);
  if (declared && typeof declared === 'object') {
    return {
      shape:              String(declared.shape || 'one_region'),
      regions:            Array.isArray(declared.regions) ? declared.regions.map((r) => ({
        id:       String(r.id || ''),
        role:     String(r.role || 'primary-content'),
        priority: String(r.priority || 'sub'),
        density:  String(r.density || 'normal'),
      })) : [],
      acceptedBlockRoles: Array.isArray(declared.acceptedBlockRoles)
        ? declared.acceptedBlockRoles.slice()
        : [],
      sharedDataHints:    Array.isArray(declared.sharedDataHints)
        ? declared.sharedDataHints.slice()
        : [],
    };
  }
  return {
    shape:              'one_region',
    regions:            [{ id: 'center', role: 'primary-content', priority: 'primary', density: 'normal' }],
    acceptedBlockRoles: ['feed', 'identity'],
    sharedDataHints:    [],
  };
}

// PHASE 11UX v2 — Channel Hub drawer items. Compiler emits the mobile
// drawer's content directly from the recipe's starter so the drawer is
// never "configured to nothing". Core spec contract #8: mobile drawer
// wired or absent — never empty.
//
// Each item carries enough data for the drawer block to render a
// chatroom switcher (top), a channel list for the active room (middle),
// and a fallback owner action (foot). The runtime drawer state is then
// driven by `routeState.activeRoomId` / `activeChannelId` exactly as the
// desktop rails are.
function buildChannelHubDrawerItems(recipeStarter, recipe) {
  const rooms = (recipeStarter && Array.isArray(recipeStarter.chatrooms))
    ? recipeStarter.chatrooms
    : [];
  if (!rooms.length) {
    return [
      { type: 'channelHubEmpty', label: 'No rooms yet', payload: { recipe: recipe ? recipe.key : null } },
    ];
  }
  const items = [];
  items.push({ type: 'channelHubHeader', label: 'Rooms', payload: { kind: 'header' } });
  rooms.forEach((room, roomIndex) => {
    items.push({
      type: 'channelHubRoom',
      label: room.name || room.slug || `Room ${roomIndex + 1}`,
      payload: {
        roomSlug: String(room.slug || ''),
        roomName: String(room.name || room.slug || ''),
        glyph: String(room.glyph || (room.name || room.slug || 'R').slice(0, 1).toUpperCase()),
        accent: String(room.accent || ''),
        topic: String(room.topic || ''),
        isPrivate: room.isPrivate === true,
        isFirstRoom: roomIndex === 0,
      },
    });
    (room.channels || []).forEach((ch) => {
      items.push({
        type: 'channelHubChannel',
        label: `#${ch.name || ch.slug}`,
        payload: {
          roomSlug: String(room.slug || ''),
          channelSlug: String(ch.slug || ''),
          channelName: String(ch.name || ch.slug || ''),
          kind: String(ch.kind || 'text'),
          writePolicy: String(ch.writePolicy || 'members'),
          readPolicy:  String(ch.readPolicy  || 'members'),
          postingMode: String(ch.postingMode || 'free'),
        },
      });
    });
  });
  items.push({
    type: 'channelHubOwnerAction',
    label: '+ new channel',
    payload: { intent: 'OPEN_CHANNEL_CREATE_SHEET' },
  });
  // PHASE 11UX Phase 3 — Invite + settings stay reachable on mobile.
  // verseDrawerBlock filters owner-only actions but always renders the
  // invite + settings shortcuts to any member of the verse.
  items.push({
    type: 'channelHubOwnerAction',
    label: '+ Invite',
    payload: { intent: 'OPEN_INVITE_SHEET' },
  });
  items.push({
    type: 'channelHubOwnerAction',
    label: 'Settings',
    payload: { intent: 'OPEN_VERSE_SETTINGS' },
  });
  return items;
}

// PHASE 11UX Phase 3 — Design Primitive v1 resolution.
// Reads the owner's `builderProfile`, validates each control against
// `recipe.allowedDesignControls`, layers it over the variant's
// `designDefaults`, and emits both the cleaned profile (for round-trip
// to the builder UI) and the resolved CSS variable map the runtime
// stamps onto the verse surface. Unknown controls are dropped with a
// warning; the resolved set is always safe to render.
//
// Palette / surface / typography / density / rail / channelRow /
// memberRail / navigationSkin presets all map to concrete tokens here
// so the runtime can pin-point CSS variables without re-parsing the
// profile per render. Mode supplies row density when nothing else is set.
const DESIGN_PALETTE_TOKENS = Object.freeze({
  rora_teal: { accent: '#3DD1B3', accentSoft: 'rgba(61,209,179,0.18)', accentStrong: '#29b598' },
  sunset:    { accent: '#FF7A59', accentSoft: 'rgba(255,122,89,0.20)', accentStrong: '#E15C3C' },
  violet:    { accent: '#A678FF', accentSoft: 'rgba(166,120,255,0.22)', accentStrong: '#8957E0' },
  mono:      { accent: '#E8EAF0', accentSoft: 'rgba(232,234,240,0.16)', accentStrong: '#C7CCDA' },
  ocean:     { accent: '#4FB3FF', accentSoft: 'rgba(79,179,255,0.18)', accentStrong: '#2F92E0' },
  ember:     { accent: '#FF5E7E', accentSoft: 'rgba(255,94,126,0.20)', accentStrong: '#D9385F' },
  // none_black: explicit "no accent" palette. Accent equals the void
  // background so it disappears into the surface; soft/strong are tuned to
  // white-on-black so hover/pressed states stay legible without coloring
  // the recipe. Default for chat_community / channel_hub.
  none_black: { accent: '#000000', accentSoft: 'rgba(255,255,255,0.06)', accentStrong: '#ffffff' },
});
const DESIGN_SURFACE_TOKENS = Object.freeze({
  dark:     { bgBase: '#0c0d11', bgRail: '#13141a', bgStage: '#191b22', bgElevated: '#22242d', textBase: '#e8eaf0' },
  midnight: { bgBase: '#080911', bgRail: '#0e1019', bgStage: '#13151f', bgElevated: '#1c1f2c', textBase: '#ecedf3' },
  slate:    { bgBase: '#11141b', bgRail: '#181c25', bgStage: '#1f242f', bgElevated: '#272d3a', textBase: '#e8eaf0' },
  dim:      { bgBase: '#1a1b22', bgRail: '#23252e', bgStage: '#2a2d37', bgElevated: '#343845', textBase: '#eef0f6' },
  dawn:     { bgBase: '#1c1822', bgRail: '#241f2c', bgStage: '#2b2535', bgElevated: '#352e42', textBase: '#f1e9f3' },
  // void: pure-black surface. All bg layers collapse to #000000 so the only
  // visual structure is the hairline border (rendered white via the
  // channel-hub recipe CSS). Default for chat_community / channel_hub.
  void:     { bgBase: '#000000', bgRail: '#000000', bgStage: '#000000', bgElevated: '#000000', textBase: '#ffffff' },
});
const DESIGN_TYPOGRAPHY_TOKENS = Object.freeze({
  system:       { fontDisplay: 'system-ui, -apple-system, "Segoe UI", sans-serif', fontBody: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  inter:        { fontDisplay: '"Inter", system-ui, -apple-system, sans-serif',    fontBody: '"Inter", system-ui, -apple-system, sans-serif' },
  serif:        { fontDisplay: '"Source Serif Pro", Georgia, serif',                fontBody: '"Source Serif Pro", Georgia, serif' },
  mono_display: { fontDisplay: '"JetBrains Mono", "SF Mono", ui-monospace, monospace', fontBody: '"Inter", system-ui, -apple-system, sans-serif' },
});
const DESIGN_DENSITY_TOKENS = Object.freeze({
  compact:      { densityRow: '28px', densityRowTouch: '40px' },
  comfortable:  { densityRow: '34px', densityRowTouch: '46px' },
  spacious:     { densityRow: '40px', densityRowTouch: '52px' },
  // PHASE 8A (Hybrid Club) — `cozy` is the soft-presence default: roomy,
  // unhurried vertical rhythm for a single inhabited room. Sits between
  // comfortable and spacious so a Hearth lounge breathes.
  cozy:         { densityRow: '38px', densityRowTouch: '50px' },
});
const DESIGN_RAIL_TOKENS = Object.freeze({
  flat:      { railBorder: '0',                              railShadow: 'none' },
  hairline:  { railBorder: '1px solid var(--rora-hairline)', railShadow: 'none' },
  elevated:  { railBorder: '1px solid var(--rora-hairline)', railShadow: '4px 0 16px rgba(0,0,0,0.3)' },
});
const DESIGN_CHANNEL_ROW_TOKENS = Object.freeze({
  rounded: { channelRowRadius: '8px',  channelRowPad: '6px 10px' },
  minimal: { channelRowRadius: '0',    channelRowPad: '4px 8px' },
  tag:     { channelRowRadius: '999px', channelRowPad: '4px 10px' },
});
const DESIGN_MEMBER_RAIL_TOKENS = Object.freeze({
  list:     { memberRailLayout: 'list',     memberRowGap: '6px' },
  grid:     { memberRailLayout: 'grid',     memberRowGap: '8px' },
  initials: { memberRailLayout: 'initials', memberRowGap: '6px' },
});
// PHASE 11UX Phase 4 — `tabs` was previously accepted as a navigation
// skin but there is no real tabs renderer; allowing it meant the
// compiler claimed a control was honored while CSS silently fell back
// to rails. Until a real top/bottom-tabs renderer ships, the validator
// rejects `tabs` and the compiler falls back to `rails` (with a warning
// emitted in resolveDesignProfile so dev sees the deferral).
// PHASE 8A (Hybrid Club) — `single-room` and `lobby` are the ONLY navigation
// skins a soft-presence (hybrid_club) recipe may use. Registering them here is
// required so resolveDesignProfile does not clamp a hybrid_club skin back to
// `rails` (which would be a silent Channel-Hub drift). The anti-drift guard in
// compileVersePayload additionally rejects any channel-rail skin for a
// shellKind==='single-room' recipe.
const DESIGN_NAV_SKINS = Object.freeze(['rails', 'rails-dense', 'top-tabs', 'channel-pills', 'bottom-tabs', 'single-room', 'lobby']);
// The channel-rail skin family a hybrid_club soft-presence recipe must never
// emit (anti-Channel-Hub-drift allowlist complement).
const CHANNEL_RAIL_NAV_SKINS = Object.freeze(['rails', 'rails-dense', 'top-tabs', 'channel-pills', 'bottom-tabs', 'channel-tabs', 'channel-list-first', 'unread-count-sidebar']);
const HYBRID_CLUB_NAV_SKINS = Object.freeze(['single-room', 'lobby']);
const DESIGN_NAV_SKINS_DEFERRED = Object.freeze([]);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const URL_RE = /^(https?:)\/\/[^\s]+$/i;

function _validateDesignControl(controlKey, value, allowSpec, warnings) {
  if (Array.isArray(allowSpec)) {
    if (!allowSpec.includes(value)) {
      warnings.push(`designProfile.${controlKey}='${value}' not in allowed values; dropping`);
      return null;
    }
    return value;
  }
  if (allowSpec && typeof allowSpec === 'object') {
    if (allowSpec.type === 'hex') {
      if (typeof value !== 'string' || !HEX_COLOR_RE.test(value)) {
        warnings.push(`designProfile.${controlKey}='${value}' is not a #RRGGBB hex; dropping`);
        return null;
      }
      return value;
    }
    if (allowSpec.type === 'url') {
      if (typeof value !== 'string' || !URL_RE.test(value)) {
        warnings.push(`designProfile.${controlKey}='${value}' is not an http(s) URL; dropping`);
        return null;
      }
      return value.slice(0, 2000);
    }
  }
  warnings.push(`designProfile.${controlKey} has no validator; dropping`);
  return null;
}

// PHASE 11UX Phase 4 — Recipe-safe design presets.
// Each preset is a designProfile fragment that owners can apply in one
// click. They are intentionally narrow (palette/surface/density/rails/
// rows/members) so they cannot smuggle in mode or layout changes; the
// compiler still validates the resulting fragment against the recipe's
// allowedDesignControls, so an out-of-scope preset key is dropped just
// like any other invalid control.
const DESIGN_PRESETS = Object.freeze({
  rora_default:      { palette: 'rora_teal', surface: 'midnight', density: 'compact',     typography: 'inter', railStyle: 'hairline', channelRowStyle: 'rounded', memberRailStyle: 'list',     navigationSkin: 'rails' },
  midnight_lounge:   { palette: 'violet',    surface: 'midnight', density: 'compact',     typography: 'inter', railStyle: 'hairline', channelRowStyle: 'rounded', memberRailStyle: 'list',     navigationSkin: 'rails' },
  neon_terminal:     { palette: 'ocean',     surface: 'midnight', density: 'compact',     typography: 'mono_display', railStyle: 'hairline', channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'rails-dense' },
  soft_private_club: { palette: 'sunset',    surface: 'dawn',     density: 'comfortable', typography: 'serif', railStyle: 'elevated', channelRowStyle: 'rounded', memberRailStyle: 'list',     navigationSkin: 'rails' },
  creator_stage:     { palette: 'ember',     surface: 'midnight', density: 'compact',     typography: 'inter', railStyle: 'elevated', channelRowStyle: 'tag',     memberRailStyle: 'grid',     navigationSkin: 'rails' },
  study_focus:       { palette: 'mono',      surface: 'slate',    density: 'spacious',    typography: 'serif', railStyle: 'flat',     channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'rails' },
  cozy_friend_group: { palette: 'sunset',    surface: 'dim',      density: 'comfortable', typography: 'inter', railStyle: 'flat',     channelRowStyle: 'rounded', memberRailStyle: 'list',     navigationSkin: 'rails' },
  minimal_mono:      { palette: 'mono',      surface: 'midnight', density: 'compact',     typography: 'mono_display', railStyle: 'hairline', channelRowStyle: 'minimal', memberRailStyle: 'list', navigationSkin: 'rails' },
});

function listDesignPresets() {
  return Object.keys(DESIGN_PRESETS);
}

function resolveDesignProfile({ builderProfile, recipe, variant, mode }) {
  const warnings = [];
  const allowSpec = (recipe && recipe.allowedDesignControls && typeof recipe.allowedDesignControls === 'object')
    ? recipe.allowedDesignControls
    : null;

  // Variant defaults provide the baseline. Owner profile layers on top.
  const variantDefaults = (variant && variant.designDefaults && typeof variant.designDefaults === 'object')
    ? variant.designDefaults
    : {};
  const ownerProfile = (builderProfile && typeof builderProfile === 'object') ? builderProfile : {};

  // PHASE 11UX Phase 4 — Owner may set `preset: "<key>"` as a shorthand.
  // The preset is a recipe-safe fragment that layers between variant
  // defaults and explicit owner overrides, so an owner can still tweak
  // individual fields on top of a preset baseline.
  let presetFragment = {};
  if (typeof ownerProfile.preset === 'string' && ownerProfile.preset) {
    if (DESIGN_PRESETS[ownerProfile.preset]) {
      presetFragment = DESIGN_PRESETS[ownerProfile.preset];
    } else {
      warnings.push(`designProfile.preset='${ownerProfile.preset}' is not a known preset; dropping`);
    }
  }

  // Merge order: variantDefaults < preset < ownerOverrides. `preset` is
  // not itself a renderable control, so we strip it after the merge.
  const merged = { ...variantDefaults, ...presetFragment, ...ownerProfile };
  delete merged.preset;
  const resolvedProfile = {};
  for (const [key, value] of Object.entries(merged)) {
    if (value == null || value === '') continue;
    if (!allowSpec) {
      // No allow-list declared on the recipe — keep as-is so legacy recipes
      // can still emit defaults without ceremony. Warn so dev notices.
      warnings.push(`recipe declares no allowedDesignControls; passing through '${key}' verbatim`);
      resolvedProfile[key] = value;
      continue;
    }
    if (!(key in allowSpec)) {
      warnings.push(`designProfile.${key} not declared on recipe allowedDesignControls; dropping`);
      continue;
    }
    const validated = _validateDesignControl(key, value, allowSpec[key], warnings);
    if (validated != null) resolvedProfile[key] = validated;
  }

  // Mode supplies density when nothing else picked one (compact for large,
  // comfortable for small). Variant default still wins over mode default.
  if (!resolvedProfile.density && mode && mode.densityDefault) {
    resolvedProfile.density = mode.densityDefault;
  }
  if (!resolvedProfile.navigationSkin && mode && mode.navigationSkin) {
    resolvedProfile.navigationSkin = mode.navigationSkin;
  }
  // PHASE 11UX Phase 4 — Drop deferred navigation skins (e.g. `tabs`)
  // so they don't silently render as `rails`. The validator above can
  // also catch this via allowSpec; the explicit drop here protects
  // mode-supplied defaults and recipes without an allow-list.
  if (resolvedProfile.navigationSkin
      && DESIGN_NAV_SKINS_DEFERRED.includes(resolvedProfile.navigationSkin)) {
    warnings.push(
      `designProfile.navigationSkin='${resolvedProfile.navigationSkin}' is deferred (no renderer yet); falling back to 'rails'`,
    );
    resolvedProfile.navigationSkin = 'rails';
  }

  // Default fallbacks — never leave the runtime without a usable token map.
  const palette = DESIGN_PALETTE_TOKENS[resolvedProfile.palette] || DESIGN_PALETTE_TOKENS.rora_teal;
  const surface = DESIGN_SURFACE_TOKENS[resolvedProfile.surface] || DESIGN_SURFACE_TOKENS.dark;
  const typography = DESIGN_TYPOGRAPHY_TOKENS[resolvedProfile.typography] || DESIGN_TYPOGRAPHY_TOKENS.inter;
  const density = DESIGN_DENSITY_TOKENS[resolvedProfile.density] || DESIGN_DENSITY_TOKENS.compact;
  const rail = DESIGN_RAIL_TOKENS[resolvedProfile.railStyle] || DESIGN_RAIL_TOKENS.hairline;
  const row  = DESIGN_CHANNEL_ROW_TOKENS[resolvedProfile.channelRowStyle] || DESIGN_CHANNEL_ROW_TOKENS.rounded;
  const member = DESIGN_MEMBER_RAIL_TOKENS[resolvedProfile.memberRailStyle] || DESIGN_MEMBER_RAIL_TOKENS.list;
  const navigationSkin = DESIGN_NAV_SKINS.includes(resolvedProfile.navigationSkin)
    ? resolvedProfile.navigationSkin
    : 'rails';
  const accent = (resolvedProfile.accent && HEX_COLOR_RE.test(resolvedProfile.accent))
    ? resolvedProfile.accent
    : palette.accent;

  const tokens = {
    accent,
    accentSoft:     palette.accentSoft,
    accentStrong:   palette.accentStrong,
    bgBase:         surface.bgBase,
    bgRail:         surface.bgRail,
    bgStage:        surface.bgStage,
    bgElevated:     surface.bgElevated,
    textBase:       surface.textBase,
    fontDisplay:    typography.fontDisplay,
    fontBody:       typography.fontBody,
    densityRow:     density.densityRow,
    densityRowTouch: density.densityRowTouch,
    railBorder:     rail.railBorder,
    railShadow:     rail.railShadow,
    channelRowRadius: row.channelRowRadius,
    channelRowPad:   row.channelRowPad,
    memberRailLayout: member.memberRailLayout,
    memberRowGap:    member.memberRowGap,
    navigationSkin,
  };
  if (resolvedProfile.banner) tokens.banner = resolvedProfile.banner;

  return { warnings, resolvedProfile, tokens };
}

// PHASE 11UX v2 — Theme tokens emitted onto the manifest so consumer
// blocks bind to tokens instead of CSS literals. Per the recipe core
// spec §3 these are surface concerns the Verse must be free to override;
// the recipe just supplies a default token set. Default skin uses Rora
// teal as the accent — explicitly NOT Discord blurple (gap report §11.2).
function buildThemeTokens(recipe, styleProfile, archetype) {
  const recipeTokens = (recipe && recipe.themeTokens && typeof recipe.themeTokens === 'object')
    ? recipe.themeTokens
    : {};
  return {
    accent:           String(recipeTokens.accent          || '#3DD1B3'),  // Rora teal — not blurple
    accentSoft:       String(recipeTokens.accentSoft      || 'rgba(61, 209, 179, 0.18)'),
    restrictionRed:   String(recipeTokens.restrictionRed  || '#C95B5B'),
    restrictionRedSoft: String(recipeTokens.restrictionRedSoft || 'rgba(201, 91, 91, 0.16)'),
    bgBase:           String(recipeTokens.bgBase          || '#0c0d11'),
    bgRail:           String(recipeTokens.bgRail          || '#13141a'),
    bgStage:          String(recipeTokens.bgStage         || '#191b22'),
    bgElevated:       String(recipeTokens.bgElevated      || '#22242d'),
    hairline:         String(recipeTokens.hairline        || 'rgba(255, 255, 255, 0.07)'),
    textBase:         String(recipeTokens.textBase        || '#e8eaf0'),
    textDim:          String(recipeTokens.textDim         || 'rgba(232, 234, 240, 0.62)'),
    textFaint:        String(recipeTokens.textFaint       || 'rgba(232, 234, 240, 0.4)'),
    fontDisplay:      String(recipeTokens.fontDisplay     || '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif'),
    fontBody:         String(recipeTokens.fontBody        || '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif'),
    fontMono:         String(recipeTokens.fontMono        || '"JetBrains Mono", "SF Mono", ui-monospace, monospace'),
    densityRow:       String(recipeTokens.densityRow      || '32px'),
    densityRowTouch:  String(recipeTokens.densityRowTouch || '44px'),
    radiusRow:        String(recipeTokens.radiusRow       || '8px'),
    radiusGlyph:      String(recipeTokens.radiusGlyph     || '10px'),
  };
}

// Channel Hub v2 variant pass — resolved suggested-channel list. Combines
// the starter's own suggestedChannels with the variant's suggestedCluster
// in a renderer-agnostic shape. The same array is threaded into:
//   - manifest.recipe.suggestedChannelsResolved   (canonical declaration)
//   - manifest.runtime.recipeStateSeed.suggestedChannels (hydrate seed)
//   - the channel-nav feature blocks' `props.data.suggestedChannels`
// Slug collisions resolve in favor of the starter so a deliberate per-
// starter override is never silently shadowed by the variant cluster.
function buildResolvedSuggestedChannels(recipeStarter, variant) {
  const starterSuggested = (recipeStarter && Array.isArray(recipeStarter.suggestedChannels))
    ? recipeStarter.suggestedChannels
    : [];
  const variantSuggested = (variant && Array.isArray(variant.suggestedCluster))
    ? variant.suggestedCluster
    : [];
  const seen = new Set();
  const out = [];
  for (const s of starterSuggested) {
    if (!s || typeof s !== 'object') continue;
    const slug = String(s.slug || '').toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      slug:   String(s.slug || ''),
      kind:   String(s.kind || 'text'),
      reason: String(s.reason || ''),
      source: 'starter',
    });
  }
  for (const s of variantSuggested) {
    if (!s || typeof s !== 'object') continue;
    const slug = String(s.slug || '').toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      slug:   String(s.slug || ''),
      kind:   String(s.kind || 'text'),
      reason: String(s.reason || ''),
      source: 'variant',
    });
  }
  return out;
}

// PHASE 11UX v2 — First-run owner tasks. Emitted onto the manifest as
// part of recipe.firstRunTasks; the OwnerSetupBlock reads them and the
// `setupComplete` flag is the OR-reduction of their `done` field after
// the user has interacted. Default tasks for the Topic Network starter
// per gap report §8.1.
// The Reader archive's own description (VERSE-B6 L8). Once the owner has saved
// one through "Edit archive identity" it lives at `reader.description`, and an
// explicitly EMPTY value stays empty: clearing it must not bring back an older
// text. Until then the archive reads the Verse tagline/description exactly as
// it always has, so no existing archive changes on recompile.
function readerArchiveDescription(builderConfig) {
  const reader = builderConfig && builderConfig.reader;
  if (reader && typeof reader === 'object' && !Array.isArray(reader) && typeof reader.description === 'string') {
    return reader.description.trim().slice(0, 1200);
  }
  return builderConfig.tagline || builderConfig.description || '';
}

function buildFirstRunTasks(recipe, recipeStarter) {
  if (recipeStarter && Array.isArray(recipeStarter.firstRunTasks)) {
    return recipeStarter.firstRunTasks.map((t) => {
      const task = {
        key:    String(t.key || ''),
        label:  String(t.label || ''),
        hint:   String(t.hint || ''),
        intent: String(t.intent || ''),
        done:   t.done === true,
      };
      // The exact Command Panel row this step opens. OPTIONAL, and omitted
      // rather than emitted empty: a task compiled before this field existed
      // has no id, and the panel falls back to matching on the intent exactly
      // as it did then. Declaring it is what stops `OPEN_COMMAND_PANEL` —
      // carried by eleven rows — from resolving to whichever row was seen last.
      const commandId = String(t.commandId || '').trim();
      if (commandId) task.commandId = commandId;
      return task;
    });
  }
  // Default tasks shared by every starter unless overridden.
  return [
    { key: 'pin-welcome', label: 'Pin a welcome', hint: 'Land in #start-here and pin your first message.', intent: 'FOCUS_COMPOSER' },
    { key: 'copy-invite', label: 'Copy invite',   hint: 'Send your invite link to your first members.',  intent: 'OPEN_INVITE_SHEET' },
    { key: 'post-first',  label: 'Post first message', hint: 'Get the conversation started.',          intent: 'FOCUS_COMPOSER' },
  ];
}

// Channel Hub subaccount runtime policy. Resolved from the recipe variant's
// `channelHubAccount` block. The owner can override `style` within the
// variant's `allowedAccountStyles` via the Design sheet; that override
// arrives via `designProfile.accountStyle`. Unknown overrides are dropped
// silently here (the design resolver already warned the owner).
//
// Returns `null` for non-channel_hub recipes or when no variant policy is
// declared — the FE falls back to a `discord_compact` minimum in that case.
function buildChannelHubAccountPolicy({ recipeKey, variant, designProfile }) {
  if (recipeKey !== 'channel_hub') return null;
  const policy = variant && variant.channelHubAccount;
  if (!policy || typeof policy !== 'object') return null;

  const allowedAccountStyles = Array.isArray(policy.allowedAccountStyles) && policy.allowedAccountStyles.length
    ? policy.allowedAccountStyles.slice()
    : ['discord_compact'];

  const variantDefaultStyle = typeof policy.style === 'string' && allowedAccountStyles.includes(policy.style)
    ? policy.style
    : allowedAccountStyles[0];

  const ownerOverride = designProfile && typeof designProfile.accountStyle === 'string'
    ? designProfile.accountStyle
    : null;
  const resolvedStyle = ownerOverride && allowedAccountStyles.includes(ownerOverride)
    ? ownerOverride
    : variantDefaultStyle;

  const optionalFields = Array.isArray(policy.optionalFields) ? policy.optionalFields.slice() : [];
  const editableFields = ['displayName', 'pfp', ...optionalFields.filter((f) => f !== 'badges')];
  const publicFields   = ['displayName', 'pfp', 'metadata.identifier', ...optionalFields];

  // Anonymous variants suppress the readable `ch-{verseId}-{userId}` shape.
  // No anonymous variant ships in v1; reserve the flag so future variants
  // declaring `identifierMode: 'opaque'` flow through without code change.
  const identifierMode = policy.metadata && policy.metadata.identifierMode === 'opaque' ? 'opaque' : 'default';

  // parking3 §15.7 — variant-owned metadata declaration. Each entry has
  // shape `{ key, label, type, editable, public }`. The compiler
  // normalizes/whitelists; the overlay renders by `type`. Unknown types
  // are dropped to keep the wire surface narrow and predictable.
  const ALLOWED_EXTRA_TYPES = new Set(['text', 'chip', 'url']);
  const extraFields = Array.isArray(policy.extraFields)
    ? policy.extraFields
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return null;
          const key = typeof entry.key === 'string' ? entry.key.trim().slice(0, 60) : '';
          if (!key) return null;
          // Server-owned metadata keys must never be exposed as a variant
          // extension surface — the patch schema rejects them anyway, but
          // dropping them here keeps the policy honest and avoids confusing
          // the FE renderer.
          if (key === 'identifier' || key === 'accountKind' || key === 'recipe') return null;
          const label = typeof entry.label === 'string' ? entry.label.slice(0, 80) : key;
          const type = ALLOWED_EXTRA_TYPES.has(entry.type) ? entry.type : 'text';
          return {
            key,
            label,
            type,
            editable: !!entry.editable,
            public:   !!entry.public,
          };
        })
        .filter(Boolean)
        .slice(0, 8)
    : [];

  return {
    style: resolvedStyle,
    requiredFields: ['displayName', 'pfp', 'metadata.identifier'],
    optionalFields,
    editableFields,
    publicFields,
    labels: {
      displayName: 'Display name',
      pfp: 'Avatar',
      banner: 'Profile banner',
      bio: 'About',
      links: 'Links',
    },
    caps: {
      displayName: { max: 80 },
      bio:         { max: 400 },
      links:       { max: 6, labelMax: 60, urlMax: 300 },
    },
    metadata: { identifierMode },
    badges: {
      allowed:       ['owner', 'mod', 'steward', 'verified', 'bot'],
      self_editable: [],
    },
    allowedAccountStyles,
    extraFields,
  };
}

// PHASE-6: compile-time policy lookup. The runtime accessors
// (`resolveBehavior`, `useVerseBehavior`) read the same shape at request
// time. Inside the compiler we read directly off `manifest.behaviors`
// because the manifest object is local to this compile pass. Falls back
// to the registry defaults so callers never receive `undefined` even if
// the entry is somehow absent (which the validator forbids on emit).
function pickBehaviorPolicy(behaviors, id) {
  if (Array.isArray(behaviors)) {
    const entry = behaviors.find((b) => b && b.id === id);
    if (entry && entry.policy && typeof entry.policy === 'object') return entry.policy;
  }
  return getBehaviorPolicyDefaults(id);
}

function buildFeedUi({ tone, styleProfile, feedFamily }) {
  const profileUi = styleProfile?.feedUi || {};
  let variant = profileUi.variant || 'grid';
  let displayMode = profileUi.displayMode || tone.feed.displayMode || 'grid';

  if (feedFamily === 'text_only' && displayMode === 'masonry') {
    displayMode = 'stack';
  }
  if (feedFamily === 'text_only' && variant === 'masonry') {
    variant = 'list';
  }
  if (feedFamily === 'video_short') {
    variant = 'masonry';
    displayMode = 'masonry';
  }
  if (feedFamily === 'video_long' && displayMode === 'editorial') {
    displayMode = 'grid';
  }

  return {
    variant,
    displayMode,
    cardWeight: profileUi.cardWeight || tone.feed.cardWeight,
    contentDensity: profileUi.contentDensity || tone.feed.contentDensity,
  };
}

function withShellUi(ui, shell, kind) {
  if (!shell || typeof shell !== 'object') return { ...(ui || {}) };

  const suffix = kind
    ? `${kind.charAt(0).toLowerCase()}${kind.slice(1)}`
    : null;
  const chromeKey = suffix ? `${suffix}Chrome` : null;
  const padKey = suffix ? `${suffix}Pad` : null;
  const joinKey = suffix ? `${suffix}Join` : null;

  return {
    ...(ui || {}),
    chrome: shell[chromeKey] || shell.defaultChrome || ui?.chrome || 'card',
    pad: shell[padKey] || shell.defaultPad || ui?.pad || 'md',
    join: shell[joinKey] || shell.defaultJoin || ui?.join || 'none',
  };
}

function cloneFeature(feature, overrides = {}) {
  if (!feature) return null;

  const next = {
    ...feature,
    props: {
      ...(feature.props || {}),
    },
  };
  if (feature.props?.ui) next.props.ui = { ...feature.props.ui };
  if (feature.props?.data) next.props.data = { ...feature.props.data };
  if (feature.props?.behavior) next.props.behavior = { ...feature.props.behavior };

  if (overrides.region) next.region = overrides.region;
  if (overrides.order !== undefined) next.order = overrides.order;

  if (overrides.props && typeof overrides.props === 'object') {
    const propsOverrides = { ...overrides.props };
    if (propsOverrides.ui && typeof propsOverrides.ui === 'object') {
      next.props.ui = { ...(next.props.ui || {}), ...propsOverrides.ui };
      delete propsOverrides.ui;
    }
    if (propsOverrides.data && typeof propsOverrides.data === 'object') {
      next.props.data = { ...(next.props.data || {}), ...propsOverrides.data };
      delete propsOverrides.data;
    }
    if (propsOverrides.behavior && typeof propsOverrides.behavior === 'object') {
      next.props.behavior = { ...(next.props.behavior || {}), ...propsOverrides.behavior };
      delete propsOverrides.behavior;
    }
    next.props = { ...next.props, ...propsOverrides };
  }

  return next;
}

function buildGridLayout(routeStyle, overrides = {}) {
  return {
    type: 'grid',
    gap: routeStyle?.gap || '12px',
    padding: routeStyle?.padding || '16px',
    maxWidth: routeStyle?.maxWidth || '100%',
    leftWidth: overrides.leftWidth || routeStyle?.leftWidth || '300px',
    rightWidth: overrides.rightWidth || routeStyle?.rightWidth || '320px',
  };
}

function buildPanelLayout(routeStyle, overrides = {}) {
  return {
    type: 'panel',
    gap: routeStyle?.gap || '1rem',
    padding: routeStyle?.padding || '1rem',
    maxWidth: routeStyle?.maxWidth || '1200px',
    leftWidth: overrides.leftWidth || routeStyle?.leftWidth || '300px',
    rightWidth: overrides.rightWidth || routeStyle?.rightWidth || '320px',
  };
}

function buildStackLayout(routeStyle) {
  return {
    type: 'stack',
    gap: routeStyle?.gap || '1rem',
    padding: routeStyle?.padding || '16px',
    maxWidth: routeStyle?.maxWidth || '980px',
  };
}

function buildMasonryLayout(routeStyle, columns = 3) {
  return {
    type: 'masonry',
    columns,
    gap: routeStyle?.gap || '1rem',
    padding: routeStyle?.padding || '1rem',
    maxWidth: routeStyle?.maxWidth || '1400px',
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Helpers — Navbar slots
// ──────────────────────────────────────────────────────────────────────────

function compileNavbarSlots(rawSlots, { useDrawer, warnings }) {
  // Default arrangement (used when builder did not specify slots)
  let slots;
  if (!rawSlots || typeof rawSlots !== 'object') {
    slots = cloneSlots(NAVBAR_DEFAULT_SLOTS);
  } else {
    slots = {
      left:   sanitizeSlotArray(rawSlots.left,   'left',   warnings),
      center: sanitizeSlotArray(rawSlots.center, 'center', warnings),
      right:  sanitizeSlotArray(rawSlots.right,  'right',  warnings),
    };
  }

  // If a drawer is enabled and no drawer_toggle is present, prepend one to the left slot
  if (useDrawer) {
    const hasToggle = ['left', 'center', 'right'].some((side) =>
      (slots[side] || []).some((it) => it && it.type === 'drawer_toggle')
    );
    if (!hasToggle) {
      slots.left = [{ type: 'drawer_toggle' }, ...(slots.left || [])];
    }
  }

  return slots;
}

function sanitizeSlotArray(arr, side, warnings) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    if (typeof raw.type !== 'string') continue;
    if (!NAVBAR_ITEM_TYPES.includes(raw.type)) {
      warnings.push(`navbar.slots.${side}: stripped unknown item type "${raw.type}"`);
      continue;
    }
    const item = { type: raw.type };
    if (typeof raw.label  === 'string') item.label  = raw.label.slice(0, 40);
    if (typeof raw.intent === 'string') item.intent = raw.intent;
    if (typeof raw.icon   === 'string') item.icon   = raw.icon;
    out.push(item);
  }
  return out;
}

function cloneSlots(s) {
  return {
    left:   s.left.map((x)   => ({ ...x })),
    center: s.center.map((x) => ({ ...x })),
    right:  s.right.map((x)  => ({ ...x })),
  };
}

function extractDrawerItemsFromNavbarSlots(slots, drawerCandidates) {
  // PHASE-6: the candidate list is supplied by the caller, which sources
  // it from the declared `navigation.drawer` behavior policy. The helper
  // no longer carries the literal. Items are duplicated, not moved — the
  // navbar still renders its own slots.
  const candidates = Array.isArray(drawerCandidates) && drawerCandidates.length
    ? drawerCandidates
    : getBehaviorPolicyDefaults('navigation.drawer').promoteTypes;
  const items = [];
  for (const side of ['left', 'center', 'right']) {
    for (const it of slots[side] || []) {
      if (candidates.includes(it.type)) {
        items.push({ type: it.type, label: it.label || null, intent: it.intent || null });
      }
    }
  }
  return items;
}

// ──────────────────────────────────────────────────────────────────────────
// Helpers — Route assembly
// ──────────────────────────────────────────────────────────────────────────

function assembleFeedRoute(args) {
  const {
    routeMode,
    layoutPreset,
    styleProfile,
    builderConfig,
    verseIdentityFeature,
    navbarFeature,
    feedFeature,
    drawerFeature,
    aestheticDiscoveryFeature,
    grungeBoardFeature,
    chatLobbyFeature,
    chatroomMembersFeature,
  } = args;
  const routeStyle = styleProfile?.route || {};
  const oneRegion = layoutPreset === 'one_region';

  if (routeMode === 'editorial') {
    return oneRegion
      ? {
          id: builderConfig.slug,
          layout: buildStackLayout(routeStyle),
          regions: { topbar: {}, center: {} },
          features: [
            navbarFeature,
            cloneFeature(verseIdentityFeature, { region: 'center', order: 0 }),
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
          ].filter(Boolean),
        }
      : {
          id: builderConfig.slug,
          layout: buildPanelLayout(routeStyle),
          regions: { topbar: {}, left: {}, center: {}, right: {} },
          features: [
            navbarFeature,
            cloneFeature(verseIdentityFeature, { region: 'left', order: 0 }),
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
            cloneFeature(aestheticDiscoveryFeature, { region: 'right', order: 3 }),
          ].filter(Boolean),
        };
  }

  if (routeMode === 'gallery') {
    return oneRegion
      ? {
          id: builderConfig.slug,
          layout: buildMasonryLayout(routeStyle, 3),
          regions: { topbar: {}, center: {} },
          features: [
            verseIdentityFeature,
            navbarFeature,
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
          ].filter(Boolean),
        }
      : {
          id: builderConfig.slug,
          layout: buildGridLayout(routeStyle),
          regions: { topbar: {}, left: {}, center: {}, right: {} },
          features: [
            navbarFeature,
            cloneFeature(verseIdentityFeature, { region: 'left', order: 0 }),
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
            cloneFeature(grungeBoardFeature, { region: 'right', order: 3 }),
          ].filter(Boolean),
        };
  }

  if (routeMode === 'boards_preview') {
    const boardCenter = cloneFeature(grungeBoardFeature, {
      region: 'center',
      order: 2,
      props: {
        variant: 'full',
        ui: { title: 'Collections' },
      },
    });
    const secondaryFeed = cloneFeature(feedFeature, {
      region: oneRegion ? 'center' : 'right',
      order: 3,
      props: {
        ui: { title: 'Recent posts', displayMode: 'stack' },
        behavior: { limit: 8 },
      },
    });

    return oneRegion
      ? {
          id: builderConfig.slug,
          layout: buildStackLayout(routeStyle),
          regions: { topbar: {}, center: {} },
          features: [
            navbarFeature,
            cloneFeature(verseIdentityFeature, { region: 'center', order: 0 }),
            boardCenter,
            secondaryFeed,
          ].filter(Boolean),
        }
      : {
          id: builderConfig.slug,
          layout: buildPanelLayout(routeStyle),
          regions: { topbar: {}, left: {}, center: {}, right: {} },
          features: [
            navbarFeature,
            cloneFeature(aestheticDiscoveryFeature, { region: 'left', order: 1 }),
            boardCenter,
            secondaryFeed,
          ].filter(Boolean),
        };
  }

  if (routeMode === 'community_feed') {
    return oneRegion
      ? {
          id: builderConfig.slug,
          layout: buildStackLayout(routeStyle),
          regions: { topbar: {}, center: {} },
          features: [
            navbarFeature,
            cloneFeature(chatLobbyFeature, { region: 'center', order: 1 }),
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
            cloneFeature(chatroomMembersFeature, { region: 'center', order: 3 }),
          ].filter(Boolean),
        }
      : {
          id: builderConfig.slug,
          layout: buildPanelLayout(routeStyle),
          regions: { topbar: {}, left: {}, center: {}, right: {} },
          features: [
            navbarFeature,
            cloneFeature(chatLobbyFeature, { region: 'left', order: 1 }),
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
            cloneFeature(chatroomMembersFeature, { region: 'right', order: 3 }),
          ].filter(Boolean),
        };
  }

  if (routeMode === 'media') {
    return oneRegion
      ? {
          id: builderConfig.slug,
          layout: buildGridLayout(routeStyle),
          regions: { topbar: {}, center: {} },
          features: [
            verseIdentityFeature,
            navbarFeature,
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
          ].filter(Boolean),
        }
      : {
          id: builderConfig.slug,
          layout: buildGridLayout(routeStyle),
          regions: { topbar: {}, left: {}, center: {}, right: {} },
          features: [
            verseIdentityFeature,
            navbarFeature,
            cloneFeature(feedFeature, { region: 'center', order: 2 }),
            cloneFeature(aestheticDiscoveryFeature, { region: 'left', order: 3 }),
            cloneFeature(chatLobbyFeature, { region: 'right', order: 4 }),
            drawerFeature,
          ].filter(Boolean),
        };
  }

  // hybrid/default
  return oneRegion
    ? {
        id: builderConfig.slug,
        layout: buildGridLayout(routeStyle),
        regions: { topbar: {}, center: {} },
        features: [
          verseIdentityFeature,
          navbarFeature,
          cloneFeature(feedFeature, { region: 'center', order: 2 }),
          cloneFeature(grungeBoardFeature, {
            region: 'center',
            order: 3,
            props: { ui: { title: 'Boards' } },
          }),
        ].filter(Boolean),
      }
    : {
        id: builderConfig.slug,
        layout: buildGridLayout(routeStyle),
        regions: { topbar: {}, left: {}, center: {}, right: {} },
        features: [
          verseIdentityFeature,
          navbarFeature,
          cloneFeature(feedFeature, { region: 'center', order: 2 }),
          cloneFeature(aestheticDiscoveryFeature, { region: 'left', order: 3 }),
          cloneFeature(grungeBoardFeature, { region: 'right', order: 4 }),
          drawerFeature,
        ].filter(Boolean),
      };
}

function buildProfileRoute({ builderConfig, verseTypeNs, styleProfile, shell, layoutPreset }) {
  const routeStyle = styleProfile?.route || {};
  if (layoutPreset === 'one_region') {
    return {
      id: builderConfig.slug,
      layout: buildStackLayout(routeStyle),
      regions: { center: {} },
      features: [{
        type: 'aestheticProfile',
        order: 1,
        region: 'center',
        props: {
          data: { verseType: verseTypeNs },
          ui: withShellUi({}, shell, 'default'),
        },
      }],
    };
  }

  return {
    id: builderConfig.slug,
    layout: buildGridLayout(routeStyle),
    regions: { left: {}, center: {}, right: {} },
    features: [{
      type: 'aestheticProfile',
      order: 1,
      region: 'center',
      props: {
        data: { verseType: verseTypeNs },
        ui: withShellUi({}, shell, 'default'),
      },
    }],
  };
}

function buildSettingsRoute({ builderConfig, styleProfile, shell }) {
  return {
    id: builderConfig.slug,
    layout: buildStackLayout(styleProfile?.route),
    regions: { center: {} },
    features: [{
      type: 'verseSettings',
      order: 1,
      region: 'center',
      props: {
        verseType: SELF_VERSE_NAMESPACE,
        ui: withShellUi({}, shell, 'default'),
      },
    }],
  };
}

function buildMessagesRoute({
  routeMode,
  layoutPreset,
  tone,
  styleProfile,
  builderConfig,
  navbarFeature,
  verseIdentityFeature,
  chatLobbyFeature,
  chatroomMembersFeature,
  chatPresence,
  primaryChatRoomName,
  verseTypeNs,
  recipe,
  recipeStarter,
  recipeStarterKey,
  chatRooms,
  variantKey,
  variant,
  mode,
  designTokens,
}) {
  const channelKey = primaryChatRoomName || 'main';
  const routeStyle = styleProfile?.route || {};
  const shell = styleProfile?.shell;
  const chatFeature = {
    type: 'chat',
    order: 2,
    region: 'center',
    props: {
      data: { verseType: verseTypeNs, kind: 'room', channelKey },
      ui: withShellUi({ title: builderConfig.name, ...tone.chat }, styleProfile?.shell, 'default'),
      behavior: {
        verseType: verseTypeNs,
        kind: 'room',
        channelKey,
        autoFetch: true,
        pollMs: chatPresence.pollMs,
        heartbeatMs: chatPresence.heartbeatMs,
      },
    },
  };

  // PHASE 11UX v2 — Channel Hub recipe emits a 5-region `chat_hub` route.
  // Layout: one identity strip (topbar) + [rail | channels | stage | members].
  // Core contract (recipe core spec §2.2): exactly one identity strip
  // (#9), members first-class with owner self-row + Invite (#7), suggested
  // channels consumed (§4.1 API), owner setup checklist visible on first
  // paint (P0b-20), restricted state plumbed via channel.restriction.
  if (recipe && recipe.key === 'channel_hub' || (recipe && recipeStarter && recipe.regionPolicy && recipe.regionPolicy.shape === 'four_region_chat')) {
    const firstRoom = (recipeStarter && recipeStarter.chatrooms && recipeStarter.chatrooms[0]) || null;
    const firstChannel = (firstRoom && firstRoom.channels && firstRoom.channels[0]) || null;
    const activeChannelKey = firstRoom && firstChannel
      ? `${firstRoom.slug}:${firstChannel.slug}`
      : channelKey;

    // P0a-2 + P0b-13 — one identity strip only. The recipe owns the topbar
    // surface; the global Rora navbar is suppressed for `four_region_chat`.
    // verseStripBlock renders the single 56px row: glyph + name + recipe pill
    // + Invite + Owner ▾ + presence dot.
    const verseStripFeature = {
      type: 'verseStrip',
      order: 0,
      region: 'topbar',
      props: {
        ui: withShellUi({
          title: builderConfig.name,
          recipeLabel: recipe.userFacingName || recipe.label || 'Room Network',
        }, shell, 'identity'),
        data: {
          verseType: verseTypeNs,
          verseName: builderConfig.name,
          recipeKey: recipe.key,
        },
        behavior: { recipe: 'channel_hub' },
      },
    };

    const chatroomRailFeature = {
      type: 'chatroomRail',
      order: 1,
      region: 'rail',
      props: {
        ui: withShellUi({ title: 'Rooms' }, shell, 'sidebar'),
        data: { verseType: verseTypeNs, chatRooms },
        behavior: { recipe: 'channel_hub' },
      },
    };

    // P0a-8 + P0b-21 — channelList holds real channels + a SuggestedChannels
    // sub-block reading from recipeStarter.suggestedChannels. The compiler
    // also threads the active room's suggested list down so the owner can
    // accept-to-create without a round-trip.
    // PHASE 11UX Phase 3 — Combine starter suggestions with the variant's
    // suggested cluster so two variants on the same starter still surface
    // distinct prompts (e.g. friend_group adds 'plans', creator_fan_hub
    // adds 'fan-art'). Slug collisions resolve in favor of the starter.
    // Channel Hub v2 variant pass — shared resolver. Same array reaches the
    // canonical manifest surface, the recipe-state seed, and every channel-
    // nav renderer below, so variants without a channelList still surface
    // their suggestions through whatever renderer the variant emits.
    const combinedSuggestions = buildResolvedSuggestedChannels(recipeStarter, variant);

    const channelListFeature = {
      type: 'channelList',
      order: 2,
      region: 'left',
      props: {
        ui: withShellUi({
          title: firstRoom ? firstRoom.name : 'Channels',
          channelRowStyle: (designTokens && designTokens.channelRowStyle) || null,
        }, shell, 'sidebar'),
        data: {
          verseType: verseTypeNs,
          activeChatroomSlug: firstRoom ? firstRoom.slug : null,
          channels: firstRoom ? firstRoom.channels || [] : [],
          suggestedChannels: combinedSuggestions,
        },
        behavior: { recipe: 'channel_hub' },
      },
    };

    const channelStageFeature = {
      type: 'channelStage',
      order: 3,
      region: 'center',
      props: {
        data: {
          verseType: verseTypeNs,
          kind: 'room',
          channelKey: activeChannelKey,
          chatroomSlug: firstRoom ? firstRoom.slug : null,
          channelSlug: firstChannel ? firstChannel.slug : null,
          activeChannel: firstChannel ? {
            slug: firstChannel.slug,
            name: firstChannel.name,
            kind: firstChannel.kind,
            topic: firstChannel.topic,
            writePolicy: firstChannel.writePolicy,
            readPolicy: firstChannel.readPolicy,
            postingMode: firstChannel.postingMode,
          } : null,
        },
        ui: withShellUi({
          title: firstChannel ? `#${firstChannel.name}` : `#${primaryChatRoomName}`,
          atmosphere: tone.chat.atmosphere,
        }, shell, 'default'),
        behavior: {
          verseType: verseTypeNs,
          recipe: 'channel_hub',
          kind: 'room',
          channelKey: activeChannelKey,
          autoFetch: true,
          pollMs: chatPresence.pollMs,
          heartbeatMs: chatPresence.heartbeatMs,
        },
      },
    };

    // P0a-7 + P0b-19 — memberList block ships role groups (OWNERS / MODS /
    // ONLINE / OFFLINE), owner self-row, and an Invite tile at the foot.
    // It supersedes the predefined `chatroomMembers` in this region.
    // PHASE 11UX Phase 3 — memberRailStyle from designTokens drives the
    // layout (list / grid / initials). The block hydrates the live
    // membership roster from rawPayload.verse.members on first paint.
    const memberListFeature = {
      type: 'memberList',
      order: 4,
      region: 'right',
      props: {
        ui: withShellUi({
          title: 'Here',
          subtitle: firstRoom ? `#${firstRoom.name}` : `#${primaryChatRoomName}`,
          memberRailLayout: (designTokens && designTokens.memberRailLayout) || 'list',
        }, shell, 'sidebar'),
        data: { verseType: verseTypeNs, channelKey: activeChannelKey },
        behavior: {
          recipe: 'channel_hub',
          pollMs: chatPresence.pollMs,
          heartbeatMs: chatPresence.heartbeatMs,
        },
      },
    };

    const channelTabsFeature = {
      type: 'channelTopTabs',
      order: 2,
      region: 'tabs',
      props: {
        ui: withShellUi({ title: firstRoom ? firstRoom.name : 'Channels' }, shell, 'sidebar'),
        data: {
          verseType: verseTypeNs,
          activeChatroomSlug: firstRoom ? firstRoom.slug : null,
          channels: firstRoom ? firstRoom.channels || [] : [],
          // Channel Hub v2 variant pass — same renderer-agnostic suggestion
          // list every channel-nav block reads. Variants that emit pills or
          // tabs instead of channelList still surface their variant cluster.
          suggestedChannels: combinedSuggestions,
        },
        behavior: { recipe: 'channel_hub' },
      },
    };

    const channelPillsFeature = {
      ...channelTabsFeature,
      type: 'channelPills',
      order: 2,
      props: {
        ...channelTabsFeature.props,
        data: { ...channelTabsFeature.props.data },
      },
    };

    const bottomTabsFeature = {
      type: 'bottomTabs',
      order: 5,
      region: 'footer',
      props: {
        ui: withShellUi({ title: 'Tabs' }, shell, 'sidebar'),
        data: {
          verseType: verseTypeNs,
          activeChatroomSlug: firstRoom ? firstRoom.slug : null,
          channels: firstRoom ? firstRoom.channels || [] : [],
          // Channel Hub v2 variant pass — friend_group's only channel-nav
          // renderer is bottomTabs; it must surface the variant suggestions
          // ('plans' etc.) the same way channelList does for large variants.
          suggestedChannels: combinedSuggestions,
        },
        behavior: { recipe: 'channel_hub' },
      },
    };

    // P0a-6 — wire the mobile drawer to live runtime so it renders rooms
    // + active channels instead of "No drawer items configured." The
    // drawer block (`verseDrawerBlock`) reads
    // rawPayload.verse.routes.feed.features.find(type === "verseDrawer").
    const recipeDrawerFeature = {
      type: 'verseDrawer',
      order: 50,
      region: 'left',
      props: {
        ui: withShellUi({ title: builderConfig.name, recipe: 'channel_hub' }, shell, 'sidebar'),
        items: buildChannelHubDrawerItems(recipeStarter, recipe),
        behavior: { recipe: 'channel_hub' },
      },
    };

    const resolvedNavigationSkin =
      (variant && variant.designDefaults && variant.designDefaults.navigationSkin)
        ? String(variant.designDefaults.navigationSkin)
        : ((mode && mode.navigationSkin)
            ? String(mode.navigationSkin)
            : ((designTokens && designTokens.navigationSkin) || 'rails'));
    let channelHubRegions = { topbar: {}, rail: {}, left: {}, center: {}, right: {} };
    let channelHubFeatures = [
      verseStripFeature,
      chatroomRailFeature,
      channelListFeature,
      channelStageFeature,
      memberListFeature,
      recipeDrawerFeature,
    ];

    if (variantKey === 'private_club') {
      channelHubRegions = { topbar: {}, tabs: {}, center: {}, right: {} };
      channelHubFeatures = [verseStripFeature, channelTabsFeature, channelStageFeature, memberListFeature];
    } else if (variantKey === 'creator_fan_hub') {
      channelHubRegions = { topbar: {}, tabs: {}, center: {}, right: {} };
      channelHubFeatures = [verseStripFeature, channelPillsFeature, channelStageFeature, memberListFeature];
    } else if (variantKey === 'friend_group') {
      channelHubRegions = { topbar: {}, center: {}, footer: {} };
      channelHubFeatures = [verseStripFeature, channelStageFeature, bottomTabsFeature];
    } else if (variantKey === 'study_project_group') {
      channelHubRegions = { topbar: {}, rail: {}, left: {}, center: {} };
      channelHubFeatures = [verseStripFeature, chatroomRailFeature, channelListFeature, channelStageFeature, recipeDrawerFeature];
    }

    return {
      id: builderConfig.slug,
      layout: {
        type: 'chat_hub',
        gap: '0',
        padding: '0',
        variantKey,
        navigationSkin: resolvedNavigationSkin,
      },
      regions: channelHubRegions,
      features: channelHubFeatures.filter(Boolean),
    };
  }

  if (routeMode === 'community_panel') {
    if (layoutPreset === 'one_region') {
      return {
        id: builderConfig.slug,
        layout: buildStackLayout(routeStyle),
        regions: { topbar: {}, center: {} },
        features: [
          navbarFeature,
          cloneFeature(chatLobbyFeature, { region: 'center', order: 1 }),
          chatFeature,
          cloneFeature(chatroomMembersFeature, { region: 'center', order: 3 }),
        ].filter(Boolean),
      };
    }

    return {
      id: builderConfig.slug,
      layout: buildPanelLayout(routeStyle),
      regions: { topbar: {}, left: {}, center: {}, right: {} },
      features: [
        navbarFeature,
        cloneFeature(chatLobbyFeature, { region: 'left', order: 1 }),
        chatFeature,
        cloneFeature(chatroomMembersFeature, { region: 'right', order: 3 }),
      ].filter(Boolean),
    };
  }

  return {
    id: builderConfig.slug,
    layout: { type: 'chat', gap: '0', padding: '0' },
    regions: { topbar: {}, center: {} },
    features: [chatFeature],
  };
}

function buildBoardRoute({
  routeMode,
  layoutPreset,
  styleProfile,
  builderConfig,
  verseIdentityFeature,
  navbarFeature,
  grungeBoardFeature,
  feedFeature,
  aestheticDiscoveryFeature,
  chatLobbyFeature,
}) {
  const routeStyle = styleProfile?.route || {};
  const boardFeature = cloneFeature(grungeBoardFeature, {
    region: 'center',
    order: 2,
    props: {
      variant: routeMode === 'immersive' ? 'full' : 'compact',
      ui: { title: routeMode === 'immersive' ? 'Collections' : 'Boards' },
    },
  });

  if (layoutPreset === 'one_region') {
    return {
      id: builderConfig.slug,
      layout: buildStackLayout(routeStyle),
      regions: { topbar: {}, center: {} },
      features: [
        verseIdentityFeature,
        navbarFeature,
        boardFeature,
      ].filter(Boolean),
    };
  }

  return {
    id: builderConfig.slug,
    layout: routeMode === 'immersive' ? buildPanelLayout(routeStyle) : buildGridLayout(routeStyle),
    regions: { topbar: {}, left: {}, center: {}, right: {} },
    features: [
      navbarFeature,
      cloneFeature(aestheticDiscoveryFeature, { region: 'left', order: 1 })
        || cloneFeature(chatLobbyFeature, { region: 'left', order: 1 })
        || cloneFeature(verseIdentityFeature, { region: 'left', order: 1 }),
      boardFeature,
      cloneFeature(feedFeature, {
        region: 'right',
        order: 3,
        props: {
          ui: { title: 'Recent posts', displayMode: 'stack' },
          behavior: { limit: 8 },
        },
      }),
    ].filter(Boolean),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Helpers — Chat rooms
// ──────────────────────────────────────────────────────────────────────────

function normalizeChatRooms(input) {
  const fallback = [{ name: 'main', topic: '', is_private: false }];
  if (!Array.isArray(input)) return fallback;

  const rooms = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const name = String(raw.name || '').trim().slice(0, 40);
    if (!name) continue;
    rooms.push({
      name,
      topic:      String(raw.topic || '').slice(0, 100),
      is_private: raw.is_private === true,
    });
  }
  return rooms.length ? rooms : fallback;
}

// PHASE 11UX — Merge a recipe starter's chatrooms into the legacy
// `{name, topic, is_private}` shape consumed by `payload.chatRooms` and the
// room-creation pipeline. Builder-supplied rooms win on slug/name collision
// (owner edits are authoritative); starter rooms fill in the rest. The
// starter's per-channel structure is preserved on `manifest.recipe.starterStructure`
// — only the room-level shape leaves through `payload.chatRooms`.
function mergeStarterChatrooms(builderRooms, recipeStarter) {
  const out = [];
  const seen = new Set();
  const norm = (s) => String(s || '').trim().toLowerCase();

  for (const r of builderRooms || []) {
    if (!r || !r.name) continue;
    const key = norm(r.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name:       r.name,
      topic:      r.topic || '',
      is_private: r.is_private === true,
    });
  }

  for (const r of (recipeStarter && recipeStarter.chatrooms) || []) {
    if (!r) continue;
    const name = String(r.name || r.slug || '').trim().slice(0, 40);
    if (!name) continue;
    const key = norm(r.slug || name);
    if (seen.has(key) || seen.has(norm(name))) continue;
    seen.add(key);
    seen.add(norm(name));
    out.push({
      name,
      topic:      String(r.topic || '').slice(0, 100),
      is_private: r.isPrivate === true,
    });
  }

  return out.length ? out : [{ name: 'main', topic: '', is_private: false }];
}

// ──────────────────────────────────────────────────────────────────────────
// Validator
// ──────────────────────────────────────────────────────────────────────────

function validateConfig(schema, config) {
  const errors = [];
  for (const [key, rules] of Object.entries(schema)) {
    const value = config[key];
    if (rules.required && (value === undefined || value === null || value === '')) {
      errors.push(`${key}: required`);
      continue;
    }
    if (value === undefined || value === null) continue;
    if (rules.type === 'string' && typeof value !== 'string') {
      errors.push(`${key}: must be a string`);
    }
    if (rules.type === 'boolean' && typeof value !== 'boolean') {
      errors.push(`${key}: must be a boolean`);
    }
    if (rules.type === 'array' && !Array.isArray(value)) {
      errors.push(`${key}: must be an array`);
    }
    if (rules.maxLength && typeof value === 'string' && value.length > rules.maxLength) {
      errors.push(`${key}: max length is ${rules.maxLength}`);
    }
    if (rules.pattern && typeof value === 'string' && !rules.pattern.test(value)) {
      errors.push(`${key}: invalid format`);
    }
    if (rules.enum && !rules.enum.includes(value)) {
      errors.push(`${key}: must be one of ${rules.enum.join(', ')}`);
    }
    if (rules.type === 'object' && rules.shape && typeof value === 'object') {
      for (const [shapeKey, shapeRules] of Object.entries(rules.shape)) {
        const shapeValue = value[shapeKey];
        if (shapeRules.enum && shapeValue !== undefined &&
            !shapeRules.enum.includes(shapeValue)) {
          errors.push(`${key}.${shapeKey}: must be one of ${shapeRules.enum.join(', ')}`);
        }
      }
    }
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true };
}


/**
 * The five owner-set visual fields, copied onto the first feed feature's UI.
 *
 * Empty strings are carried through deliberately: clearing a slot is a real
 * edit, and a reader that kept the previous picture would be showing something
 * the owner removed.
 */
const SHOWCASE_VISUAL_FIELDS = [
  'heroImageUrl',
  'backgroundImageUrl',
  'browseAnimationUrl',
  'heroImagePosition',
  'backgroundImagePosition',
];

function stampShowcaseVisuals(routes, builderConfig) {
  const showcase = builderConfig && builderConfig.showcase;
  if (!showcase || typeof showcase !== 'object' || Array.isArray(showcase)) return;
  const feature = routes && routes.feed && Array.isArray(routes.feed.features)
    ? routes.feed.features[0]
    : null;
  if (!feature) return;
  if (!feature.props || typeof feature.props !== 'object') feature.props = {};
  if (!feature.props.ui || typeof feature.props.ui !== 'object') feature.props.ui = {};
  for (const field of SHOWCASE_VISUAL_FIELDS) {
    const value = showcase[field];
    if (typeof value !== 'string') continue;
    feature.props.ui[field] = value;
  }
}

module.exports = {
  compileVersePayload,
  // Verse Creator Production-Grade Backend Pass (2026-05-22):
  //   builderCatalog.cjs reads the design token tables when materializing
  //   the catalog's `designOptions`. Exposing them read-only keeps the
  //   compiler the single source of token truth while letting the catalog
  //   API surface user-facing labels alongside the resolved tokens.
  DESIGN_TOKEN_TABLES: {
    palettes:        DESIGN_PALETTE_TOKENS,
    surfaces:        DESIGN_SURFACE_TOKENS,
    densities:       DESIGN_DENSITY_TOKENS,
    typography:      DESIGN_TYPOGRAPHY_TOKENS,
    railStyles:      DESIGN_RAIL_TOKENS,
    channelRowStyles:DESIGN_CHANNEL_ROW_TOKENS,
    memberRailStyles:DESIGN_MEMBER_RAIL_TOKENS,
    navigationSkins: DESIGN_NAV_SKINS,
    presets:         DESIGN_PRESETS,
  },
  listDesignPresets,
  // Test surface: exposed only for the channel-hub-account contract test
  // suite, which exercises the resolver without driving a full compile.
  __test: { buildChannelHubAccountPolicy },
};

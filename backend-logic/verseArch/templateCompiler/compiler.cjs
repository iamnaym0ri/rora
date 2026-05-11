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
  const recipeStarterKey = recipe
    ? (recipe.starters && recipe.starters[builderConfig.recipeStarter]
        ? builderConfig.recipeStarter
        : recipe.defaultStarter || Object.keys(recipe.starters || {})[0] || null)
    : null;
  const recipeStarter = recipe && recipeStarterKey ? recipe.starters[recipeStarterKey] : null;

  const features = {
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

  const feedFamily = FEED_CONTENT_FAMILIES.includes(builderConfig.feedFamily)
    ? builderConfig.feedFamily
    : archetype.defaultFeedFamily;
  const feedDefaults = FEED_FAMILY_DEFAULTS[feedFamily];
  const feedCompositionMode =
    feedFamily === 'text_image' && (builderConfig.feedCompositionMode === 'text_first' || builderConfig.feedCompositionMode === 'image_first')
      ? builderConfig.feedCompositionMode
      : null;

  const layoutPreset = LAYOUT_PRESETS.includes(builderConfig.layoutPreset)
    ? builderConfig.layoutPreset
    : archetype.defaultLayoutPreset;
  const useDrawer =
    builderConfig.useDrawer === true
      ? true
      : builderConfig.useDrawer === false
      ? false
      : archetype.defaultUseDrawer === true;
  const navbarPreset =
    typeof builderConfig.navbarPreset === 'string' && builderConfig.navbarPreset
      ? builderConfig.navbarPreset
      : archetype.defaultNavbarPreset;
  const feedSort = builderConfig.feedSort === 'latest' || builderConfig.feedSort === 'trending'
    ? builderConfig.feedSort
    : archetype.defaultFeedSort;
  const defaultSurfaceCandidate = DEFAULT_SURFACE_IDS.includes(builderConfig.defaultSurface)
    ? builderConfig.defaultSurface
    : archetype.defaultSurface;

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

  // ── Assemble the feed route by layout preset ───────────────────────────
  const feedRoute = assembleFeedRoute({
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
      })
    : null;

  const boardRoute = features.boards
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
}) {
  return {
    manifestVersion: '1',
    kind:            'self-verse',
    family:          templateKey,
    verseType:       SELF_VERSE_NAMESPACE,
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
      userFacingName:  recipe.userFacingName || recipe.label || recipeKey,
      starter:         recipeStarterKey,
      // PHASE 11UX v2 — First-run owner checklist. Read by OwnerSetupBlock.
      // The recipe is a CORE not a fixed flow; tasks are starter-overridable
      // per gap report §8.1 + core spec §3.6.
      firstRunTasks: buildFirstRunTasks(recipe, recipeStarter),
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
      themeTokens: buildThemeTokens(recipe, styleProfile, archetype),
      // PHASE 11UX v2 — Navigation model slot (core contract P0a-11). Only
      // 'rails' ships in this pass; the field exists so alternate renderers
      // ('tabs' / 'constellation' / 'bottom-tabs') are pluggable without
      // recipe changes. Default to 'rails' for channel_hub.
      navigationModel: recipe && recipe.defaultNavigationModel
        ? String(recipe.defaultNavigationModel)
        : (recipeKey === 'channel_hub' ? 'rails' : null),
      // PHASE 11UX v2 — Setup completion + support state placeholders.
      // setupComplete is recomputed server-side from verse_setup_tasks and
      // patched onto the runtime payload at hydrate. supportState is a
      // visibility hook per core contract #11; real plumbing tracked in
      // P1.1 (documented blocker in completion plan §13).
      setupComplete: false,
      supportState:  { chat: 'ok', presence: 'ok' },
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
  return items;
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

// PHASE 11UX v2 — First-run owner tasks. Emitted onto the manifest as
// part of recipe.firstRunTasks; the OwnerSetupBlock reads them and the
// `setupComplete` flag is the OR-reduction of their `done` field after
// the user has interacted. Default tasks for the Topic Network starter
// per gap report §8.1.
function buildFirstRunTasks(recipe, recipeStarter) {
  if (recipeStarter && Array.isArray(recipeStarter.firstRunTasks)) {
    return recipeStarter.firstRunTasks.map((t) => ({
      key:    String(t.key || ''),
      label:  String(t.label || ''),
      hint:   String(t.hint || ''),
      intent: String(t.intent || ''),
    }));
  }
  // Default tasks shared by every starter unless overridden.
  return [
    { key: 'pin-welcome', label: 'Pin a welcome', hint: 'Land in #start-here and pin your first message.', intent: 'FOCUS_COMPOSER' },
    { key: 'copy-invite', label: 'Copy invite',   hint: 'Send your invite link to your first members.',  intent: 'OPEN_INVITE_SHEET' },
    { key: 'post-first',  label: 'Post first message', hint: 'Get the conversation started.',          intent: 'FOCUS_COMPOSER' },
  ];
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
    const channelListFeature = {
      type: 'channelList',
      order: 2,
      region: 'left',
      props: {
        ui: withShellUi({ title: firstRoom ? firstRoom.name : 'Channels' }, shell, 'sidebar'),
        data: {
          verseType: verseTypeNs,
          activeChatroomSlug: firstRoom ? firstRoom.slug : null,
          channels: firstRoom ? firstRoom.channels || [] : [],
          suggestedChannels: (recipeStarter && recipeStarter.suggestedChannels) || [],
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
    const memberListFeature = {
      type: 'memberList',
      order: 4,
      region: 'right',
      props: {
        ui: withShellUi({
          title: 'Here',
          subtitle: firstRoom ? `#${firstRoom.name}` : `#${primaryChatRoomName}`,
        }, shell, 'sidebar'),
        data: { verseType: verseTypeNs, channelKey: activeChannelKey },
        behavior: {
          recipe: 'channel_hub',
          pollMs: chatPresence.pollMs,
          heartbeatMs: chatPresence.heartbeatMs,
        },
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

    return {
      id: builderConfig.slug,
      layout: { type: 'chat_hub', gap: '0', padding: '0' },
      regions: { topbar: {}, rail: {}, left: {}, center: {}, right: {} },
      features: [
        verseStripFeature,
        chatroomRailFeature,
        channelListFeature,
        channelStageFeature,
        memberListFeature,
        recipeDrawerFeature,
      ].filter(Boolean),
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

module.exports = { compileVersePayload };

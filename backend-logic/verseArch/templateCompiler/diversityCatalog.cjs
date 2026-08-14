'use strict';

const {
  evaluateRecipeCreationEligibility,
} = require('./recipeCreationPolicy.cjs');

const ARCHETYPE_DEFINITIONS = Object.freeze({
  hybrid_club: {
    label: 'Hybrid Club',
    purpose: 'Balanced social verse blending feed, boards, and chat.',
    bestUse: 'Private collectives, fandom rooms, mixed-interest clubs.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'social_dark',
    defaultTone: 'expressive',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'standard',
    defaultUseDrawer: false,
    defaultFeedFamily: 'text_image',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['settings', 'inbox', 'profile', 'exit'],
    defaultFeatures: {
      boards: true,
      chat_room: true,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'hybrid',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'mixed social',
    interactionModel: 'club',
    // PHASE 10B-A2 Task 3 — per-archetype hints for new behaviors.
    feedEmphasis:        { emphasis: 'mixed',     mediaWeight: 0.55 },
    discoveryPosture:    { rail: 'auto',  surface: 'feed', maxItems: 12 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: true },
    conversationPosture: { posture: 'secondary', surfacingPolicy: 'route', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    // PHASE 10B-A2 Task 2 — declared region orchestration policy.
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'navigation',      priority: 'sub',     density: 'normal' },
        { id: 'center',  role: 'primary-content', priority: 'primary', density: 'normal' },
        { id: 'right',   role: 'context-rail',    priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['feed', 'discovery', 'identity', 'navigation', 'chat'],
      sharedDataHints:    ['memberCount', 'recentActivity'],
    },
    // PHASE 8A (Hybrid Club) — Soft-presence recipe overlays. These two
    // siblings reframe `hybrid_club` from the legacy "balanced feed/boards/
    // chat" base into the blueprint's soft-presence social home base. Each
    // recipe declares its OWN single-room structural contract (regionPolicy
    // shape `single_room`), so the recipe overlay fully replaces the base
    // archetype's three_region feed/boards/chat posture when active. The
    // base archetype fields above are left untouched and remain the fallback
    // for any recipe-less `hybrid_club` Verse (and the compiler default).
    //
    // SCAFFOLDING ONLY (Phase 8A): the Prompt Engine / Ambient / Trace /
    // Cadence mechanics are NOT implemented here. `primitiveBindings` and the
    // soft-presence `starterStructure` describe rows to WRITE LIVE at
    // instance-creation time in later phases — they are never render-time
    // fixtures. See docs/blueprint.md §5 / §9 and parkingLot.md §4.4.
    recipes: {
      hearth: {
        label: 'Hearth',
        userFacingName: 'Hearth',
        archetypeKey: 'hybrid_club',
        // Single-room shell flag the compiler reads to suppress the legacy
        // feed/boards/chat features and emit a single-room lounge route.
        shellKind: 'single-room',
        // Lounge maps onto the repo-native `feed` surface key (a known,
        // route-safe default surface); the product-facing name is carried
        // here + in the runtime shell, never as the route identity.
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'The Hearth',
        // navigationSkin ∈ {single-room, lobby} only — the anti-Channel-Hub
        // guardrail. Default to single-room.
        defaultNavigationModel: 'single-room',
        defaultStarter: 'cozy_hearth',
        // Modes adjust presence emphasis / owner surface, NOT structure.
        modes: {
          intimate:   { label: 'Intimate',   densityDefault: 'cozy',        navigationSkin: 'single-room' },
          open_house: { label: 'Open House', densityDefault: 'comfortable', navigationSkin: 'single-room' },
        },
        defaultMode: 'intimate',
        // Variants adjust recipe-safe visual + starter defaults only. They
        // reuse existing palette tokens + an exact accent hex so the catalog
        // design-option tables stay unchanged. navigationSkin is pinned to
        // single-room for every variant (a Hearth variant can never add a
        // channel rail).
        variants: {
          cozy: {
            label: 'Cozy',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'slow & golden',
            // warm ember (#e8a24a) on near-black — studio apartment at golden hour.
            designDefaults: { palette: 'ember', accent: '#e8a24a', surface: 'void', density: 'cozy', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
          studio: {
            label: 'Studio',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'heads-down',
            // cool graphite + accent — creative workspace.
            designDefaults: { palette: 'mono', accent: '#9fb2c9', surface: 'slate', density: 'comfortable', typography: 'inter', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
          salon: {
            label: 'Salon',
            modes: ['intimate', 'open_house'],
            defaultMode: 'intimate',
            defaultStarter: 'cozy_hearth',
            visibilityPosture: 'invite_only',
            starterMood: 'considered',
            // refined charcoal + jewel — intimate members' room.
            designDefaults: { palette: 'violet', accent: '#a678ff', surface: 'dawn', density: 'comfortable', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
        },
        defaultVariant: 'cozy',
        // Design Primitive slice (Phase 8A static defaults). Bounded to the
        // blueprint-approved slice (§6.1). navigationSkin is bound to the two
        // soft-presence skins only — rails / channel-tabs are rejected.
        allowedDesignControls: {
          palette:        ['none_black', 'rora_teal', 'violet', 'mono', 'ocean', 'sunset', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:        ['compact', 'comfortable', 'cozy'],
          typography:     ['system', 'inter', 'serif', 'mono_display'],
          navigationSkin: ['single-room', 'lobby'],
          emptyState:     ['quote', 'minimal'],
          banner:         { type: 'url' },
        },
        regionPolicy: {
          shape: 'single_room',
          regions: [
            { id: 'topbar', role: 'verse-identity', priority: 'always',  density: 'comfortable' },
            { id: 'center', role: 'lounge',         priority: 'primary', density: 'cozy' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'hybridClubLounge'],
          sharedDataHints:    ['presenceMap', 'ambientState', 'livePrompt'],
        },
        // PHASE 8A — primitive binding CONFIG/SEED placeholders only. No live
        // verse_prompts / verse_ambient_state / verse_presence_traces rows are
        // written here; `seed` describes rows to write at instance creation in
        // Phase 8B+. Hearth = always-on prompt + mood ambient + traces, NO cadence.
        primitiveBindings: {
          prompt: {
            alwaysOn: true,
            shapesAllowed: ['one_tap', 'word', 'short_text'],
            maxOptions: 4,
            seed: [
              { text: "What's the smallest good thing today?", shape: 'short_text' },
            ],
          },
          ambient: {
            kind: 'mood',
            seed: { label: 'slow & golden', warmth: 70 },
          },
          trace: {
            kinds: ['check_in', 'wave', 'note'],
            windowHours: 48,
          },
          // cadence intentionally absent for Hearth (sibling Open Hours owns it).
        },
        // Owner first-run / setup checklist scaffold (§4.10). Uncompletable
        // placeholders in Phase 8A — they MUST NOT claim completion from fake
        // state; completion triggers wire up with the real mutations later.
        setupChecklist: [
          { key: 'set-room-mood',       label: 'Set the room mood',       hint: 'Pick a word + warmth for tonight.',  intent: 'OPEN_SET_MOOD_SHEET',     phase: 'Phase 3' },
          { key: 'write-first-prompt',  label: 'Write your first prompt',  hint: 'Ask the room one small thing.',     intent: 'OPEN_WRITE_PROMPT_SHEET', phase: 'Phase 2' },
          { key: 'invite-first-members', label: 'Invite first members',    hint: 'Send your invite to three people.', intent: 'OPEN_INVITE_SHEET',       phase: 'Phase 1' },
          { key: 'leave-first-trace',   label: 'Light the room',           hint: 'Leave the first check-in or wave.', intent: 'OPEN_LEAVE_TRACE',        phase: 'Phase 3' },
          { key: 'drop-first-thought',  label: 'Drop the first thought',   hint: 'Share a small note or link.',       intent: 'OPEN_SOFT_COMPOSER',      phase: 'Phase 4' },
          { key: 'pin-first-drop',      label: 'Choose the room focus',    hint: 'Pin one drop, trace, or answer.',   intent: 'OPEN_PINNED_DROP',        phase: 'Phase 4' },
        ],
        // Suggested objects scaffold (§4.11) — config/manifest entries only;
        // no live Prompt/Mood rows are created in Phase 8A.
        suggestedObjects: {
          starterPrompts: [
            { text: 'One word for how today felt.', shape: 'word' },
            { text: 'Show us where you are right now.', shape: 'short_text' },
          ],
          starterMoods: [
            { label: 'slow & golden', warmth: 70 },
            { label: 'quiet focus',   warmth: 35 },
          ],
          traceIdeas: [
            { kind: 'check_in', label: 'Checked in' },
            { kind: 'wave',     label: 'Waved' },
          ],
          dropIdeas: [
            { kind: 'note', label: 'A small note', body: 'One tiny thing worth keeping here.' },
            { kind: 'link', label: 'A link for the room', body: 'Something for later' },
          ],
        },
        starters: {
          cozy_hearth: {
            label: 'Cozy Hearth',
            description: 'One warm room with an always-on prompt, a felt mood, and presence — no channels.',
            // Single-room recipe: no chatrooms/channels (the anti-drift line).
            chatrooms: [],
            firstRunTasks: [
              { key: 'set-room-mood',        label: 'Set the room mood',      hint: 'Pick a word + warmth for tonight.', intent: 'OPEN_SET_MOOD_SHEET' },
              { key: 'write-first-prompt',   label: 'Write your first prompt', hint: 'Ask the room one small thing.',    intent: 'OPEN_WRITE_PROMPT_SHEET' },
              { key: 'invite-first-members', label: 'Invite first members',   hint: 'Send your invite to three people.', intent: 'OPEN_INVITE_SHEET' },
              { key: 'leave-first-trace',     label: 'Light the room',         hint: 'Leave the first check-in or wave.', intent: 'OPEN_LEAVE_TRACE' },
              { key: 'drop-first-thought',    label: 'Drop the first thought', hint: 'Share a small note or link.',       intent: 'OPEN_SOFT_COMPOSER' },
              { key: 'pin-first-drop',        label: 'Choose the room focus',  hint: 'Pin one drop, trace, or answer.',   intent: 'OPEN_PINNED_DROP' },
            ],
            suggestedChannels: [],
          },
        },
      },
      open_hours: {
        label: 'Open Hours',
        userFacingName: 'Open Hours',
        archetypeKey: 'hybrid_club',
        shellKind: 'single-room',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Today',
        defaultNavigationModel: 'single-room',
        defaultStarter: 'daily_room',
        modes: {
          club:      { label: 'Club',      densityDefault: 'comfortable', navigationSkin: 'single-room' },
          broadcast: { label: 'Broadcast', densityDefault: 'compact',     navigationSkin: 'single-room' },
        },
        defaultMode: 'club',
        variants: {
          daily_ritual: {
            label: 'Daily Ritual',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: 'three words for today',
            // twilight indigo (#9aa6f5) — a club with standing hours.
            designDefaults: { palette: 'violet', accent: '#9aa6f5', surface: 'midnight', density: 'comfortable', typography: 'inter', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
          weekly_club: {
            label: 'Weekly Club',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: 'a salon that meets on a schedule',
            // deep plum — a salon that meets on a schedule.
            designDefaults: { palette: 'violet', accent: '#9b5fb0', surface: 'dawn', density: 'comfortable', typography: 'serif', navigationSkin: 'single-room', emptyState: 'quote' },
          },
          standup: {
            label: 'Standup',
            modes: ['club', 'broadcast'],
            defaultMode: 'club',
            defaultStarter: 'daily_room',
            visibilityPosture: 'invite_only',
            starterTheme: "a team's gentle daily",
            // slate utility — a team's gentle daily.
            designDefaults: { palette: 'mono', accent: '#8aa0b8', surface: 'slate', density: 'compact', typography: 'mono_display', navigationSkin: 'single-room', emptyState: 'minimal' },
          },
        },
        defaultVariant: 'daily_ritual',
        allowedDesignControls: {
          palette:        ['none_black', 'rora_teal', 'violet', 'mono', 'ocean', 'sunset', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:        ['compact', 'comfortable', 'cozy'],
          typography:     ['system', 'inter', 'serif', 'mono_display'],
          navigationSkin: ['single-room', 'lobby'],
          emptyState:     ['quote', 'minimal'],
          banner:         { type: 'url' },
        },
        regionPolicy: {
          shape: 'single_room',
          regions: [
            { id: 'topbar', role: 'verse-identity', priority: 'always',  density: 'comfortable' },
            { id: 'center', role: 'lounge',         priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'hybridClubLounge'],
          sharedDataHints:    ['presenceMap', 'ambientState', 'liveRitual', 'cadence'],
        },
        // PHASE 6 — Open Hours = scheduled-ritual room. prompt.alwaysOn=false;
        // cadence is PRESENT as config/seed; live cadence rows are created by
        // the Open Hours service and GA reads closed cadence prompts as archive.
        // ambient.kind=theme. trace absent (not specified by the blueprint for
        // Open Hours — do not invent trace-first behavior).
        primitiveBindings: {
          prompt: {
            alwaysOn: false,
            shapesAllowed: ['one_tap', 'word', 'short_text'],
            maxOptions: 4,
          },
          ambient: {
            kind: 'theme',
            seed: { label: 'this week we are…' },
          },
          cadence: {
            // Scheduler/seed config only; never a manifest-baked live ritual.
            seed: [
              {
                recurrence: 'daily',
                openTime: '18:00',
                durationHours: 4,
                timezone: 'UTC',
                promptTemplate: { text: 'Three words for today.', shape: 'word' },
              },
            ],
          },
        },
        setupChecklist: [
          { key: 'pick-ritual-cadence',   label: 'Pick a ritual cadence',     hint: 'Daily, weekly, or custom — when does the room meet?', intent: 'OPEN_EDIT_CADENCE_SHEET', phase: '6' },
          { key: 'confirm-first-ritual',  label: 'Confirm the first ritual',  hint: 'Approve the prompt your first open hour will ask.',   intent: 'OPEN_PICK_RITUALS_SHEET', phase: '6' },
          { key: 'invite-first-open-hour', label: 'Invite for the first open hour', hint: 'Bring people for the first ritual.',           intent: 'OPEN_INVITE_SHEET',       phase: '6' },
          { key: 'archive-first-ritual',  label: 'Archive the first ritual',  hint: 'Close one real cadence-linked ritual into memory.',   intent: 'OPEN_RITUAL_ARCHIVE',    phase: '6' },
          { key: 'start-ritual-rhythm',   label: 'Start the room rhythm',     hint: 'A member answers a real Open Hours ritual.',         intent: 'OPEN_TODAY_RITUAL',      phase: '6' },
          { key: 'feature-first-response', label: 'Feature a response',       hint: 'Host-highlight one real ritual answer.',             intent: 'OPEN_FEATURE_RESPONSE',   phase: '6' },
        ],
        suggestedObjects: {
          starterRituals: [
            { text: 'Three words for today.', shape: 'word' },
            { text: 'Show us your desk.',     shape: 'short_text' },
          ],
          cadenceTemplates: [
            { recurrence: 'daily',  openTime: '18:00', durationHours: 4 },
            { recurrence: 'weekly', days: [1, 3, 5],   openTime: '19:00', durationHours: 3 },
          ],
          weeklyRhythmTemplates: [
            { label: 'Mon question · Wed show-&-tell · Fri wind-down' },
          ],
        },
        starters: {
          daily_room: {
            label: 'Daily Room',
            description: 'One room that runs on a daily ritual with a countdown — responses gather, closed rituals archive. No channels.',
            chatrooms: [],
            firstRunTasks: [
              { key: 'pick-ritual-cadence',    label: 'Pick a ritual cadence',          hint: 'When does the room meet?',              intent: 'OPEN_EDIT_CADENCE_SHEET' },
              { key: 'confirm-first-ritual',   label: 'Confirm the first ritual',       hint: 'Approve the first open hour prompt.',   intent: 'OPEN_PICK_RITUALS_SHEET' },
              { key: 'invite-first-open-hour', label: 'Invite for the first open hour', hint: 'Bring people for the first ritual.',    intent: 'OPEN_INVITE_SHEET' },
              { key: 'archive-first-ritual',   label: 'Archive the first ritual',       hint: 'Close one real ritual into memory.',    intent: 'OPEN_RITUAL_ARCHIVE' },
              { key: 'start-ritual-rhythm',    label: 'Start the room rhythm',          hint: 'A member answers a real ritual.',       intent: 'OPEN_TODAY_RITUAL' },
              { key: 'feature-first-response', label: 'Feature a response',             hint: 'Choose one real answer to highlight.',  intent: 'OPEN_FEATURE_RESPONSE' },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  media_social: {
    label: 'Media Social',
    purpose: 'Fast visual feed with discovery-forward posture.',
    bestUse: 'Media societies, public visual communities, trend-led worlds.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'social_dark',
    defaultTone: 'expressive',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'standard',
    defaultUseDrawer: false,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['inbox', 'profile', 'settings'],
    defaultFeatures: {
      boards: false,
      chat_room: true,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'media',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'media-first',
    interactionModel: 'discovery',
    feedEmphasis:        { emphasis: 'media',    mediaWeight: 0.85 },
    discoveryPosture:    { rail: 'on',    surface: 'feed', maxItems: 18 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'drawer', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'identity',        priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'primary-content', priority: 'primary', density: 'dense' },
        { id: 'right',   role: 'discovery-rail',  priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['feed', 'discovery', 'identity', 'navigation'],
      sharedDataHints:    ['discoveryFeed', 'activeMembers'],
    },
    recipes: {
      discovery_loop: {
        key: 'discovery_loop',
        label: 'Discovery Loop',
        displayName: 'Discovery Loop',
        userFacingName: 'Discovery Loop',
        archetypeKey: 'media_social',
        shellKind: 'discoveryLoop',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Discover',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'starter_loop_foundation',
        defaultVariant: 'feed_society',
        description: 'Media-first social loop with prompt-led posts, visible signal lanes, and a full-bleed discovery surface.',
        purpose: 'Turn a Media Social Verse into a transparent media loop with featured, fresh, prompt, signal, and tag lanes.',
        contentFamily: 'image_dominant',
        layoutFamily: 'masonry',
        focusMode: 'gallery',
        metadataPath: 'metadata.discoveryLoop',
        projectionKey: 'discoveryLoop',
        resourceScope: { scopeType: 'verse', scopeId: null },
        socialEngagementChrome: true,
        starterPackSlug: 'discovery-loop-starter-kit',
        modes: {
          loop: { label: 'Loop', densityDefault: 'compact', navigationSkin: 'lobby' },
        },
        defaultMode: 'loop',
        variants: {
          feed_society: {
            label: 'Feed Society',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'discover-led media world',
            defaultLane: 'discover',
            emphasis: 'Public media rhythm, tags, and community signals.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          creator_drop: {
            label: 'Creator Drop',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'owner-curated media drops',
            defaultLane: 'featured',
            emphasis: 'Owner-curated drops, prompt labels, and featured media.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          signal_room: {
            label: 'Signal Room',
            modes: ['loop'],
            defaultMode: 'loop',
            defaultStarter: 'starter_loop_foundation',
            visibilityPosture: 'public',
            starterMood: 'high-tempo media society',
            defaultLane: 'signals',
            emphasis: 'Community signal readouts and visible activity.',
            designDefaults: { palette: 'ocean', accent: '#3fe0c8', surface: 'midnight', density: 'compact', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'ocean', 'mono'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['compact', 'comfortable'],
          typography:     ['inter', 'system', 'mono_display'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#3fe0c8',
          accentSoft: 'rgba(63, 224, 200, 0.18)',
          bgBase: '#0a0a0f',
          bgRail: '#0f1118',
          bgStage: '#07070b',
          bgElevated: '#151820',
          hairline: 'rgba(238, 240, 247, 0.12)',
          textBase: '#eef0f7',
          textDim: 'rgba(238, 240, 247, 0.68)',
          textFaint: 'rgba(238, 240, 247, 0.42)',
          fontDisplay: '"Archivo", "Inter", system-ui, sans-serif',
          fontBody: '"Archivo", "Inter", system-ui, sans-serif',
          fontMono: '"Space Mono", "JetBrains Mono", ui-monospace, monospace',
          densityRow: '32px',
          densityRowTouch: '44px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'discoveryLoop', priority: 'primary', density: 'dense' },
          ],
          acceptedBlockRoles: ['discoveryLoop'],
          sharedDataHints: ['discoveryLoopPosts', 'loopLanes', 'resourceShelf', 'signalReadouts'],
        },
        primitiveBindings: {
          discoveryLoop: {
            recipeKey: 'discovery_loop',
            archetypeKey: 'media_social',
            workContentFamily: 'image_dominant',
            contentFamily: 'image_dominant',
            layoutFamily: 'masonry',
            focusMode: 'gallery',
            sort: 'latest',
            defaultSurface: 'feed',
            defaultSurfaceLabel: 'Discover',
            metadataPath: 'metadata.discoveryLoop',
            projectionKey: 'discoveryLoop',
            resourceScope: { scopeType: 'verse', scopeId: null },
            facets: ['lane', 'interestTags', 'tags', 'featured', 'pinned', 'prompt', 'mediaType'],
            lanes: [
              { key: 'discover', label: 'Discover', reason: 'Featured, fresh, prompt, signal, and tag facets.' },
              { key: 'featured', label: 'Featured', reason: 'Owner-featured and pinned media.' },
              { key: 'fresh', label: 'Fresh', reason: 'Newest visible posts in this loop.' },
              { key: 'prompt', label: 'Prompt', reason: 'Posts grouped by prompt and drop labels.' },
              { key: 'signals', label: 'Signals', reason: 'Visible community activity.' },
              { key: 'tags', label: 'Tags', reason: 'Tag and interest-tag filters.' },
            ],
            safeCopyLabels: {
              ranking: 'How this loop ranks',
              featured: 'Featured by owner',
              fresh: 'Fresh in this loop',
              prompt: 'Popular in this prompt',
              signals: 'Visible community signals',
            },
            endpoints: {
              feed: '/verses/feed',
              item: '/verses/feed/item',
              resources: '/verses/:id/resources',
            },
            features: {
              lanes: true,
              featuredPosts: true,
              pinnedPosts: true,
              promptLabels: true,
              dropLabels: true,
              tagFilters: true,
              resourceShelf: true,
              socialSignals: true,
              mediaFirstComposer: true,
              mediaDetail: true,
              setupStrip: true,
              transparentRanking: true,
              socialEngagementChrome: true,
              personalization: false,
              adaptiveSignals: false,
              mediaVectorFeatures: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: true,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: true,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          discovery: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
        },
        setupChecklist: [
          { key: 'add-loop-description', label: 'Add a loop description', hint: 'Tell members what kind of media belongs here.', intent: 'DISCOVERY_LOOP_EDIT_DESCRIPTION', phase: '3' },
          { key: 'add-first-media-post', label: 'Add your first media post', hint: 'Seed the loop with one visual post or captioned media post.', intent: 'DISCOVERY_LOOP_NEW_MEDIA_POST', phase: '3' },
          { key: 'choose-interest-tags', label: 'Choose interest tags', hint: 'Add tags that help members browse the loop.', intent: 'DISCOVERY_LOOP_MANAGE_TAGS', phase: '3' },
          { key: 'create-first-prompt-label', label: 'Create a prompt label', hint: 'Name the first prompt or drop label members can post into.', intent: 'DISCOVERY_LOOP_ADD_PROMPT_LABEL', phase: '3' },
          { key: 'feature-first-post', label: 'Feature a post', hint: 'Choose one post that should define the loop.', intent: 'DISCOVERY_LOOP_FEATURE_POST', phase: '3' },
          { key: 'add-first-resource', label: 'Add a resource', hint: 'Keep a guide, reference, or credit note in the Verse Library.', intent: 'OPEN_RESOURCE_CREATE', phase: '4' },
          { key: 'share-loop', label: 'Share the loop', hint: 'Copy a link to bring people into the loop.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          laneLabels: ['Discover', 'Featured', 'Fresh', 'Prompt', 'Signals', 'Tags'],
          promptIdeas: [
            { kind: 'prompt', label: 'Daily media prompt' },
            { kind: 'drop', label: 'Creator drop label' },
          ],
          resourceIdeas: [
            { kind: 'text', label: 'Loop brief' },
            { kind: 'link', label: 'Source or credit link' },
            { kind: 'text', label: 'Signal guide' },
          ],
        },
        starters: {
          starter_loop_foundation: {
            label: 'Loop Foundation',
            description: 'A transparent media loop starter with six lanes, setup tasks, and a planned Verse Library starter kit.',
            chatrooms: [],
            loopLanes: ['discover', 'featured', 'fresh', 'prompt', 'signals', 'tags'],
            starterPackSlug: 'discovery-loop-starter-kit',
            firstRunTasks: [
              { key: 'add-loop-description', label: 'Add a loop description', hint: 'Tell members what kind of media belongs here.', intent: 'DISCOVERY_LOOP_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-media-post', label: 'Add your first media post', hint: 'Seed the loop with one visual post or captioned media post.', intent: 'DISCOVERY_LOOP_NEW_MEDIA_POST', done: false },
              { key: 'choose-interest-tags', label: 'Choose interest tags', hint: 'Add tags that help members browse the loop.', intent: 'DISCOVERY_LOOP_MANAGE_TAGS', done: false },
              { key: 'create-first-prompt-label', label: 'Create a prompt label', hint: 'Name the first prompt or drop label members can post into.', intent: 'DISCOVERY_LOOP_ADD_PROMPT_LABEL', done: false },
              { key: 'feature-first-post', label: 'Feature a post', hint: 'Choose one post that should define the loop.', intent: 'DISCOVERY_LOOP_FEATURE_POST', done: false },
              { key: 'add-first-resource', label: 'Add a resource', hint: 'Keep a guide, reference, or credit note in the Verse Library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'share-loop', label: 'Share the loop', hint: 'Copy a link to bring people into the loop.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  boards_collections: {
    label: 'Boards / Collections',
    purpose: 'Collection-first board world with supporting feed context.',
    bestUse: 'Moodboards, archives, collection spaces, reference worlds.',
    defaultSurface: 'board',
    defaultStyleProfile: 'gallery',
    defaultTone: 'archival',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: true,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest', 'trending'],
    drawerPromoteTypes: ['settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: true,
      chat_room: false,
      discovery_rail: true,
      gathering: false,
    },
    feedRouteMode: 'boards_preview',
    messagesRouteMode: 'standard',
    boardRouteMode: 'immersive',
    contentPosture: 'collection-first',
    interactionModel: 'curation',
    feedEmphasis:        { emphasis: 'media',     mediaWeight: 0.7 },
    discoveryPosture:    { rail: 'auto',  surface: 'side', maxItems: 8 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: true },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'drawer', primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'board' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'navigation',      priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'board-canvas',    priority: 'primary', density: 'normal' },
        { id: 'right',   role: 'collection-meta', priority: 'sub',     density: 'normal' },
      ],
      acceptedBlockRoles: ['board', 'identity', 'navigation', 'feed'],
      sharedDataHints:    ['boardIndex', 'collectionStats'],
    },
    recipes: {
      collection_atlas: {
        key: 'collection_atlas',
        label: 'Collection Atlas',
        displayName: 'Collection Atlas',
        userFacingName: 'Collection Atlas',
        archetypeKey: 'boards_collections',
        shellKind: 'collectionAtlas',
        defaultSurfaceKey: 'board',
        defaultSurfaceLabel: 'Atlas',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'moodboard_studio',
        defaultVariant: 'moodboard_studio',
        description: 'A source-aware atlas of references, notes, links, files, and visual material.',
        purpose: 'Turn a Collection Verse into a curated map of entries, sections, and sources.',
        contentFamily: 'text_image',
        layoutFamily: 'masonry',
        focusMode: 'contextual',
        metadataPath: 'metadata.collectionAtlas',
        projectionKey: 'collectionAtlas',
        resourceScope: { scopeType: 'verse', scopeId: null },
        socialEngagementChrome: false,
        modes: {
          atlas: { label: 'Atlas', densityDefault: 'comfortable', navigationSkin: 'lobby' },
        },
        defaultMode: 'atlas',
        variants: {
          moodboard_studio: {
            label: 'Moodboard Studio',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'moodboard_studio',
            visibilityPosture: 'public',
            starterMood: 'visual source table',
            intent: 'Visual inspiration, materials, palettes, spatial references, style boards.',
            sectionPresets: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            libraryLabel: 'Studio Sources',
            designDefaults: { palette: 'mono', accent: '#5aa87a', surface: 'slate', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          reference_library: {
            label: 'Reference Library',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'reference_library',
            visibilityPosture: 'public',
            starterMood: 'durable source shelf',
            intent: 'Durable source collections, PDFs, links, people, places, terms.',
            sectionPresets: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            libraryLabel: 'Reference Library',
            designDefaults: { palette: 'mono', accent: '#c08b45', surface: 'dark', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
          research_collection: {
            label: 'Research Collection',
            modes: ['atlas'],
            defaultMode: 'atlas',
            defaultStarter: 'research_collection',
            visibilityPosture: 'unlisted',
            starterMood: 'evidence and decisions',
            intent: 'Evidence, decisions, notes, examples, field captures, leads.',
            sectionPresets: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
            libraryLabel: 'Research Sources',
            designDefaults: { palette: 'ocean', accent: '#4e8c73', surface: 'midnight', density: 'comfortable', typography: 'inter', navigationSkin: 'lobby', emptyState: 'minimal' },
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono', 'ocean'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#5aa87a',
          accentSoft: 'rgba(90, 168, 122, 0.18)',
          bgBase: '#0f1512',
          bgRail: '#141b17',
          bgStage: '#17201b',
          bgElevated: '#202921',
          hairline: 'rgba(232, 228, 214, 0.12)',
          textBase: '#e8e4d6',
          textDim: 'rgba(232, 228, 214, 0.68)',
          textFaint: 'rgba(232, 228, 214, 0.44)',
          fontDisplay: '"Source Serif Pro", Georgia, serif',
          fontBody: '"Inter", system-ui, -apple-system, sans-serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '36px',
          densityRowTouch: '48px',
          radiusRow: '6px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'collectionAtlas', priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['collectionAtlas'],
          sharedDataHints: ['collectionAtlasEntries', 'sectionPresets', 'sourceLibrary'],
        },
        primitiveBindings: {
          collectionAtlas: {
            recipeKey: 'collection_atlas',
            archetypeKey: 'boards_collections',
            workContentFamily: 'text_image',
            contentFamily: 'text_image',
            layoutFamily: 'masonry',
            focusMode: 'contextual',
            sort: 'latest',
            defaultSurface: 'board',
            metadataPath: 'metadata.collectionAtlas',
            projectionKey: 'collectionAtlas',
            resourceScope: { scopeType: 'verse', scopeId: null },
            facets: ['section', 'tags', 'featured', 'pinned'],
            sourceLibrary: { enabled: true },
            features: {
              featuredEntries: true,
              pinnedEntries: true,
              sectionFilters: true,
              tagFilters: true,
              sourceShelf: true,
              savedImport: false,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: true,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
        },
        setupChecklist: [
          { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', phase: '3' },
          { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', phase: '3' },
          { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', phase: '3' },
          { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', phase: '4' },
          { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', phase: '3' },
          { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', phase: '4' },
          { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          sectionPresets: {
            moodboard_studio: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            reference_library: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            research_collection: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
          },
          sourceIdeas: [
            { kind: 'link', label: 'Source link' },
            { kind: 'pdf', label: 'Reference PDF' },
            { kind: 'image', label: 'Visual reference' },
            { kind: 'text', label: 'Source note' },
            { kind: 'file', label: 'Supporting file' },
          ],
          entryIdeas: [
            { kind: 'note', label: 'Annotated note' },
            { kind: 'link', label: 'Sourced link' },
            { kind: 'image', label: 'Visual entry' },
            { kind: 'reference', label: 'Reference card' },
          ],
        },
        starters: {
          moodboard_studio: {
            label: 'Moodboard Studio',
            description: 'A visual source table for palettes, textures, shapes, scenes, and references.',
            chatrooms: [],
            sectionPresets: ['Palette', 'Texture', 'Shape', 'Scenes', 'References'],
            libraryLabel: 'Studio Sources',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          reference_library: {
            label: 'Reference Library',
            description: 'A durable source collection for sources, people, places, terms, and open questions.',
            chatrooms: [],
            sectionPresets: ['Sources', 'People', 'Places', 'Terms', 'Open Questions'],
            libraryLabel: 'Reference Library',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          research_collection: {
            label: 'Research Collection',
            description: 'A research atlas for evidence, notes, papers, leads, and decisions.',
            chatrooms: [],
            sectionPresets: ['Evidence', 'Notes', 'Papers', 'Leads', 'Decisions'],
            libraryLabel: 'Research Sources',
            firstRunTasks: [
              { key: 'add-atlas-description', label: 'Add an atlas description', hint: 'Describe what this atlas collects and why.', intent: 'COLLECTION_ATLAS_EDIT_DESCRIPTION', done: false },
              { key: 'add-first-entry', label: 'Add your first entry', hint: 'Add a sourced note, link, file, or visual reference.', intent: 'COLLECTION_ATLAS_NEW_ENTRY', done: false },
              { key: 'create-first-section', label: 'Create your first section', hint: 'Name the first region of the atlas.', intent: 'COLLECTION_ATLAS_MANAGE_SECTIONS', done: false },
              { key: 'add-first-source', label: 'Add your first source', hint: 'Add a link, file, PDF, image, or note to the source library.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'pin-or-feature-entry', label: 'Pin or feature an entry', hint: 'Choose an entry that should stay easy to find.', intent: 'COLLECTION_ATLAS_FEATURE_ENTRY', done: false },
              { key: 'import-starter-kit', label: 'Import starter materials', hint: 'Bring in starter source material when packs are available.', intent: 'COLLECTION_ATLAS_IMPORT_STARTER', done: false },
              { key: 'share-atlas', label: 'Share the atlas', hint: 'Copy a link to invite people into the atlas.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  chat_community: {
    label: 'Chat Community',
    purpose: 'Conversation-first community world centered on rooms.',
    bestUse: 'Communities, crews, server-like member spaces.',
    defaultSurface: 'messages',
    defaultStyleProfile: 'dense_command',
    defaultTone: 'electric',
    defaultLayoutPreset: 'three_region',
    defaultNavbarPreset: 'control',
    defaultUseDrawer: true,
    defaultFeedFamily: 'text_image',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest'],
    drawerPromoteTypes: ['inbox', 'settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: false,
      chat_room: true,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'community_feed',
    messagesRouteMode: 'community_panel',
    boardRouteMode: 'compact',
    contentPosture: 'conversation-first',
    interactionModel: 'rooms',
    feedEmphasis:        { emphasis: 'text',      mediaWeight: 0.3 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'recent',  allowMemberSort: true },
    conversationPosture: { posture: 'primary',   surfacingPolicy: 'inline', primaryRoom: null },
    onboardingPosture:   { posture: 'guided',     requireBio: false, defaultLanding: 'messages' },
    regionPolicy: {
      shape: 'three_region',
      regions: [
        { id: 'left',    role: 'room-list',       priority: 'sub',     density: 'compact' },
        { id: 'center',  role: 'conversation',    priority: 'primary', density: 'dense' },
        { id: 'right',   role: 'member-list',     priority: 'sub',     density: 'compact' },
      ],
      acceptedBlockRoles: ['chat', 'navigation', 'identity', 'members'],
      sharedDataHints:    ['activeRoom', 'presenceMap'],
    },
    // PHASE 11UX — Recipe overlay table. Each entry replaces the archetype's
    // base regionPolicy + supplies starter structure (chatrooms/channels)
    // and recipe-specific behavior policy hints. Compiler reads this when
    // builderConfig.recipe matches an entry id; unknown ids fall back to
    // the base archetype policy with a warning.
    recipes: {
      channel_hub: {
        label: 'Room Network (Channel Hub)',
        userFacingName: 'Room Network',
        defaultStarter: 'topic_network',
        // PHASE 11UX Phase 3 — Scale modes. Each entry is a posture, not
        // a different recipe. Mode affects density, suggested cluster size,
        // navigation skin defaults, and which variants fit "well". Mode is
        // structural — owners cannot toggle it like a setting.
        modes: {
          small:  { label: 'One Room World',  densityDefault: 'comfortable', navigationSkin: 'rails',       maxStarterChannels: 4  },
          medium: { label: 'Managed Club',    densityDefault: 'compact',     navigationSkin: 'rails',       maxStarterChannels: 12 },
          large:  { label: 'Room Network',    densityDefault: 'compact',     navigationSkin: 'rails-dense', maxStarterChannels: 30 },
        },
        defaultMode: 'large',
        // PHASE 11UX Phase 3 — Variants. Each variant is a community
        // archetype that lives on top of the recipe — same chat-community
        // engine, distinct posture, defaults, and design hints. Variants
        // declare:
        //   modes:               which scale modes they fit (referenced from `modes`)
        //   defaultMode:         the mode emitted if owner doesn't pick one
        //   defaultStarter:      the starter to use for this variant
        //   visibilityPosture:   public | private | invite_only (default for the variant)
        //   designDefaults:      design tokens applied if no owner profile
        //   suggestedCluster:    additional suggested channels added on top of starter's
        variants: {
          public_community: {
            label: 'Public Community',
            modes: ['large', 'medium'],
            defaultMode: 'large',
            defaultStarter: 'topic_network',
            visibilityPosture: 'public',
            // Channel Hub v2 — distinct visual posture per variant so two
            // Verses on the same recipe still feel like different products.
            // Public Community: Rora teal accents on midnight, dense rails.
            designDefaults: { palette: 'rora_teal', surface: 'midnight', density: 'compact', typography: 'inter', railStyle: 'hairline', channelRowStyle: 'rounded', memberRailStyle: 'list', navigationSkin: 'rails' },
            suggestedCluster: [
              { slug: 'planning',     kind: 'text', reason: 'Coordinate events.' },
              { slug: 'feedback',     kind: 'text', reason: 'Hear from your members.' },
            ],
            channelHubAccount: {
              style: 'creator_card',
              optionalFields: ['banner', 'bio', 'links'],
              allowedAccountStyles: ['creator_card', 'discord_compact'],
            },
          },
          private_club: {
            label: 'Private Club',
            modes: ['medium', 'small'],
            defaultMode: 'medium',
            defaultStarter: 'staff_and_stage',
            visibilityPosture: 'invite_only',
            // Private Club: soft violet on dawn, comfortable top tabs.
            designDefaults: { palette: 'violet', surface: 'dawn', density: 'comfortable', typography: 'serif', railStyle: 'elevated', channelRowStyle: 'rounded', memberRailStyle: 'list', navigationSkin: 'top-tabs' },
            suggestedCluster: [
              { slug: 'lounge',       kind: 'text', reason: 'A slower-paced room for members.' },
            ],
            channelHubAccount: {
              style: 'private_club_card',
              optionalFields: ['bio', 'links'],
              allowedAccountStyles: ['private_club_card', 'discord_compact'],
            },
          },
          creator_fan_hub: {
            label: 'Creator/Fan Hub',
            modes: ['large', 'medium'],
            defaultMode: 'large',
            defaultStarter: 'topic_network',
            visibilityPosture: 'public',
            // Creator/Fan Hub: warm ember accent on midnight, channel pills.
            designDefaults: { palette: 'ember', surface: 'midnight', density: 'compact', typography: 'inter', railStyle: 'elevated', channelRowStyle: 'tag', memberRailStyle: 'grid', navigationSkin: 'channel-pills' },
            suggestedCluster: [
              { slug: 'announcements-extra', kind: 'announcements', reason: 'Drop a second announcement channel for big news.' },
              { slug: 'fan-art',             kind: 'media',         reason: 'A channel for fan submissions.' },
            ],
            channelHubAccount: {
              style: 'creator_card',
              optionalFields: ['banner', 'bio', 'links'],
              allowedAccountStyles: ['creator_card'],
            },
          },
          friend_group: {
            label: 'Friend Group',
            modes: ['small'],
            defaultMode: 'small',
            defaultStarter: 'cozy_crew',
            visibilityPosture: 'invite_only',
            // Friend Group: ocean accent on dim, spacious bottom tabs.
            designDefaults: { palette: 'ocean', surface: 'dim', density: 'spacious', typography: 'inter', railStyle: 'flat', channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'bottom-tabs' },
            suggestedCluster: [
              { slug: 'plans', kind: 'text', reason: 'Pick a time to meet.' },
            ],
            channelHubAccount: {
              style: 'discord_compact',
              optionalFields: [],
              allowedAccountStyles: ['discord_compact'],
            },
          },
          study_project_group: {
            label: 'Study / Project Group',
            modes: ['medium', 'small'],
            defaultMode: 'medium',
            defaultStarter: 'staff_and_stage',
            visibilityPosture: 'invite_only',
            // Study / Project Group: monochrome mono-typed slate, dense rails.
            designDefaults: { palette: 'mono', surface: 'slate', density: 'compact', typography: 'mono_display', railStyle: 'hairline', channelRowStyle: 'minimal', memberRailStyle: 'initials', navigationSkin: 'rails-dense' },
            suggestedCluster: [
              { slug: 'resources', kind: 'text', reason: 'Drop links and references.' },
              { slug: 'questions', kind: 'text', reason: 'Ask the group anything.' },
            ],
            channelHubAccount: {
              style: 'workspace_compact',
              optionalFields: ['bio'],
              allowedAccountStyles: ['workspace_compact', 'discord_compact'],
            },
          },
        },
        defaultVariant: 'public_community',
        // PHASE 11UX Phase 3 — Design controls the recipe exposes for
        // per-Verse override. The compiler validates owner `designProfile`
        // against this allow-list. Unknown controls are dropped with a
        // warning so a bad input never breaks the runtime contract.
        allowedDesignControls: {
          palette:         ['none_black', 'rora_teal', 'sunset', 'violet', 'mono', 'ocean', 'ember'],
          accent:          { type: 'hex' },
          surface:         ['void', 'dark', 'midnight', 'slate', 'dim', 'dawn'],
          density:         ['compact', 'comfortable', 'spacious'],
          typography:      ['system', 'inter', 'serif', 'mono_display'],
          railStyle:       ['flat', 'hairline', 'elevated'],
          channelRowStyle: ['rounded', 'minimal', 'tag'],
          memberRailStyle: ['list', 'grid', 'initials'],
          navigationSkin:  ['rails', 'rails-dense'],
          banner:          { type: 'url' },
          // Channel Hub subaccount card style. Owner can swap within the
          // variant's allowedAccountStyles via the Design sheet. Compiler
          // drops the override if it isn't permitted by the active variant.
          accountStyle:    ['discord_compact', 'creator_card', 'private_club_card', 'workspace_compact', 'anonymous_compact'],
        },
        regionPolicy: {
          shape: 'four_region_chat',
          regions: [
            { id: 'topbar', role: 'verse-strip',    priority: 'always',  density: 'compact' },
            { id: 'rail',   role: 'chatroom-rail',  priority: 'sub',     density: 'compact' },
            { id: 'left',   role: 'channel-list',   priority: 'sub',     density: 'compact' },
            { id: 'center', role: 'conversation',   priority: 'primary', density: 'dense' },
            { id: 'right',  role: 'member-list',    priority: 'sub',     density: 'compact' },
          ],
          acceptedBlockRoles: [
            'verseStrip', 'chatroomRail', 'channelList', 'channelStage',
            'memberList', 'pinnedRules', 'ownerSetup', 'suggestedChannels',
          ],
          sharedDataHints: [
            'activeChatroom', 'activeChannel', 'presenceMap',
            'restrictionMap', 'suggestedChannels', 'supportState',
          ],
        },
        // Recipe-bound behavior policy hints (folded into the manifest).
        chatPresence: { pollMs: 2500, heartbeatMs: 30000 },
        chatUnread:   { mode: 'lastReadAt', perChannel: true, perChatroomMute: true, perVerseMute: true },
        chatInvite:   { defaultExpirySec: 7 * 24 * 60 * 60, allowOwnerToggleNeverExpire: true },
        // Starter structures emitted into manifest.recipe.starterStructure.
        // Each starter declares chatrooms[].slug + channels per chatroom.
        // Channel keys composite with the room slug to bridge the
        // verse → chatrooms → channels hierarchy onto the existing
        // (verseType, channelKey) chat backend without a schema migration.
        // Documented tradeoff: composite-key bridge for v1; promotion to a
        // dedicated `verse_chat_channels` table is tracked in the
        // implementation report.
        starters: {
          cozy_crew: {
            label: 'Cozy Crew',
            description: 'Single room, single channel — perfect for tight crews.',
            chatrooms: [
              {
                slug: 'main', name: 'Main', glyph: 'M', accent: '#7c5cff',
                topic: 'The home room for everyone.',
                channels: [
                  { slug: 'general', name: 'general', kind: 'text', topic: 'Talk about anything.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
            ],
            suggestedChannels: [
              { slug: 'introductions', kind: 'text', reason: 'Help newcomers say hi.' },
            ],
          },
          topic_network: {
            label: 'Topic Network',
            description: 'Multi-room topic network with welcome, community, and media rooms.',
            chatrooms: [
              {
                slug: 'welcome', name: 'Welcome', glyph: 'W', accent: '#7c5cff',
                topic: 'Land here first.',
                channels: [
                  { slug: 'start-here',    name: 'start-here',    kind: 'text',          topic: 'Get oriented.',       writePolicy: 'owner',    readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'announcements', name: 'announcements', kind: 'announcements', topic: 'Owner posts only.',   writePolicy: 'owner',    readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'rules',         name: 'rules',         kind: 'rules',         topic: 'Read before posting.', writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                ],
              },
              {
                slug: 'community', name: 'Community', glyph: 'C', accent: '#3aa9ff',
                topic: 'Daily community life.',
                channels: [
                  { slug: 'general',        name: 'general',        kind: 'text', topic: 'Open chat.',          writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                  { slug: 'introductions',  name: 'introductions',  kind: 'text', topic: 'Say hi.',             writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                  { slug: 'questions',      name: 'questions',      kind: 'text', topic: 'Ask anything.',       writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
              {
                slug: 'media', name: 'Media', glyph: 'D', accent: '#ff6b9a',
                topic: 'Drops, art, links.',
                channels: [
                  { slug: 'drops', name: 'drops', kind: 'media', topic: 'Share things.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
            ],
            suggestedChannels: [
              { slug: 'planning',  kind: 'text', reason: 'Coordinate events.' },
              { slug: 'feedback',  kind: 'text', reason: 'Give the owner signal.' },
            ],
          },
          staff_and_stage: {
            label: 'Staff and Stage',
            description: 'Adds a private staff room and mod-log on top of the topic network.',
            chatrooms: [
              {
                slug: 'welcome', name: 'Welcome', glyph: 'W', accent: '#7c5cff',
                topic: 'Land here first.',
                channels: [
                  { slug: 'start-here',    name: 'start-here',    kind: 'text',          topic: 'Get oriented.',     writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                  { slug: 'announcements', name: 'announcements', kind: 'announcements', topic: 'Owner posts only.', writePolicy: 'owner',   readPolicy: 'members', postingMode: 'announcements' },
                ],
              },
              {
                slug: 'community', name: 'Community', glyph: 'C', accent: '#3aa9ff',
                topic: 'Daily community life.',
                channels: [
                  { slug: 'general', name: 'general', kind: 'text', topic: 'Open chat.', writePolicy: 'members', readPolicy: 'members', postingMode: 'free' },
                ],
              },
              {
                slug: 'staff', name: 'Staff', glyph: 'S', accent: '#ffb347',
                topic: 'Private staff room.', isPrivate: true, rolePolicy: 'mod',
                channels: [
                  { slug: 'planning', name: 'planning', kind: 'text', topic: 'Behind the scenes.', writePolicy: 'mod', readPolicy: 'mod', postingMode: 'free' },
                  { slug: 'mod-log',  name: 'mod-log',  kind: 'text', topic: 'Audit trail.',       writePolicy: 'mod', readPolicy: 'mod', postingMode: 'free' },
                ],
              },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  editorial_journal: {
    label: 'Editorial / Journal',
    purpose: 'Reader-first publishing world with slower, cleaner rhythm.',
    bestUse: 'Journals, magazines, essays, publishing spaces.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'editorial',
    defaultTone: 'intimate',
    defaultLayoutPreset: 'one_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: false,
    defaultFeedFamily: 'text_only',
    defaultFeedSort: 'latest',
    allowedSorts: ['latest'],
    drawerPromoteTypes: ['settings', 'profile', 'exit'],
    defaultFeatures: {
      boards: false,
      chat_room: false,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'editorial',
    messagesRouteMode: 'standard',
    boardRouteMode: 'compact',
    contentPosture: 'publishing-first',
    interactionModel: 'reading',
    feedEmphasis:        { emphasis: 'editorial', mediaWeight: 0.2 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'route',  primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: true,  defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'one_region',
      regions: [
        { id: 'center',  role: 'reader',          priority: 'primary', density: 'comfortable' },
      ],
      acceptedBlockRoles: ['feed', 'identity'],
      sharedDataHints:    ['publicationIndex'],
    },
    recipes: {
      reader: {
        key: 'reader',
        label: 'Reader',
        displayName: 'Reader',
        userFacingName: 'Reader',
        archetypeKey: 'editorial_journal',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'Archive',
        defaultNavigationModel: 'lobby',
        defaultStarter: 'research_archive',
        defaultVariant: 'research_archive',
        description: 'A quiet publishing archive for essays, papers, PDFs, references, and author-backed writing.',
        purpose: 'Turn an Editorial Verse into a durable reading room and reference archive.',
        modes: {
          archive: { label: 'Archive', densityDefault: 'comfortable', navigationSkin: 'lobby' },
        },
        defaultMode: 'archive',
        variants: {
          research_archive: {
            label: 'Research Archive',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'research_archive',
            visibilityPosture: 'public',
            starterMood: 'source-backed research',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'dark', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
          },
          independent_journal: {
            label: 'Independent Journal',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'independent_journal',
            visibilityPosture: 'public',
            starterMood: 'essay-led publication',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'midnight', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
          },
          project_archive: {
            label: 'Project Archive',
            modes: ['archive'],
            defaultMode: 'archive',
            defaultStarter: 'project_archive',
            visibilityPosture: 'unlisted',
            starterMood: 'documentation shelf',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'slate', density: 'comfortable', typography: 'serif', navigationSkin: 'lobby', emptyState: 'minimal' },
            readerTopics: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono', 'ember'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['lobby'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#c2a35e',
          accentSoft: 'rgba(194, 163, 94, 0.18)',
          bgBase: '#0a0908',
          bgRail: '#100e0c',
          bgStage: '#100e0c',
          bgElevated: '#16130f',
          hairline: 'rgba(241, 236, 224, 0.10)',
          textBase: '#f1ece0',
          textDim: 'rgba(241, 236, 224, 0.68)',
          textFaint: 'rgba(241, 236, 224, 0.42)',
          fontDisplay: '"Cormorant Garamond", Georgia, serif',
          fontBody: '"Spectral", Georgia, serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '36px',
          densityRowTouch: '48px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'reader', priority: 'primary', density: 'comfortable' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'ownerSetup', 'readerArchive'],
          sharedDataHints: ['publicationIndex', 'readerTopics', 'referenceShelf'],
        },
        primitiveBindings: {
          readerArchive: {
            workContentFamily: 'text_only',
            layoutFamily: 'column',
            focusMode: 'reader',
            sort: 'latest',
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.reader',
            features: {
              latestWork: true,
              featuredWorks: true,
              topicFilters: true,
              referenceShelf: true,
              authorStrip: true,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: true,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
        },
        setupChecklist: [
          { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', phase: '3' },
          { key: 'choose-topics', label: 'Choose topics', hint: 'Start with a few categories so the archive feels organized.', intent: 'OPEN_READER_TOPICS', phase: '3' },
          { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', phase: '3' },
          { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', phase: '3' },
          { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', phase: '3' },
          { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', phase: '3' },
        ],
        suggestedObjects: {
          topicPresets: {
            research_archive: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
            independent_journal: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
            project_archive: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
          },
          referenceIdeas: [
            { kind: 'pdf', label: 'A source PDF' },
            { kind: 'link', label: 'A source link' },
            { kind: 'text', label: 'A source note' },
            { kind: 'file', label: 'A supporting file' },
          ],
          workIdeas: [
            { kind: 'essay', label: 'Essay' },
            { kind: 'paper', label: 'Paper entry' },
            { kind: 'note', label: 'Field note' },
            { kind: 'record', label: 'Archive record' },
          ],
        },
        starters: {
          research_archive: {
            label: 'Research Archive',
            description: 'A source-backed archive for papers, notes, literature, and reports.',
            chatrooms: [],
            readerTopics: ['Papers', 'Sources', 'Notes', 'Literature', 'Reports'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', done: false },
              { key: 'choose-topics', label: 'Choose topics', hint: 'Start with a few categories so the archive feels organized.', intent: 'OPEN_READER_TOPICS', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          independent_journal: {
            label: 'Independent Journal',
            description: 'A quiet journal starter for essays, letters, reviews, field notes, and updates.',
            chatrooms: [],
            readerTopics: ['Essays', 'Letters', 'Reviews', 'Field Notes', 'Updates'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', done: false },
              { key: 'choose-topics', label: 'Choose topics', hint: 'Start with a few categories so the archive feels organized.', intent: 'OPEN_READER_TOPICS', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
          project_archive: {
            label: 'Project Archive',
            description: 'A documentation archive starter for decisions, references, reports, and changelog entries.',
            chatrooms: [],
            readerTopics: ['Documentation', 'Decisions', 'References', 'Reports', 'Changelog'],
            firstRunTasks: [
              { key: 'add-archive-description', label: 'Add archive description', hint: 'Tell readers what this archive preserves or publishes.', intent: 'OPEN_READER_ARCHIVE_SETTINGS', done: false },
              { key: 'choose-topics', label: 'Choose topics', hint: 'Start with a few categories so the archive feels organized.', intent: 'OPEN_READER_TOPICS', done: false },
              { key: 'publish-first-work', label: 'Publish first work', hint: 'Add the first essay, paper entry, note, or archive record.', intent: 'OPEN_READER_WORK_COMPOSER', done: false },
              { key: 'add-first-reference', label: 'Add first reference', hint: 'Add a PDF, source link, text note, or file to the Reference Shelf.', intent: 'OPEN_RESOURCE_CREATE', done: false },
              { key: 'feature-work', label: 'Feature an important work', hint: 'Pin a work that should define the archive.', intent: 'OPEN_READER_FEATURE_PICKER', done: false },
              { key: 'share-reader', label: 'Share Reader', hint: 'Copy a link to invite readers into the archive.', intent: 'OPEN_SHARE_SHEET', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
  gallery_showcase: {
    label: 'Gallery / Showcase',
    purpose: 'Showcase-first visual verse with roomy presentation.',
    bestUse: 'Portfolios, galleries, visual showcases, archives.',
    defaultSurface: 'feed',
    defaultStyleProfile: 'minimal',
    defaultTone: 'intimate',
    defaultLayoutPreset: 'one_region',
    defaultNavbarPreset: 'quiet',
    defaultUseDrawer: false,
    defaultFeedFamily: 'image_dominant',
    defaultFeedSort: 'trending',
    allowedSorts: ['trending', 'latest'],
    drawerPromoteTypes: ['profile', 'settings', 'exit'],
    defaultFeatures: {
      // Showcase Wall groups Works by a bounded `series` FACET on each Work.
      // There is no Set/board entity, no Set CRUD, ordering, ownership, archive
      // or permissions, and the one-region full-bleed wall exposes no board
      // surface at all — so declaring `boards` here advertised a lifecycle the
      // recipe has never implemented. It is now false: the manifest capability
      // matches the product.
      boards: false,
      chat_room: false,
      discovery_rail: false,
      gathering: false,
    },
    feedRouteMode: 'gallery',
    messagesRouteMode: 'standard',
    boardRouteMode: 'immersive',
    contentPosture: 'showcase-first',
    interactionModel: 'showcase',
    feedEmphasis:        { emphasis: 'media',     mediaWeight: 0.9 },
    discoveryPosture:    { rail: 'off',   surface: 'feed', maxItems: 0 },
    boardOrdering:       { defaultOrder: 'curated', allowMemberSort: false },
    conversationPosture: { posture: 'auxiliary', surfacingPolicy: 'route',  primaryRoom: null },
    onboardingPosture:   { posture: 'lightweight', requireBio: false, defaultLanding: 'feed' },
    regionPolicy: {
      shape: 'one_region',
      regions: [
        { id: 'center',  role: 'gallery',         priority: 'primary', density: 'comfortable' },
      ],
      acceptedBlockRoles: ['feed', 'board', 'identity'],
      sharedDataHints:    ['galleryIndex'],
    },
    recipes: {
      showcase_wall: {
        key: 'showcase_wall',
        label: 'Showcase Wall',
        displayName: 'Showcase Wall',
        userFacingName: 'Showcase Wall',
        archetypeKey: 'gallery_showcase',
        shellKind: 'showcaseWall',
        defaultSurfaceKey: 'feed',
        defaultSurfaceLabel: 'The Wall',
        defaultNavigationModel: 'gallery-spine',
        defaultStarter: 'starter_portfolio_wall',
        defaultVariant: 'artist_portfolio',
        description: 'A gallery wall for presenting visual work with context, not a feed for posting images.',
        purpose: 'Turn a Gallery Verse into a calm wall of framed works, statements, sets, and materials.',
        modes: {
          wall: { label: 'Wall', densityDefault: 'spacious', navigationSkin: 'gallery-spine' },
        },
        defaultMode: 'wall',
        variants: {
          artist_portfolio: {
            label: 'Artist Portfolio',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_portfolio_wall',
            visibilityPosture: 'public',
            starterMood: 'portfolio wall',
            materialsLabel: 'Press Kit',
            designDefaults: { palette: 'mono', accent: '#cf4a3a', surface: 'dark', density: 'spacious', typography: 'serif', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Featured', 'Works', 'Series', 'Materials'],
          },
          studio_lookbook: {
            label: 'Studio Lookbook',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_studio_lookbook',
            visibilityPosture: 'public',
            starterMood: 'studio lookbook',
            materialsLabel: 'Studio Materials',
            designDefaults: { palette: 'mono', accent: '#9fb2c9', surface: 'slate', density: 'spacious', typography: 'inter', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Projects', 'Sets', 'Credits', 'Materials'],
          },
          exhibition_wall: {
            label: 'Exhibition Wall',
            modes: ['wall'],
            defaultMode: 'wall',
            defaultStarter: 'starter_exhibit_wall',
            visibilityPosture: 'public',
            starterMood: 'exhibition wall',
            materialsLabel: 'Exhibit Materials',
            designDefaults: { palette: 'mono', accent: '#c2a35e', surface: 'midnight', density: 'spacious', typography: 'serif', navigationSkin: 'gallery-spine', emptyState: 'minimal' },
            showcaseTopics: ['Statement', 'Works', 'Sequence', 'Materials'],
          },
        },
        allowedDesignControls: {
          palette:        ['none_black', 'mono'],
          accent:         { type: 'hex' },
          surface:        ['dark', 'midnight', 'slate'],
          density:        ['comfortable', 'spacious'],
          typography:     ['inter', 'serif', 'system'],
          navigationSkin: ['gallery-spine'],
          emptyState:     ['minimal'],
          banner:         { type: 'url' },
        },
        themeTokens: {
          accent: '#cf4a3a',
          accentSoft: 'rgba(207, 74, 58, 0.16)',
          bgBase: '#0b0b0d',
          bgRail: '#111115',
          bgStage: '#17171b',
          bgElevated: '#202126',
          hairline: 'rgba(236, 235, 230, 0.12)',
          textBase: '#ecebe6',
          textDim: 'rgba(236, 235, 230, 0.70)',
          textFaint: 'rgba(236, 235, 230, 0.44)',
          fontDisplay: '"Space Grotesk", "Inter", system-ui, sans-serif',
          fontBody: '"Spectral", Georgia, serif',
          fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
          densityRow: '40px',
          densityRowTouch: '48px',
          radiusRow: '8px',
          radiusGlyph: '8px',
        },
        regionPolicy: {
          shape: 'one_region',
          regions: [
            { id: 'center', role: 'showcase', priority: 'primary', density: 'spacious' },
          ],
          acceptedBlockRoles: ['verseIdentity', 'ownerSetup', 'showcaseWall'],
          sharedDataHints: ['showcaseWorks', 'showcaseSeries', 'materialsShelf'],
        },
        primitiveBindings: {
          showcaseWall: {
            workContentFamily: 'image_dominant',
            layoutFamily: 'masonry',
            focusMode: 'gallery',
            sort: 'latest',
            resourceScope: { scopeType: 'verse', scopeId: null },
            metadataPath: 'metadata.showcase',
            facets: ['featured', 'series', 'latest'],
            materialsShelf: true,
            features: {
              featuredWorks: true,
              seriesFilters: true,
              materialsShelf: true,
              artistStrip: true,
              socialEngagementChrome: false,
            },
          },
        },
        commandPanelCapabilities: {
          navigation: true,
          communication: false,
          resources: true,
          recipe: true,
          owner: true,
          moderation: true,
          support: true,
          stats: true,
          design: true,
          setup: true,
          verse: true,
          diagnostics: true,
          rooms: false,
          channels: false,
          chat: false,
          gathering: false,
          discovery: false,
        },
        setupChecklist: [
          { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', phase: '3' },
          { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', phase: '3' },
          { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', phase: '3' },
          { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', phase: '3' },
          { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', phase: '4' },
          { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', phase: '4' },
          { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', phase: '3' },
        ],
        suggestedObjects: {
          seriesIdeas: [
            { kind: 'series', label: 'Featured Works' },
            { kind: 'series', label: 'Recent Studies' },
            { kind: 'series', label: 'Available Materials' },
          ],
          materialIdeas: [
            { kind: 'pdf', label: 'Press note' },
            { kind: 'link', label: 'Portfolio link' },
            { kind: 'text', label: 'Credits note' },
            { kind: 'file', label: 'Lookbook file' },
          ],
          workIdeas: [
            { kind: 'image', label: 'Framed work' },
            { kind: 'image', label: 'Featured piece' },
            { kind: 'image', label: 'Series entry' },
          ],
        },
        starters: {
          starter_portfolio_wall: {
            label: 'Portfolio Wall',
            description: 'A portfolio starter for featured works, statement, press kit, and series.',
            chatrooms: [],
            showcaseTopics: ['Featured', 'Works', 'Series', 'Materials'],
            materialsLabel: 'Press Kit',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', done: false },
            ],
            suggestedChannels: [],
          },
          starter_studio_lookbook: {
            label: 'Studio Lookbook',
            description: 'A studio starter for project series, client credits, lookbook materials, and sets.',
            chatrooms: [],
            showcaseTopics: ['Projects', 'Sets', 'Credits', 'Materials'],
            materialsLabel: 'Studio Materials',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', done: false },
            ],
            suggestedChannels: [],
          },
          starter_exhibit_wall: {
            label: 'Exhibition Wall',
            description: 'An exhibition starter for a wall statement, sequence, featured piece, and exhibit materials.',
            chatrooms: [],
            showcaseTopics: ['Statement', 'Works', 'Sequence', 'Materials'],
            materialsLabel: 'Exhibit Materials',
            firstRunTasks: [
              { key: 'add-wall-statement', label: 'Add a wall statement', hint: 'Tell visitors what this wall presents.', intent: 'SHOWCASE_EDIT_STATEMENT', done: false },
              { key: 'publish-first-work', label: 'Publish your first work', hint: 'Add an image work with a title and statement.', intent: 'SHOWCASE_NEW_WORK', done: false },
              { key: 'add-work-details', label: 'Add work details', hint: 'Add medium, year, credits, or process notes.', intent: 'SHOWCASE_EDIT_WORK', done: false },
              { key: 'feature-first-work', label: 'Feature one work', hint: 'Choose the piece visitors should open first.', intent: 'SHOWCASE_FEATURE_WORK', done: false },
              { key: 'add-first-material', label: 'Add a material', hint: 'Keep a press note, file, or link near the wall.', intent: 'SHOWCASE_ADD_MATERIAL', done: false },
              { key: 'create-first-series', label: 'Create a series', hint: 'Group related works under a series name.', intent: 'SHOWCASE_MANAGE_SETS', done: false },
              { key: 'share-showcase', label: 'Share the wall', hint: 'Copy a link to invite visitors into the wall.', intent: 'SHOWCASE_SHARE_WALL', done: false },
            ],
            suggestedChannels: [],
          },
        },
      },
    },
  },
});

const STYLE_PROFILE_DEFINITIONS = Object.freeze({
  minimal: {
    label: 'Minimal',
    route: {
      gap: '20px',
      padding: '24px',
      maxWidth: '1080px',
      leftWidth: '260px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'list',
      displayMode: 'stack',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'lg',
      defaultJoin: 'none',
      feedChrome: 'none',
      feedPad: 'none',
      boardChrome: 'none',
      boardPad: 'none',
      identityChrome: 'surface',
      navChrome: 'none',
    },
  },
  editorial: {
    label: 'Editorial',
    route: {
      gap: '24px',
      padding: '28px',
      maxWidth: '980px',
      leftWidth: '250px',
      rightWidth: '280px',
    },
    feedUi: {
      variant: 'list',
      displayMode: 'editorial',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'lg',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'lg',
      boardChrome: 'surface',
      boardPad: 'lg',
      identityChrome: 'none',
      navChrome: 'none',
    },
  },
  dense_command: {
    label: 'Dense Command',
    route: {
      gap: '10px',
      padding: '12px',
      maxWidth: '100%',
      leftWidth: '270px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'grid',
      displayMode: 'grid',
      cardWeight: 'light',
      contentDensity: 'dense',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'sm',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'sm',
      boardChrome: 'surface',
      boardPad: 'sm',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
  gallery: {
    label: 'Gallery',
    route: {
      gap: '18px',
      padding: '22px',
      maxWidth: '1440px',
      leftWidth: '260px',
      rightWidth: '320px',
    },
    feedUi: {
      variant: 'masonry',
      displayMode: 'masonry',
      cardWeight: 'light',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'none',
      feedPad: 'none',
      boardChrome: 'none',
      boardPad: 'none',
      identityChrome: 'surface',
      navChrome: 'none',
    },
  },
  social_dark: {
    label: 'Social Dark',
    route: {
      gap: '14px',
      padding: '16px',
      maxWidth: '100%',
      leftWidth: '290px',
      rightWidth: '320px',
    },
    feedUi: {
      variant: 'masonry',
      displayMode: 'grid',
      cardWeight: 'medium',
      contentDensity: 'normal',
    },
    shell: {
      defaultChrome: 'card',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'card',
      feedPad: 'md',
      boardChrome: 'surface',
      boardPad: 'md',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
  soft_community: {
    label: 'Soft Community',
    route: {
      gap: '18px',
      padding: '18px',
      maxWidth: '1180px',
      leftWidth: '280px',
      rightWidth: '300px',
    },
    feedUi: {
      variant: 'grid',
      displayMode: 'stack',
      cardWeight: 'heavy',
      contentDensity: 'comfortable',
    },
    shell: {
      defaultChrome: 'surface',
      defaultPad: 'md',
      defaultJoin: 'none',
      feedChrome: 'surface',
      feedPad: 'md',
      boardChrome: 'surface',
      boardPad: 'md',
      identityChrome: 'surface',
      navChrome: 'surface',
    },
  },
});

const ARCHETYPE_IDS = Object.freeze(Object.keys(ARCHETYPE_DEFINITIONS));
const STYLE_PROFILE_IDS = Object.freeze(Object.keys(STYLE_PROFILE_DEFINITIONS));
const DEFAULT_SURFACE_IDS = Object.freeze(['feed', 'messages', 'profile', 'settings', 'board']);

function getArchetypeDefinition(id) {
  return ARCHETYPE_DEFINITIONS[id] || ARCHETYPE_DEFINITIONS.hybrid_club;
}

// PHASE 11UX — Recipe lookup. Returns the recipe overlay (regionPolicy,
// starters, behavior hints) declared on the archetype's `recipes` table.
// Returns null when the archetype has no recipes table or the recipe id
// is not defined; the compiler then falls back to the archetype base
// policy and records a warning.
function getRecipeDefinition(archetypeId, recipeKey) {
  if (!recipeKey || typeof recipeKey !== 'string') return null;
  const arch = ARCHETYPE_DEFINITIONS[archetypeId];
  if (!arch || !arch.recipes || typeof arch.recipes !== 'object') return null;
  return arch.recipes[recipeKey] || null;
}

function getStyleProfileDefinition(id, fallbackArchetypeId = 'hybrid_club') {
  if (STYLE_PROFILE_DEFINITIONS[id]) return STYLE_PROFILE_DEFINITIONS[id];
  const fallbackProfile = getArchetypeDefinition(fallbackArchetypeId).defaultStyleProfile;
  return STYLE_PROFILE_DEFINITIONS[fallbackProfile] || STYLE_PROFILE_DEFINITIONS.social_dark;
}

// ──────────────────────────────────────────────────────────────────────────
// Channel Hub v2 variant pass — Builder Catalog API
//
// Single source of truth for the recipe-first creator flow. The frontend
// stops hand-maintaining a `RECIPE_OPTIONS` mirror and instead calls
// `GET /verses/builder/catalog`, which serializes the result of
// `listBuilderCatalog()`. Resolution of a user's pick is centralized in
// `resolveRecipeSelection` so the compiler, the builder UI, and the dry-
// run preview endpoint all agree on what "valid" means.
// ──────────────────────────────────────────────────────────────────────────

function listArchetypeOptions({ includeCreationRetired = false } = {}) {
  return ARCHETYPE_IDS.map((id) => {
    const def = ARCHETYPE_DEFINITIONS[id];
    const recipeKeys = Object.keys(def.recipes || {});
    const selectableRecipeCount = includeCreationRetired
      ? recipeKeys.length
      : recipeKeys.filter((recipeKey) => evaluateRecipeCreationEligibility({
          archetypeKey: id,
          recipeKey,
          recipeVersion: '1',
        }).eligible).length;
    return {
      key:                id,
      label:              def.label,
      purpose:            def.purpose,
      bestUse:            def.bestUse,
      defaultSurface:     def.defaultSurface,
      defaultStyleProfile:def.defaultStyleProfile,
      defaultFeedFamily:  def.defaultFeedFamily,
      defaultLayoutPreset:def.defaultLayoutPreset,
      defaultNavbarPreset:def.defaultNavbarPreset,
      defaultUseDrawer:   def.defaultUseDrawer === true,
      defaultFeatures:    { ...def.defaultFeatures },
      hasRecipes:         selectableRecipeCount > 0,
    };
  });
}

function listRecipeOptions(archetypeId, { includeCreationRetired = false } = {}) {
  const arch = ARCHETYPE_DEFINITIONS[archetypeId];
  if (!arch || !arch.recipes) return [];
  return Object.entries(arch.recipes)
    .filter(([key]) => includeCreationRetired || evaluateRecipeCreationEligibility({
      archetypeKey: archetypeId,
      recipeKey: key,
      recipeVersion: '1',
    }).eligible)
    .map(([key, def]) => ({
    key,
    label:           def.label || key,
    userFacingName:  def.userFacingName || def.label || key,
    defaultMode:     def.defaultMode || null,
    defaultVariant:  def.defaultVariant || null,
    defaultStarter:  def.defaultStarter || null,
    // PHASE 5A — structural/surface truth the builder needs so the creator can
    // derive the default surface from recipe truth (never force "messages" for
    // a single-room recipe) and so the UI can branch soft-presence copy without
    // hardcoding recipe keys. `structureType` is derived from the recipe's own
    // regionPolicy shape, so a future single-room recipe is handled too.
    defaultSurfaceKey:   def.defaultSurfaceKey || arch.defaultSurface || null,
    defaultSurfaceLabel: def.defaultSurfaceLabel || null,
    navigationModel:     def.defaultNavigationModel || null,
    shellKind:           def.shellKind || null,
    structureType:       (def.regionPolicy && def.regionPolicy.shape === 'single_room')
      ? 'single_room'
      : 'multi_region',
    modes:           Object.entries(def.modes || {}).map(([modeKey, mode]) => ({
      key:                 modeKey,
      label:               mode.label || modeKey,
      densityDefault:      mode.densityDefault || null,
      navigationSkin:      mode.navigationSkin || null,
      maxStarterChannels:  mode.maxStarterChannels || null,
    })),
    variants:        Object.entries(def.variants || {}).map(([variantKey, variant]) => ({
      key:                variantKey,
      label:              variant.label || variantKey,
      visibilityPosture:  variant.visibilityPosture || null,
      modes:              Array.isArray(variant.modes) ? variant.modes.slice() : [],
      defaultMode:        variant.defaultMode || null,
      defaultStarter:     variant.defaultStarter || null,
      // Channel Hub v2 variant pass — designDefaults are exposed so the
      // builder can render a thumbnail using the variant's true palette/
      // surface posture without re-implementing the resolver.
      designDefaults:     variant.designDefaults ? { ...variant.designDefaults } : null,
      suggestedCluster:   Array.isArray(variant.suggestedCluster)
        ? variant.suggestedCluster.map((s) => ({
            slug:   String(s.slug || ''),
            kind:   String(s.kind || 'text'),
            reason: String(s.reason || ''),
          }))
        : [],
      readerTopics:       Array.isArray(variant.readerTopics)
        ? variant.readerTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      showcaseTopics:     Array.isArray(variant.showcaseTopics)
        ? variant.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      sectionPresets:     Array.isArray(variant.sectionPresets)
        ? variant.sectionPresets.map((t) => String(t || '')).filter(Boolean)
        : [],
      materialsLabel:     variant.materialsLabel ? String(variant.materialsLabel) : null,
      libraryLabel:       variant.libraryLabel ? String(variant.libraryLabel) : null,
      channelHubAccount:  variant.channelHubAccount ? {
        style: variant.channelHubAccount.style || null,
        allowedAccountStyles: Array.isArray(variant.channelHubAccount.allowedAccountStyles)
          ? variant.channelHubAccount.allowedAccountStyles.slice()
          : [],
        optionalFields: Array.isArray(variant.channelHubAccount.optionalFields)
          ? variant.channelHubAccount.optionalFields.slice()
          : [],
      } : null,
    })),
    starters:        Object.entries(def.starters || {}).map(([starterKey, starter]) => ({
      key:           starterKey,
      label:         starter.label || starterKey,
      description:   starter.description || '',
      roomCount:     Array.isArray(starter.chatrooms) ? starter.chatrooms.length : 0,
      channelCount:  Array.isArray(starter.chatrooms)
        ? starter.chatrooms.reduce((n, r) => n + (Array.isArray(r.channels) ? r.channels.length : 0), 0)
        : 0,
      rooms:         Array.isArray(starter.chatrooms)
        ? starter.chatrooms.map((r) => ({
            slug:        String(r.slug || ''),
            name:        String(r.name || r.slug || ''),
            isPrivate:   r.isPrivate === true,
            channels:    Array.isArray(r.channels) ? r.channels.length : 0,
          }))
        : [],
      suggestedChannels: Array.isArray(starter.suggestedChannels)
        ? starter.suggestedChannels.map((s) => ({
            slug:   String(s.slug || ''),
            kind:   String(s.kind || 'text'),
            reason: String(s.reason || ''),
          }))
        : [],
      readerTopics: Array.isArray(starter.readerTopics)
        ? starter.readerTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      showcaseTopics: Array.isArray(starter.showcaseTopics)
        ? starter.showcaseTopics.map((t) => String(t || '')).filter(Boolean)
        : [],
      sectionPresets: Array.isArray(starter.sectionPresets)
        ? starter.sectionPresets.map((t) => String(t || '')).filter(Boolean)
        : [],
      materialsLabel: starter.materialsLabel ? String(starter.materialsLabel) : null,
      libraryLabel: starter.libraryLabel ? String(starter.libraryLabel) : null,
    })),
    allowedDesignControls: def.allowedDesignControls
      ? JSON.parse(JSON.stringify(def.allowedDesignControls))
      : null,
    regionPolicy:    def.regionPolicy ? {
      shape:   String(def.regionPolicy.shape || ''),
      regions: Array.isArray(def.regionPolicy.regions)
        ? def.regionPolicy.regions.map((r) => ({ id: r.id, role: r.role }))
        : [],
    } : null,
    }));
}

function listBuilderCatalog({ includeCreationRetired = false } = {}) {
  return {
    archetypes: listArchetypeOptions({ includeCreationRetired }).map((arch) => ({
      ...arch,
      recipes: listRecipeOptions(arch.key, { includeCreationRetired }),
    })),
    styleProfiles: STYLE_PROFILE_IDS.map((id) => ({
      key:   id,
      label: STYLE_PROFILE_DEFINITIONS[id].label,
    })),
    defaultSurfaces: DEFAULT_SURFACE_IDS.slice(),
  };
}

// Resolve a user's partial pick into a fully defaulted (archetype, recipe,
// mode, variant, starter) tuple — same precedence the compiler uses, so
// the builder UI's preview can never disagree with what `compileVersePayload`
// will actually emit. Returns `{ resolved, warnings }`. Warnings are
// renderable strings the builder can display next to the offending field.
function resolveRecipeSelection(
  { archetype, recipe, mode, variant, starter } = {},
  { includeCreationRetired = false } = {},
) {
  const warnings = [];
  const archKey = ARCHETYPE_DEFINITIONS[archetype] ? archetype : 'hybrid_club';
  if (archetype && archKey !== archetype) {
    warnings.push(`archetype '${archetype}' unknown; using '${archKey}'`);
  }
  const arch = ARCHETYPE_DEFINITIONS[archKey];
  if (recipe && !includeCreationRetired) {
    const eligibility = evaluateRecipeCreationEligibility({
      archetypeKey: archKey,
      recipeKey: recipe,
      recipeVersion: '1',
    });
    if (!eligibility.eligible) {
      return {
        resolved: { archetype: archKey, recipe: null, mode: null, variant: null, starter: null },
        warnings,
        error: { code: eligibility.code, message: eligibility.message },
        eligibility,
      };
    }
  }
  const recipeKeys = Object.keys(arch.recipes || {}).filter((recipeKey) =>
    includeCreationRetired || evaluateRecipeCreationEligibility({
      archetypeKey: archKey,
      recipeKey,
      recipeVersion: '1',
    }).eligible);
  if (!recipeKeys.length) {
    return { resolved: { archetype: archKey, recipe: null, mode: null, variant: null, starter: null }, warnings };
  }
  const recipeKey = recipe && recipeKeys.includes(recipe) ? recipe : recipeKeys[0];
  if (recipe && recipeKey !== recipe) {
    warnings.push(`recipe '${recipe}' not declared on archetype '${archKey}'; using '${recipeKey}'`);
  }
  const recipeDef = arch.recipes[recipeKey];
  const variantKey = variant && recipeDef.variants && recipeDef.variants[variant]
    ? variant
    : (recipeDef.defaultVariant && recipeDef.variants && recipeDef.variants[recipeDef.defaultVariant]
        ? recipeDef.defaultVariant
        : (recipeDef.variants ? Object.keys(recipeDef.variants)[0] : null));
  if (variant && variantKey !== variant) {
    warnings.push(`variant '${variant}' not declared on recipe '${recipeKey}'; using '${variantKey || 'none'}'`);
  }
  const variantDef = variantKey && recipeDef.variants ? recipeDef.variants[variantKey] : null;
  let modeKey = null;
  if (recipeDef.modes) {
    if (variantDef && Array.isArray(variantDef.modes) && variantDef.modes.length) {
      modeKey = mode && variantDef.modes.includes(mode)
        ? mode
        : (variantDef.defaultMode && recipeDef.modes[variantDef.defaultMode]
            ? variantDef.defaultMode
            : variantDef.modes[0]);
      if (mode && !variantDef.modes.includes(mode)) {
        warnings.push(`mode '${mode}' not allowed for variant '${variantKey}'; using '${modeKey}'`);
      }
    } else {
      modeKey = mode && recipeDef.modes[mode]
        ? mode
        : (recipeDef.defaultMode && recipeDef.modes[recipeDef.defaultMode]
            ? recipeDef.defaultMode
            : Object.keys(recipeDef.modes)[0] || null);
      if (mode && !recipeDef.modes[mode]) {
        warnings.push(`mode '${mode}' not declared on recipe '${recipeKey}'; using '${modeKey}'`);
      }
    }
  }
  const starterKey =
    (starter && recipeDef.starters && recipeDef.starters[starter] && starter)
    || (variantDef && variantDef.defaultStarter && recipeDef.starters && recipeDef.starters[variantDef.defaultStarter]
        ? variantDef.defaultStarter : null)
    || recipeDef.defaultStarter
    || (recipeDef.starters ? Object.keys(recipeDef.starters)[0] : null)
    || null;
  if (starter && starterKey !== starter) {
    warnings.push(`starter '${starter}' not declared on recipe '${recipeKey}'; using '${starterKey || 'none'}'`);
  }
  return {
    resolved: {
      archetype: archKey,
      recipe:    recipeKey,
      mode:      modeKey,
      variant:   variantKey,
      starter:   starterKey,
    },
    warnings,
  };
}

module.exports = {
  ARCHETYPE_DEFINITIONS,
  STYLE_PROFILE_DEFINITIONS,
  ARCHETYPE_IDS,
  STYLE_PROFILE_IDS,
  DEFAULT_SURFACE_IDS,
  getArchetypeDefinition,
  getStyleProfileDefinition,
  getRecipeDefinition,
  listArchetypeOptions,
  listRecipeOptions,
  listBuilderCatalog,
  resolveRecipeSelection,
};

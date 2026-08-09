'use strict';

// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Builder Presentation Catalog
//
// `diversityCatalog.cjs` is the compiler truth (what the compiler will accept
// and emit). This file carries the user-facing copy and visual blueprint
// metadata that the frontend creator menu needs in order to render a
// production-grade archetype/recipe/variant/starter catalog without
// hardcoding any of the copy in React.
//
// Ownership:
//   diversityCatalog.cjs           → compiler truth (defaults, region policy)
//   builderPresentationCatalog.cjs → user-facing copy + visual blueprints
//   builderCatalog.cjs             → merges the two into the API response
//   builderPreview.cjs             → turns compile output into progressBuild
//
// Every entry here is pure data. No I/O, no DB, no template lookups. The
// catalog API simply merges this with the compiler's archetype/recipe tables
// so adding a new recipe later expands the menu through data, not React
// conditionals.
//
// Voice guidelines:
//   - User-facing copy is plain English. No "region policy", "manifest",
//     "compiled payload", or "route shape". Those words live in `debug`.
//   - Examples are concrete enough that a real owner can picture the Verse.
//   - Visual blueprints describe layout in regions the frontend can draw
//     without knowing each recipe by hand.

// ─── Archetype menu copy + visual blueprint ─────────────────────────────────
//
// Every archetype gets a menu card on the first step ("What kind of Verse
// are you making?"). Archetypes that don't have recipes yet still need
// menu-ready metadata so the menu doesn't look broken.

const ARCHETYPE_PRESENTATION = Object.freeze({
  hybrid_club: {
    userFacingName: 'Mixed Club',
    shortDescription: 'A balanced social space that mixes posts, boards, and chat.',
    longDescription:
      'Mixed Clubs feel like a personal community house. Members read posts, ' +
      'browse boards, and drop into chat — all from one familiar place. Best ' +
      'when you want a Verse that holds many activities at once without ' +
      'leaning hard into any single one.',
    primaryJob: 'Hold a small community together with light feed, light boards, and light chat.',
    audience: 'Friends, fandom groups, small clubs, mixed-interest collectives.',
    emotionalPosture: 'Warm, social, balanced.',
    bestUse: 'Private collectives, fandom rooms, mixed-interest clubs.',
    examples: [
      { title: 'Indie film club', description: 'Posts about new releases, a board for favorites, a chat for live-watch nights.' },
      { title: 'Tabletop crew',   description: 'Campaign updates as posts, a planning chat, a shared board for character art.' },
      { title: 'Hobby collective', description: 'Project posts, an inspiration board, and a casual member chat.' },
    ],
    menu: {
      eyebrow: 'Mixed',
      title: 'Mixed Club',
      subtitle: 'Posts + Boards + Chat',
      badge: 'Balanced',
      cardTone: 'warm',
      recommendedFor: 'You want one space that does a bit of everything.',
      avoidIf: 'Your community is mainly about live conversation — pick Chat Community instead.',
    },
    visual: {
      thumbnailKind: 'mixed_social',
      icon: 'sparkles',
      accent: '#7c5cff',
      swatch: { primary: '#7c5cff', surface: '#13141a', rail: '#1c1f2c' },
      layoutSketch: {
        kind: 'three_region_social',
        regions: [
          { id: 'left',   label: 'Nav',        role: 'navigation',      weight: 'narrow' },
          { id: 'center', label: 'Feed',       role: 'primary stage',   weight: 'wide' },
          { id: 'right',  label: 'Discovery',  role: 'context rail',    weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Feed', body: 'Mixed posts from members.' },
        { title: 'Boards', body: 'Collections members curate together.' },
        { title: 'Chat', body: 'A side room for live talk.' },
      ],
    },
  },
  media_social: {
    userFacingName: 'Media Community',
    shortDescription: 'A fast visual feed for image-led communities.',
    longDescription:
      'Media Communities are built for places where the visual feed is the ' +
      'main event. Members browse, like, and share images while a discovery ' +
      'rail keeps the room feeling alive. Use this when the feed itself is the ' +
      'product, not chat or boards.',
    primaryJob: 'Be the home of a public visual feed that members scroll daily.',
    audience: 'Public visual societies, trend-led communities, media tribes.',
    emotionalPosture: 'Energetic, public, scrollable.',
    bestUse: 'Media societies, public visual communities, trend-led worlds.',
    examples: [
      { title: 'Streetwear society',  description: 'Members post fit pics; the discovery rail surfaces what is trending.' },
      { title: 'Daily photography',   description: 'Image-first feed with light commentary and a side discovery rail.' },
      { title: 'Anime art tribe',     description: 'Visual feed of fan art, sorted by trending.' },
    ],
    menu: {
      eyebrow: 'Visual',
      title: 'Media Community',
      subtitle: 'Image-led public feed',
      badge: 'Discovery',
      cardTone: 'vibrant',
      recommendedFor: 'You want a feed-first Verse that scrolls fast.',
      avoidIf: 'You want gated invites, private rooms, or longform writing.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'image',
      accent: '#ff6b9a',
      swatch: { primary: '#ff6b9a', surface: '#13141a', rail: '#1f1418' },
      layoutSketch: {
        kind: 'three_region_media',
        regions: [
          { id: 'left',   label: 'Identity',   role: 'identity',        weight: 'narrow' },
          { id: 'center', label: 'Media feed', role: 'primary stage',   weight: 'wide' },
          { id: 'right',  label: 'Discovery',  role: 'discovery rail',  weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Feed',      body: 'Image-led posts in a dense grid.' },
        { title: 'Discovery', body: 'Surface what is trending right now.' },
        { title: 'Identity',  body: 'Verse name, accent, banner.' },
      ],
    },
  },
  boards_collections: {
    userFacingName: 'Collection Verse',
    shortDescription: 'A collection-first world for moodboards and archives.',
    longDescription:
      'Collection Verses lead with boards. Members curate sets of posts, ' +
      'pin references, and treat the Verse like a shared visual archive. The ' +
      'feed becomes a supporting view, not the main one.',
    primaryJob: 'Curate, archive, and showcase collections that members build together.',
    audience: 'Collectors, archivists, reference-builders, moodboard groups.',
    emotionalPosture: 'Calm, archival, curatorial.',
    bestUse: 'Moodboards, archives, collection spaces, reference worlds.',
    examples: [
      { title: 'Type specimen archive', description: 'Members add to boards of typefaces with notes and tags.' },
      { title: 'Costume reference vault', description: 'Curated boards by era, with the feed showing recent adds.' },
      { title: 'Studio moodboard',      description: 'A shared archive of color, texture, and shape references.' },
    ],
    menu: {
      eyebrow: 'Collection',
      title: 'Collection Verse',
      subtitle: 'Boards-first reference space',
      badge: 'Archive',
      cardTone: 'cool',
      recommendedFor: 'You want a space organized around saved collections.',
      avoidIf: 'You want a chatty community or a high-velocity feed.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'layout-grid',
      accent: '#9ab0c8',
      swatch: { primary: '#9ab0c8', surface: '#11141b', rail: '#191d27' },
      layoutSketch: {
        kind: 'three_region_boards',
        regions: [
          { id: 'left',   label: 'Nav',         role: 'navigation',        weight: 'narrow' },
          { id: 'center', label: 'Board canvas',role: 'primary stage',     weight: 'wide' },
          { id: 'right',  label: 'Meta',        role: 'collection meta',   weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Boards',     body: 'Curated sets your members build.' },
        { title: 'Collections',body: 'Filter and browse by tag or theme.' },
        { title: 'Feed',       body: 'A quiet view of recent additions.' },
      ],
    },
  },
  chat_community: {
    userFacingName: 'Chat Community',
    shortDescription: 'A room-and-channel community where conversation is the main event.',
    longDescription:
      'Chat Communities are built around live conversation. Members move ' +
      'between rooms, follow channels, react to drops, and treat the Verse ' +
      'like a place to hang out. Boards and the feed exist but stay quiet ' +
      'so chat can lead.',
    primaryJob: 'Be a place where people gather and talk, not just browse.',
    audience: 'Communities, fan groups, friend crews, private clubs, study/project teams.',
    emotionalPosture: 'Active, social, room-aware.',
    bestUse: 'Communities, crews, server-like member spaces.',
    examples: [
      { title: 'Creator community', description: 'Owner posts in #announcements while members chat in #general and react to #drops.' },
      { title: 'Private design club', description: 'Invite-only club with a member lounge and a private staff room.' },
      { title: 'Study group',       description: 'Resources, questions, and quiet planning across a few focused channels.' },
    ],
    menu: {
      eyebrow: 'Live',
      title: 'Chat Community',
      subtitle: 'Rooms, channels, conversation',
      badge: 'Conversation',
      cardTone: 'electric',
      recommendedFor: 'You want members to gather and talk in named rooms.',
      avoidIf: 'You want a public feed or a quiet reading space.',
    },
    visual: {
      thumbnailKind: 'chat_rooms',
      icon: 'messages-square',
      accent: '#3DD1B3',
      swatch: { primary: '#3DD1B3', surface: '#0c0d11', rail: '#13141a' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',   weight: 'thin' },
          { id: 'rail',   label: 'Rooms',        role: 'room navigation',  weight: 'narrow' },
          { id: 'left',   label: 'Channels',     role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',    weight: 'wide' },
          { id: 'right',  label: 'Members',      role: 'member presence',  weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Rooms',    body: 'Welcome, Community, Media' },
        { title: 'Channels', body: '#start-here, #general, #drops' },
        { title: 'Members',  body: 'Owner, mods, online members' },
      ],
    },
  },
  editorial_journal: {
    userFacingName: 'Editorial Verse',
    shortDescription: 'A quiet publishing world for journals, essays, and reading.',
    longDescription:
      'Editorial Verses lead with the reader. The feed is calm, posts ' +
      'breathe, and the experience feels closer to a small magazine than a ' +
      'social network. Use this for journals, longform essays, and any Verse ' +
      'where reading is the point.',
    primaryJob: 'Publish, read, and slow down.',
    audience: 'Writers, editors, journalers, essayists, publishing collectives.',
    emotionalPosture: 'Calm, intimate, reader-first.',
    bestUse: 'Journals, magazines, essays, publishing spaces.',
    examples: [
      { title: 'Solo journal',    description: 'A reader-first feed of weekly essays.' },
      { title: 'Small magazine',  description: 'A few writers, longform pieces, no discovery clutter.' },
      { title: 'Field notes',     description: 'Quiet posts shared with a small invited audience.' },
    ],
    menu: {
      eyebrow: 'Reader',
      title: 'Editorial Verse',
      subtitle: 'Longform, quiet publishing',
      badge: 'Reading',
      cardTone: 'muted',
      recommendedFor: 'You want a reading-first Verse without social noise.',
      avoidIf: 'You want chat, boards, or a fast scrolling feed.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#d6c19b',
      swatch: { primary: '#d6c19b', surface: '#15131a', rail: '#1c1a22' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Reader', role: 'primary stage', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Reader',  body: 'One longform piece at a time.' },
        { title: 'Index',   body: 'A quiet list of recent posts.' },
        { title: 'Author',  body: 'Name and short bio.' },
      ],
    },
  },
  gallery_showcase: {
    userFacingName: 'Gallery Verse',
    shortDescription: 'A spacious visual showcase for portfolios and galleries.',
    longDescription:
      'Gallery Verses put the work first. The layout breathes, images get ' +
      'room, and the Verse feels closer to a gallery wall than a feed. Use ' +
      'this for portfolios, archives, and showcase spaces where presentation ' +
      'matters more than conversation.',
    primaryJob: 'Showcase visual work with calm, intentional presentation.',
    audience: 'Artists, photographers, designers, archivists, curators.',
    emotionalPosture: 'Quiet, considered, showcase-first.',
    bestUse: 'Portfolios, galleries, visual showcases, archives.',
    examples: [
      { title: 'Photographer portfolio', description: 'A spacious gallery of recent shoots.' },
      { title: 'Type foundry showcase',  description: 'Specimen pages with breathing room around each piece.' },
      { title: 'Design studio archive',  description: 'A visual record of past work, slow to scroll.' },
    ],
    menu: {
      eyebrow: 'Showcase',
      title: 'Gallery Verse',
      subtitle: 'Visual showcase, lots of breathing room',
      badge: 'Showcase',
      cardTone: 'minimal',
      recommendedFor: 'You want work to feel framed, not buried in a feed.',
      avoidIf: 'You want chat, fast discovery, or many members posting daily.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'frame',
      accent: '#c8b8a4',
      swatch: { primary: '#c8b8a4', surface: '#15131a', rail: '#1f1d24' },
      layoutSketch: {
        kind: 'one_region_gallery',
        regions: [
          { id: 'center', label: 'Gallery', role: 'primary stage', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Gallery', body: 'Spacious image grid with calm spacing.' },
        { title: 'Boards',  body: 'Curated sets you can pin.' },
        { title: 'Identity',body: 'Verse name, accent, hero image.' },
      ],
    },
  },
});

// ─── Recipe menu copy + visual blueprint ────────────────────────────────────

const RECIPE_PRESENTATION = Object.freeze({
  channel_hub: {
    userFacingName: 'Room Network',
    shortDescription:
      'A room-and-channel core where members move between rooms and follow ' +
      'channels for live conversation.',
    longDescription:
      'Room Network is the conversation engine behind every Chat Community. ' +
      'Pick a variant for who the Verse is for, pick a starter for what it ' +
      'should launch with, and the recipe spins up rooms, channels, owner ' +
      'announcements, member lounges, and a suggested-channel cluster sized ' +
      'to the room.',
    primaryJob: 'Give a community real rooms, real channels, and real conversation from day one.',
    audience: 'Anyone running a community on Rora.',
    productPromise:
      'A live room network with announcements, a general channel, owner ' +
      'controls, suggested channels, and a member presence rail.',
    coreBehaviors: [
      'Members can join rooms and follow channels.',
      'Owner can post announcements that members read.',
      'Suggested channels appear so the Verse never feels empty.',
      'Owner setup tasks guide first-run configuration.',
      'Member presence is visible in the right rail.',
    ],
    bestFor: 'Communities, fan groups, friend crews, private clubs, study groups.',
    notFor: 'Reader-first Verses, single-image portfolios, quiet archives.',
    examples: [
      { title: 'Public community', description: 'A topic network with welcome, community, and media rooms.' },
      { title: 'Private club',     description: 'An invite-only club with a member lounge.' },
      { title: 'Friend group',     description: 'One cozy room with a single general channel.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Room Network',
      subtitle: 'The Chat Community engine',
      badge: 'Live',
      cardTone: 'electric',
      recommendedFor: 'You want rooms, channels, announcements, and a member rail.',
      avoidIf: 'You want a single feed without any chat structure.',
    },
    visual: {
      thumbnailKind: 'chat_rooms',
      icon: 'messages-square',
      accent: '#3DD1B3',
      swatch: { primary: '#3DD1B3', surface: '#0c0d11', rail: '#13141a' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',     weight: 'thin' },
          { id: 'rail',   label: 'Rooms',        role: 'room navigation',    weight: 'narrow' },
          { id: 'left',   label: 'Channels',     role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',      weight: 'wide' },
          { id: 'right',  label: 'Members',      role: 'member presence',    weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Rooms',    body: 'Welcome, Community, Media' },
        { title: 'Channels', body: '#start-here, #general, #drops, #rules' },
        { title: 'Members',  body: 'Owner, mods, online members' },
      ],
    },
    // PHASE 5A — capability vocabulary (see CAPABILITY_VOCABULARY). These are
    // the canonical support-system keys the recipe runs on; the catalog
    // materializer resolves them into user-facing supportSystems for the
    // Phase 5B Support Systems panel. Channel Hub is a room/channel product.
    capabilities: ['roomsChannels', 'memberDirectory', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
  // PHASE 8A (Hybrid Club) — soft-presence recipes. A place you ENTER, not a
  // feed you scroll. Participation is one tap; an empty room still feels alive.
  hearth: {
    userFacingName: 'Hearth',
    shortDescription:
      'A warm room with a felt mood: set the atmosphere, answer one small ' +
      'always-on prompt, see who is around, and leave a light trace.',
    longDescription:
      'Hearth is a soft-presence home base. The host sets the room’s mood, ' +
      'members feel it on entry, and a single always-on prompt asks the room ' +
      'one small thing. Members answer in a tap, leave lightweight presence ' +
      'traces, and come back because the room changed — without ever ' +
      'writing a heavy post. One room, one mood, one prompt: no channels, no ' +
      'threads, no scheduler.',
    primaryJob: 'Give a small group a warm room they feel on entry and can join in one tap.',
    audience: 'Close groups, creators with an inner circle, anyone who wants soft presence over chat.',
    productPromise:
      'A single inhabited room with a felt mood, an always-on prompt, live ' +
      'presence, and lightweight traces — alive even when quiet.',
    coreBehaviors: [
      'The host sets the room’s mood and it is felt on entry.',
      'One always-on prompt asks the room a small thing; members answer in a tap.',
      'Presence shows who is around and what they left.',
      'Members leave lightweight traces (check-in, wave, note).',
      'No channels, no threads, no message stream — presence over posting.',
    ],
    bestFor: 'Intimate clubs, inner circles, cozy creator rooms, quiet co-presence.',
    notFor: 'Multi-channel servers, scheduled rituals (that is Open Hours), heavy posting.',
    examples: [
      { title: 'Golden-hour studio', description: 'A cozy room set to “slow & golden” with one daily prompt and a presence row.' },
      { title: 'Inner circle',       description: 'An invite-only Hearth where a creator and close members just hang out.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Hearth',
      subtitle: 'A room that runs on mood & presence',
      badge: 'New',
      cardTone: 'warm',
      recommendedFor: 'You want a warm, low-effort room people enter and feel — not a chat server.',
      avoidIf: 'You need channels, threads, or a posting-first feed.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'flame',
      accent: '#e8a24a',
      swatch: { primary: '#e8a24a', surface: '#000000', rail: '#0c0d11' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'The Hearth', role: 'lounge (mood · presence · prompt · traces)', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Mood',     body: 'Tonight the room feels — slow & golden' },
        { title: 'Prompt',   body: 'What’s the smallest good thing today?' },
        { title: 'Presence', body: 'Who’s around · a wave · a check-in' },
      ],
    },
    // PHASE 5A — Hearth runs on mood + an always-on prompt + presence/traces +
    // drops/pins. No cadence, no scheduler, no rooms/channels.
    capabilities: ['promptEngine', 'ambientMood', 'presenceTraces', 'dropsPins', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
  open_hours: {
    userFacingName: 'Open Hours',
    shortDescription:
      'A room that runs on time & ritual: recurring prompts open and close on ' +
      'a cadence, responses gather as a live stream, and closed rituals become ' +
      'the room’s memory.',
    longDescription:
      'Open Hours is a soft-presence room with a heartbeat. A cadence drives ' +
      'recurring rituals (“three words for today”, “show us your desk”) ' +
      'that open and close on a schedule. One ritual is always live with a ' +
      'countdown — even at a population of one — responses gather as a ' +
      'stream, and closed rituals archive into the room’s memory. No ' +
      'channels, no free-chat: conversation is bounded by the ritual, not an ' +
      'endless feed.',
    primaryJob: 'Give a room a recurring ritual heartbeat so it is never silent and never a chat server.',
    audience: 'Daily-ritual clubs, standups, weekly salons, creator check-ins.',
    productPromise:
      'A scheduled ritual room: a live prompt with a countdown, a response ' +
      'stream, a visible week cadence, and an archive of past rituals.',
    coreBehaviors: [
      'A cadence spawns recurring ritual prompts that open and close on time.',
      'One ritual is always live with a countdown, even at population one.',
      'Members respond in a tap; responses gather as a live stream.',
      'Closed rituals archive into the room’s memory.',
      'A visible week schedule shows the room’s rhythm — no channels.',
    ],
    bestFor: 'Daily rituals, gentle standups, weekly clubs, scheduled creator hours.',
    notFor: 'Always-on hangouts with no schedule (that is Hearth), multi-channel servers.',
    examples: [
      { title: 'Three words for today', description: 'A daily ritual that opens at 6pm and closes after four hours, with a streak chip.' },
      { title: 'Weekly salon',           description: 'Mon question · Wed show-&-tell · Fri wind-down on a weekly cadence.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Open Hours',
      subtitle: 'A room that runs on time & ritual',
      badge: 'New',
      cardTone: 'twilight',
      recommendedFor: 'You want a recurring ritual that keeps a room alive on a schedule.',
      avoidIf: 'You want an always-on room with no cadence, or a chat server.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'clock',
      accent: '#9aa6f5',
      swatch: { primary: '#9aa6f5', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity · streak', weight: 'thin' },
          { id: 'center', label: 'Today', role: 'live ritual · response stream · week strip · archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Live ritual', body: 'Three words for today · closes in 4h' },
        { title: 'This week',   body: 'Mon ●  Wed ○  Fri ○' },
        { title: 'Archive',     body: '142 rituals · the room’s memory' },
      ],
    },
    // PHASE 5A — Open Hours runs on a cadence/scheduler that opens recurring
    // rituals, gathers responses, archives closed rituals, and tracks streaks +
    // featured responses. Broadcast mode is a scale option. No rooms/channels.
    capabilities: ['promptEngine', 'cadence', 'scheduler', 'archive', 'streaks', 'featuredResponses', 'broadcastMode', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
  discovery_loop: {
    userFacingName: 'Discovery Loop',
    shortDescription:
      'Media-first social loop with prompt-led posts, visible signal lanes, and a full-bleed discovery surface.',
    longDescription:
      'Discovery Loop turns a Media Community into a full-bleed media surface. ' +
      'Posts carry prompt labels, featured and pinned state, tags, resource references, and visible community signals so members can browse the loop with clear lane context.',
    primaryJob: 'Build a transparent media loop around posts, prompts, tags, and visible community activity.',
    audience: 'Visual communities, creators running drops, public media societies, and prompt-led hobby groups.',
    productPromise:
      'A full-bleed media loop with Discover, Featured, Fresh, Prompt, Signals, and Tags lanes plus setup tasks and Verse Library support.',
    coreBehaviors: [
      'Media posts carry Discovery Loop metadata for prompt labels, tags, credits, and resources.',
      'Featured and pinned posts give owners a clear way to shape the loop.',
      'Fresh and signal lanes keep recent and active posts easy to scan.',
      'Tags and prompt labels help members browse without adding new tables.',
      'The Verse Library stays nearby for guides, references, and source material.',
    ],
    bestFor:
      'Image-led communities, creator drops, fan art loops, style prompts, daily media challenges, and public visual worlds.',
    notFor:
      'Longform publishing, private room networks, static portfolios, file libraries, or hidden black-box feeds.',
    examples: [
      { title: 'Daily photo loop', description: 'Members post to a daily prompt, browse fresh posts, and open featured media.' },
      { title: 'Creator drop world', description: 'A creator features drops while members respond with tagged media posts.' },
      { title: 'Visual trend society', description: 'A public media world with tag filters and visible signal readouts.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Discovery Loop',
      subtitle: 'Media lanes and visible signals',
      badge: 'Live',
      cardTone: 'vibrant',
      recommendedFor: 'You want a media-first Verse organized by prompts, tags, and activity lanes.',
      avoidIf: 'You need channels, longform reading, or a static gallery wall.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'radar',
      accent: '#3fe0c8',
      swatch: { primary: '#3fe0c8', surface: '#0a0a0f', rail: '#0f1118' },
      layoutSketch: {
        kind: 'one_region_discovery_loop',
        regions: [
          { id: 'center', label: 'Discover', role: 'lanes · media · signals · resources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Lanes', body: 'Discover · Featured · Fresh · Prompt · Signals · Tags' },
        { title: 'Signals', body: 'Visible activity readouts on media posts.' },
        { title: 'Library', body: 'Guides and references in the Verse Library.' },
      ],
    },
    capabilities: ['discoveryLoopMedia', 'promptLanes', 'visibleSignals', 'tagFilters', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
  reader: {
    userFacingName: 'Reader',
    shortDescription:
      'A quiet publishing archive for essays, papers, PDFs, references, and author-backed writing.',
    longDescription:
      'Reader turns an Editorial Verse into a durable reading room. Works ' +
      'are text-first archive entries, references live in the Reference Shelf, ' +
      'and the archive avoids chat, boards, discovery, and social-feed chrome ' +
      'so writing stays primary.',
    primaryJob: 'Publish and preserve written work with a calm archive and reference shelf.',
    audience: 'Writers, researchers, independent editors, project leads, small publications.',
    productPromise:
      'A focused archive with topic presets, first-run setup tasks, and a ' +
      'Reference Shelf for sources, files, PDFs, and notes.',
    coreBehaviors: [
      'Works are text-first archive entries.',
      'Topics help readers browse related essays, papers, notes, and reports.',
      'References collect supporting PDFs, files, links, and notes.',
      'Featured works let the owner highlight important writing.',
      'Reader opens as an archive instead of a generic social feed.',
    ],
    bestFor:
      'Personal writing archives, research paper shelves, independent journals, public reading rooms, project documentation archives, small publications.',
    notFor: 'Chat rooms, boards, discovery feeds, peer review, citation graphs, or PDF annotation workflows.',
    examples: [
      { title: 'Research paper shelf', description: 'Papers, source notes, literature references, and reports in one quiet archive.' },
      { title: 'Independent journal', description: 'Essays, letters, reviews, field notes, and updates without social clutter.' },
      { title: 'Project documentation archive', description: 'Decisions, references, reports, documentation, and changelog entries.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Reader',
      subtitle: 'Publishing archive',
      badge: 'Live',
      cardTone: 'muted',
      recommendedFor: 'You want a durable archive for reading, references, and author-backed writing.',
      avoidIf: 'You want members to gather in chat, build boards, or browse discovery rails.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#0a0908', rail: '#100e0c' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Archive', role: 'Reader archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Masthead', body: 'Archive title, curator, topic line.' },
        { title: 'Works', body: 'Latest and featured writing entries.' },
        { title: 'References', body: 'PDFs, source links, notes, and files.' },
      ],
    },
    capabilities: ['publishingArchive', 'readerWorks', 'referenceShelf', 'authorIdentity', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
  showcase_wall: {
    userFacingName: 'Showcase Wall',
    shortDescription:
      'A gallery wall for presenting visual work with statements, credits, series, and nearby materials.',
    longDescription:
      'Showcase Wall turns a Gallery Verse into a calm wall for visual work. ' +
      'Owners publish image works with titles, statements, medium, year, credits, and series; feature a piece; and keep press or studio materials close by. ' +
      'It opens as a wall instead of a generic image feed.',
    primaryJob: 'Show visual work as a wall, not a feed.',
    audience: 'Artists, photographers, designers, studios, curators, and visual archives.',
    productPromise:
      'A work-first wall with featured pieces, series labels, setup tasks, and a materials shelf.',
    coreBehaviors: [
      'Image works are presented as framed pieces with context.',
      'A featured work gives visitors a clear first piece to open.',
      'Series labels group related works without requiring boards.',
      'Materials collect press notes, lookbooks, links, files, and credits.',
      'Showcase Wall opens as a dedicated wall surface instead of a generic feed.',
    ],
    bestFor:
      'Artist portfolios, photography walls, studio lookbooks, exhibition pages, visual archives, and curated bodies of work.',
    notFor:
      'Sales funnels, commissions, drag-and-drop exhibition design, chat rooms, discovery feeds, or social image posting.',
    examples: [
      { title: 'Artist portfolio', description: 'Featured pieces, a wall statement, press notes, and series.' },
      { title: 'Studio lookbook', description: 'Projects, client credits, lookbook files, and grouped series.' },
      { title: 'Exhibition wall', description: 'A show statement, sequenced works, catalogue material, and featured piece.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Showcase Wall',
      subtitle: 'Gallery wall for visual work',
      badge: 'Live',
      cardTone: 'minimal',
      recommendedFor: 'You want work to feel framed with statements, credits, series, and materials.',
      avoidIf: 'You need chat, marketplace flows, drag-and-drop wall design, or a fast social feed.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'frame',
      accent: '#cf4a3a',
      swatch: { primary: '#cf4a3a', surface: '#0b0b0d', rail: '#111115' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Wall', role: 'Showcase wall', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Wall', body: 'Framed works with plaques and statements.' },
        { title: 'Featured', body: 'One selected piece leads the wall.' },
        { title: 'Materials', body: 'Press notes, links, files, and credits.' },
      ],
    },
    // `boards` was removed here: Showcase groups works by a bounded `series`
    // FACET on each Work, not by a board/Set entity with its own lifecycle.
    // Advertising a collection-style board capability promised a product that
    // has never existed in this recipe.
    capabilities: ['showcaseWorks', 'materialsShelf', 'mediaFeed', 'sharedResources', 'designControls', 'commandPanelSetup'],
  },
  collection_atlas: {
    userFacingName: 'Collection Atlas',
    shortDescription:
      'A source-aware atlas for references, notes, links, files, and visual material.',
    longDescription:
      'Collection Atlas turns a Collection Verse into a curated source map. ' +
      'Entries can be notes, links, files, images, references, or sourced posts; sections give the atlas structure; and the Verse Library keeps supporting material nearby.',
    primaryJob: 'Build a source-aware atlas of references, notes, links, files, and visual material.',
    audience: 'Researchers, designers, artists, collectors, students, writers, teams, and curators.',
    productPromise:
      'A full-bleed atlas surface with section presets, source-library labels, setup tasks, and metadata-backed collection entries.',
    coreBehaviors: [
      'Entries carry source-aware metadata instead of social-feed chrome.',
      'Sections organize the atlas into named regions.',
      'Sources and supporting files stay in the existing Verse Library.',
      'Pinned and featured entries are declared for the future product surface.',
      'Collection Atlas opens from the board surface instead of the legacy board placeholder.',
    ],
    bestFor:
      'Moodboards, reference libraries, research collections, source maps, inspiration tables, and curated archives.',
    notFor:
      'Generic image feeds, chat rooms, legacy board storage, saved-content drawers, or final resource-pack import flows.',
    examples: [
      { title: 'Studio source table', description: 'Palette, texture, shape, scene, and reference sections for a design project.' },
      { title: 'Reference library', description: 'People, places, terms, PDFs, links, and open questions in one atlas.' },
      { title: 'Research collection', description: 'Evidence, notes, papers, leads, and decisions gathered around a project.' },
    ],
    menu: {
      eyebrow: 'Recipe',
      title: 'Collection Atlas',
      subtitle: 'Source-aware collection map',
      badge: 'Live',
      cardTone: 'cool',
      recommendedFor: 'You want references, notes, files, and links organized into a durable atlas.',
      avoidIf: 'You need chat, a generic image feed, legacy boards, or a file manager.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'map',
      accent: '#5aa87a',
      swatch: { primary: '#5aa87a', surface: '#0f1512', rail: '#141b17' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'sections · entries · sources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Palette · Texture · Shape · Scenes · References' },
        { title: 'Entries', body: 'Sourced cards with notes, tags, and attachments.' },
        { title: 'Sources', body: 'Verse Library material kept near the atlas.' },
      ],
    },
    capabilities: ['collectionAtlasEntries', 'sectionMap', 'sourceAtlas', 'sharedResources', 'moderation', 'analytics', 'designControls', 'commandPanelSetup'],
  },
});

// ─── Capability vocabulary (dynamic recipe contract — parkingLot §4.7/§5) ───
//
// PHASE 5A. The canonical vocabulary of recipe support systems / primitives.
// A recipe declares which of these it runs on via `capabilities: [...keys]`
// in RECIPE_PRESENTATION; the catalog materializer resolves each key into a
// user-facing { key, label, description } entry (`recipe.supportSystems`) so
// Phase 5B can render a generic Support Systems panel and a capability-driven
// fallback preview for ANY recipe — including a future one — without another
// builder reconstruction. Keys reuse the runtime's own primitive naming
// (prompt/ambient/trace/cadence) where it already exists; new keys here are
// presentation-only and never duplicate a compiler manifest key.
//
// A recipe with no declared capabilities still renders safely: the catalog
// derives a minimal capability set from the compiler recipe def
// (primitiveBindings + features), so the vocabulary is the single source of
// truth for labels and the safe fallback never shows a raw key.
const CAPABILITY_VOCABULARY = Object.freeze({
  promptEngine:      { label: 'Prompt Engine',       description: 'A small always-on or recurring prompt the room answers in a tap.', category: 'core' },
  ambientMood:       { label: 'Ambient Mood',        description: 'A felt room mood/theme set by the owner and felt on entry.',        category: 'core' },
  presenceTraces:    { label: 'Presence & Traces',   description: 'Who is around plus the light traces they leave behind.',           category: 'core' },
  dropsPins:         { label: 'Drops & Pins',        description: 'Small shared drops and a pinned room focus.',                       category: 'core' },
  cadence:           { label: 'Cadence',             description: 'A recurring rhythm that opens and closes rituals on time.',         category: 'core' },
  scheduler:         { label: 'Scheduler',           description: 'Schedules ritual open/close windows and the week ahead.',           category: 'core' },
  archive:           { label: 'Archive',             description: 'Closed rituals become the room’s memory.',                          category: 'core' },
  streaks:           { label: 'Streaks',             description: 'Soft participation streaks that reward showing up.',                category: 'engagement' },
  featuredResponses: { label: 'Featured Responses',  description: 'The host highlights standout ritual answers.',                      category: 'engagement' },
  broadcastMode:     { label: 'Broadcast Mode',      description: 'A scale posture where the host leads and members respond.',         category: 'scale' },
  roomsChannels:     { label: 'Rooms & Channels',    description: 'A network of rooms and channels members move between.',             category: 'structure' },
  publishingArchive: { label: 'Publishing Archive',  description: 'A quiet archive shell for longform works and durable browsing.',    category: 'structure' },
  readerWorks:       { label: 'Reader Works',        description: 'Text-first works presented as a calm archive instead of social posts.', category: 'core' },
  referenceShelf:    { label: 'Reference Shelf',     description: 'PDFs, links, notes, and files organized through the Verse Library.', category: 'core' },
  showcaseWorks:     { label: 'Showcase Works',      description: 'Image works presented as framed pieces with titles, statements, and credits.', category: 'core' },
  materialsShelf:    { label: 'Materials Shelf',     description: 'Press notes, studio files, links, and credits kept near the wall.', category: 'core' },
  collectionAtlasEntries: { label: 'Atlas Entries',  description: 'Source-aware collection entries backed by existing posts and recipe metadata.', category: 'core' },
  sectionMap:        { label: 'Section Map',         description: 'Named atlas sections that organize entries without a new table.', category: 'structure' },
  sourceAtlas:       { label: 'Source Cabinet',      description: 'Source labels and Verse Library references kept alongside atlas entries.', category: 'core' },
  discoveryLoopMedia:{ label: 'Media Loop',          description: 'A full-bleed media surface backed by existing posts and Discovery Loop metadata.', category: 'core' },
  promptLanes:       { label: 'Prompt Lanes',        description: 'Prompt and drop labels group media posts into clear lane context.', category: 'core' },
  visibleSignals:    { label: 'Visible Signals',     description: 'Likes, comments, saves, shares, views, and owner features can be shown as clear activity readouts.', category: 'engagement' },
  tagFilters:        { label: 'Tag Filters',         description: 'Tags and interest tags help members browse the media loop.', category: 'structure' },
  authorIdentity:    { label: 'Author Identity',     description: 'Curator and author context from existing Verse identity/profile data.', category: 'community' },
  memberDirectory:   { label: 'Members',             description: 'A member directory and presence rail.',                            category: 'community' },
  sharedResources:   { label: 'Resource Library',    description: 'Shared links, notes, and public-safe files can be managed after creation from Command Panel.', category: 'owner' },
  moderation:        { label: 'Moderation',          description: 'Reports, access requests, and owner moderation tools.',             category: 'safety' },
  analytics:         { label: 'Analytics',           description: 'Activity and participation insight for the owner.',                 category: 'insight' },
  supportStatus:     { label: 'Support Status',      description: 'Which Rora platform services are attached to this Verse.',          category: 'insight' },
  designControls:    { label: 'Design Controls',     description: 'The recipe-safe slice of palette, surface, density, and type.',     category: 'design' },
  mediaFeed:         { label: 'Media Feed',          description: 'A scrolling media-first content feed.',                             category: 'structure' },
  boards:            { label: 'Boards',              description: 'Collection-style boards for curated content.',                      category: 'structure' },
  profiles:          { label: 'Profiles',            description: 'Member profile surfaces.',                                          category: 'community' },
  settings:          { label: 'Settings',            description: 'Owner and member settings surfaces.',                               category: 'core' },
  commandPanelSetup: { label: 'Command Panel Setup', description: 'The owner control plane and first-run setup checklist.',            category: 'owner' },
});

// ─── Variant menu copy + visual blueprint ───────────────────────────────────
//
// One entry per Channel Hub variant. This is where the old React VARIANT_GUIDE
// lives now. The frontend should read this and never hardcode variant copy.
//
// PHASE 5A added the soft-presence variants for the Hybrid Club recipes
// (Hearth: cozy/studio/salon — Open Hours: daily_ritual/weekly_club/standup).
// Their copy describes mood/prompt/presence/ritual behavior and NEVER falls
// back to rooms/channels language (parkingLot §4.6).

const VARIANT_PRESENTATION = Object.freeze({
  // ── Discovery Loop variants (same visual world, different lane emphasis) ──
  feed_society: {
    userFacingName: 'Feed Society',
    shortDescription: 'A Discover-led public media world with tags and community signals.',
    longDescription:
      'Feed Society is the default Discovery Loop variant. It opens on the Discover lane and keeps the emphasis on public media rhythm, tag browsing, and visible community activity.',
    useCase: 'A public media community where the loop itself is the main surface.',
    bestFor: 'Daily photo groups, fan art loops, style worlds, visual trend communities.',
    notFor: 'Longform archives, private room networks, static portfolios, or file libraries.',
    audience: 'Creators and communities running a public, post-backed media world.',
    examples: [
      { title: 'Daily photo loop', description: 'A public loop where fresh posts, featured media, and tags drive browsing.', suggestedName: 'The Loop' },
    ],
    ownerLoop:
      'Set the loop context, post the first media, choose tags, feature a defining post, and share the surface.',
    memberLoop:
      'Browse Discover, switch lanes, post to prompts, open media detail, and follow visible activity.',
    emptyStatePromise:
      'A fresh Feed Society opens with lane metadata and setup tasks for the first media post, prompt label, tags, resource, feature, and share link.',
    populatedStatePromise:
      'The loop reads as a live media world with Discover, Featured, Fresh, Prompt, Signals, and Tags lanes.',
    suggestedChannelsExplanation:
      'No channels. Discovery Loop uses lanes, tags, prompt labels, and the Verse Library.',
    visualIdentityExplanation:
      'The same signal-room surface as every Discovery Loop variant, with Discover as the first lane.',
    menu: {
      eyebrow: 'Variant',
      title: 'Feed Society',
      subtitle: 'Discover-led media world',
      badge: 'Default',
      cardTone: 'vibrant',
      recommendedFor: 'You want a public media loop organized around browsing and tags.',
      avoidIf: 'You need owner-led drops to dominate the first screen.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'radar',
      accent: '#3fe0c8',
      swatch: { primary: '#3fe0c8', surface: '#0a0a0f', rail: '#0f1118' },
      layoutSketch: {
        kind: 'one_region_discovery_loop',
        regions: [
          { id: 'center', label: 'Discover', role: 'media lanes · tags · signals', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Discover', body: 'Featured, fresh, prompt, signal, and tag facets.' },
        { title: 'Tags', body: 'Interest tags shape browsing.' },
      ],
    },
  },
  creator_drop: {
    userFacingName: 'Creator Drop',
    shortDescription: 'An owner-curated drop loop with featured media and prompt labels.',
    longDescription:
      'Creator Drop keeps the same Discovery Loop surface but leads with owner-curated featured media and prompt or drop labels. It is built for creators who want the loop to start from a strong hosted rhythm.',
    useCase: 'A creator-led media drop world where featured posts and prompt labels shape attention.',
    bestFor: 'Creators, artists, fan hubs, challenge hosts, and communities with recurring media drops.',
    notFor: 'Unstructured public posting, longform archives, or channel-first communities.',
    audience: 'Owners who want to host a media rhythm and invite member responses.',
    examples: [
      { title: 'Weekly creator drop', description: 'The owner features a drop and members post responses into the prompt lane.', suggestedName: 'Drop Loop' },
    ],
    ownerLoop:
      'Name the drop label, publish or feature media, add source material, and share the loop.',
    memberLoop:
      'Open Featured or Prompt, respond with media, and browse visible activity around the drop.',
    emptyStatePromise:
      'A fresh Creator Drop opens with setup tasks for description, first media, first prompt label, feature, resource, tags, and sharing.',
    populatedStatePromise:
      'The loop reads as a hosted drop surface with featured posts, prompt-labeled responses, and clear activity readouts.',
    suggestedChannelsExplanation:
      'No channels. Creator Drop uses lanes and prompt/drop labels instead of rooms.',
    visualIdentityExplanation:
      'The same signal-room surface as every Discovery Loop variant, with Featured or Prompt as the primary owner rhythm.',
    menu: {
      eyebrow: 'Variant',
      title: 'Creator Drop',
      subtitle: 'Featured media and prompts',
      badge: 'Drop',
      cardTone: 'vibrant',
      recommendedFor: 'You host media drops and want member responses in one surface.',
      avoidIf: 'You want the loop to feel mostly member-led from the start.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'radio',
      accent: '#3fe0c8',
      swatch: { primary: '#3fe0c8', surface: '#0a0a0f', rail: '#0f1118' },
      layoutSketch: {
        kind: 'one_region_discovery_loop',
        regions: [
          { id: 'center', label: 'Featured', role: 'featured drops · prompts · media', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Featured', body: 'Owner-chosen media leads the loop.' },
        { title: 'Prompt', body: 'Members post into a named prompt or drop.' },
      ],
    },
  },
  signal_room: {
    userFacingName: 'Signal Room',
    shortDescription: 'A high-tempo media loop focused on visible activity lanes.',
    longDescription:
      'Signal Room keeps the same Discovery Loop surface but emphasizes the Signals lane, visible activity readouts, and recent public media rhythm.',
    useCase: 'A fast-moving media society where visible activity helps members decide what to open next.',
    bestFor: 'Trend-led communities, lively visual groups, drop nights, and public media societies.',
    notFor: 'Quiet reading, static showcase walls, private clubs, or room-and-channel networks.',
    audience: 'Communities that want a high-tempo media surface with clear activity context.',
    examples: [
      { title: 'Launch night loop', description: 'Fresh posts and visible signals guide members through a busy media drop.', suggestedName: 'Signal Room' },
    ],
    ownerLoop:
      'Seed the loop, choose tags, feature a post, add a resource, and keep the visible lanes honest.',
    memberLoop:
      'Browse Signals or Fresh, open media detail, react, comment, save, and share public posts.',
    emptyStatePromise:
      'A fresh Signal Room opens with setup tasks for the first media post, tags, prompt label, resource, feature, and share link.',
    populatedStatePromise:
      'The loop reads as an active media society with visible signals, fresh posts, tags, and featured anchors.',
    suggestedChannelsExplanation:
      'No channels. Signal Room uses lanes and activity readouts instead of chat rails.',
    visualIdentityExplanation:
      'The same signal-room surface as every Discovery Loop variant, with Signals as the emphasized lane.',
    menu: {
      eyebrow: 'Variant',
      title: 'Signal Room',
      subtitle: 'Activity-led media loop',
      badge: 'Signals',
      cardTone: 'electric',
      recommendedFor: 'You expect steady media activity and want it visible.',
      avoidIf: 'You want a quiet, slow, gallery-like surface.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'activity',
      accent: '#3fe0c8',
      swatch: { primary: '#3fe0c8', surface: '#0a0a0f', rail: '#0f1118' },
      layoutSketch: {
        kind: 'one_region_discovery_loop',
        regions: [
          { id: 'center', label: 'Signals', role: 'activity readouts · fresh media', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Signals', body: 'Visible community activity.' },
        { title: 'Fresh', body: 'Recent posts stay close.' },
      ],
    },
  },
  // ── Collection Atlas variants (boards_collections.collection_atlas) ───────
  moodboard_studio: {
    userFacingName: 'Moodboard Studio',
    shortDescription: 'A visual source atlas for palettes, textures, shapes, scenes, and references.',
    longDescription:
      'Moodboard Studio is Collection Atlas for visual inspiration. It starts ' +
      'with sections for palettes, textures, shapes, scenes, and references, plus a Studio Sources label for supporting material.',
    useCase: 'A source-aware moodboard and visual reference table.',
    bestFor: 'Design projects, visual research, art direction, spatial references, and material studies.',
    notFor: 'Fast social posting, chat rooms, commerce, or final gallery presentation.',
    audience: 'Designers, artists, stylists, builders, curators, and visual researchers.',
    examples: [
      { title: 'Studio source board', description: 'Palettes, textures, shapes, scenes, and references for one project.', suggestedName: 'Studio Atlas' },
    ],
    ownerLoop:
      'Add visual entries, group them into sections, attach source material, and feature the defining reference.',
    memberLoop:
      'Browse sections, open entries for context, and access permitted source material.',
    emptyStatePromise:
      'A fresh Moodboard Studio opens with visual section presets and setup tasks for the first entry, source, section, feature, and share link.',
    populatedStatePromise:
      'The atlas reads as a source table of visual entries, section regions, pinned references, and Studio Sources.',
    suggestedChannelsExplanation:
      'No channels. Collection Atlas uses sections and the Verse Library instead of rooms or chat.',
    visualIdentityExplanation:
      'A dark field-table surface with quiet atlas cards and a source-aware accent.',
    menu: {
      eyebrow: 'Variant',
      title: 'Moodboard Studio',
      subtitle: 'Palette · Texture · Shape',
      badge: 'Default',
      cardTone: 'cool',
      recommendedFor: 'You collect visual inspiration and material references.',
      avoidIf: 'You need chat, a public media feed, or a finished gallery wall.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'map',
      accent: '#5aa87a',
      swatch: { primary: '#5aa87a', surface: '#0f1512', rail: '#141b17' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'palette · texture · shape · scenes · references', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Palette · Texture · Shape · Scenes · References' },
        { title: 'Sources', body: 'Studio Sources' },
      ],
    },
  },
  reference_library: {
    userFacingName: 'Reference Library',
    shortDescription: 'A durable source atlas for sources, people, places, terms, and open questions.',
    longDescription:
      'Reference Library is Collection Atlas for durable source work. It starts ' +
      'with sections for sources, people, places, terms, and open questions, plus a Reference Library label for supporting material.',
    useCase: 'A navigable library of references, links, PDFs, people, places, and terms.',
    bestFor: 'Reference collections, study libraries, field guides, source lists, and project glossaries.',
    notFor: 'Citation graphs, PDF annotation, chat rooms, or a pure file manager.',
    audience: 'Researchers, students, writers, curators, collectors, and project teams.',
    examples: [
      { title: 'Field reference shelf', description: 'Sources, people, places, terms, and questions around one topic.', suggestedName: 'Reference Atlas' },
    ],
    ownerLoop:
      'Add source entries, keep people and terms organized, attach files or links, and share the atlas.',
    memberLoop:
      'Scan sections, open entries for source context, and revisit open questions.',
    emptyStatePromise:
      'A fresh Reference Library opens with source/person/place/term sections and setup tasks for entries and sources.',
    populatedStatePromise:
      'The atlas becomes a durable reference shelf with named sections, sourced entries, and attached library material.',
    suggestedChannelsExplanation:
      'No channels. Collection Atlas keeps structure in sections and source entries.',
    visualIdentityExplanation:
      'A quiet catalogue surface tuned for source labels, references, and durable browsing.',
    menu: {
      eyebrow: 'Variant',
      title: 'Reference Library',
      subtitle: 'Sources · People · Places',
      badge: 'Library',
      cardTone: 'muted',
      recommendedFor: 'You want a durable source collection people can revisit.',
      avoidIf: 'You need chat, PDF annotation, or a generic file library.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'library',
      accent: '#c08b45',
      swatch: { primary: '#c08b45', surface: '#0c0d11', rail: '#13141a' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'sources · people · places · terms · questions', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Sources · People · Places · Terms · Open Questions' },
        { title: 'Sources', body: 'Reference Library' },
      ],
    },
  },
  research_collection: {
    userFacingName: 'Research Collection',
    shortDescription: 'A research atlas for evidence, notes, papers, leads, and decisions.',
    longDescription:
      'Research Collection is Collection Atlas for active inquiry. It starts ' +
      'with sections for evidence, notes, papers, leads, and decisions, plus a Research Sources label for supporting material.',
    useCase: 'A source-backed research collection around a project or question.',
    bestFor: 'Evidence logs, project research, decision records, paper collections, and field captures.',
    notFor: 'Task management, live chat, issue tracking, or citation-network software.',
    audience: 'Researchers, project teams, writers, investigators, students, and curators.',
    examples: [
      { title: 'Project research map', description: 'Evidence, notes, papers, leads, and decisions gathered over time.', suggestedName: 'Research Atlas' },
    ],
    ownerLoop:
      'Add evidence and notes, attach source material, feature key decisions, and keep leads organized.',
    memberLoop:
      'Browse the research sections, inspect entries, and follow the current decision trail.',
    emptyStatePromise:
      'A fresh Research Collection opens with research section presets and setup tasks for entries, sources, sections, and sharing.',
    populatedStatePromise:
      'The atlas reads as a project memory with evidence, notes, papers, leads, decisions, and Research Sources.',
    suggestedChannelsExplanation:
      'No channels. Research Collection uses atlas entries and sections instead of chat structure.',
    visualIdentityExplanation:
      'A compact research table with source marks, section labels, and restrained atlas chrome.',
    menu: {
      eyebrow: 'Variant',
      title: 'Research Collection',
      subtitle: 'Evidence · Notes · Decisions',
      badge: 'Research',
      cardTone: 'cool',
      recommendedFor: 'You are collecting evidence, decisions, notes, examples, and leads.',
      avoidIf: 'You need task boards, issue states, or live chat.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'map',
      accent: '#4e8c73',
      swatch: { primary: '#4e8c73', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'evidence · notes · papers · leads · decisions', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Evidence · Notes · Papers · Leads · Decisions' },
        { title: 'Sources', body: 'Research Sources' },
      ],
    },
  },
  // ── Reader variants (editorial archive — no chat, boards, or discovery) ────
  research_archive: {
    userFacingName: 'Research Archive',
    shortDescription: 'A source-backed archive for papers, notes, literature, and reports.',
    longDescription:
      'Research Archive is for work that needs sources around it. It starts ' +
      'with topics for papers, source notes, literature, and reports, then ' +
      'keeps supporting PDFs, links, and files in the Reference Shelf.',
    useCase: 'A public or member-facing shelf for papers, sources, and research notes.',
    bestFor: 'Research paper shelves, reading rooms, working-paper archives.',
    notFor: 'Live discussion rooms, peer review workflows, citation graphs, or annotation systems.',
    audience: 'Researchers, writers, study groups, labs, and independent scholars.',
    examples: [
      { title: 'Working paper shelf', description: 'Papers and source notes grouped by topic.', suggestedName: 'Research Reader' },
    ],
    ownerLoop:
      'Choose topics, publish work entries, attach references, and feature the defining work.',
    memberLoop:
      'Read the latest work, browse by topic, and open permitted source materials.',
    emptyStatePromise:
      'A fresh Research Archive opens with paper/source/report topics and setup tasks for the first work and reference.',
    populatedStatePromise:
      'The archive has a latest work, topic filters, featured entries, and a Reference Shelf.',
    suggestedChannelsExplanation:
      'No channels. Reader uses topic presets and the Verse Library instead of rooms or chat.',
    visualIdentityExplanation:
      'Ink Archive surfaces with restrained brass accents and reader-first typography.',
    menu: {
      eyebrow: 'Variant',
      title: 'Research Archive',
      subtitle: 'Papers, sources, notes',
      badge: 'Default',
      cardTone: 'muted',
      recommendedFor: 'You need a source-aware archive for research writing.',
      avoidIf: 'You need peer review, annotations, or chat.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#0a0908', rail: '#100e0c' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Archive', role: 'papers · sources · notes', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Papers · Sources · Notes · Literature · Reports' },
        { title: 'Latest work', body: 'A paper entry with source label and excerpt.' },
        { title: 'References', body: 'PDFs and source links in the Reference Shelf.' },
      ],
    },
  },
  independent_journal: {
    userFacingName: 'Independent Journal',
    shortDescription: 'A quiet publication for essays, letters, reviews, field notes, and updates.',
    longDescription:
      'Independent Journal is Reader for author-backed publishing. It starts ' +
      'with essay and field-note topics, keeps works text-first, and gives ' +
      'the owner a setup checklist for bio, topics, first work, references, and sharing.',
    useCase: 'A small publication or personal writing archive.',
    bestFor: 'Essay archives, independent journals, letters, reviews, field notes.',
    notFor: 'Fast social feeds, comments-first spaces, chat rooms, or boards.',
    audience: 'Writers, editors, curators, and small publications.',
    examples: [
      { title: 'Essay archive', description: 'Essays and letters grouped by topic with a calm Reference Shelf.', suggestedName: 'The Journal' },
    ],
    ownerLoop:
      'Write entries, keep the author profile current, attach references, and share the archive.',
    memberLoop:
      'Browse latest and featured writing, read works, and open public references.',
    emptyStatePromise:
      'A fresh Independent Journal opens with essay/letter/review topics and a publish-first-work checklist.',
    populatedStatePromise:
      'The journal reads as a publication: masthead, works index, featured writing, and references.',
    suggestedChannelsExplanation:
      'No channels. Reader keeps publishing structure in works and topics.',
    visualIdentityExplanation:
      'A quiet editorial surface with brass accents and serif reading rhythm.',
    menu: {
      eyebrow: 'Variant',
      title: 'Independent Journal',
      subtitle: 'Essays and field notes',
      badge: 'Journal',
      cardTone: 'muted',
      recommendedFor: 'You want a small publication or personal archive.',
      avoidIf: 'You want live community chat or visual boards.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Journal', role: 'essays · letters · field notes', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Essays · Letters · Reviews · Field Notes · Updates' },
        { title: 'Featured', body: 'A defining essay highlighted for readers.' },
        { title: 'About', body: 'Author profile and archive context.' },
      ],
    },
  },
  project_archive: {
    userFacingName: 'Project Archive',
    shortDescription: 'A documentation archive for decisions, references, reports, and changelog entries.',
    longDescription:
      'Project Archive is Reader for durable project memory. It starts with ' +
      'documentation, decisions, references, reports, and changelog topics, ' +
      'then keeps files and source notes in the Reference Shelf.',
    useCase: 'A readable archive for project documentation and source-backed updates.',
    bestFor: 'Project docs, decision logs, reference libraries, small publication archives.',
    notFor: 'Task management, issue lifecycles, chat, or advanced search.',
    audience: 'Project teams, maintainers, research groups, and documentation owners.',
    examples: [
      { title: 'Project record', description: 'Decisions and reports backed by references and source files.', suggestedName: 'Project Reader' },
    ],
    ownerLoop:
      'Publish documentation entries, attach references, feature key decisions, and share the archive.',
    memberLoop:
      'Scan the works index, filter by topic, and open permitted source material.',
    emptyStatePromise:
      'A fresh Project Archive opens with documentation/decision topics and setup tasks for the first work and reference.',
    populatedStatePromise:
      'The archive becomes a source-backed project memory with latest, featured, topics, and references.',
    suggestedChannelsExplanation:
      'No channels. Reader uses topics and references instead of chat structure.',
    visualIdentityExplanation:
      'A calmer documentation shelf with restrained brass accents on dark graphite.',
    menu: {
      eyebrow: 'Variant',
      title: 'Project Archive',
      subtitle: 'Docs, decisions, references',
      badge: 'Project',
      cardTone: 'cool',
      recommendedFor: 'You need a durable documentation archive.',
      avoidIf: 'You need task boards, issue states, or chat.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#11141b', rail: '#181c25' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Archive', role: 'docs · decisions · reports', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Documentation · Decisions · References · Reports · Changelog' },
        { title: 'Works', body: 'Documentation entries with source labels.' },
        { title: 'Shelf', body: 'Files and notes in the Reference Shelf.' },
      ],
    },
  },
  // ── Showcase Wall variants (visual wall — no chat or marketplace) ─────────
  artist_portfolio: {
    userFacingName: 'Artist Portfolio',
    shortDescription: 'A portfolio wall for featured works, statements, series, and a press kit.',
    longDescription:
      'Artist Portfolio is for artists, photographers, illustrators, and makers who want their work to read as a wall. ' +
      'It emphasizes featured pieces, title/statement context, medium and year, series labels, and a nearby press kit.',
    useCase: 'A public portfolio wall for a body of visual work.',
    bestFor: 'Artists, photographers, illustrators, makers, and small visual archives.',
    notFor: 'Fast posting, chat, sales checkout, commissions, or drag-and-drop exhibition design.',
    audience: 'Creators and curators presenting image-dominant work.',
    examples: [
      { title: 'Portfolio wall', description: 'Featured pieces, series labels, and a press kit.', suggestedName: 'Studio Wall' },
    ],
    ownerLoop:
      'Add works, write statements, feature a piece, group works into series, and keep press materials nearby.',
    memberLoop:
      'Browse the wall, open works for context, and access permitted materials.',
    emptyStatePromise:
      'A fresh Artist Portfolio opens with setup tasks for the wall statement, first work, featured piece, material, series, and share link.',
    populatedStatePromise:
      'The wall carries featured work, framed entries, series labels, and a Press Kit shelf.',
    suggestedChannelsExplanation:
      'No channels. Showcase Wall uses works, series, and materials instead of chat structure.',
    visualIdentityExplanation:
      'Graphite gallery surface with a selected-work accent and quiet museum-wall spacing.',
    menu: {
      eyebrow: 'Variant',
      title: 'Artist Portfolio',
      subtitle: 'Featured work and press kit',
      badge: 'Default',
      cardTone: 'minimal',
      recommendedFor: 'You want a portfolio that feels like a gallery wall.',
      avoidIf: 'You want a social image grid or sales flow.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'frame',
      accent: '#cf4a3a',
      swatch: { primary: '#cf4a3a', surface: '#0b0b0d', rail: '#111115' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Wall', role: 'featured · works · series · materials', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Featured', body: 'A selected piece leads the wall.' },
        { title: 'Series', body: 'Works grouped by portfolio series.' },
        { title: 'Press Kit', body: 'Notes, links, files, and credits.' },
      ],
    },
  },
  studio_lookbook: {
    userFacingName: 'Studio Lookbook',
    shortDescription: 'A studio wall for projects, client credits, sets, and lookbook materials.',
    longDescription:
      'Studio Lookbook is for studios, agencies, fashion teams, and product teams. ' +
      'It presents image works as projects with client or credit context, project series, and studio materials nearby.',
    useCase: 'A polished wall for project images, campaign sets, and lookbook files.',
    bestFor: 'Studios, agencies, fashion/product teams, art directors, and design archives.',
    notFor: 'Chat rooms, live project management, sales CRM, or marketplace listings.',
    audience: 'Creative teams presenting visual project work.',
    examples: [
      { title: 'Studio lookbook', description: 'Project series, credits, and a lookbook file shelf.', suggestedName: 'Lookbook Wall' },
    ],
    ownerLoop:
      'Publish project works, add credits, group them into sets, feature a project, and keep studio materials nearby.',
    memberLoop:
      'Scan project sets, open work details, and access permitted lookbook materials.',
    emptyStatePromise:
      'A fresh Studio Lookbook opens with setup tasks for statement, first work, details, featured project, material, series, and share link.',
    populatedStatePromise:
      'The wall reads as project sets with credits, featured work, and Studio Materials.',
    suggestedChannelsExplanation:
      'No channels. Sets are series labels first; boards can support richer grouping later.',
    visualIdentityExplanation:
      'Cool graphite and studio spacing with image-first masonry rhythm.',
    menu: {
      eyebrow: 'Variant',
      title: 'Studio Lookbook',
      subtitle: 'Projects, credits, materials',
      badge: 'Studio',
      cardTone: 'cool',
      recommendedFor: 'You present project imagery and supporting studio materials.',
      avoidIf: 'You need a task board, CRM, or chat-led workspace.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'images',
      accent: '#9fb2c9',
      swatch: { primary: '#9fb2c9', surface: '#11141b', rail: '#181c25' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Lookbook', role: 'projects · sets · credits · materials', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Projects', body: 'Campaign and studio work entries.' },
        { title: 'Credits', body: 'Client, location, and collaborator notes.' },
        { title: 'Materials', body: 'Lookbook files and supporting links.' },
      ],
    },
  },
  exhibition_wall: {
    userFacingName: 'Exhibition Wall',
    shortDescription: 'An exhibition wall for a show statement, featured piece, sequence, and catalogue materials.',
    longDescription:
      'Exhibition Wall is for gallery shows, student showcases, curated archives, and temporary exhibitions. ' +
      'It emphasizes a wall statement, works in sequence, a selected piece, and exhibit materials.',
    useCase: 'A calm exhibition page with sequenced works and support materials.',
    bestFor: 'Gallery shows, school showcases, curated visual archives, and exhibition records.',
    notFor: 'Marketplace sales, event scheduling, ticketing, or drag-and-drop floor plans.',
    audience: 'Curators, artists, galleries, schools, and visual archive owners.',
    examples: [
      { title: 'Exhibit wall', description: 'Statement, selected piece, sequenced works, and catalogue links.', suggestedName: 'Exhibition Wall' },
    ],
    ownerLoop:
      'Write the statement, publish works, feature one piece, sequence series labels, and add exhibit materials.',
    memberLoop:
      'Read the statement, move through works, and open permitted catalogue materials.',
    emptyStatePromise:
      'A fresh Exhibition Wall opens with tasks for statement, first work, details, featured piece, material, series, and share link.',
    populatedStatePromise:
      'The wall feels like an exhibition with selected work, sequenced entries, and Exhibit Materials.',
    suggestedChannelsExplanation:
      'No channels. Showcase Wall keeps structure in works, series, and materials.',
    visualIdentityExplanation:
      'Museum-wall rhythm with a warm selected-work accent and restrained gallery chrome.',
    menu: {
      eyebrow: 'Variant',
      title: 'Exhibition Wall',
      subtitle: 'Statement, sequence, catalogue',
      badge: 'Exhibit',
      cardTone: 'muted',
      recommendedFor: 'You need an exhibition-like presentation of works.',
      avoidIf: 'You need ticketing, commerce, or event scheduling.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'gallery-horizontal',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#0b0b0d', rail: '#111115' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Exhibit', role: 'statement · sequence · materials', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Statement', body: 'A wall statement introduces the show.' },
        { title: 'Sequence', body: 'Works can be grouped by series.' },
        { title: 'Catalogue', body: 'Exhibit materials stay nearby.' },
      ],
    },
  },
  // ── Hearth variants (single-room soft presence — no channels) ──────────────
  cozy: {
    userFacingName: 'Cozy',
    shortDescription: 'A warm, unhurried room set to a slow golden mood.',
    longDescription:
      'Cozy is the default Hearth: one warm room at golden hour. The mood ' +
      'runs slow and warm, the always-on prompt asks something small, and ' +
      'presence stays gentle. It is the most intimate way to keep a few ' +
      'people quietly together.',
    useCase: 'An intimate always-on room for a small, close group.',
    bestFor: 'Inner circles, close creator rooms, quiet co-presence.',
    notFor: 'Scheduled rituals, busy chat, large public communities.',
    audience: 'A handful of people who want to feel together without posting.',
    examples: [
      { title: 'Golden-hour studio', description: 'A room set to “slow & golden” with one small daily prompt.', suggestedName: 'The Hearth' },
    ],
    ownerLoop:
      'Set the room mood, keep one small prompt alive, pin a drop, and ' +
      'invite a few people in.',
    memberLoop:
      'Enter and feel the mood, answer the prompt in a tap, leave a light ' +
      'trace, and see who is around.',
    emptyStatePromise:
      'A fresh Cozy Hearth opens with a warm mood, one starter prompt, and ' +
      'the owner’s first trace — it feels inhabited from the first visit.',
    populatedStatePromise:
      'The room carries a living mood, a rotating prompt, recent traces, and ' +
      'a pinned drop — warm even when no one is typing.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a starter prompt and a mood instead of a channel list.',
    visualIdentityExplanation:
      'Warm ember accent on a near-black surface — a studio apartment at golden hour.',
    menu: {
      eyebrow: 'Variant',
      title: 'Cozy',
      subtitle: 'Slow, golden, intimate',
      badge: 'Default',
      cardTone: 'warm',
      recommendedFor: 'You want the warmest, most intimate single room.',
      avoidIf: 'You want a schedule, a ritual, or channels.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'flame',
      accent: '#e8a24a',
      swatch: { primary: '#e8a24a', surface: '#000000', rail: '#0c0d11' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity',  role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'The Hearth', role: 'lounge (mood · presence · prompt · traces)', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Mood',     body: 'slow & golden' },
        { title: 'Prompt',   body: 'The smallest good thing today?' },
        { title: 'Presence', body: 'A wave · a check-in' },
      ],
    },
  },
  studio: {
    userFacingName: 'Studio',
    shortDescription: 'A heads-down room with a cooler, focused mood.',
    longDescription:
      'Studio is a Hearth for people who want to be together while they ' +
      'work. The mood is cooler and quieter, the prompt nudges toward what ' +
      'you are making, and presence reads like a shared workspace rather ' +
      'than a hangout.',
    useCase: 'A calm co-working room where presence beats posting.',
    bestFor: 'Creative co-working, focus rooms, maker circles.',
    notFor: 'Loud social chat, scheduled rituals, large communities.',
    audience: 'People who want quiet company while they make things.',
    examples: [
      { title: 'Maker’s studio', description: 'A focus room set to “heads-down” with a what-are-you-making prompt.', suggestedName: 'The Studio' },
    ],
    ownerLoop:
      'Set a focused mood, keep a making-oriented prompt alive, pin a ' +
      'resource, and invite your circle.',
    memberLoop:
      'Drop in to work alongside others, answer the prompt, leave a trace ' +
      'when you start or finish.',
    emptyStatePromise:
      'A fresh Studio opens with a focused mood, a making prompt, and the ' +
      'owner’s first trace so it reads as a real workspace immediately.',
    populatedStatePromise:
      'Quiet presence, a steady focus mood, and traces of what people are ' +
      'working on keep the room useful without chatter.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a focus prompt and a mood instead of a channel list.',
    visualIdentityExplanation:
      'Cool graphite with a soft accent — a calm creative workspace.',
    menu: {
      eyebrow: 'Variant',
      title: 'Studio',
      subtitle: 'Cool, focused, co-working',
      badge: 'Focus',
      cardTone: 'cool',
      recommendedFor: 'You want a quiet room to be productive together in.',
      avoidIf: 'You want a warm hangout or a scheduled ritual.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'flame',
      accent: '#9fb2c9',
      swatch: { primary: '#9fb2c9', surface: '#10131a', rail: '#161a22' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'The Studio', role: 'lounge (mood · presence · prompt · traces)', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Mood',     body: 'heads-down' },
        { title: 'Prompt',   body: 'What are you making today?' },
        { title: 'Presence', body: 'Two people · working' },
      ],
    },
  },
  salon: {
    userFacingName: 'Salon',
    shortDescription: 'A refined members’ room with a considered mood.',
    longDescription:
      'Salon is the most composed Hearth: an intimate members’ room with a ' +
      'considered mood and a more thoughtful prompt. It feels like a quiet ' +
      'evening gathering — small, warm, and a little elevated.',
    useCase: 'An elevated, invite-only room for a considered circle.',
    bestFor: 'Members’ rooms, considered communities, intimate salons.',
    notFor: 'Casual drop-in chat, schedules, channel networks.',
    audience: 'A small circle that values a more composed room.',
    examples: [
      { title: 'Evening salon', description: 'A jewel-toned room set to “considered” with a reflective prompt.', suggestedName: 'The Salon' },
    ],
    ownerLoop:
      'Curate the mood, write a thoughtful prompt, pin something worth ' +
      'keeping, and invite by hand.',
    memberLoop:
      'Arrive into a composed room, answer with a little care, leave a ' +
      'considered trace, and sense who else is present.',
    emptyStatePromise:
      'A fresh Salon opens with a considered mood, a reflective starter ' +
      'prompt, and the owner’s trace so it feels intentional from entry.',
    populatedStatePromise:
      'A steady, refined mood with thoughtful answers and a curated pin ' +
      'keeps the room feeling like a small evening gathering.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a reflective prompt and a mood instead of a channel list.',
    visualIdentityExplanation:
      'Refined charcoal with a jewel violet accent — an intimate members’ room.',
    menu: {
      eyebrow: 'Variant',
      title: 'Salon',
      subtitle: 'Composed, intimate, considered',
      badge: 'Refined',
      cardTone: 'warm',
      recommendedFor: 'You want an elevated, invite-only single room.',
      avoidIf: 'You want something casual or scheduled.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'flame',
      accent: '#a678ff',
      swatch: { primary: '#a678ff', surface: '#14101c', rail: '#1b1626' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'The Salon', role: 'lounge (mood · presence · prompt · traces)', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Mood',     body: 'considered' },
        { title: 'Prompt',   body: 'What are you sitting with lately?' },
        { title: 'Presence', body: 'A small circle, present' },
      ],
    },
  },
  // ── Open Hours variants (single ritual room — no channels) ─────────────────
  daily_ritual: {
    userFacingName: 'Daily Ritual',
    shortDescription: 'A room that meets every day around one recurring prompt.',
    longDescription:
      'Daily Ritual is the default Open Hours: a single room with a daily ' +
      'heartbeat. Each day a ritual opens with a countdown, the room answers ' +
      'a recurring prompt, responses gather as a stream, and the closed ' +
      'ritual archives into memory. A soft streak rewards showing up.',
    useCase: 'A daily check-in room with a live ritual and a countdown.',
    bestFor: 'Daily check-ins, gentle standups, everyday rituals.',
    notFor: 'Always-on hangouts with no schedule, channel networks.',
    audience: 'A group that wants to meet briefly every day.',
    examples: [
      { title: 'Three words for today', description: 'Opens at 6pm, closes after four hours, with a streak chip.', suggestedName: 'Today' },
    ],
    ownerLoop:
      'Pick the cadence, confirm the daily prompt, feature a standout ' +
      'answer, and watch the streak build.',
    memberLoop:
      'Open the live ritual, answer before the countdown ends, see the ' +
      'response stream, and keep your streak.',
    emptyStatePromise:
      'A fresh Daily Ritual opens with a live first ritual already running ' +
      'on a countdown — the room has a heartbeat from minute one.',
    populatedStatePromise:
      'A live ritual with a countdown, a growing response stream, a visible ' +
      'week strip, and an archive of past days.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a live ritual and a cadence instead of a channel list.',
    visualIdentityExplanation:
      'Twilight indigo accent on midnight — a club with standing hours.',
    menu: {
      eyebrow: 'Variant',
      title: 'Daily Ritual',
      subtitle: 'A daily heartbeat',
      badge: 'Default',
      cardTone: 'twilight',
      recommendedFor: 'You want the room to meet every day around one prompt.',
      avoidIf: 'You want a weekly rhythm or an always-on room.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'clock',
      accent: '#9aa6f5',
      swatch: { primary: '#9aa6f5', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity · streak', weight: 'thin' },
          { id: 'center', label: 'Today', role: 'live ritual · response stream · week strip · archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Live ritual', body: 'Three words for today · closes in 4h' },
        { title: 'This week',   body: 'Mon ●  Tue ●  Wed ○' },
        { title: 'Streak',      body: '6 days in a row' },
      ],
    },
  },
  weekly_club: {
    userFacingName: 'Weekly Club',
    shortDescription: 'A salon that meets on a weekly schedule of rituals.',
    longDescription:
      'Weekly Club is an Open Hours room with a weekly rhythm. Instead of a ' +
      'daily beat, it runs a small schedule of rituals across the week ' +
      '(question · show-&-tell · wind-down), each opening with a countdown ' +
      'and archiving when it closes.',
    useCase: 'A weekly salon with a small schedule of scheduled rituals.',
    bestFor: 'Weekly clubs, salons, recurring creator hours.',
    notFor: 'Daily check-ins, always-on rooms, channel networks.',
    audience: 'A community that gathers a few times a week.',
    examples: [
      { title: 'Weekly salon', description: 'Mon question · Wed show-&-tell · Fri wind-down on a weekly cadence.', suggestedName: 'The Club' },
    ],
    ownerLoop:
      'Shape the week’s schedule, confirm each ritual prompt, feature the ' +
      'best responses, and keep the rhythm.',
    memberLoop:
      'Show up for the week’s rituals, answer when one is live, and revisit ' +
      'the archive between meetings.',
    emptyStatePromise:
      'A fresh Weekly Club opens with its first ritual live and a visible ' +
      'week ahead so the rhythm is clear from the start.',
    populatedStatePromise:
      'A visible weekly schedule, a live ritual when it is time, response ' +
      'streams per ritual, and an archive of past weeks.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a weekly ritual schedule instead of a channel list.',
    visualIdentityExplanation:
      'Deep plum accent on a dawn surface with a serif voice — a salon that meets on a schedule.',
    menu: {
      eyebrow: 'Variant',
      title: 'Weekly Club',
      subtitle: 'A weekly rhythm',
      badge: 'Weekly',
      cardTone: 'twilight',
      recommendedFor: 'You want a small weekly schedule of rituals.',
      avoidIf: 'You want a daily beat or an always-on hangout.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'clock',
      accent: '#9b5fb0',
      swatch: { primary: '#9b5fb0', surface: '#14101c', rail: '#1b1626' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity · streak', weight: 'thin' },
          { id: 'center', label: 'This Week', role: 'live ritual · response stream · week schedule · archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'This week', body: 'Mon question · Wed show-&-tell · Fri wind-down' },
        { title: 'Live now',  body: 'Wed show-&-tell · closes in 3h' },
        { title: 'Archive',   body: 'Last week’s rituals' },
      ],
    },
  },
  standup: {
    userFacingName: 'Standup',
    shortDescription: 'A team’s gentle daily standup in one ritual room.',
    longDescription:
      'Standup is a utilitarian Open Hours room for a team. A short daily ' +
      'ritual opens on a compact schedule, members answer in a tap, and the ' +
      'host can run it in broadcast mode for larger groups. Closed standups ' +
      'archive so nothing is lost.',
    useCase: 'A quick daily team standup with a countdown and an archive.',
    bestFor: 'Teams, working groups, gentle daily standups.',
    notFor: 'Casual hangouts, weekly-only clubs, channel networks.',
    audience: 'A team that wants a low-friction daily check-in.',
    examples: [
      { title: 'Daily standup', description: 'A compact daily ritual: what are you on, anything blocking you?', suggestedName: 'Standup' },
    ],
    ownerLoop:
      'Set the standup time, confirm the prompt, run it live or in ' +
      'broadcast, and feature blockers worth surfacing.',
    memberLoop:
      'Answer the standup before it closes, scan the response stream, and ' +
      'check the archive for what you missed.',
    emptyStatePromise:
      'A fresh Standup opens with the first standup already live on a ' +
      'countdown so the team has a rhythm from day one.',
    populatedStatePromise:
      'A live standup with a countdown, a compact response stream, and a ' +
      'clean archive of past days.',
    suggestedChannelsExplanation:
      'No channels. The room launches with a live standup and a cadence instead of a channel list.',
    visualIdentityExplanation:
      'Slate utility with a calm accent and monospace voice — a team’s gentle daily.',
    menu: {
      eyebrow: 'Variant',
      title: 'Standup',
      subtitle: 'A team’s daily',
      badge: 'Team',
      cardTone: 'cool',
      recommendedFor: 'You want a quick daily check-in for a team.',
      avoidIf: 'You want a social hangout or a weekly-only rhythm.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'clock',
      accent: '#8aa0b8',
      swatch: { primary: '#8aa0b8', surface: '#10131a', rail: '#161a22' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity · streak', weight: 'thin' },
          { id: 'center', label: 'Standup', role: 'live ritual · response stream · week strip · archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Live standup', body: 'What are you on today? · closes in 2h' },
        { title: 'This week',    body: 'Mon ●  Tue ●  Wed ○' },
        { title: 'Archive',      body: 'Yesterday’s standup' },
      ],
    },
  },
  public_community: {
    userFacingName: 'Public Community',
    shortDescription: 'Open community for a public audience.',
    longDescription:
      'A Public Community is a room network anyone can join. Owners post ' +
      'announcements, members chat in topic channels, and suggested channels ' +
      'add more rooms as the community grows.',
    useCase: 'Open community for a public audience.',
    bestFor: 'Topic communities, fandom spaces, public clubs, launches, and member growth.',
    notFor: 'Invite-only circles, private journals, single-creator broadcasts.',
    audience: 'Anyone interested in the topic.',
    examples: [
      {
        title: 'Public film club',
        description: 'A public film club with #start-here, #announcements, #general, #questions, and #drops.',
        suggestedName: 'Film Club',
      },
    ],
    ownerLoop:
      'Publish rules, welcome people, create topic channels, moderate ' +
      'activity, and grow the room network.',
    memberLoop:
      'Join, read orientation, introduce themselves, follow active rooms, ' +
      'and contribute to open channels.',
    emptyStatePromise:
      'New Verses launch with welcome, community, and media rooms so the ' +
      'first visitor sees an organized space, not a blank room.',
    populatedStatePromise:
      'Members move between rooms, channels collect daily conversation, ' +
      'and the owner posts announcements that everyone reads.',
    suggestedChannelsExplanation:
      'A public community grows fastest when there are obvious places to ' +
      'plan and to give feedback — those channels are suggested by default.',
    visualIdentityExplanation:
      'Rora teal accents on a midnight surface. Dense rails so members can ' +
      'scan many rooms at once.',
    menu: {
      eyebrow: 'Variant',
      title: 'Public Community',
      subtitle: 'Open, growth-oriented, room-rich',
      badge: 'Public',
      cardTone: 'electric',
      recommendedFor: 'You want anyone to be able to join and contribute.',
      avoidIf: 'You want to gate entry behind invites or approvals.',
    },
    visual: {
      thumbnailKind: 'chat_rooms',
      icon: 'messages-square',
      accent: '#3DD1B3',
      swatch: { primary: '#3DD1B3', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',     weight: 'thin' },
          { id: 'rail',   label: 'Rooms',        role: 'room navigation',    weight: 'narrow' },
          { id: 'left',   label: 'Channels',     role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',      weight: 'wide' },
          { id: 'right',  label: 'Members',      role: 'member presence',    weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Rooms',    body: 'Welcome, Community, Media' },
        { title: 'Channels', body: '#start-here, #general, #drops' },
        { title: 'Members',  body: 'Open list with member presence.' },
      ],
    },
  },
  private_club: {
    userFacingName: 'Private Club',
    shortDescription: 'Gated club where membership and access matter.',
    longDescription:
      'A Private Club is invite-only by default. The room network is smaller, ' +
      'the rooms feel calmer, and there is a member lounge for slower ' +
      'conversation. Owners control entry and keep the staff side organized.',
    useCase: 'Gated club where membership and access matter.',
    bestFor: 'Invite-only circles, paid or private groups, staff-led communities, and trusted member spaces.',
    notFor: 'Public growth, anonymous posting, viral discovery.',
    audience: 'Invited members and approved guests.',
    examples: [
      {
        title: 'Private design club',
        description: 'A private design club with welcome channels, a member lounge, and private staff planning.',
        suggestedName: 'Design Atelier',
      },
    ],
    ownerLoop:
      'Approve entry, manage members, post announcements, maintain private ' +
      'staff channels, and keep rules visible.',
    memberLoop:
      'Enter through invite, keep up with the lounge, follow announcements, ' +
      'and use member-only channels.',
    emptyStatePromise:
      'Even with no members yet, the club launches with welcome, community, ' +
      'and staff rooms so the first invite lands in an organized space.',
    populatedStatePromise:
      'A small, trusted member set chats in the lounge while the staff ' +
      'room stays private for planning.',
    suggestedChannelsExplanation:
      'A lounge channel is suggested by default so members have a slower, ' +
      'lower-stakes place to talk.',
    visualIdentityExplanation:
      'Soft violet on a dawn surface with comfortable top tabs — a quieter, ' +
      'less crowded posture than the public community.',
    menu: {
      eyebrow: 'Variant',
      title: 'Private Club',
      subtitle: 'Invite-only, calmer cadence',
      badge: 'Invite-only',
      cardTone: 'warm',
      recommendedFor: 'You want to gate entry and run a smaller, trusted club.',
      avoidIf: 'You want public discovery or viral growth.',
    },
    visual: {
      thumbnailKind: 'chat_rooms',
      icon: 'shield-check',
      accent: '#A678FF',
      swatch: { primary: '#A678FF', surface: '#1c1822', rail: '#241f2c' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',  weight: 'thin' },
          { id: 'tabs',   label: 'Channel tabs', role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',   weight: 'wide' },
          { id: 'right',  label: 'Members',      role: 'member presence', weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Rooms',    body: 'Welcome, Community, Staff (private)' },
        { title: 'Channels', body: '#start-here, #general, #lounge' },
        { title: 'Members',  body: 'Approved members with roles.' },
      ],
    },
  },
  creator_fan_hub: {
    userFacingName: 'Creator / Fan Hub',
    shortDescription: 'Creator-led community with audience channels.',
    longDescription:
      'A Creator/Fan Hub is built around a single creator and the audience ' +
      'that follows them. Announcements lead, drops get their own channels, ' +
      'and fan submissions have a home of their own.',
    useCase: 'Creator-led community with audience channels.',
    bestFor: 'Creators, artists, streamers, writers, and fan communities around drops or updates.',
    notFor: 'Peer-to-peer chat without a central creator, anonymous spaces.',
    audience: 'Followers, fans, supporters of a specific creator.',
    examples: [
      {
        title: 'Creator hub',
        description: 'A creator hub with #announcements, #drops, #fan-art, #feedback, and #general.',
        suggestedName: 'Studio Hub',
      },
    ],
    ownerLoop:
      'Broadcast updates, collect feedback, highlight fan submissions, and ' +
      'keep announcement channels clean.',
    memberLoop:
      'Follow creator updates, react to drops, share fan work, ask ' +
      'questions, and stay around the community.',
    emptyStatePromise:
      'The hub launches with announcements, a general chat, and a drops ' +
      'channel so the first visitor immediately sees what the creator does.',
    populatedStatePromise:
      'Fans react to drops, leave feedback, and share fan-art while the ' +
      'creator posts updates and pinned announcements.',
    suggestedChannelsExplanation:
      'A second announcement channel and a fan-art channel are suggested so ' +
      'big news has its own space and submissions never crowd general chat.',
    visualIdentityExplanation:
      'Warm ember accent on a midnight surface with channel pills. The hub ' +
      'feels more like a stage than a community lobby.',
    menu: {
      eyebrow: 'Variant',
      title: 'Creator / Fan Hub',
      subtitle: 'Creator-led, announcement-forward',
      badge: 'Creator',
      cardTone: 'warm',
      recommendedFor: 'You broadcast, drop, or release work and want fans around it.',
      avoidIf: 'You want a peer-to-peer community without a clear lead.',
    },
    visual: {
      thumbnailKind: 'chat_rooms',
      icon: 'megaphone',
      accent: '#FF5E7E',
      swatch: { primary: '#FF5E7E', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',     weight: 'thin' },
          { id: 'tabs',   label: 'Channel pills',role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',      weight: 'wide' },
          { id: 'right',  label: 'Members',      role: 'member presence',    weight: 'medium' },
        ],
      },
      previewCards: [
        { title: 'Channels', body: '#announcements, #drops, #fan-art, #feedback' },
        { title: 'Drops',    body: 'A pinned drop with reactions.' },
        { title: 'Fans',     body: 'Member grid with creator highlighted.' },
      ],
    },
  },
  friend_group: {
    userFacingName: 'Friend Group',
    shortDescription: 'Small private hangout with minimal ceremony.',
    longDescription:
      'A Friend Group is the smallest variant. One cozy room, one general ' +
      'channel, no ceremony. Use it when a few people want a shared space ' +
      'without rules, roles, or invitations to manage.',
    useCase: 'Small private hangout with minimal ceremony.',
    bestFor: 'Close friends, trusted crews, small recurring groups, and casual planning.',
    notFor: 'Public communities, large member counts, broadcast-heavy creators.',
    audience: 'A small circle of people who already know each other.',
    examples: [
      {
        title: 'Friend hangout',
        description: 'One cozy room with #general plus suggested #plans for meetups or shared decisions.',
        suggestedName: 'The Crew',
      },
    ],
    ownerLoop:
      'Invite the right people, keep the room simple, and add only the ' +
      'channels the group actually needs.',
    memberLoop:
      'Drop in, talk casually, make plans, and use the Verse like a shared ' +
      'group space.',
    emptyStatePromise:
      'The Verse launches with one main room and one general channel so ' +
      'the first message can be sent within seconds.',
    populatedStatePromise:
      'The group chats casually, plans meetups, and uses the Verse like a ' +
      'shared group thread that never gets buried.',
    suggestedChannelsExplanation:
      'A #plans channel is suggested so picking a time, place, or activity ' +
      'has a dedicated home.',
    visualIdentityExplanation:
      'Ocean accent on a dim surface with spacious bottom tabs — the most ' +
      'casual posture in the recipe.',
    menu: {
      eyebrow: 'Variant',
      title: 'Friend Group',
      subtitle: 'One room, one channel, no ceremony',
      badge: 'Cozy',
      cardTone: 'warm',
      recommendedFor: 'A small circle wants a shared private space.',
      avoidIf: 'You expect more than a handful of people to join.',
    },
    visual: {
      thumbnailKind: 'chat_cozy',
      icon: 'heart',
      accent: '#4FB3FF',
      swatch: { primary: '#4FB3FF', surface: '#1a1b22', rail: '#23252e' },
      layoutSketch: {
        kind: 'three_region_cozy',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'Conversation', role: 'primary stage',  weight: 'wide' },
          { id: 'footer', label: 'Bottom tabs',  role: 'navigation',     weight: 'thin' },
        ],
      },
      previewCards: [
        { title: 'Room',     body: 'Main room with #general.' },
        { title: 'Plans',    body: 'A suggested channel for meetups.' },
        { title: 'Friends',  body: 'A handful of trusted members.' },
      ],
    },
  },
  study_project_group: {
    userFacingName: 'Study / Project Group',
    shortDescription: 'Focused work or learning group.',
    longDescription:
      'A Study / Project Group is organized around a shared task. There is ' +
      'a general channel, a private planning room for the people running ' +
      'the project, and suggested resource and question channels so members ' +
      'know where to share what.',
    useCase: 'Focused work or learning group.',
    bestFor: 'Study cohorts, project teams, accountability groups, research circles, and resource-sharing spaces.',
    notFor: 'Open social hangouts, creator fan hubs, public discovery.',
    audience: 'Members of a study cohort or project team.',
    examples: [
      {
        title: 'Project group',
        description: 'A project group with #resources, #questions, #general, private #planning, and #mod-log.',
        suggestedName: 'Cohort 04',
      },
    ],
    ownerLoop:
      'Organize resources, answer questions, guide progress, and keep ' +
      'staff/planning work separate.',
    memberLoop:
      'Ask questions, share references, check progress, and stay aligned ' +
      'around the shared project.',
    emptyStatePromise:
      'New Verses launch with welcome, community, and a private staff room ' +
      'so the team has a place to plan from day one.',
    populatedStatePromise:
      'Members share resources, ask questions, and check progress while ' +
      'the staff side stays organized in private channels.',
    suggestedChannelsExplanation:
      'A #resources channel and a #questions channel are suggested so links ' +
      'and questions never get lost in #general.',
    visualIdentityExplanation:
      'Monospace typography on a slate surface with dense rails. The Verse ' +
      'looks like a workspace, not a lounge.',
    menu: {
      eyebrow: 'Variant',
      title: 'Study / Project Group',
      subtitle: 'Focused team with private planning',
      badge: 'Focused',
      cardTone: 'cool',
      recommendedFor: 'You want a focused work or learning space.',
      avoidIf: 'You want a casual chat room or a public community.',
    },
    visual: {
      thumbnailKind: 'chat_work',
      icon: 'clipboard-list',
      accent: '#E8EAF0',
      swatch: { primary: '#E8EAF0', surface: '#11141b', rail: '#181c25' },
      layoutSketch: {
        kind: 'four_region_chat',
        regions: [
          { id: 'topbar', label: 'Identity',     role: 'verse identity',     weight: 'thin' },
          { id: 'rail',   label: 'Rooms',        role: 'room navigation',    weight: 'narrow' },
          { id: 'left',   label: 'Channels',     role: 'channel navigation', weight: 'medium' },
          { id: 'center', label: 'Conversation', role: 'primary stage',      weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Rooms',    body: 'Welcome, Community, Staff (private)' },
        { title: 'Channels', body: '#start-here, #general, #resources, #questions' },
        { title: 'Workspace',body: 'Monospace, dense rails, calm posture.' },
      ],
    },
  },
});

// ─── Starter menu copy + visual blueprint ───────────────────────────────────

const STARTER_PRESENTATION = Object.freeze({
  // ── Discovery Loop starter (setup tasks only, no rooms/channels) ───────────
  starter_loop_foundation: {
    userFacingName: 'Loop Foundation',
    shortDescription: 'Setup tasks for a transparent media loop with lanes, tags, resources, and sharing.',
    longDescription:
      'Launches a Discovery Loop with six lane descriptors and setup tasks for the loop description, first media post, interest tags, first prompt label, featured post, first resource, and share link. Resource Pack import is planned separately.',
    bestFor: 'Discovery Loop Verses starting from posts, prompt labels, tags, and Verse Library material.',
    menu: {
      eyebrow: 'Starter',
      title: 'Loop Foundation',
      subtitle: 'Lanes · tags · resources',
      badge: 'Default',
      cardTone: 'vibrant',
      recommendedFor: 'You want the core media loop setup without channel structure.',
      avoidIf: 'You need rooms, channels, or a finished Resource Pack import.',
    },
    visual: {
      thumbnailKind: 'media_feed',
      icon: 'radar',
      accent: '#3fe0c8',
      swatch: { primary: '#3fe0c8', surface: '#0a0a0f', rail: '#0f1118' },
      layoutSketch: {
        kind: 'one_region_discovery_loop',
        regions: [
          { id: 'center', label: 'Discover', role: 'setup tasks · media lanes · resources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Setup', body: 'Description · first media · tags · prompt label' },
        { title: 'Library', body: 'First resource task, pack import later.' },
      ],
    },
  },
  // ── Collection Atlas starters (section presets only, no rooms/channels) ───
  moodboard_studio: {
    userFacingName: 'Moodboard Studio',
    shortDescription: 'Section presets for palettes, textures, shapes, scenes, and references.',
    longDescription:
      'Launches a Collection Atlas for visual research with Palette, Texture, Shape, Scenes, and References sections plus setup tasks for first entry, first section, first source, feature, import, and share.',
    bestFor: 'Moodboards, design references, material studies, visual research, and art direction.',
    menu: {
      eyebrow: 'Starter',
      title: 'Moodboard Studio',
      subtitle: 'Palette · Texture · Shape',
      badge: 'Default',
      cardTone: 'cool',
      recommendedFor: 'You want a visual source table from the first screen.',
      avoidIf: 'You need chat, commerce, or a finished portfolio wall.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'map',
      accent: '#5aa87a',
      swatch: { primary: '#5aa87a', surface: '#0f1512', rail: '#141b17' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'visual sections · entries · sources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Palette · Texture · Shape · Scenes · References' },
        { title: 'Setup', body: 'Add first entry · Add first source' },
      ],
    },
  },
  reference_library: {
    userFacingName: 'Reference Library',
    shortDescription: 'Section presets for sources, people, places, terms, and open questions.',
    longDescription:
      'Launches a Collection Atlas for durable references with Sources, People, Places, Terms, and Open Questions sections plus source-library setup tasks.',
    bestFor: 'Reference shelves, study libraries, source lists, glossaries, and field guides.',
    menu: {
      eyebrow: 'Starter',
      title: 'Reference Library',
      subtitle: 'Sources · People · Places',
      badge: 'Library',
      cardTone: 'muted',
      recommendedFor: 'You want a durable source collection people can revisit.',
      avoidIf: 'You need a pure file manager or citation graph.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'library',
      accent: '#c08b45',
      swatch: { primary: '#c08b45', surface: '#0c0d11', rail: '#13141a' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'reference sections · entries · sources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Sources · People · Places · Terms · Open Questions' },
        { title: 'Setup', body: 'Add first entry · Create first section' },
      ],
    },
  },
  research_collection: {
    userFacingName: 'Research Collection',
    shortDescription: 'Section presets for evidence, notes, papers, leads, and decisions.',
    longDescription:
      'Launches a Collection Atlas for research work with Evidence, Notes, Papers, Leads, and Decisions sections plus setup tasks for first entry, first source, feature, import, and share.',
    bestFor: 'Evidence logs, project memory, research notes, paper shelves, and decision records.',
    menu: {
      eyebrow: 'Starter',
      title: 'Research Collection',
      subtitle: 'Evidence · Notes · Decisions',
      badge: 'Research',
      cardTone: 'cool',
      recommendedFor: 'You collect evidence, notes, leads, and decisions around a project.',
      avoidIf: 'You need task management, issue tracking, or live chat.',
    },
    visual: {
      thumbnailKind: 'board_canvas',
      icon: 'map',
      accent: '#4e8c73',
      swatch: { primary: '#4e8c73', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'one_region_collection_atlas',
        regions: [
          { id: 'center', label: 'Atlas', role: 'research sections · entries · sources', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Sections', body: 'Evidence · Notes · Papers · Leads · Decisions' },
        { title: 'Setup', body: 'Add first source · Pin or feature an entry' },
      ],
    },
  },
  // ── Reader starters (topic presets only — no rooms/channels) ───────────────
  research_archive: {
    userFacingName: 'Research Archive',
    shortDescription: 'Topic presets for a source-backed paper and research shelf.',
    longDescription:
      'Launches a Reader with paper/source/note/literature/report topic ' +
      'presets and setup tasks for archive description, author bio, first work, first reference, feature, and share.',
    bestFor: 'Research archives, paper shelves, literature notes, report libraries.',
    menu: {
      eyebrow: 'Starter',
      title: 'Research Archive',
      subtitle: 'Papers · Sources · Notes',
      badge: 'Default',
      cardTone: 'muted',
      recommendedFor: 'You want a source-aware archive from the first screen.',
      avoidIf: 'You need live chat or peer review workflow.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#0a0908', rail: '#100e0c' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Archive', role: 'topic presets · works · references', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Papers · Sources · Notes · Literature · Reports' },
        { title: 'Setup', body: 'Publish first work · Add first reference' },
      ],
    },
  },
  independent_journal: {
    userFacingName: 'Independent Journal',
    shortDescription: 'Topic presets for essays, letters, reviews, field notes, and updates.',
    longDescription:
      'Launches a Reader shaped like a small publication: essay and field-note ' +
      'topics, author setup, first-work checklist, and Reference Shelf prompts.',
    bestFor: 'Personal writing archives, independent journals, small publications.',
    menu: {
      eyebrow: 'Starter',
      title: 'Independent Journal',
      subtitle: 'Essays · Letters · Reviews',
      badge: 'Journal',
      cardTone: 'muted',
      recommendedFor: 'You want a quiet author-backed publication.',
      avoidIf: 'You want a fast social feed or chat rooms.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Journal', role: 'essays · featured · about', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Essays · Letters · Reviews · Field Notes · Updates' },
        { title: 'Setup', body: 'Complete author bio · Share Reader' },
      ],
    },
  },
  project_archive: {
    userFacingName: 'Project Archive',
    shortDescription: 'Topic presets for documentation, decisions, references, reports, and changelog.',
    longDescription:
      'Launches a Reader for project memory: documentation and decision topics, ' +
      'a first-reference task, and a quiet archive surface for durable records.',
    bestFor: 'Project documentation archives, decision logs, reference shelves.',
    menu: {
      eyebrow: 'Starter',
      title: 'Project Archive',
      subtitle: 'Docs · Decisions · Changelog',
      badge: 'Project',
      cardTone: 'cool',
      recommendedFor: 'You need a readable project archive.',
      avoidIf: 'You need task boards, issue states, or advanced search.',
    },
    visual: {
      thumbnailKind: 'reader',
      icon: 'book-open',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#11141b', rail: '#181c25' },
      layoutSketch: {
        kind: 'one_region_reader',
        regions: [
          { id: 'center', label: 'Archive', role: 'docs · decisions · references', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Topics', body: 'Documentation · Decisions · References · Reports · Changelog' },
        { title: 'Setup', body: 'Publish first work · Feature an important work' },
      ],
    },
  },
  // ── Showcase Wall starters (setup tasks only — no rooms/channels) ──────────
  starter_portfolio_wall: {
    userFacingName: 'Portfolio Wall',
    shortDescription: 'A portfolio starter for wall statement, first work, featured piece, series, and press kit.',
    longDescription:
      'Launches a Showcase Wall for an artist portfolio with setup tasks for the wall statement, first work, work details, featured piece, material, series, and share link.',
    bestFor: 'Artists, photographers, illustrators, makers, and personal portfolios.',
    menu: {
      eyebrow: 'Starter',
      title: 'Portfolio Wall',
      subtitle: 'Statement · Works · Press Kit',
      badge: 'Default',
      cardTone: 'minimal',
      recommendedFor: 'You want a portfolio wall with supporting press materials.',
      avoidIf: 'You need chat, commerce, or a generic image feed.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'frame',
      accent: '#cf4a3a',
      swatch: { primary: '#cf4a3a', surface: '#0b0b0d', rail: '#111115' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Wall', role: 'statement · works · press kit', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Setup', body: 'Add wall statement · Publish first work' },
        { title: 'Materials', body: 'Press kit notes, links, and files.' },
      ],
    },
  },
  starter_studio_lookbook: {
    userFacingName: 'Studio Lookbook',
    shortDescription: 'A lookbook starter for projects, credits, sets, and studio materials.',
    longDescription:
      'Launches a Showcase Wall for a studio lookbook with setup tasks for statement, first project, work details, featured project, material, series, and sharing.',
    bestFor: 'Studios, agencies, fashion/product teams, and design archives.',
    menu: {
      eyebrow: 'Starter',
      title: 'Studio Lookbook',
      subtitle: 'Projects · Credits · Materials',
      badge: 'Studio',
      cardTone: 'cool',
      recommendedFor: 'You need a visual project wall with supporting lookbook materials.',
      avoidIf: 'You need task management, CRM, or chat.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'images',
      accent: '#9fb2c9',
      swatch: { primary: '#9fb2c9', surface: '#11141b', rail: '#181c25' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Lookbook', role: 'projects · credits · studio materials', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Projects', body: 'Publish visual project entries.' },
        { title: 'Materials', body: 'Lookbook links, files, and notes.' },
      ],
    },
  },
  starter_exhibit_wall: {
    userFacingName: 'Exhibition Wall',
    shortDescription: 'An exhibition starter for statement, sequence, featured work, and exhibit materials.',
    longDescription:
      'Launches a Showcase Wall for an exhibition with setup tasks for statement, first work, work details, selected piece, catalogue material, series, and sharing.',
    bestFor: 'Gallery shows, school showcases, curated archives, and exhibition records.',
    menu: {
      eyebrow: 'Starter',
      title: 'Exhibition Wall',
      subtitle: 'Statement · Sequence · Catalogue',
      badge: 'Exhibit',
      cardTone: 'muted',
      recommendedFor: 'You want a show-like wall with catalogue materials nearby.',
      avoidIf: 'You need ticketing, sales, or drag-and-drop floor plans.',
    },
    visual: {
      thumbnailKind: 'gallery',
      icon: 'gallery-horizontal',
      accent: '#c2a35e',
      swatch: { primary: '#c2a35e', surface: '#0b0b0d', rail: '#111115' },
      layoutSketch: {
        kind: 'one_region_gallery_wall',
        regions: [
          { id: 'center', label: 'Exhibit', role: 'statement · sequence · exhibit materials', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Statement', body: 'Open with wall context.' },
        { title: 'Catalogue', body: 'Exhibit materials and credits nearby.' },
      ],
    },
  },
  // ── Soft-presence starters (single room — no channels) ─────────────────────
  // PHASE 5A. These describe what a single-room Hybrid Club recipe launches
  // with in soft-presence terms (prompt · mood · presence · cadence) and never
  // mention rooms/channels (parkingLot §4.6). roomCount/channelCount resolve to
  // 0 from the compiler; the builder UI renders "Single room · no channels".
  cozy_hearth: {
    userFacingName: 'Cozy Hearth',
    shortDescription: 'One warm room with an always-on prompt, a felt mood, and presence.',
    longDescription:
      'Launches as a single warm room — no channels, no thread network. The ' +
      'room opens with a starter mood, one always-on prompt, and the owner’s ' +
      'first trace, so the very first visitor walks into a space that already ' +
      'feels inhabited.',
    bestFor: 'Hearth Verses — intimate clubs, inner circles, cozy creator rooms.',
    menu: {
      eyebrow: 'Starter',
      title: 'Cozy Hearth',
      subtitle: 'Single room · mood · prompt · presence',
      badge: 'Soft',
      cardTone: 'warm',
      recommendedFor: 'You want one warm always-on room, not a channel list.',
      avoidIf: 'You want multiple rooms or a scheduled ritual.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'flame',
      accent: '#e8a24a',
      swatch: { primary: '#e8a24a', surface: '#000000', rail: '#0c0d11' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity',  role: 'verse identity', weight: 'thin' },
          { id: 'center', label: 'The Hearth', role: 'mood · prompt · presence · traces', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Mood',     body: 'slow & golden' },
        { title: 'Prompt',   body: 'The smallest good thing today?' },
        { title: 'Presence', body: 'The owner checked in' },
      ],
    },
  },
  daily_room: {
    userFacingName: 'Daily Room',
    shortDescription: 'One room that runs on a daily ritual with a countdown.',
    longDescription:
      'Launches as a single ritual room — no channels, no free-chat. The ' +
      'first ritual is already live on a countdown, responses gather as a ' +
      'stream, and closed rituals archive into the room’s memory, so the ' +
      'room has a heartbeat from minute one even at a population of one.',
    bestFor: 'Open Hours Verses — daily check-ins, gentle standups, weekly clubs.',
    menu: {
      eyebrow: 'Starter',
      title: 'Daily Room',
      subtitle: 'Single ritual room · cadence · archive',
      badge: 'Ritual',
      cardTone: 'twilight',
      recommendedFor: 'You want one room with a recurring ritual, not channels.',
      avoidIf: 'You want an always-on room or multiple channels.',
    },
    visual: {
      thumbnailKind: 'single_room',
      icon: 'clock',
      accent: '#9aa6f5',
      swatch: { primary: '#9aa6f5', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'single_room',
        regions: [
          { id: 'topbar', label: 'Identity', role: 'verse identity · streak', weight: 'thin' },
          { id: 'center', label: 'Today', role: 'live ritual · response stream · archive', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Live ritual', body: 'Three words for today · closes in 4h' },
        { title: 'Responses',   body: 'Gathering as a stream' },
        { title: 'Archive',     body: 'Closed rituals become memory' },
      ],
    },
  },
  cozy_crew: {
    userFacingName: 'Cozy Crew',
    shortDescription: 'One room, one channel — perfect for tight crews.',
    longDescription:
      'The smallest starter. The Verse opens with a single main room and ' +
      'a #general channel. No setup ceremony, no extra structure to ignore.',
    bestFor: 'Friend groups, small crews, casual hangouts.',
    menu: {
      eyebrow: 'Starter',
      title: 'Cozy Crew',
      subtitle: '1 room · 1 channel',
      badge: 'Tiny',
      cardTone: 'warm',
      recommendedFor: 'You only need a single space to start.',
      avoidIf: 'You want multiple rooms or announcement channels.',
    },
    visual: {
      thumbnailKind: 'starter_cozy',
      icon: 'home',
      accent: '#7c5cff',
      swatch: { primary: '#7c5cff', surface: '#1a1b22', rail: '#23252e' },
      layoutSketch: {
        kind: 'starter_one_room',
        regions: [
          { id: 'room',    label: 'Main',    role: 'room',    weight: 'narrow' },
          { id: 'channel', label: '#general',role: 'channel', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Main',    body: 'The home room.' },
        { title: '#general',body: 'Open chat.' },
      ],
    },
  },
  topic_network: {
    userFacingName: 'Topic Network',
    shortDescription: 'Multi-room topic network with welcome, community, and media rooms.',
    longDescription:
      'The default community starter. Members land in #start-here, read ' +
      'rules and announcements, drop into #general, and share media in the ' +
      'media room. Sized for public communities with steady growth.',
    bestFor: 'Public communities, fan groups, mid-sized clubs.',
    menu: {
      eyebrow: 'Starter',
      title: 'Topic Network',
      subtitle: '3 rooms · 7 channels',
      badge: 'Default',
      cardTone: 'electric',
      recommendedFor: 'You want a real community shape on day one.',
      avoidIf: 'You only have a handful of members to start.',
    },
    visual: {
      thumbnailKind: 'starter_network',
      icon: 'network',
      accent: '#3DD1B3',
      swatch: { primary: '#3DD1B3', surface: '#080911', rail: '#0e1019' },
      layoutSketch: {
        kind: 'starter_multi_room',
        regions: [
          { id: 'welcome',   label: 'Welcome',   role: 'room',    weight: 'narrow' },
          { id: 'community', label: 'Community', role: 'room',    weight: 'narrow' },
          { id: 'media',     label: 'Media',     role: 'room',    weight: 'narrow' },
          { id: 'channels',  label: 'Channels',  role: 'channels',weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Welcome',   body: '#start-here, #announcements, #rules' },
        { title: 'Community', body: '#general, #introductions, #questions' },
        { title: 'Media',     body: '#drops' },
      ],
    },
  },
  staff_and_stage: {
    userFacingName: 'Staff and Stage',
    shortDescription: 'Adds a private staff room and mod-log on top of the topic network.',
    longDescription:
      'Built for clubs with a clear staff side. Members see welcome and ' +
      'community channels; the staff room stays private with planning and ' +
      'a mod-log for the people running the Verse.',
    bestFor: 'Private clubs, study groups, staff-led communities.',
    menu: {
      eyebrow: 'Starter',
      title: 'Staff and Stage',
      subtitle: '3 rooms · 5 channels (incl. private staff)',
      badge: 'Staff',
      cardTone: 'cool',
      recommendedFor: 'You need a private staff side from day one.',
      avoidIf: 'You want the simplest possible setup.',
    },
    visual: {
      thumbnailKind: 'starter_staff',
      icon: 'shield-check',
      accent: '#A678FF',
      swatch: { primary: '#A678FF', surface: '#1c1822', rail: '#241f2c' },
      layoutSketch: {
        kind: 'starter_multi_room',
        regions: [
          { id: 'welcome',   label: 'Welcome',   role: 'room',     weight: 'narrow' },
          { id: 'community', label: 'Community', role: 'room',     weight: 'narrow' },
          { id: 'staff',     label: 'Staff',     role: 'room',     weight: 'narrow' },
          { id: 'channels',  label: 'Channels',  role: 'channels', weight: 'wide' },
        ],
      },
      previewCards: [
        { title: 'Welcome',   body: '#start-here, #announcements' },
        { title: 'Community', body: '#general' },
        { title: 'Staff',     body: '#planning, #mod-log (private)' },
      ],
    },
  },
});

// ─── Design option copy ─────────────────────────────────────────────────────
//
// The compiler's DESIGN_*_TOKENS hold the truth; this table adds the
// user-facing label, description, and "best for" so the builder can render a
// design step without re-implementing the resolver.

const DESIGN_PALETTE_PRESENTATION = Object.freeze({
  none_black:  { label: 'No accent',  description: 'Pure black canvas with no color accent. Hairline borders only.',         bestFor: 'Minimal Verses where structure should disappear.' },
  rora_teal:   { label: 'Rora Teal',  description: 'The default Rora accent. Calm, confident, conversational.',              bestFor: 'Public communities, mixed clubs, default fits.' },
  sunset:      { label: 'Sunset',     description: 'A warm sunset orange that feels social and inviting.',                   bestFor: 'Friend groups, creators, casual communities.' },
  violet:      { label: 'Violet',     description: 'Soft violet that pairs well with the dawn surface.',                     bestFor: 'Private clubs, intimate spaces.' },
  mono:        { label: 'Monochrome', description: 'A near-white accent that sits flat on the surface.',                     bestFor: 'Study groups, workspaces, minimal aesthetics.' },
  ocean:       { label: 'Ocean',      description: 'A clear blue that feels calm and trustworthy.',                          bestFor: 'Friend groups, casual hangouts.' },
  ember:       { label: 'Ember',      description: 'A warm red-pink that draws the eye to drops and announcements.',         bestFor: 'Creator hubs, fan communities, broadcast-led Verses.' },
});

const DESIGN_SURFACE_PRESENTATION = Object.freeze({
  void:     { label: 'Void',     description: 'Pure black. Only hairline structure shows.',          bestFor: 'Minimal and contrast-heavy Verses.' },
  dark:     { label: 'Dark',     description: 'Standard dark surface used across Rora.',             bestFor: 'Default fit for most communities.' },
  midnight: { label: 'Midnight', description: 'Near-black with a hint of warmth.',                   bestFor: 'Public communities, creator hubs.' },
  slate:    { label: 'Slate',    description: 'Cool slate gray, calm and workmanlike.',              bestFor: 'Study groups, work-focused Verses.' },
  dim:      { label: 'Dim',      description: 'Soft and cozy without being washed out.',             bestFor: 'Friend groups, casual hangouts.' },
  dawn:     { label: 'Dawn',     description: 'Warm with a hint of plum. Feels intimate.',           bestFor: 'Private clubs, slower communities.' },
});

const DESIGN_DENSITY_PRESENTATION = Object.freeze({
  compact:     { label: 'Compact',     description: 'Tight rows, more content visible at once.',     bestFor: 'Bigger communities with many rooms.' },
  comfortable: { label: 'Comfortable', description: 'Balanced rows with room to breathe.',           bestFor: 'Mid-sized clubs and groups.' },
  spacious:    { label: 'Spacious',    description: 'Loose rows that feel calm and roomy.',          bestFor: 'Small friend groups and intimate spaces.' },
  cozy:        { label: 'Cozy',        description: 'Roomy, unhurried rhythm for a single inhabited room.', bestFor: 'Hybrid Club soft-presence rooms (Hearth / Open Hours).' },
});

const DESIGN_TYPOGRAPHY_PRESENTATION = Object.freeze({
  system:       { label: 'System',     description: 'Your platform default. Clean and familiar.',   bestFor: 'Default fit.' },
  inter:        { label: 'Inter',      description: 'Clean and modern sans-serif.',                  bestFor: 'Most community types.' },
  serif:        { label: 'Serif',      description: 'A reading-first serif with personality.',       bestFor: 'Editorial Verses, intimate clubs.' },
  mono_display: { label: 'Mono Display', description: 'Monospace display font with a workshop feel.', bestFor: 'Study groups, technical communities.' },
});

const DESIGN_RAIL_PRESENTATION = Object.freeze({
  flat:     { label: 'Flat',     description: 'No border or shadow on the rail.',                    bestFor: 'Casual and friend-group Verses.' },
  hairline: { label: 'Hairline', description: 'A single-pixel hairline border that adds structure.', bestFor: 'Most communities. The default.' },
  elevated: { label: 'Elevated', description: 'Hairline plus a soft shadow that lifts the rail.',    bestFor: 'Creator hubs and private clubs.' },
});

const DESIGN_CHANNEL_ROW_PRESENTATION = Object.freeze({
  rounded: { label: 'Rounded', description: 'Pill-soft rounded channel rows.',                       bestFor: 'Public communities and private clubs.' },
  minimal: { label: 'Minimal', description: 'Sharp, low-decoration rows.',                           bestFor: 'Study groups and workspaces.' },
  tag:     { label: 'Tag',     description: 'Tag-style pills that read like topic chips.',           bestFor: 'Creator hubs with many topical channels.' },
});

const DESIGN_MEMBER_RAIL_PRESENTATION = Object.freeze({
  list:     { label: 'List',     description: 'Vertical list with full names visible.',              bestFor: 'Most communities.' },
  grid:     { label: 'Grid',     description: 'Avatar grid that shows more members at a glance.',    bestFor: 'Creator hubs with many fans.' },
  initials: { label: 'Initials', description: 'Compact initials column for very small or focused groups.', bestFor: 'Friend groups, study groups.' },
});

const DESIGN_NAVIGATION_SKIN_PRESENTATION = Object.freeze({
  rails:         { label: 'Rails',         description: 'Side rails for rooms and channels.',                bestFor: 'Most communities. The default.' },
  'rails-dense': { label: 'Rails (Dense)', description: 'Side rails packed tighter for large networks.',     bestFor: 'Large public communities.' },
  'top-tabs':    { label: 'Top Tabs',      description: 'Channel tabs along the top of the conversation.',   bestFor: 'Private clubs with fewer rooms.' },
  'channel-pills': { label: 'Channel Pills', description: 'Channels rendered as horizontal pills.',          bestFor: 'Creator/fan hubs with topical channels.' },
  'bottom-tabs': { label: 'Bottom Tabs',   description: 'A bottom-tab navigation closer to messaging apps.', bestFor: 'Cozy friend groups.' },
  // PHASE 8A (Hybrid Club) — soft-presence navigation skins. These are the
  // ONLY skins a Hearth / Open Hours Verse may use; the compiler rejects
  // every channel-rail skin for a single-room recipe.
  'single-room': { label: 'Single Room', description: 'One inhabited room — no rooms, channels, or rails. The Hybrid Club default.', bestFor: 'Hearth and Open Hours (soft-presence home bases).' },
  lobby:         { label: 'Lobby',       description: 'A single room with a light lobby entry — still no channel rail.',            bestFor: 'Slightly larger soft-presence rooms.' },
});

// Channel Hub account card style copy. Compiler enforces variant compatibility;
// this just adds user-facing labels so the design step can show a real menu.
const DESIGN_ACCOUNT_STYLE_PRESENTATION = Object.freeze({
  creator_card:      { label: 'Creator Card',     description: 'A featured profile with banner, bio, and links.',           bestFor: 'Public communities and creator/fan hubs.' },
  private_club_card: { label: 'Private Club Card',description: 'A quieter profile card with bio and links.',                bestFor: 'Private clubs.' },
  discord_compact:   { label: 'Compact',          description: 'A small, name-only profile card.',                          bestFor: 'Friend groups and study groups.' },
  workspace_compact: { label: 'Workspace',        description: 'A compact card with bio for work or study spaces.',         bestFor: 'Study and project groups.' },
  anonymous_compact: { label: 'Anonymous',        description: 'A name-only card with no bio or banner.',                   bestFor: 'Privacy-first communities.' },
});

const DESIGN_PRESET_PRESENTATION = Object.freeze({
  rora_default:      { label: 'Rora Default',      description: 'The default Rora look — teal on midnight, dense rails.',      bestFor: 'Public communities, default fits.' },
  midnight_lounge:   { label: 'Midnight Lounge',   description: 'Violet on midnight for a slower, lounge-like club.',          bestFor: 'Private clubs.' },
  neon_terminal:     { label: 'Neon Terminal',     description: 'Ocean accent and monospace type for a technical posture.',    bestFor: 'Study groups, technical communities.' },
  soft_private_club: { label: 'Soft Private Club', description: 'Warm sunset on dawn with a serif voice.',                     bestFor: 'Intimate private clubs.' },
  creator_stage:     { label: 'Creator Stage',     description: 'Ember accent on midnight with tag rows for drops.',           bestFor: 'Creator and fan hubs.' },
  study_focus:       { label: 'Study Focus',       description: 'Mono accent on slate with a calm, focused density.',          bestFor: 'Study groups.' },
  cozy_friend_group: { label: 'Cozy Friends',      description: 'Sunset on dim with comfortable density.',                     bestFor: 'Friend groups.' },
  minimal_mono:      { label: 'Minimal Mono',      description: 'Mono accent on midnight with hairline rails.',                bestFor: 'Minimal Verses, designer spaces.' },
});

// ─── Roadmap entries for archetypes without recipes yet ─────────────────────
//
// The brief asks the catalog to gracefully advertise "recipes coming later"
// for archetypes that haven't shipped a recipe yet. These entries are pure
// copy — they don't unlock anything in the compiler.

const RECIPE_ROADMAP = Object.freeze({
  // PHASE 8A — hybrid_club now ships two live soft-presence recipes (Hearth +
  // Open Hours), so it no longer advertises a planned recipe. The earlier
  // "Living Room" idea evolved into these two sibling recipes (blueprint §1).
  hybrid_club: {
    plannedCount: 0,
    planned: [],
  },
  media_social: {
    plannedCount: 0,
    planned: [],
  },
  boards_collections: {
    plannedCount: 0,
    planned: [],
  },
  editorial_journal: {
    plannedCount: 0,
    planned: [],
  },
  gallery_showcase: {
    plannedCount: 0,
    planned: [],
  },
  chat_community: {
    plannedCount: 0,
    planned: [],
  },
});

module.exports = {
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
};

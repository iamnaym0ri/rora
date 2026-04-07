'use strict';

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

// ──────────────────────────────────────────────────────────────────────────
// Public entry
// ──────────────────────────────────────────────────────────────────────────

function compileVersePayload(templateKey, builderConfig) {
  if (templateKey !== 'aesthetic_club') {
    return { valid: false, errors: [`Unknown template: ${templateKey}`] };
  }

  const validation = validateConfig(BUILDER_CONFIG_SCHEMA, builderConfig);
  if (!validation.valid) return { valid: false, errors: validation.errors };

  const warnings = [];

  // ── Resolve V2 inputs with defaults ────────────────────────────────────
  const features = {
    boards:         true,
    chat_room:      true,
    discovery_rail: true,
    gathering:      false,
    ...builderConfig.features,
  };

  const tone = TONE_DEFAULTS[builderConfig.tone];

  const feedFamily = FEED_CONTENT_FAMILIES.includes(builderConfig.feedFamily)
    ? builderConfig.feedFamily
    : 'image_dominant';
  const feedDefaults = FEED_FAMILY_DEFAULTS[feedFamily];
  const feedCompositionMode =
    feedFamily === 'text_image' && (builderConfig.feedCompositionMode === 'text_first' || builderConfig.feedCompositionMode === 'image_first')
      ? builderConfig.feedCompositionMode
      : null;

  const layoutPreset = LAYOUT_PRESETS.includes(builderConfig.layoutPreset)
    ? builderConfig.layoutPreset
    : 'three_region';
  const useDrawer = builderConfig.useDrawer === true;

  const navbarSlots = compileNavbarSlots(builderConfig?.navbar?.slots, { useDrawer, warnings });

  const chatRooms = normalizeChatRooms(builderConfig.chatRooms);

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
        verseType: 'aesthetics',
      },
    },
  };

  const navbarFeature = {
    type:   'navbar',
    order:  1,
    region: 'topbar',
    props: {
      ui: {
        title:      builderConfig.name,
        subtitle:   builderConfig.tagline || null,
        verseType:  'aesthetics',
        userSearch: {
          enabled:     true,
          limit:       8,
          debounceMs:  200,
          placeholder: 'Search members...',
          verseType:   'aesthetics',
        },
      },
      // V2 typed slot container
      slots: navbarSlots,
    },
  };

  const feedFeature = {
    type:   'feed',
    order:  2,
    region: 'center',
    props: {
      data: { verseType: 'aesthetics' },
      ui: {
        displayMode:    tone.feed.displayMode,
        cardWeight:     tone.feed.cardWeight,
        contentDensity: tone.feed.contentDensity,
      },
      behavior: {
        verseType:           'aesthetics',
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

  const drawerFeature = useDrawer
    ? {
        type:   'verseDrawer',
        order:  10,
        region: 'left',
        props: {
          ui: { title: builderConfig.name },
          items: extractDrawerItemsFromNavbarSlots(navbarSlots),
        },
      }
    : null;

  // Side-region features (only meaningful for three_region preset)
  const aestheticDiscoveryFeature = features.discovery_rail
    ? {
        type:   'aestheticDiscovery',
        order:  3,
        region: 'left',
        props: {
          data: { verseType: 'aesthetics' },
          ui:   { density: tone.layout.density },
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
          ui:   { title: 'Boards' },
          data: { verseType: 'aesthetics' },
        },
      }
    : null;

  // ── Assemble the feed route by layout preset ───────────────────────────
  const feedRoute = assembleFeedRoute({
    layoutPreset,
    tone,
    builderConfig,
    verseIdentityFeature,
    navbarFeature,
    feedFeature,
    drawerFeature,
    aestheticDiscoveryFeature,
    grungeBoardFeature,
  });

  const profileRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'grid', gap: '1rem', padding: '16px',
                maxWidth: '100%', leftWidth: '300px', rightWidth: '320px' },
    regions:  { topbar: {}, left: {}, center: {}, right: {} },
    features: [{
      type: 'aestheticProfile', order: 1, region: 'center',
      props: { data: { verseType: 'aesthetics' }, ui: {} },
    }],
  };

  const settingsRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'stack', gap: '1rem',
                padding: '16px', maxWidth: '680px' },
    regions:  { center: {} },
    features: [{
      type: 'verseSettings', order: 1, region: 'center',
      props: { verseType: 'aesthetics' },
    }],
  };

  const messagesRoute = {
    id:       builderConfig.slug,
    layout:   { type: 'chat', gap: '0', padding: '0' },
    regions:  { topbar: {}, center: {} },
    features: [{
      type: 'chat', order: 1, region: 'center',
      props: {
        data:     { verseType: 'aesthetics', kind: 'room', channelKey: 'main' },
        ui:       { title: builderConfig.name, ...tone.chat },
        behavior: {
          verseType:   'aesthetics',
          kind:        'room',
          channelKey:  'main',
          autoFetch:   true,
          pollMs:      4000,
          heartbeatMs: 30000,
        },
      },
    }],
  };

  const payload = {
    id:   builderConfig.slug,
    name: builderConfig.name,
    tone: builderConfig.tone,
    routes: {
      feed:     feedRoute,
      profile:  profileRoute,
      settings: settingsRoute,
      ...(features.chat_room ? { messages: messagesRoute } : {}),
    },
    // V2 — declared chat rooms; the frontend can also discover them via GET /verses/:id/rooms
    chatRooms,
  };

  return { valid: true, payload, warnings };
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

function extractDrawerItemsFromNavbarSlots(slots) {
  // Promote a small set of nav items into the drawer when the drawer is enabled.
  // Items are duplicated, not moved — the navbar still renders its own slots.
  const drawerCandidates = ['settings', 'inbox', 'profile', 'exit'];
  const items = [];
  for (const side of ['left', 'center', 'right']) {
    for (const it of slots[side] || []) {
      if (drawerCandidates.includes(it.type)) {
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
    layoutPreset,
    tone,
    builderConfig,
    verseIdentityFeature,
    navbarFeature,
    feedFeature,
    drawerFeature,
    aestheticDiscoveryFeature,
    grungeBoardFeature,
  } = args;

  if (layoutPreset === 'one_region') {
    return {
      id: builderConfig.slug,
      layout: {
        type:     'grid',
        gap:      tone.layout.gap,
        padding:  '16px',
        maxWidth: '100%',
      },
      regions:  { topbar: {}, center: {} },
      features: [
        verseIdentityFeature,
        navbarFeature,
        feedFeature,
        // discovery rail and boards have no place in a one-region preset; omit them
      ].filter(Boolean),
    };
  }

  // three_region (default)
  const threeRegionFeatures = [
    verseIdentityFeature,
    navbarFeature,
    feedFeature,
    aestheticDiscoveryFeature,
    grungeBoardFeature,
    drawerFeature,
  ].filter(Boolean);

  return {
    id: builderConfig.slug,
    layout: {
      type:       'grid',
      gap:        tone.layout.gap,
      padding:    '16px',
      maxWidth:   '100%',
      leftWidth:  '300px',
      rightWidth: '320px',
    },
    regions:  { topbar: {}, left: {}, center: {}, right: {} },
    features: threeRegionFeatures,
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

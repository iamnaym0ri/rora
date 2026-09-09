/**
 * The one declaration for in-Verse settings.
 *
 * ─── Why this exists (2026-08-26 settings repair) ───────────────────────────
 *
 * The same field list was maintained by hand in THREE places — the desktop
 * block (`settingsBlock.jsx`), the phone block (`AestheticPhoneSettings.jsx`),
 * and the backend defaults (`verseModel.DEFAULTS_BY_VERSE_TYPE`) — with no
 * contract binding them. And only `aesthetics` was ever declared, so every
 * self-verse fell through to a generic fallback offering exactly two toggles:
 * Reduce motion and Compact mode. That was the settings surface for all 47
 * live Verses across five archetypes.
 *
 * Everything about a field now lives here once: its path, control kind, label,
 * default, and allowed values. The server derives defaults from it, VALIDATES
 * patches against it (the PATCH route previously accepted arbitrary JSON —
 * `z.record(z.string(), z.unknown())` straight into a deep merge), and serves
 * it to the clients so both render the same surface without their own copy.
 *
 * ─── Scope rule for self-verses ────────────────────────────────────────────
 *
 * This surface is the MEMBER's experience of a Verse — how it looks to them,
 * what it notifies them about, who they are inside it. Owner controls over the
 * Verse itself (join policy, visibility, invites, moderation) belong to the
 * Command Panel and are deliberately absent here, so the two never become two
 * authorities over one concern.
 *
 * ─── Declaration rule ──────────────────────────────────────────────────────
 *
 * Do not add a field here without an enforcement site. Every field below is
 * consumed; `tests/verseSettingsDeclaration.contract.mjs` asserts it.
 */

export const VERSE_SETTINGS_DECLARATION_VERSION = 1;

/** Control kinds the clients know how to render. */
// `action` is a button, not a preference. Activating it writes a value — today
// always an ISO timestamp — and the stored value is the evidence it happened.
// It is still a declared field with a path, default and enforcement site, so it
// inherits validation like every other kind.
export const FIELD_KINDS = Object.freeze(["toggle", "select", "profile", "action"]);

// ─── Shared groups ───────────────────────────────────────────────────

const APPEARANCE_GROUP = {
  title: "Motion & layout",
  description: "Tune animation and spacing together without changing the Verse's visual theme.",
  fields: [
    {
      path: "ui.reduceMotion",
      kind: "toggle",
      label: "Reduce motion",
      desc: "Cuts down animations and transitions.",
      defaultValue: false,
    },
    {
      path: "ui.compactMode",
      kind: "toggle",
      label: "Compact mode",
      desc: "Denser spacing across the Verse UI.",
      defaultValue: false,
    },
  ],
};

const IDENTITY_SECTION = {
  id: "profile",
  label: "Profile",
  groups: [
    {
      title: "Your identity in this Verse",
      description: "Edit the profile people see when you post, interact and appear inside this Verse.",
      fields: [
        {
          path: "profile",
          kind: "profile",
          label: "Verse profile",
          desc: "The name, avatar and bio people see for you inside this Verse.",
          defaultValue: null,
        },
      ],
    },
  ],
};

// ─── Self-verse: the member experience ───────────────────────────────

const SELF_VERSE_SECTIONS = [
  {
    id: "general",
    label: "General",
    groups: [APPEARANCE_GROUP],
  },
  IDENTITY_SECTION,
  {
    id: "notifications",
    label: "Notifications",
    groups: [
      {
        title: "This Verse",
        fields: [
          {
            path: "notifications.muted",
            kind: "toggle",
            label: "Mute this Verse",
            desc: "Stop all notifications from this Verse. Overrides everything below.",
            defaultValue: false,
          },
        ],
      },
      {
        title: "What notifies you",
        fields: [
          {
            path: "notifications.postEngagement",
            kind: "toggle",
            label: "Likes and comments",
            desc: "When someone reacts to or replies to something you posted here.",
            defaultValue: true,
          },
          {
            path: "notifications.membership",
            kind: "toggle",
            label: "Members and invites",
            desc: "When someone joins, or an invite you sent is accepted.",
            defaultValue: true,
          },
          {
            path: "notifications.joinRequests",
            kind: "toggle",
            label: "Join requests",
            desc: "When someone asks to join. Only reaches you if you can approve them.",
            defaultValue: true,
          },
          {
            path: "notifications.directMessages",
            kind: "toggle",
            label: "Direct messages",
            desc: "Messages sent to you inside this Verse.",
            defaultValue: true,
          },
        ],
      },
    ],
  },
];

// ─── Aesthetics: the predefined verse, unchanged ─────────────────────
//
// Every field here already had a live consumer before this repair and is
// reproduced exactly. Changing any default would change behaviour for the 30
// users on this verse, so the values match `DEFAULTS_BY_VERSE_TYPE`.

const AESTHETICS_SECTIONS = [
  {
    id: "general",
    label: "General",
    groups: [
      {
        title: "Appearance",
        description: "Choose the base theme and accent color used throughout Aesthetic Verse.",
        fields: [
          {
            path: "ui.theme",
            kind: "select",
            label: "Theme",
            desc: "Base color mode for the verse.",
            defaultValue: "dark",
            options: [
              { value: "system", label: "System" },
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ],
          },
          {
            path: "ui.accent",
            kind: "select",
            label: "Accent color",
            desc: "Highlight color across the verse.",
            defaultValue: "pink",
            // One accent per aesthetic FAMILY, mirroring
            // rora-frontend/src/verses/aestheticAccentChoices.js (generated by
            // backend-logic/scripts/buildAestheticThemes.mjs). Each colour is the
            // hue-representative accent of its family, derived from the palette
            // dimension of the bundles in it.
            //
            // The five original values named individual aesthetics from the old
            // six-key vocabulary and carried hand-written hexes — `y2k-chrome`
            // was #c0c0c0, unrelated to what the rebuilt `y2k` bundle's palette
            // actually resolves to. They are kept below as DEPRECATED aliases,
            // because 19 live rows reference them and removing an option would
            // leave those users holding a value the validator rejects.
            options: [
              { value: "script", label: "Soft" },
              { value: "blackletter", label: "Gothic" },
              { value: "decoserif", label: "Ornate" },
              { value: "didone", label: "Refined" },
              { value: "oldstyle", label: "Earthy" },
              { value: "bookish", label: "Scholarly" },
              { value: "slab", label: "Worn" },
              { value: "stencil", label: "Loud" },
              { value: "mono", label: "Digital" },
              { value: "geometric", label: "Minimal" },
              { value: "humanist", label: "Vivid" },
              // deprecated aliases — accepted, not offered as new choices
              { value: "pink", label: "Pink", deprecated: true },
              { value: "goth-black", label: "Goth black", deprecated: true },
              { value: "y2k-chrome", label: "Y2K chrome", deprecated: true },
              { value: "neon-green", label: "Neon green", deprecated: true },
              { value: "pastel-lilac", label: "Pastel lilac", deprecated: true },
            ],
          },
        ],
      },
      APPEARANCE_GROUP,
      {
        title: "Account visibility",
        description: "Control who can see the identity and activity attached to this Verse profile.",
        fields: [
          {
            path: "privacy.accountPrivate",
            kind: "toggle",
            label: "Private account",
            desc: "Only mutuals can see your posts.",
            defaultValue: false,
          },
        ],
      },
    ],
  },
  IDENTITY_SECTION,
  {
    id: "feed",
    label: "Feed",
    groups: [
      {
        title: "Opening defaults",
        description: "Choose the lane and ordering the feed uses whenever it opens.",
        fields: [
          {
            path: "feed.defaultLane",
            kind: "select",
            label: "Default lane",
            desc: "Which lane the feed opens on.",
            defaultValue: "fits",
            options: [
              { value: "fits", label: "Fits" },
              { value: "bands", label: "Bands" },
              { value: "albums", label: "Albums" },
              { value: "textures", label: "Textures" },
              { value: "tattoos", label: "Tattoos" },
              { value: "photos", label: "Photos" },
            ],
          },
          {
            path: "feed.defaultSort",
            kind: "select",
            label: "Default sort",
            desc: "How the feed orders posts.",
            defaultValue: "trending",
            options: [
              { value: "trending", label: "Trending" },
              { value: "latest", label: "Latest" },
              { value: "for_you", label: "For You" },
            ],
          },
        ],
      },
      {
        title: "Playback & content",
        description: "Control how media and marked content behave while you browse.",
        fields: [
          {
            path: "feed.autoplay",
            kind: "toggle",
            label: "Autoplay media",
            desc: "Play video and motion automatically.",
            defaultValue: false,
          },
          {
            path: "feed.showSensitive",
            kind: "toggle",
            label: "Show sensitive content",
            desc: "Unblur posts marked sensitive.",
            defaultValue: false,
          },
        ],
      },
    ],
  },
  {
    id: "discovery",
    label: "Discovery",
    groups: [
      {
        title: "Explore presentation",
        description: "Choose which discovery context appears while you browse emerging styles.",
        fields: [
          {
            path: "discovery.showEmergentStyles",
            kind: "toggle",
            label: "Show emerging styles",
            desc: "Surface styles gaining momentum.",
            defaultValue: true,
          },
          {
            path: "discovery.showTasteRow",
            kind: "toggle",
            label: "Show my taste profile",
            desc: "Display your taste row on Explore.",
            defaultValue: true,
          },
        ],
      },
      {
        title: "Taste learning",
        description: "Manage learning and clear its history. Learning stays paused after a reset during this MVP.",
        fields: [
          {
            path: "taste.tracking",
            kind: "toggle",
            label: "Learn from what I do here",
            desc: "Builds your aesthetic profile from what you view, save and like. Restarting learning after a reset is temporarily unavailable.",
            defaultValue: true,
          },
          {
            path: "taste.resetAt",
            kind: "action",
            label: "Start my taste over",
            desc: "Clears covered learning history and inferred profiles. Learning stays paused after reset during this MVP; your posts and saves are untouched.",
            defaultValue: null,
          },
        ],
      },
      {
        title: "Recommendations & history",
        description: "Control recommendation reach, emerging-style sensitivity and saved searches.",
        fields: [
          {
            path: "discovery.discoverable",
            kind: "toggle",
            label: "Let others find me through shared taste",
            desc: "Allows your public boards and profile to appear to members with similar taste.",
            defaultValue: true,
          },
          {
            path: "discovery.emergentSensitivity",
            kind: "select",
            label: "Emerging aesthetics",
            desc: "How much unproven, still-forming style to mix into discovery.",
            defaultValue: "normal",
            options: [
              { value: "off", label: "None" },
              { value: "low", label: "A little" },
              { value: "normal", label: "Normal" },
              { value: "high", label: "A lot" },
            ],
          },
          {
            path: "discovery.saveSearchHistory",
            kind: "toggle",
            label: "Save search history",
            desc: "Keep recent searches for quick access.",
            defaultValue: true,
          },
        ],
      },
    ],
  },
  {
    id: "tracker",
    label: "Tracker",
    groups: [
      {
        title: "Timing & focus",
        description: "Set how often the tracker refreshes and which part of your taste it emphasizes.",
        fields: [
          {
            path: "tracker.autoRefresh",
            kind: "toggle",
            label: "Auto-refresh tracker",
            desc: "Refresh the tracker on a timer.",
            defaultValue: true,
          },
          {
            path: "tracker.refreshIntervalSec",
            kind: "select",
            label: "Refresh interval",
            desc: "How often the tracker refreshes.",
            defaultValue: 45,
            options: [
              { value: 20, label: "20 seconds" },
              { value: 30, label: "30 seconds" },
              { value: 45, label: "45 seconds" },
              { value: 60, label: "1 minute" },
              { value: 120, label: "2 minutes" },
            ],
          },
          {
            path: "tracker.focus",
            kind: "select",
            label: "Tracker focus",
            desc: "Whether the widget leads with your long-term core or your recent mood.",
            defaultValue: "balanced",
            options: [
              { value: "core", label: "Long-term core" },
              { value: "balanced", label: "Balanced" },
              { value: "lately", label: "Recent mood" },
            ],
          },
        ],
      },
      {
        title: "Tracker display",
        description: "Choose which supporting layers and explanations appear in the tracker widget.",
        fields: [
          {
            path: "tracker.showWidget",
            kind: "toggle",
            label: "Show tracker widget",
            desc: "Display the aesthetic tracker.",
            defaultValue: true,
          },
          {
            path: "tracker.showPulse",
            kind: "toggle",
            label: "Show lately pulse",
            desc: "Show your recent activity pulse.",
            defaultValue: true,
          },
          {
            path: "tracker.showExplanations",
            kind: "toggle",
            label: "Show explanations",
            desc: "Explain why the tracker shows what it shows.",
            defaultValue: true,
          },
          {
            path: "tracker.showLatelyLayer",
            kind: "toggle",
            label: "Show recent mood",
            desc: "Include your short-term taste alongside your core identity.",
            defaultValue: true,
          },
          {
            path: "tracker.showBadges",
            kind: "toggle",
            label: "Show status badges",
            desc: "Display status badges on the tracker.",
            defaultValue: true,
          },
        ],
      },
    ],
  },
  {
    id: "notifications",
    label: "Notifications",
    groups: [
      {
        title: "What notifies you",
        description: "Choose which Aesthetic Verse activity is allowed to reach you.",
        fields: [
          { path: "notifications.likes", kind: "toggle", label: "Likes", desc: "When someone likes your post.", defaultValue: true },
          { path: "notifications.comments", kind: "toggle", label: "Comments", desc: "When someone comments on your post.", defaultValue: true },
          { path: "notifications.follows", kind: "toggle", label: "Follows", desc: "When someone follows you.", defaultValue: true },
          { path: "notifications.dms", kind: "toggle", label: "Direct messages", desc: "When someone messages you.", defaultValue: true },
        ],
      },
    ],
  },
  {
    id: "privacy",
    label: "Privacy",
    groups: [
      {
        title: "Reach",
        description: "Set who can contact you and who can open your Verse profile.",
        fields: [
          {
            path: "privacy.allowDMs",
            kind: "select",
            label: "Who can DM you",
            desc: "Limit who can start a conversation.",
            defaultValue: "followers",
            options: [
              { value: "everyone", label: "Everyone" },
              { value: "followers", label: "Followers only" },
              { value: "no_one", label: "No one" },
            ],
          },
          {
            path: "privacy.profileVisibility",
            kind: "select",
            label: "Profile visibility",
            desc: "Who can open your verse profile.",
            defaultValue: "everyone",
            options: [
              { value: "everyone", label: "Everyone" },
              { value: "followers", label: "Followers only" },
              { value: "no_one", label: "No one" },
            ],
          },
        ],
      },
      {
        title: "Connections",
        description: "Control whether other members can form an ongoing connection with this profile.",
        fields: [
          {
            path: "privacy.allowFollows",
            kind: "toggle",
            label: "Allow follows",
            desc: "Let people follow you in this verse.",
            defaultValue: true,
          },
        ],
      },
    ],
  },
];

// ─── Generic fallback ────────────────────────────────────────────────
//
// An unknown verseType still gets appearance plus the member notification set,
// not the two-toggle stub.

const GENERIC_SECTIONS = SELF_VERSE_SECTIONS;

const DECLARATIONS = {
  aesthetics: AESTHETICS_SECTIONS,
  self_verse: SELF_VERSE_SECTIONS,
};

// ─── Accessors ───────────────────────────────────────────────────────

function normalizeVerseType(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

/**
 * The declaration a client should render for a verse type.
 * @returns {{ version: number, verseType: string, sections: Array }}
 */
export function getVerseSettingsDeclaration(verseType) {
  const key = normalizeVerseType(verseType);
  return {
    version: VERSE_SETTINGS_DECLARATION_VERSION,
    verseType: key,
    sections: DECLARATIONS[key] || GENERIC_SECTIONS,
  };
}

/** Every declared field for a verse type, flattened. */
export function getDeclaredFields(verseType) {
  const { sections } = getVerseSettingsDeclaration(verseType);
  const fields = [];
  for (const section of sections) {
    for (const group of section.groups || []) {
      for (const field of group.fields || []) fields.push(field);
    }
  }
  return fields;
}

function setAtPath(target, path, value) {
  const parts = String(path).split(".").filter(Boolean);
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (!cursor[key] || typeof cursor[key] !== "object" || Array.isArray(cursor[key])) {
      cursor[key] = {};
    }
    cursor = cursor[key];
  }
  cursor[parts[parts.length - 1]] = value;
}

/**
 * Nested defaults object derived from the declaration.
 *
 * The `profile` field is excluded — its default is not a value but a subaccount
 * lookup, resolved by the service.
 */
export function buildDefaultsFromDeclaration(verseType) {
  const defaults = {};
  for (const field of getDeclaredFields(verseType)) {
    if (field.kind === "profile") continue;
    setAtPath(defaults, field.path, field.defaultValue);
  }
  return defaults;
}

function flattenPatch(patch, prefix = "", out = []) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return out;
  for (const [key, value] of Object.entries(patch)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      // `profile` is an opaque object handled by its own mutation path.
      if (path === "profile") {
        out.push([path, value]);
        continue;
      }
      flattenPatch(value, path, out);
      continue;
    }
    out.push([path, value]);
  }
  return out;
}

/**
 * Validate a patch against the declaration.
 *
 * Replaces `patch: z.record(z.string(), z.unknown())` — which let any
 * authenticated client deep-merge arbitrary structure into the JSONB the
 * runtime reads.
 *
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateVerseSettingsPatch(verseType, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { valid: false, errors: ["patch must be a plain object"] };
  }

  const byPath = new Map(getDeclaredFields(verseType).map((field) => [field.path, field]));
  const errors = [];

  for (const [path, value] of flattenPatch(patch)) {
    const field = byPath.get(path);
    if (!field) {
      errors.push(`Unknown setting '${path}' for verse type '${normalizeVerseType(verseType)}'`);
      continue;
    }

    if (field.kind === "profile") {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        errors.push(`${path}: must be an object`);
      }
      continue;
    }

    if (field.kind === "toggle") {
      if (typeof value !== "boolean") {
        errors.push(`${path}: expected boolean, got ${typeof value}`);
      }
      continue;
    }

    if (field.kind === "action") {
      // Null clears it; otherwise it must be a real ISO instant. A free-form
      // string here would let a client write a cutoff the taste builder then
      // compares against and silently mis-filters every event.
      if (value === null) continue;
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
        errors.push(`${path}: expected an ISO timestamp or null, got ${JSON.stringify(value)}`);
      }
      continue;
    }

    if (field.kind === "select") {
      const allowed = (field.options || []).map((option) => option.value);
      if (!allowed.includes(value)) {
        errors.push(`${path}: value '${value}' not in [${allowed.join(", ")}]`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

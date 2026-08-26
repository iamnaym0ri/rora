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
export const FIELD_KINDS = Object.freeze(["toggle", "select", "profile"]);

// ─── Shared groups ───────────────────────────────────────────────────

const APPEARANCE_GROUP = {
  title: "Appearance",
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
            options: [
              { value: "pink", label: "Pink" },
              { value: "goth-black", label: "Goth black" },
              { value: "y2k-chrome", label: "Y2K chrome" },
              { value: "neon-green", label: "Neon green" },
              { value: "pastel-lilac", label: "Pastel lilac" },
            ],
          },
          ...APPEARANCE_GROUP.fields,
        ],
      },
      {
        title: "Account",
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
        title: "Defaults",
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
        title: "Explore",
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
        title: "Widget",
        fields: [
          {
            path: "tracker.showWidget",
            kind: "toggle",
            label: "Show tracker widget",
            desc: "Display the aesthetic tracker.",
            defaultValue: true,
          },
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
            path: "privacy.allowFollows",
            kind: "toggle",
            label: "Allow follows",
            desc: "Let people follow you in this verse.",
            defaultValue: true,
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

    if (field.kind === "select") {
      const allowed = (field.options || []).map((option) => option.value);
      if (!allowed.includes(value)) {
        errors.push(`${path}: value '${value}' not in [${allowed.join(", ")}]`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

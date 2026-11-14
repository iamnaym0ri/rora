export const STORED_ONLY_POLICY = "hide";
export const MAIN_SETTINGS_SCHEMA_VERSION = 3;
// Release 2.2.16 (owner brief 3, the stray "favourite Verses" banner): the keys the server itself stores include the
// underscored archetype keys a self-made Verse is favourited under from the Verse Hub (for example `chat_community`).
// The hyphen-only pattern rejected them, so Settings reported "Some settings were rejected" for a value nobody typed.
export const VERSE_KEY_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

const SECTION_DEFINITIONS = [
  {
    key: "account",
    label: "Account",
    description: "Identity details tied to your main profile.",
    fields: [
      {
        key: "username",
        label: "Username",
        type: "string",
        defaultValue: null,
        nullable: true,
        control: "username",
        helpText: "You can change your username once every 7 days.",
      },
      {
        key: "email",
        label: "Email",
        type: "string",
        defaultValue: null,
        nullable: true,
        control: "email",
        helpText: "Changing your email requires verification of the new address.",
      },
      {
        key: "twoFactorEnabled",
        label: "Two-Factor Authentication",
        type: "boolean",
        defaultValue: false,
        // Present so the value survives normalizeSettings and can be read by
        // the Sessions & Password card. `readOnly` keeps it OUT of every patch:
        // the server marks it serviceOwned and would reject it, and turning off
        // your own second factor must go through the password-checked flow.
        companion: true,
        readOnly: true,
      },
      {
        key: "name",
        label: "Display Name",
        type: "string",
        defaultValue: null,
        nullable: true,
        control: "text",
        normalize: "trim",
      },
    ],
  },
  {
    key: "appearance",
    label: "Appearance",
    description: "How Rora itself looks. Verses keep the look their author designed.",
    fields: [
      {
        key: "theme",
        label: "Theme",
        type: "string",
        // "dark" rather than "system": every existing account is on dark today,
        // and defaulting to "system" would silently flip anyone whose OS is set
        // to light the next time they load the app. New accounts get the same
        // default and opt in deliberately.
        defaultValue: "dark",
        enum: ["system", "light", "dark"],
        control: "select",
        options: [
          { value: "system", label: "System — follow my device" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ],
        description: "Applies to Rora's own screens — navigation, Verse Hub, messages and settings.",
      },
    ],
  },
  {
    key: "privacy",
    label: "Privacy",
    description: "Choose who can reach you and see your profile. Accounts under 18, or without a valid birthday, start with restricted audiences and optional learning off. Saving a wider audience is your explicit choice; turning 18 never widens it automatically.",
    fields: [
      {
        key: "profileVisibility",
        label: "Profile Visibility",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "private"],
        control: "select",
        options: [
          { value: "public", label: "Public — anyone" },
          { value: "friends", label: "Friends — accepted friends" },
          { value: "private", label: "Private — only you" },
        ],
        enforced: true,
        description: "This is the first visibility gate for your profile and every Verse post on it.",
      },
      {
        key: "friendRequestPolicy",
        label: "Friend Request Policy",
        type: "string",
        defaultValue: "everyone",
        enum: ["everyone", "friends_of_friends", "none"],
        control: "select",
        options: [
          { value: "everyone", label: "Everyone" },
          { value: "friends_of_friends", label: "Friends of Friends" },
          { value: "none", label: "Nobody" },
        ],
        enforced: true,
        description: "Choose who can send friend requests.",
      },
      {
        key: "directMessagePolicy",
        label: "Who Can Message You",
        type: "string",
        defaultValue: "everyone",
        enum: ["everyone", "friends", "none"],
        control: "select",
        options: [
          { value: "everyone", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "none", label: "Nobody" },
        ],
        enforced: true,
        description: "Who can start a new conversation with you. Existing Rora Main conversations are unaffected by this setting; minor mode limits them to friends unless a linked parent allows more. Verse one-to-one direct messages check this setting on every send. In a Verse, Friends also includes people you follow and people who follow you there.",
      },
      {
        key: "showOnlineStatus",
        label: "Show Online Status",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        description: "When off, others see you as hidden.",
      },
      {
        key: "verseActivityVisibility",
        label: "Your Verse Activity",
        type: "string",
        defaultValue: "friends",
        enum: ["public", "friends", "specific", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "specific", label: "Specific people" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Choose who can see the Verse you are active in and your recent Verse timeline.",
      },
      {
        key: "verseActivityAllowedUserIds",
        label: "People Who Can See Your Verse Activity",
        type: "array",
        itemType: "number",
        maxItems: 50,
        defaultValue: [],
        control: "userAllowlist",
        visibleWhen: { key: "verseActivityVisibility", equals: "specific" },
        enforced: true,
        description: "Only these people can see the Verse activity window when Specific people is selected.",
      },
      {
        key: "friendsActivityVisibility",
        label: "Friends Activity Window",
        type: "string",
        defaultValue: "self",
        enum: ["public", "friends", "specific", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "specific", label: "Specific people" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Choose who can see the Friends activity window on your profile.",
      },
      {
        key: "friendsActivityAllowedUserIds",
        label: "People Who Can See Friends Activity",
        type: "array",
        itemType: "number",
        maxItems: 50,
        defaultValue: [],
        control: "userAllowlist",
        visibleWhen: { key: "friendsActivityVisibility", equals: "specific" },
        enforced: true,
        description: "Only these people can see the Friends activity window when Specific people is selected.",
      },
      {
        key: "savedContentVisibility",
        label: "Saved Content",
        type: "string",
        defaultValue: "friends",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see what you've saved.",
      },
      {
        key: "friendListVisibility",
        label: "Friends List",
        type: "string",
        defaultValue: "friends",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see who you're friends with.",
      },
      {
        key: "linkedAccountsVisibility",
        label: "Linked Accounts",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see which accounts you've connected, and the accounts Discord has verified for you.",
      },
      {
        key: "connectorActivityVisibility",
        label: "Connector Activity",
        type: "string",
        defaultValue: "self",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see what your connected accounts report you doing, like Spotify listening history.",
      },
      {
        key: "joinedVerseCountVisibility",
        label: "Joined Verse Count",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see how many Verses you're in.",
      },
      {
        key: "subaccountCountVisibility",
        label: "Subaccount Count",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see how many Verse identities you hold.",
      },
      {
        key: "contentCountVisibility",
        label: "Content Count",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see how much you've posted.",
      },
      {
        key: "bannerVisibility",
        label: "Profile Banner",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see your banner image.",
      },
      {
        key: "backgroundVisibility",
        label: "Profile Background",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "self"],
        control: "select",
        options: [
          { value: "public", label: "Everyone" },
          { value: "friends", label: "Friends" },
          { value: "self", label: "Only me" },
        ],
        enforced: true,
        description: "Who can see your background image.",
      },
    ],
  },
  {
    key: "notifications",
    label: "Notifications",
    description: "Choose which inbox events should notify you. To silence a single Verse instead, open that Verse's own settings. Alerts about Verses you run are in Verse Settings, under Owner Notifications.",
    fields: [
      {
        key: "friendRequests",
        label: "Friend Requests",
        description: "When someone sends, accepts, or declines a friend request.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "verseInvites",
        label: "Verse Invites",
        description: "When you're invited to a Verse, or an invite you sent is accepted.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "mentions",
        label: "Mentions",
        description: "When someone writes @your-handle anywhere in Rora Main.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "versePostEngagement",
        label: "Likes & Comments",
        description: "When someone reacts to or replies to a Verse you published.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "verseMembership",
        label: "New Members",
        description: "When someone joins a Verse you run.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        surface: "verse",
        verseSection: "owner-notifications",
      },
      {
        key: "verseJoinRequests",
        label: "Join Requests",
        description: "When someone asks to join a Verse you run.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        surface: "verse",
        verseSection: "owner-notifications",
      },
      {
        key: "directMessages",
        label: "Direct Messages",
        description: "Messages sent straight to you.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "emailDigest",
        label: "Email Digest",
        type: "object",
        defaultValue: { enabled: false, frequency: "daily", lastSentAt: null },
        control: "emailDigest",
        enforced: true,
        description: "A periodic summary of what you haven't read. It never includes message content \u2014 just what's waiting.",
      },
      {
        key: "contentShared",
        label: "Shares",
        description: "When someone shares a post or Verse with you.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        // The third channel, and a channel is all it is: the categories above
        // have already decided what reaches you, and this decides whether a
        // phone you registered buzzes about whatever survived them. One
        // switch, for the same reason the email digest has one — and the
        // per-device switch lives beside it, because "which phone" is the one
        // question no account-level category can answer.
        key: "push",
        label: "Phone Notifications",
        type: "object",
        defaultValue: { enabled: false },
        control: "push",
        enforced: true,
        description: "Notifications on a phone running the Rora app. They say what kind of thing happened, never what it said \u2014 open Rora to read it.",
      },
    ],
  },
  {
    key: "social",
    label: "Social & Feed",
    description: "Personalize social ranking and feed behavior.",
    fields: [
      {
        key: "prioritizeFriendsInFeed",
        label: "Prioritize Friends In Feed",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
      },
    ],
  },
  {
    key: "platform",
    label: "Platform",
    description: "Tune global preferences used across Rora Main.",
    fields: [
      {
        key: "quickSwitchPinnedVerses",
        label: "Quick Switch Pinned Verses",
        type: "array",
        defaultValue: [],
        control: "verseRefList",
        joinedOnly: true,
        lowercaseItems: true,
        itemPattern: VERSE_KEY_PATTERN,
        idCompanion: "quickSwitchPinnedVerseIds",
        enforced: true,
        helperText: "You can pin verses from the Verse gear drawer too.",
        surface: "verse",
        verseSection: "shortcuts",
        // Quick Switch is the desktop and tablet top bar's Verse menu; a phone has none.
        hideOnPhone: true,
      },
      {
        key: "quickSwitchPinnedVerseIds",
        label: "Quick Switch Pinned Verse IDs",
        type: "array",
        itemType: "number",
        maxItems: 100,
        defaultValue: [],
        companion: true,
      },
      {
        key: "showFirstSteps",
        label: "Show My First Steps",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        description: "The short to-do list from the tour. It leaves by itself once every step is done; turn it off to hide it sooner.",
      },
    ],
  },
  {
    key: "verses",
    label: "Verses",
    description: "Set your defaults and saved verse shortcuts.",
    fields: [
      {
        key: "defaultVerse",
        label: "Default Verse",
        type: "string",
        defaultValue: null,
        nullable: true,
        control: "verseRef",
        joinedOnly: true,
        lowercase: true,
        idCompanion: "defaultVerseId",
        enforced: true,
        description: "The Verse Rora opens into.",
        surface: "verse",
        verseSection: "shortcuts",
      },
      {
        key: "defaultVerseId",
        label: "Default Verse ID",
        type: "number",
        defaultValue: null,
        nullable: true,
        companion: true,
      },
      {
        key: "favouriteVerses",
        label: "Favourite Verses",
        type: "array",
        defaultValue: [],
        control: "verseRefList",
        joinedOnly: true,
        lowercaseItems: true,
        itemPattern: VERSE_KEY_PATTERN,
        idCompanion: "favouriteVerseIds",
        enforced: true,
        description: "Kept near the top of your Verse Hub.",
        surface: "verse",
        verseSection: "shortcuts",
      },
      {
        key: "favouriteVerseIds",
        label: "Favourite Verse IDs",
        type: "array",
        itemType: "number",
        maxItems: 100,
        defaultValue: [],
        companion: true,
      },
    ],
  },
  {
    key: "intelligence",
    label: "Platform Intelligence",
    description: "Control recommendation generation and explanation detail.",
    fields: [
      {
        key: "recommendVerses",
        label: "Enable Verse Recommendations",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        surface: "verse",
        mirrors: "verseSystem.recommendations.enabled",
      },
      {
        key: "explainRecommendations",
        label: "Show Recommendation Explanations",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
        surface: "verse",
        mirrors: "verseSystem.recommendations.explain",
      },
    ],
  },
];

const SECTION_MAP = new Map(SECTION_DEFINITIONS.map((section) => [section.key, section]));

function cloneDefaultValue(value) {
  if (Array.isArray(value)) return [...value];
  if (value && typeof value === "object") return { ...value };
  return value;
}

function normalizeArrayValue(field, value) {
  if (!Array.isArray(value)) return [];
  const dedupe = new Set();
  const output = [];
  for (const item of value) {
    if (field.itemType === "number") {
      const next = Number(item);
      if (!Number.isInteger(next) || next <= 0 || dedupe.has(next)) continue;
      dedupe.add(next);
      output.push(next);
      if (field.maxItems && output.length >= field.maxItems) break;
      continue;
    }
    let next = String(item ?? "").trim();
    if (!next) continue;
    if (field.lowercaseItems) next = next.toLowerCase();
    if (dedupe.has(next)) continue;
    dedupe.add(next);
    output.push(next);
  }
  return output;
}

/**
 * Companion fields carry the instance-native coordinate that sits beside a
 * user-visible one — `defaultVerseId` beside `defaultVerse`. They are written
 * by the same control and must ride along in the patch, but they are never
 * rendered as their own row.
 */
export function isCompanionField(field) {
  return field?.companion === true;
}

/**
 * Release 2.2.19 (owner item 19): "settings that are entirely suited for Verses should be moved to Verse Settings".
 * A field marked `surface: "verse"` still lives in the Main settings document and still saves through
 * PATCH /rora/main/settings under its own section, so the server sees no change; only the page that shows it moves.
 * `verseSection` names the Verse Settings section it appears in, and `mirrors` marks the two Platform Intelligence
 * switches the server ANDs with Verse Settings' own: Verse Settings shows one control for each pair.
 */
export function fieldSurface(field) {
  return field?.surface === "verse" ? "verse" : "main";
}

export function shouldRenderField(field, surface = "main") {
  if (isCompanionField(field)) return false;
  if (fieldSurface(field) !== surface) return false;
  if (!field?.comingSoon) return true;
  if (field.uiPreference) return true;
  return STORED_ONLY_POLICY !== "hide";
}

/** Fields that participate in a saved patch: everything editable, companions included, whichever page shows it. */
export function isPatchableField(field) {
  if (!field || field.readOnly) return false;
  if (isCompanionField(field)) return true;
  return shouldRenderField(field, fieldSurface(field));
}

/** The Main settings fields Verse Settings shows in one of its sections, in registry order. */
export function getVerseSettingsFields(verseSection) {
  const rows = [];
  for (const section of SECTION_DEFINITIONS) {
    for (const field of section.fields) {
      if (fieldSurface(field) !== "verse" || field.verseSection !== verseSection) continue;
      if (!shouldRenderField(field, "verse")) continue;
      rows.push({ sectionKey: section.key, field });
    }
  }
  return rows;
}

/** The Main settings section and field a Verse Settings switch mirrors (`verseSystem.<group>.<field>`), if any. */
export function getMirrorField(verseKeyPath) {
  for (const section of SECTION_DEFINITIONS) {
    const field = section.fields.find((entry) => entry.mirrors === verseKeyPath);
    if (field) return { sectionKey: section.key, field };
  }
  return null;
}

export function getSectionDefinitions() {
  return SECTION_DEFINITIONS;
}

export function getSectionDefinition(sectionKey) {
  return SECTION_MAP.get(sectionKey) || null;
}

export function getFieldDefinition(sectionKey, fieldKey) {
  const section = getSectionDefinition(sectionKey);
  if (!section) return null;
  return section.fields.find((field) => field.key === fieldKey) || null;
}

export function getSectionFields(sectionKey, options = {}) {
  const section = getSectionDefinition(sectionKey);
  if (!section) return [];

  const { renderableOnly = false, editableOnly = false } = options;

  return section.fields.filter((field) => {
    if (renderableOnly && !shouldRenderField(field)) return false;
    if (editableOnly && field.readOnly) return false;
    return true;
  });
}

export function getRenderableSections(surface = "main") {
  return SECTION_DEFINITIONS
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) => shouldRenderField(field, surface)),
    }))
    .filter((section) => section.fields.length > 0);
}

export function buildDefaultSettings(user = null) {
  const defaults = { settings_version: MAIN_SETTINGS_SCHEMA_VERSION };

  for (const section of SECTION_DEFINITIONS) {
    defaults[section.key] = {};
    for (const field of section.fields) {
      defaults[section.key][field.key] = cloneDefaultValue(field.defaultValue);
    }
  }

  if (user) {
    defaults.account.username = user.username || null;
    defaults.account.email = user.email || null;
    defaults.account.name = user.name || defaults.account.name;
  }

  return defaults;
}

export function sanitizeFieldValue(field, value) {
  if (!field) return value;

  if (value === undefined) {
    return cloneDefaultValue(field.defaultValue);
  }

  if (value === null) {
    if (field.nullable) return null;
    if (field.type === "array") return [];
    if (field.type === "boolean") return false;
    if (field.type === "string") return "";
    return value;
  }

  if (field.type === "boolean") {
    return Boolean(value);
  }

  if (field.type === "number") {
    const next = Number(value);
    if (!Number.isFinite(next)) return field.nullable ? null : 0;
    return next;
  }

  if (field.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return cloneDefaultValue(field.defaultValue);
    }
    // Merge over the defaults so service-written keys (emailDigest.lastSentAt)
    // survive a round trip through the form instead of being dropped.
    return { ...cloneDefaultValue(field.defaultValue), ...value };
  }

  if (field.type === "array") {
    return normalizeArrayValue(field, value);
  }

  if (field.type === "string") {
    let next = String(value);
    if (field.normalize === "trim") {
      next = next.trim();
    }
    if (field.lowercase || field.normalize === "lowercase") {
      next = next.toLowerCase().trim();
    }
    return next;
  }

  return value;
}

export function normalizeSettings(rawSettings, user = null) {
  const normalized = buildDefaultSettings(user);

  if (!rawSettings || typeof rawSettings !== "object") {
    return normalized;
  }

  for (const section of SECTION_DEFINITIONS) {
    const incomingSection = rawSettings?.[section.key];
    if (!incomingSection || typeof incomingSection !== "object") continue;

    for (const field of section.fields) {
      if (!Object.prototype.hasOwnProperty.call(incomingSection, field.key)) continue;
      normalized[section.key][field.key] = sanitizeFieldValue(field, incomingSection[field.key]);
    }
  }

  const incomingVersion = Number(rawSettings?.settings_version);
  if (Number.isFinite(incomingVersion) && incomingVersion > 0) {
    normalized.settings_version = incomingVersion;
  }

  return normalized;
}

export function areFieldValuesEqual(field, leftValue, rightValue) {
  const left = sanitizeFieldValue(field, leftValue);
  const right = sanitizeFieldValue(field, rightValue);
  return JSON.stringify(left) === JSON.stringify(right);
}

export function buildSectionPatch(sectionKey, draftSettings, serverSettings) {
  const patch = {};
  const section = getSectionDefinition(sectionKey);
  const fields = (section?.fields || []).filter(isPatchableField);

  for (const field of fields) {
    const draftValue = draftSettings?.[sectionKey]?.[field.key];
    const serverValue = serverSettings?.[sectionKey]?.[field.key];
    if (!areFieldValuesEqual(field, draftValue, serverValue)) {
      patch[field.key] = sanitizeFieldValue(field, draftValue);
    }
  }

  return patch;
}

export function computeDirtySections(draftSettings, serverSettings) {
  const dirty = new Set();

  for (const section of SECTION_DEFINITIONS) {
    const patch = buildSectionPatch(section.key, draftSettings, serverSettings);
    if (Object.keys(patch).length > 0) {
      dirty.add(section.key);
    }
  }

  return dirty;
}

export function validateFieldValue(field, value) {
  const normalized = sanitizeFieldValue(field, value);

  if (normalized === null) {
    if (field.nullable) return "";
    return `${field.label} cannot be empty.`;
  }

  if (field.type === "boolean" && typeof normalized !== "boolean") {
    return `${field.label} must be on or off.`;
  }

  if (field.type === "number") {
    if (!Number.isInteger(normalized) || normalized <= 0) {
      return `${field.label} must be a positive whole number.`;
    }
  }

  if (field.type === "object") {
    if (!normalized || typeof normalized !== "object" || Array.isArray(normalized)) {
      return `${field.label} must be a set of options.`;
    }
  }

  if (field.type === "string") {
    if (typeof normalized !== "string") {
      return `${field.label} must be text.`;
    }
    if (!field.nullable && normalized.trim().length === 0) {
      return `${field.label} cannot be blank.`;
    }
  }

  if (field.enum && !field.enum.includes(normalized)) {
    return `${field.label} must match one of the allowed values.`;
  }

  if (field.type === "array") {
    if (!Array.isArray(normalized)) {
      return `${field.label} must be a list.`;
    }
    if (field.itemPattern) {
      const invalid = normalized.find((entry) => !field.itemPattern.test(String(entry || "")));
      if (invalid) {
        return `${field.label} uses lowercase verse keys (letters, numbers, hyphens, underscores).`;
      }
    }
    if (field.maxItems && normalized.length > field.maxItems) {
      return `${field.label} can contain at most ${field.maxItems} people.`;
    }
    if (field.itemType === "number") {
      const invalid = normalized.find((entry) => !Number.isInteger(entry) || entry <= 0);
      if (invalid !== undefined) return `${field.label} contains an invalid person.`;
    }
  }

  return "";
}

export function collectLocalValidationErrors(draftSettings, sections) {
  const targetSections = Array.isArray(sections) && sections.length > 0
    ? sections
    : SECTION_DEFINITIONS.map((section) => section.key);

  const errors = [];

  for (const sectionKey of targetSections) {
    const fields = (getSectionDefinition(sectionKey)?.fields || []).filter(isPatchableField);
    for (const field of fields) {
      const keyPath = `${sectionKey}.${field.key}`;
      const message = validateFieldValue(field, draftSettings?.[sectionKey]?.[field.key]);
      if (!message) continue;
      errors.push({ source: "local", section: sectionKey, keyPath, message });
    }
  }

  return errors;
}

// ─── Verse reference tokens ──────────────────────────────────────────
//
// A verse setting has TWO coordinates and which one governs depends on the
// verse. `feedInstancePlan.resolveInstanceSettingFlags` on the server is the
// authority:
//
//   predefined verse  → matched by versetype KEY   ("aesthetics")
//   self-verse        → matched by verse ID        (47 live Verses share the
//                                                   single key "aesthetic_club")
//
// The Settings page used to write only the key list, so choosing a self-verse
// as your default did nothing, and the archetype chip it rendered could not be
// told apart from its 36 siblings. One control now writes both coordinates.
//
// A token is the UI's single value for a verse: `id:<verseId>` for a
// self-verse, `key:<versetype>` for a predefined one.

export function buildVerseToken(row) {
  if (!row) return "";
  if (row.isPredefined === true) {
    const key = String(row.verseKey || "").trim().toLowerCase();
    return key ? `key:${key}` : "";
  }
  const id = Number(row.verseId);
  if (Number.isInteger(id) && id > 0) return `id:${id}`;
  const key = String(row.verseKey || "").trim().toLowerCase();
  return key ? `key:${key}` : "";
}

/**
 * Split a token list into the two stored coordinates.
 *
 * The key list still receives a self-verse's archetype key, because the Verse
 * Hub writes it that way too and the two writers must agree — but the key
 * alone never marks a self-verse, so the id list is what actually governs.
 */
export function decomposeVerseTokens(tokens, options = []) {
  const byToken = new Map((options || []).map((option) => [option.token, option]));
  const keys = [];
  const ids = [];
  const seenKeys = new Set();
  const seenIds = new Set();

  for (const token of Array.isArray(tokens) ? tokens : []) {
    const option = byToken.get(token);
    const verseKey = String(option?.verseKey || "").trim().toLowerCase()
      || (String(token).startsWith("key:") ? String(token).slice(4) : "");
    const verseId = Number(option?.verseId ?? (String(token).startsWith("id:") ? String(token).slice(3) : NaN));

    if (verseKey && !seenKeys.has(verseKey)) {
      seenKeys.add(verseKey);
      keys.push(verseKey);
    }
    if (Number.isInteger(verseId) && verseId > 0 && !seenIds.has(verseId)) {
      seenIds.add(verseId);
      ids.push(verseId);
    }
  }

  return { keys, ids };
}

/**
 * Rebuild the token list the UI shows from the two stored coordinates.
 *
 * An id match wins over a key match, so a user who pinned three self-verses
 * sees three rows rather than one archetype chip standing in for all of them.
 * A key with no id is only shown when it belongs to a predefined verse —
 * otherwise it is the stale archetype echo the Verse Hub left behind, and
 * rendering it would resurrect exactly the lying mirror this replaces.
 */
export function composeVerseTokens({ keys = [], ids = [] } = {}, options = []) {
  const idSet = new Set(
    (Array.isArray(ids) ? ids : []).map(Number).filter((id) => Number.isInteger(id) && id > 0),
  );
  const keySet = new Set(
    (Array.isArray(keys) ? keys : []).map((k) => String(k || "").trim().toLowerCase()).filter(Boolean),
  );

  const tokens = [];
  for (const option of options || []) {
    const id = Number(option.verseId);
    if (Number.isInteger(id) && id > 0 && idSet.has(id)) {
      tokens.push(option.token);
      continue;
    }
    if (option.isPredefined === true && keySet.has(String(option.verseKey || "").toLowerCase())) {
      tokens.push(option.token);
    }
  }
  return tokens;
}

export const STORED_ONLY_POLICY = "hide";
export const MAIN_SETTINGS_SCHEMA_VERSION = 2;
export const VERSE_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
    key: "privacy",
    label: "Privacy",
    description: "Control how people can reach you and see your status.",
    fields: [
      {
        key: "profileVisibility",
        label: "Profile Visibility",
        type: "string",
        defaultValue: "public",
        enum: ["public", "friends", "private"],
        control: "select",
        options: [
          { value: "public", label: "Public" },
          { value: "friends", label: "Friends" },
          { value: "private", label: "Private" },
        ],
        enforced: true,
        description: "Control who can open your profile.",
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
    ],
  },
  {
    key: "notifications",
    label: "Notifications",
    description: "Choose which inbox events should notify you.",
    fields: [
      {
        key: "friendRequests",
        label: "Friend Requests",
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
        key: "verseActivity",
        label: "Verse Activity",
        description: "Likes and comments on your Verse posts, new members, and join requests.",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
      },
      {
        key: "directMessages",
        label: "Direct Messages",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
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
      {
        key: "includeFriendVerseActivityInOverview",
        label: "Include Friend Verse Activity In Overview",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        comingSoon: true,
      },
    ],
  },
  {
    key: "platform",
    label: "Platform",
    description: "Tune global preferences used across Rora Main.",
    fields: [
      {
        key: "dashboardDensity",
        label: "Dashboard Density",
        type: "string",
        defaultValue: "comfortable",
        enum: ["compact", "comfortable", "expanded"],
        control: "select",
        options: [
          { value: "compact", label: "Compact" },
          { value: "comfortable", label: "Comfortable" },
          { value: "expanded", label: "Expanded" },
        ],
        comingSoon: true,
        uiPreference: true,
      },
      {
        key: "quickSwitchPinnedVerses",
        label: "Quick Switch Pinned Verses",
        type: "array",
        defaultValue: [],
        control: "chips",
        joinedOnly: true,
        lowercaseItems: true,
        itemPattern: VERSE_KEY_PATTERN,
        helperText: "You can pin verses from the Verse gear drawer too.",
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
        control: "defaultVerse",
        joinedOnly: true,
        lowercase: true,
      },
      {
        key: "autoSyncSubaccounts",
        label: "Auto Sync Subaccounts",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        comingSoon: true,
      },
      {
        key: "favouriteVerses",
        label: "Favourite Verses",
        type: "array",
        defaultValue: [],
        control: "chips",
        joinedOnly: true,
        lowercaseItems: true,
        itemPattern: VERSE_KEY_PATTERN,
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
      },
      {
        key: "explainRecommendations",
        label: "Show Recommendation Explanations",
        type: "boolean",
        defaultValue: true,
        control: "toggle",
        enforced: true,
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

export function shouldRenderField(field) {
  if (!field?.comingSoon) return true;
  if (field.uiPreference) return true;
  return STORED_ONLY_POLICY !== "hide";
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

export function getRenderableSections() {
  return SECTION_DEFINITIONS
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) => shouldRenderField(field)),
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
  const fields = getSectionFields(sectionKey, { renderableOnly: true, editableOnly: true });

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
        return `${field.label} uses lowercase verse keys (letters, numbers, hyphens).`;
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
    const fields = getSectionFields(sectionKey, { renderableOnly: true, editableOnly: true });
    for (const field of fields) {
      const keyPath = `${sectionKey}.${field.key}`;
      const message = validateFieldValue(field, draftSettings?.[sectionKey]?.[field.key]);
      if (!message) continue;
      errors.push({ source: "local", section: sectionKey, keyPath, message });
    }
  }

  return errors;
}

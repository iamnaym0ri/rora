export const VERSE_ROOT_SETTINGS_VERSION = 1;

export const VERSE_SYSTEM_GROUPS = [
  {
    key: "data",
    label: "Data & Learning",
    description: "Controls whether Verse Hub learns from your actions.",
    fields: [
      {
        key: "allowPersonalization",
        label: "Allow Personalization",
        description: "Use your behavior to personalize verse experiences.",
      },
      {
        key: "allowTasteLearning",
        label: "Allow Taste Learning",
        description: "Learn long-term taste signals from your interactions.",
      },
      {
        key: "allowCooccurrenceLearning",
        label: "Allow Co-occurrence Learning",
        description: "Learn cross-verse associations from related activity.",
      },
    ],
  },
  {
    key: "privacy",
    label: "Privacy Defaults",
    description: "Defaults applied when you join new verses.",
    fields: [
      {
        key: "defaultAllowDMs",
        label: "Allow DMs by Default",
        description: "Default DM permission for newly joined verses.",
      },
      {
        key: "defaultShowInDirectory",
        label: "Show in Directory by Default",
        description: "Default discoverability for newly joined verses.",
      },
    ],
  },
  {
    key: "recommendations",
    label: "Recommendations",
    description: "Tune recommendation generation and explanation logic.",
    fields: [
      { key: "enabled", label: "Enable Recommendations", description: "Turn Verse Hub recommendations on or off." },
      { key: "explain", label: "Show Explanations", description: "Show recommendation reasoning in Verse Hub." },
      { key: "useTaste", label: "Use Taste Signal", description: "Use taste affinity in ranking." },
      { key: "useSimilarity", label: "Use Similarity Signal", description: "Use co-occurrence and similarity signals." },
      { key: "useFriendSignals", label: "Use Friend Signals", description: "Use social and friend activity in ranking." },
      { key: "useMomentum", label: "Use Momentum Signal", description: "Use platform momentum and trend data." },
    ],
  },
];

export const OVERRIDE_FIELD_DEFINITIONS = [
  {
    key: "privacy.allowDMs",
    label: "Allow DMs",
    description: "Per-verse override for direct messages.",
  },
  {
    key: "notifications.directMessages",
    label: "DM Notifications",
    description: "Per-verse override for DM notification delivery.",
  },
  {
    key: "discovery.saveSearchHistory",
    label: "Save Search History",
    description: "Per-verse override for search history storage.",
  },
];

const GROUP_FIELD_MAP = new Map(
  VERSE_SYSTEM_GROUPS.map((group) => [group.key, new Set(group.fields.map((field) => field.key))])
);
const OVERRIDE_KEYS = new Set(OVERRIDE_FIELD_DEFINITIONS.map((field) => field.key));

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function titleCaseVerse(value) {
  const key = normalizeVerseKey(value);
  if (!key) return "Verse";
  return key
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

export function buildVerseSystemDefaults() {
  return {
    data: {
      allowPersonalization: true,
      allowTasteLearning: true,
      allowCooccurrenceLearning: true,
    },
    privacy: {
      defaultAllowDMs: true,
      defaultShowInDirectory: true,
    },
    recommendations: {
      enabled: true,
      explain: true,
      useTaste: true,
      useSimilarity: true,
      useFriendSignals: true,
      useMomentum: true,
    },
  };
}

export function normalizeVerseSystem(raw) {
  const defaults = buildVerseSystemDefaults();
  const next = deepClone(defaults);

  if (!raw || typeof raw !== "object") {
    return next;
  }

  for (const [groupKey, fields] of Object.entries(defaults)) {
    const source = raw[groupKey];
    if (!source || typeof source !== "object") continue;
    const allowedFields = GROUP_FIELD_MAP.get(groupKey);
    for (const fieldKey of Object.keys(fields)) {
      if (!allowedFields?.has(fieldKey)) continue;
      if (typeof source[fieldKey] === "boolean") {
        next[groupKey][fieldKey] = source[fieldKey];
      }
    }
  }

  return next;
}

export function normalizeVerseOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;

  for (const [verseKeyRaw, overrideRaw] of Object.entries(raw)) {
    const verseKey = normalizeVerseKey(verseKeyRaw);
    if (!verseKey || !overrideRaw || typeof overrideRaw !== "object" || Array.isArray(overrideRaw)) continue;

    const override = {};
    for (const [path, value] of Object.entries(overrideRaw)) {
      if (!OVERRIDE_KEYS.has(path) || typeof value !== "boolean") continue;
      override[path] = value;
    }
    out[verseKey] = override;
  }

  return out;
}

export function buildNeutralOverride(verseSystem) {
  return {
    "privacy.allowDMs": Boolean(verseSystem?.privacy?.defaultAllowDMs ?? true),
    "notifications.directMessages": true,
    "discovery.saveSearchHistory": true,
  };
}

export function mergeOverrideWithNeutral(override, verseSystem) {
  const neutral = buildNeutralOverride(verseSystem);
  const clean = normalizeVerseOverrides({ tmp: override }).tmp || {};
  return {
    ...neutral,
    ...clean,
  };
}

export function isOverrideActive(override, verseSystem) {
  const neutral = buildNeutralOverride(verseSystem);
  const merged = mergeOverrideWithNeutral(override, verseSystem);
  for (const key of Object.keys(neutral)) {
    if (merged[key] !== neutral[key]) return true;
  }
  return false;
}

export function buildOverridePatch(draftOverrides, serverOverrides) {
  const patch = {};
  const keys = new Set([
    ...Object.keys(draftOverrides || {}),
    ...Object.keys(serverOverrides || {}),
  ]);

  for (const verseKeyRaw of keys) {
    const verseKey = normalizeVerseKey(verseKeyRaw);
    if (!verseKey) continue;

    const draftOverride = normalizeVerseOverrides({ [verseKey]: draftOverrides?.[verseKey] })[verseKey] || {};
    const serverOverride = normalizeVerseOverrides({ [verseKey]: serverOverrides?.[verseKey] })[verseKey] || {};

    if (JSON.stringify(draftOverride) !== JSON.stringify(serverOverride)) {
      patch[verseKey] = draftOverride;
    }
  }

  return patch;
}

export function normalizeJoinedVerses(rows, metadataMap = new Map()) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = normalizeVerseKey(
      row?.verseKey
      || row?.verseType
      || row?.versetype
      || row?.verse_key
    );
    if (!key || map.has(key)) continue;

    const label = String(row?.title || row?.displayName || metadataMap.get(key) || "").trim() || titleCaseVerse(key);
    map.set(key, { verseKey: key, label });
  }
  return [...map.values()].sort((left, right) => left.label.localeCompare(right.label));
}

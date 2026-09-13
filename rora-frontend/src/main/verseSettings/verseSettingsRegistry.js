export const VERSE_ROOT_SETTINGS_VERSION = 1;

export const VERSE_SYSTEM_GROUPS = [
  {
    key: "data",
    label: "Data & Learning",
    description: "Turning personalization or learning off stops new collection immediately and queues removal of collected Hub history and derived interests. Cleanup retries if needed. Your deliberate likes, memberships and content remain. Re-enabling starts fresh.",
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

const GROUP_FIELD_MAP = new Map(
  VERSE_SYSTEM_GROUPS.map((group) => [group.key, new Set(group.fields.map((field) => field.key))])
);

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

// REMOVED 2026-08-26 — normalizeVerseOverrides / buildNeutralOverride /
// mergeOverrideWithNeutral / isOverrideActive / buildOverridePatch.
//
// They served a per-verse override plane whose three keys nothing enforced.
// Per-Verse preferences now live on the Verse's own settings surface
// (`verseArch/contracts/verseSettingsDeclaration.js`), which the server
// declares and the runtime actually reads.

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

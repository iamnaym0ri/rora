export const VERSE_ROOT_SETTINGS_VERSION = 1;

export const VERSE_SYSTEM_GROUPS = [
  {
    key: "data",
    label: "Data & Learning",
    // Release 2.2.19 (owner, 14 Nov 2026): learning is on by default; off keeps what was learned (no new data collected
    // or used); the text says what happens and encourages keeping it on.
    description: "Rora learns from what you do here to personalise your Verses and recommend things you'll actually like. It's on by default, and keeping it on gives you the best experience. If you turn it off, Rora stops collecting new activity and stops using what it learned, so your recommendations become general. Nothing is deleted: what was learned stays saved and picks up where it left off when you turn it back on. To clear it, use \"Start my taste over\" in the Aesthetic Verse's settings, or delete your account. Your likes, memberships and posts are never affected.",
    fields: [
      {
        key: "allowPersonalization",
        label: "Allow Personalization",
        description: "Use your activity to personalise your Verses, feeds and recommendations. Turning it off makes them general and pauses all learning.",
      },
      {
        key: "allowTasteLearning",
        label: "Allow Taste Learning",
        description: "Learn your taste from what you like, save and view, so your Aesthetic tracker and recommendations keep up with you. Turning it off pauses learning from your activity.",
      },
      {
        key: "allowCooccurrenceLearning",
        label: "Allow Co-occurrence Learning",
        description: "Learn which Verses people enjoy together, so we can suggest Verses you'll probably like. Your activity is counted with everyone else's and never shown as yours. Turning it off leaves you out of these counts and stops these suggestions.",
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

// REMOVED 2026-11-14 (release 2.2.19, owner item 19) — normalizeJoinedVerses. It shaped the settings-root
// `joinedVerses` list and its joined-list/joined/hub fallback, which the page never read; Join Manager has its own
// list (hooks/useJoinedVerseList.js).

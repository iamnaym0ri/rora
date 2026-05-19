// Channel Hub subaccount overlay policy resolver.
//
// The backend compiler emits `manifest.runtime.channelHubAccount` per Verse
// (see backend-logic/verseArch/templateCompiler/compiler.cjs
// `buildChannelHubAccountPolicy`). The overlay reads it to decide which
// fields render, which are editable, which caps to enforce, and which card
// style to draw. When the manifest is missing the policy (legacy Verses,
// non-channel_hub Verses, or fallback on first hydrate) the overlay falls
// back to the `discord_compact` minimum so the UI never crashes on a
// missing contract.

const DEFAULT_POLICY = Object.freeze({
  style: "discord_compact",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields: ["displayName", "pfp", "metadata.identifier"],
  labels: {
    displayName: "Display name",
    pfp: "Avatar",
    banner: "Profile banner",
    bio: "About",
    links: "Links",
  },
  caps: {
    displayName: { max: 80 },
    bio: { max: 400 },
    links: { max: 6, labelMax: 60, urlMax: 300 },
  },
  metadata: { identifierMode: "default" },
  badges: { allowed: [], self_editable: [] },
  allowedAccountStyles: ["discord_compact"],
  extraFields: [],
});

export const KNOWN_ACCOUNT_STYLES = [
  "discord_compact",
  "creator_card",
  "private_club_card",
  "workspace_compact",
  "anonymous_compact",
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function resolveChannelHubAccountPolicy(manifest) {
  const raw = manifest && manifest.runtime && manifest.runtime.channelHubAccount;
  if (!isPlainObject(raw)) return DEFAULT_POLICY;

  const style = KNOWN_ACCOUNT_STYLES.includes(raw.style) ? raw.style : DEFAULT_POLICY.style;
  return {
    style,
    requiredFields: Array.isArray(raw.requiredFields) ? raw.requiredFields.slice() : DEFAULT_POLICY.requiredFields.slice(),
    optionalFields: Array.isArray(raw.optionalFields) ? raw.optionalFields.slice() : [],
    editableFields: Array.isArray(raw.editableFields) ? raw.editableFields.slice() : DEFAULT_POLICY.editableFields.slice(),
    publicFields:   Array.isArray(raw.publicFields)   ? raw.publicFields.slice()   : DEFAULT_POLICY.publicFields.slice(),
    labels: { ...DEFAULT_POLICY.labels, ...(isPlainObject(raw.labels) ? raw.labels : {}) },
    caps: {
      displayName: { ...DEFAULT_POLICY.caps.displayName, ...(isPlainObject(raw.caps?.displayName) ? raw.caps.displayName : {}) },
      bio:         { ...DEFAULT_POLICY.caps.bio,         ...(isPlainObject(raw.caps?.bio)         ? raw.caps.bio         : {}) },
      links:       { ...DEFAULT_POLICY.caps.links,       ...(isPlainObject(raw.caps?.links)       ? raw.caps.links       : {}) },
    },
    metadata: { identifierMode: raw.metadata?.identifierMode === "opaque" ? "opaque" : "default" },
    badges: {
      allowed:       Array.isArray(raw.badges?.allowed)       ? raw.badges.allowed.slice()       : [],
      self_editable: Array.isArray(raw.badges?.self_editable) ? raw.badges.self_editable.slice() : [],
    },
    allowedAccountStyles: Array.isArray(raw.allowedAccountStyles) && raw.allowedAccountStyles.length
      ? raw.allowedAccountStyles.filter((s) => KNOWN_ACCOUNT_STYLES.includes(s))
      : [style],
    extraFields: Array.isArray(raw.extraFields)
      ? raw.extraFields
          .map((entry) => {
            if (!isPlainObject(entry) || typeof entry.key !== "string" || !entry.key) return null;
            const type = ["text", "chip", "url"].includes(entry.type) ? entry.type : "text";
            return {
              key: entry.key,
              label: typeof entry.label === "string" ? entry.label : entry.key,
              type,
              editable: !!entry.editable,
              public: !!entry.public,
            };
          })
          .filter(Boolean)
      : [],
  };
}

export function policyAllowsField(policy, field) {
  if (!policy) return false;
  return policy.requiredFields.includes(field) || policy.optionalFields.includes(field);
}

export function policyAllowsEdit(policy, field) {
  if (!policy) return false;
  return policy.editableFields.includes(field);
}

export function policyAllowsPublic(policy, field) {
  if (!policy) return false;
  return policy.publicFields.includes(field);
}

export { DEFAULT_POLICY };

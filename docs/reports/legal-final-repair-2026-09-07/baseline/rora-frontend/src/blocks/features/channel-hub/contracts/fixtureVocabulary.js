// Locked deterministic fixture axes for the R1B visual-acceptance lane.
// These labels are test metadata only; none may grant runtime authority.

export const HUB_FIXTURE_VOCABULARY_VERSION = 1;

export const HUB_FIXTURE_VOCABULARY = Object.freeze({
  load: Object.freeze(["empty", "normal", "busy", "burst", "dense"]),
  content: Object.freeze([
    "long_names",
    "long_messages",
    "link",
    "attachment",
    "removed_item",
    "restricted_item",
  ]),
  actor: Object.freeze([
    "owner",
    "moderator",
    "member",
    "visitor",
    "outsider",
    "denied",
    "inactive",
  ]),
  channel: Object.freeze([
    "readable",
    "private_member",
    "private_outsider",
    "archived",
    "posting_disabled",
    "read_only",
  ]),
  network: Object.freeze([
    "initial",
    "loading",
    "empty",
    "stale",
    "offline",
    "recoverable_error",
    "typed_denial",
  ]),
  navigation: Object.freeze([
    "first",
    "resume",
    "valid_deep_link",
    "invalid_id",
    "cross_verse_id",
    "archived_target",
    "back",
    "forward",
  ]),
  controlTruth: Object.freeze([
    "real",
    "permission_hidden",
    "honestly_unavailable",
    "deferred",
    "retry",
    "error",
  ]),
  responsive: Object.freeze([
    "1440",
    "1280",
    "1024",
    "768",
    "390",
    "320",
    "zoom_200",
  ]),
  presentation: Object.freeze([
    "no_metadata",
    "canonical_metadata",
    "unknown_metadata",
    "obsolete_env_value",
  ]),
});

export const HUB_DENSE_FIXTURE_MINIMUMS = Object.freeze({
  channels: 30,
  messages: 500,
  members: 200,
});

export function validateHubFixtureDescriptor(value) {
  const issues = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: ["fixture_must_be_object"] };
  }
  if (value.version !== HUB_FIXTURE_VOCABULARY_VERSION) issues.push("unsupported_version");
  for (const [axis, allowed] of Object.entries(HUB_FIXTURE_VOCABULARY)) {
    if (!allowed.includes(value[axis])) issues.push(`invalid_${axis}`);
  }
  if (value.load === "dense") {
    for (const [key, minimum] of Object.entries(HUB_DENSE_FIXTURE_MINIMUMS)) {
      if (!Number.isInteger(value.scale?.[key]) || value.scale[key] < minimum) {
        issues.push(`dense_${key}_below_minimum`);
      }
    }
  }
  if (value.fixtureOnly !== true) issues.push("fixture_only_marker_required");
  return { ok: issues.length === 0, issues };
}

export const HUB_MINIMAL_FIXTURE_EXAMPLES = Object.freeze({
  normalMember: Object.freeze({
    version: 1,
    fixtureOnly: true,
    load: "normal",
    content: "link",
    actor: "member",
    channel: "readable",
    network: "initial",
    navigation: "first",
    controlTruth: "real",
    responsive: "1440",
    presentation: "canonical_metadata",
    scale: Object.freeze({ channels: 8, messages: 80, members: 24 }),
  }),
  denseDeniedPhone: Object.freeze({
    version: 1,
    fixtureOnly: true,
    load: "dense",
    content: "restricted_item",
    actor: "denied",
    channel: "private_outsider",
    network: "typed_denial",
    navigation: "cross_verse_id",
    controlTruth: "permission_hidden",
    responsive: "320",
    presentation: "obsolete_env_value",
    scale: Object.freeze({ channels: 30, messages: 500, members: 200 }),
  }),
});

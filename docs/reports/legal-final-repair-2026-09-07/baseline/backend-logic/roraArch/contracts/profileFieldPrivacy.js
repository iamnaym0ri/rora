/**
 * Profile field privacy — the nine rules that were enforced but unreachable.
 *
 * ─── What was wrong ────────────────────────────────────────────────────────
 *
 * `buildAggregatedProfile` gates real profile content on thirteen keys in
 * `user_profiles.privacy_settings`. Four of them (the activity pair) are
 * reachable through Settings. The other nine had NO control anywhere in the
 * product — no frontend file referenced them — and the profile row is written
 * once at registration and never again. So nine privacy decisions were frozen
 * at their signup defaults for every user, permanently.
 *
 * ─── The rule now ──────────────────────────────────────────────────────────
 *
 * Each has a camelCase control in `settings.privacy` (the authority) that
 * resolves onto the snake_case key `isFieldVisible` already reads. Enforcement
 * is unchanged — only the ability to reach it is new.
 *
 * ─── The one deliberate omission ───────────────────────────────────────────
 *
 * `online_status_visibility` gets NO new control. `privacy.showOnlineStatus`
 * already governs presence and is enforced in `presenceContract`; adding a
 * second control for the same concern is the duplication this repair exists to
 * remove. It is DERIVED from that boolean instead — `false` closes it to self,
 * `true` leaves it at `friends`, which is the value every live row already
 * holds, so no one's exposure changes.
 */

export const FIELD_AUDIENCE = Object.freeze({
  PUBLIC: "public",
  FRIENDS: "friends",
  SELF: "self",
});

export const FIELD_AUDIENCE_VALUES = Object.freeze(Object.values(FIELD_AUDIENCE));

/**
 * The nine controls, each mapped to the profile key its enforcement reads.
 * `defaultValue` reproduces the live DEFAULT_PRIVACY value, so exposing a
 * control changes nobody's current visibility.
 */
export const PROFILE_FIELD_PRIVACY = Object.freeze([
  { settingKey: "savedContentVisibility",     profileKey: "saved_content_visibility",      defaultValue: FIELD_AUDIENCE.FRIENDS },
  { settingKey: "friendListVisibility",       profileKey: "friend_list_visibility",        defaultValue: FIELD_AUDIENCE.FRIENDS },
  { settingKey: "linkedAccountsVisibility",   profileKey: "linked_accounts_visibility",    defaultValue: FIELD_AUDIENCE.PUBLIC },
  { settingKey: "connectorActivityVisibility", profileKey: "connector_activity_visibility", defaultValue: FIELD_AUDIENCE.SELF },
  { settingKey: "joinedVerseCountVisibility", profileKey: "joined_verse_count_visibility", defaultValue: FIELD_AUDIENCE.PUBLIC },
  { settingKey: "subaccountCountVisibility",  profileKey: "subaccount_count_visibility",   defaultValue: FIELD_AUDIENCE.PUBLIC },
  { settingKey: "contentCountVisibility",     profileKey: "content_count_visibility",      defaultValue: FIELD_AUDIENCE.PUBLIC },
  { settingKey: "bannerVisibility",           profileKey: "banner_visibility",             defaultValue: FIELD_AUDIENCE.PUBLIC },
  { settingKey: "backgroundVisibility",       profileKey: "background_visibility",         defaultValue: FIELD_AUDIENCE.PUBLIC },
]);

/** The presence key, derived rather than controlled. See the header note. */
export const ONLINE_STATUS_PROFILE_KEY = "online_status_visibility";

export function normalizeFieldAudience(value, fallback) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (FIELD_AUDIENCE_VALUES.includes(normalized)) return normalized;
  // The stored vocabulary is wider than what we offer as controls. `specific`
  // and `hidden` are honoured rather than coerced — narrowing someone's stored
  // choice to a value they never picked would silently widen or close access.
  if (normalized === "specific" || normalized === "hidden") return normalized;
  return fallback;
}

function hasOwn(object, key) {
  return !!object && Object.prototype.hasOwnProperty.call(object, key);
}

/**
 * Resolve every profile-field rule. Main settings win; the legacy profile
 * JSONB is the fallback; the declared default is the floor.
 *
 * @returns {object} snake_case keys ready to overlay onto `privacy_settings`
 */
export function resolveProfileFieldPrivacy({ mainSettings = {}, legacyPrivacy = {} } = {}) {
  const mainPrivacy = mainSettings?.privacy && typeof mainSettings.privacy === "object"
    ? mainSettings.privacy
    : {};

  const out = {};

  for (const rule of PROFILE_FIELD_PRIVACY) {
    const source = hasOwn(mainPrivacy, rule.settingKey)
      ? mainPrivacy[rule.settingKey]
      : legacyPrivacy?.[rule.profileKey];
    out[rule.profileKey] = normalizeFieldAudience(source, rule.defaultValue);
  }

  // Derived, not controlled.
  out[ONLINE_STATUS_PROFILE_KEY] = mainPrivacy.showOnlineStatus === false
    ? FIELD_AUDIENCE.SELF
    : normalizeFieldAudience(legacyPrivacy?.[ONLINE_STATUS_PROFILE_KEY], FIELD_AUDIENCE.FRIENDS);

  return out;
}

/** Defaults keyed by setting key, for the schema builder. */
export function buildProfileFieldPrivacyDefaults() {
  const out = {};
  for (const rule of PROFILE_FIELD_PRIVACY) out[rule.settingKey] = rule.defaultValue;
  return out;
}

/**
 * Settings contract (no DB).
 *
 * The settings system reached production with three fields that no code read
 * — one of them rendered and user-set — three more that were inert for every
 * self-verse, one written to a store six enforcement paths never read, and
 * nine privacy rules enforced with no control anywhere. Nothing failed,
 * because nothing checked.
 *
 * This is the check. Every field a user can change must reach a consumer, the
 * frontend registry and backend schema must agree, and the notification
 * vocabulary must resolve to declared categories.
 *
 * Run: node tests/settingsContract.contract.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAIN_SETTINGS_VERSION,
  buildDefaults,
  getSchemaKeys,
  getSectionNames,
  getServiceOwnedKeys,
  migrateSettings,
  validatePatch,
} from "../roraArch/contracts/mainSettingsSchema.js";
import {
  NOTIFICATION_CATEGORIES,
  LEGACY_NOTIFICATION_CATEGORY_MAP,
  VERSE_SCOPED_CATEGORY_KEYS,
  INBOX_EVENT_TYPE_LIST,
  settingForEvent,
} from "../roraArch/contracts/inboxEventVocabulary.js";
import {
  PROFILE_FIELD_PRIVACY,
  ONLINE_STATUS_PROFILE_KEY,
  resolveProfileFieldPrivacy,
} from "../roraArch/contracts/profileFieldPrivacy.js";
import {
  canViewAtVisibility,
  resolveProfileVisibility,
  normalizeProfileVisibility,
} from "../roraArch/contracts/profileVisibility.js";
import { resolveDirectMessagePolicy } from "../roraArch/contracts/directMessagePolicy.js";
import {
  isTwoFactorEnabled,
  buildPendingChallenge,
  checkPendingChallenge,
  TWO_FACTOR_CHALLENGE_TTL_MS,
} from "../roraArch/contracts/twoFactor.js";
import {
  describeUserAgent,
  coarsenAddress,
  projectSessionRow,
} from "../roraArch/contracts/sessionDevice.js";
import {
  buildDigestGroups,
  isDigestDue,
  normalizeDigestFrequency,
  renderDigest,
  CATEGORY_HEADINGS,
} from "../roraArch/contracts/notificationDigest.js";
import { resolveVerseNotificationPreference } from "../roraArch/contracts/verseNotificationPreference.js";
import {
  getDeclaredFields,
  buildDefaultsFromDeclaration,
  validateVerseSettingsPatch,
} from "../verseArch/contracts/verseSettingsDeclaration.js";
import { DEFAULT_PRIVACY } from "../roraArch/contracts/profilePrivacy.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, message: err.message });
  }
}

// ─────────────────────────────────────────────────────────────────────
// 1. Every user-changeable field reaches a consumer
// ─────────────────────────────────────────────────────────────────────

/**
 * The enforcement site for each field. A field with no entry here fails the
 * test — that is the whole point. `unimplemented` must be a deliberate,
 * visible choice, never an accident.
 *
 * Value is a [file, needle] pair; the needle must appear in that file.
 */
const CONSUMERS = {
  // Release 2.2.17a: stale since the appearance setting landed (a7528d19, 16 Sep). Its enforcement site is the client
  // by design: the theme is applied before the first frame (mainSettingsSchema.js), from the stored value read here.
  "appearance.theme":  ["rora-frontend/src/theme/useAppearanceTheme.js", "settings?.appearance?.theme"],
  "account.username":  ["backend-logic/roraArch/mainController.js", "/account/change-username"],
  "account.email":     ["backend-logic/roraArch/mainController.js", "/account/change-email"],
  "account.name":      ["backend-logic/roraArch/services/settingsService.js", "updateDisplayName"],

  "privacy.linkedAccountsVisibility": ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "linkedAccountsVisibility"],
  "privacy.profileVisibility":            ["backend-logic/roraArch/contracts/profileVisibility.js", "resolveProfileVisibility"],
  "privacy.friendRequestPolicy":          ["backend-logic/roraArch/services/socialService.js", "friendRequestPolicy"],
  "privacy.directMessagePolicy":          ["backend-logic/roraArch/services/messagingService.js", "checkDirectMessagePolicy"],
  "privacy.showOnlineStatus":             ["backend-logic/roraArch/contracts/presenceContract.js", "showOnlineStatus"],
  "privacy.verseActivityVisibility":      ["backend-logic/roraArch/contracts/activityPrivacy.js", "verseActivityVisibility"],
  "privacy.verseActivityAllowedUserIds":  ["backend-logic/roraArch/contracts/activityPrivacy.js", "verseActivityAllowedUserIds"],
  "privacy.friendsActivityVisibility":    ["backend-logic/roraArch/contracts/activityPrivacy.js", "friendsActivityVisibility"],
  "privacy.friendsActivityAllowedUserIds":["backend-logic/roraArch/contracts/activityPrivacy.js", "friendsActivityAllowedUserIds"],

  "privacy.savedContentVisibility":       ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "saved_content_visibility"],
  "privacy.friendListVisibility":         ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "friend_list_visibility"],
  "privacy.connectorActivityVisibility":  ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "connector_activity_visibility"],
  "privacy.joinedVerseCountVisibility":   ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "joined_verse_count_visibility"],
  "privacy.subaccountCountVisibility":    ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "subaccount_count_visibility"],
  "privacy.contentCountVisibility":       ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "content_count_visibility"],
  "privacy.bannerVisibility":             ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "banner_visibility"],
  "privacy.backgroundVisibility":         ["backend-logic/roraArch/contracts/profileFieldPrivacy.js", "background_visibility"],

  // Notification categories are consumed through the vocabulary; asserted
  // structurally in section 3 as well.
  "notifications.friendRequests":       ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "friendRequests"],
  "notifications.verseInvites":         ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "verseInvites"],
  "notifications.mentions":             ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "mentions"],
  "notifications.versePostEngagement":  ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "versePostEngagement"],
  "notifications.verseMembership":      ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "verseMembership"],
  "notifications.verseJoinRequests":    ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "verseJoinRequests"],
  "notifications.directMessages":       ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "directMessages"],
  "notifications.contentShared":        ["backend-logic/roraArch/contracts/inboxEventVocabulary.js", "contentShared"],
  "notifications.emailDigest":         ["backend-logic/roraArch/services/notificationDigestService.js", "emailDigest"],
  // The third channel. Enforced where the queue is filled: an account that
  // has not asked for push is never enqueued in the first place.
  "notifications.push":               ["backend-logic/pushArch/pushDispatchService.js", "accountPushEnabled"],


  "social.prioritizeFriendsInFeed":     ["backend-logic/roraArch/services/feedService.js", "prioritizeFriendsInFeed"],

  "platform.quickSwitchPinnedVerses":   ["backend-logic/roraArch/services/feedInstancePlan.js", "pinnedKeys"],
  "platform.quickSwitchPinnedVerseIds": ["backend-logic/roraArch/services/feedInstancePlan.js", "pinnedIds"],
  "platform.showFirstSteps":            ["backend-logic/roraArch/contracts/onboarding.js", "readShowFirstSteps"],
  "verses.defaultVerse":                ["backend-logic/roraArch/services/feedInstancePlan.js", "defaultVerse"],
  "verses.defaultVerseId":              ["backend-logic/roraArch/services/feedInstancePlan.js", "defaultVerseId"],
  "verses.favouriteVerses":             ["backend-logic/roraArch/services/feedInstancePlan.js", "favouriteKeys"],
  "verses.favouriteVerseIds":           ["backend-logic/roraArch/services/feedInstancePlan.js", "favouriteIds"],

  "intelligence.recommendVerses":       ["backend-logic/roraArch/services/recommendationService.js", "recommendVerses"],
  "intelligence.explainRecommendations":["backend-logic/roraArch/services/recommendationService.js", "explainRecommendations"],
};

/** Written by a service, not chosen by a person. Not a preference. */
const SERVICE_OWNED = new Set(getServiceOwnedKeys());

check("every schema field has a named enforcement site", () => {
  const missing = [];
  for (const [section, keys] of Object.entries(getSchemaKeys())) {
    for (const key of keys) {
      const keyPath = `${section}.${key}`;
      if (SERVICE_OWNED.has(keyPath)) continue;
      if (!CONSUMERS[keyPath]) missing.push(keyPath);
    }
  }
  assert.deepEqual(
    missing,
    [],
    `these settings have no declared consumer — either wire them or delete them:\n  ${missing.join("\n  ")}`,
  );
});

check("every declared enforcement site actually contains its needle", () => {
  const broken = [];
  for (const [keyPath, [file, needle]] of Object.entries(CONSUMERS)) {
    let source;
    try {
      source = read(file);
    } catch {
      broken.push(`${keyPath}: ${file} does not exist`);
      continue;
    }
    if (!source.includes(needle)) broken.push(`${keyPath}: '${needle}' not found in ${file}`);
  }
  assert.deepEqual(broken, [], `enforcement sites drifted:\n  ${broken.join("\n  ")}`);
});

check("no consumer entry points at a field the schema dropped", () => {
  const schemaPaths = new Set();
  for (const [section, keys] of Object.entries(getSchemaKeys())) {
    for (const key of keys) schemaPaths.add(`${section}.${key}`);
  }
  const orphans = Object.keys(CONSUMERS).filter((keyPath) => !schemaPaths.has(keyPath));
  assert.deepEqual(orphans, [], `consumer map references fields no longer in the schema: ${orphans.join(", ")}`);
});

// ─────────────────────────────────────────────────────────────────────
// 2. Frontend registry ↔ backend schema parity
// ─────────────────────────────────────────────────────────────────────

const registrySource = read("rora-frontend/src/main/settings/settingsRegistry.js");

check("the frontend registry parses (guard against a silent no-op test)", () => {
  assert.ok(registrySource.includes("SECTION_DEFINITIONS"), "registry shape changed");
  assert.ok(registrySource.includes("isCompanionField"), "companion-field support missing");
});

check("every frontend field exists in the backend schema", () => {
  const schemaKeys = getSchemaKeys();
  // Parse `key: "x"` entries within each section block of the registry.
  const sectionBlocks = registrySource.split(/\n  \{\n    key: "/).slice(1);
  const unknown = [];
  for (const block of sectionBlocks) {
    const sectionKey = block.slice(0, block.indexOf('"'));
    if (!schemaKeys[sectionKey]) continue;
    const allowed = new Set(schemaKeys[sectionKey]);
    for (const match of block.matchAll(/\n        key: "([a-zA-Z0-9_]+)"/g)) {
      if (!allowed.has(match[1])) unknown.push(`${sectionKey}.${match[1]}`);
    }
  }
  assert.deepEqual(unknown, [], `frontend renders fields the backend would reject: ${unknown.join(", ")}`);
});

check("the deleted fields are gone from both sides", () => {
  // Never implemented; removed 2026-08-26. Their return would be a regression.
  for (const dead of ["dashboardDensity", "autoSyncSubaccounts", "includeFriendVerseActivityInOverview"]) {
    assert.ok(!registrySource.includes(`key: "${dead}"`), `${dead} came back to the registry`);
    const backendPaths = Object.values(getSchemaKeys()).flat();
    assert.ok(!backendPaths.includes(dead), `${dead} came back to the schema`);
  }
});

check("the schema version the frontend renders matches the backend", () => {
  const match = registrySource.match(/MAIN_SETTINGS_SCHEMA_VERSION = (\d+)/);
  assert.ok(match, "frontend does not declare a schema version");
  assert.equal(Number(match[1]), MAIN_SETTINGS_VERSION);
});

// ─────────────────────────────────────────────────────────────────────
// 3. Notification categories
// ─────────────────────────────────────────────────────────────────────

check("every event's category is a schema notification key", () => {
  const schemaKeys = new Set(getSchemaKeys().notifications);
  for (const type of INBOX_EVENT_TYPE_LIST) {
    const setting = settingForEvent(type);
    if (setting === null) continue;
    assert.ok(schemaKeys.has(setting), `${type} is gated by '${setting}', absent from the schema`);
  }
});

/**
 * `notifications.emailDigest` and `notifications.push` live in the same section
 * but are NOT categories — they are delivery CHANNELS, and they decide how
 * notifications reach you rather than which ones exist. Keeping them out of
 * NOTIFICATION_CATEGORIES is what stops `settingForEvent` ever returning one
 * and silently ungating an event.
 */
const DELIVERY_CHANNEL_KEYS = new Set(["emailDigest", "push"]);

check("the vocabulary's category list matches the schema's categories exactly", () => {
  const schemaCategories = getSchemaKeys().notifications.filter((key) => !DELIVERY_CHANNEL_KEYS.has(key));
  assert.deepEqual([...NOTIFICATION_CATEGORIES].sort(), schemaCategories.sort());
});

check("no event is gated by a delivery channel", () => {
  for (const type of INBOX_EVENT_TYPE_LIST) {
    const setting = settingForEvent(type);
    if (setting === null) continue;
    assert.ok(
      !DELIVERY_CHANNEL_KEYS.has(setting),
      `${type} is gated by '${setting}', which is a delivery channel, not a category`,
    );
  }
});

check("the legacy category map targets only live categories", () => {
  const live = new Set(NOTIFICATION_CATEGORIES);
  for (const [oldKey, newKeys] of Object.entries(LEGACY_NOTIFICATION_CATEGORY_MAP)) {
    for (const newKey of newKeys) {
      assert.ok(live.has(newKey), `legacy '${oldKey}' maps to '${newKey}', which is not a live category`);
    }
  }
});

check("v2 → v3 carries an OFF choice onto every category it used to cover", () => {
  const migrated = migrateSettings({
    settings_version: 2,
    notifications: { verseActivity: false, friendRequests: false },
  });
  assert.equal(migrated.settings_version, MAIN_SETTINGS_VERSION);
  assert.equal(migrated.notifications.versePostEngagement, false);
  assert.equal(migrated.notifications.verseMembership, false);
  assert.equal(migrated.notifications.verseJoinRequests, false);
  assert.equal(migrated.notifications.verseInvites, false);
  assert.equal(migrated.notifications.friendRequests, false);
  // The retired key must not survive — it would fail validation as unknown.
  assert.equal(migrated.notifications.verseActivity, undefined);
});

check("migration is idempotent and leaves a validatable document", () => {
  const once = migrateSettings({ settings_version: 1, notifications: { verseActivity: false } });
  const twice = migrateSettings(once);
  assert.deepEqual(once, twice);
  const result = validatePatch("notifications", twice.notifications);
  assert.ok(result.valid, `migrated notifications fail validation: ${result.errors.join(", ")}`);
});

check("per-Verse mute overrides every category", () => {
  for (const category of Object.keys(VERSE_SCOPED_CATEGORY_KEYS)) {
    const decision = resolveVerseNotificationPreference({
      notifications: { muted: true, [VERSE_SCOPED_CATEGORY_KEYS[category]]: true },
      category,
    });
    assert.equal(decision.allowed, false, `mute did not suppress ${category}`);
    assert.equal(decision.reason, "verse_muted");
  }
});

check("a per-Verse category off suppresses only that category", () => {
  const notifications = { muted: false, postEngagement: false, membership: true };
  assert.equal(resolveVerseNotificationPreference({ notifications, category: "versePostEngagement" }).allowed, false);
  assert.equal(resolveVerseNotificationPreference({ notifications, category: "verseMembership" }).allowed, true);
});

check("an account-level-only category is unaffected by Verse settings", () => {
  // A Verse invite reaches someone who is not a member yet, so there is no
  // per-Verse row to consult.
  assert.equal(
    resolveVerseNotificationPreference({ notifications: { postEngagement: false }, category: "verseInvites" }).allowed,
    true,
  );
});

// ─────────────────────────────────────────────────────────────────────
// 4. profileVisibility has one authority
// ─────────────────────────────────────────────────────────────────────

check("main settings beat the legacy profile key", () => {
  assert.equal(
    resolveProfileVisibility({
      mainSettings: { privacy: { profileVisibility: "private" } },
      legacyPrivacy: { profileVisibility: "public" },
    }),
    "private",
  );
});

check("the legacy key is the fallback, and public is the floor", () => {
  assert.equal(resolveProfileVisibility({ legacyPrivacy: { profileVisibility: "friends" } }), "friends");
  assert.equal(resolveProfileVisibility({}), "public");
});

check("the Verse dialect is translated, not dropped", () => {
  // A profile row written by a Verse-side path can carry these. Dropping them
  // to the fallback would silently re-open a profile its owner had closed.
  assert.equal(normalizeProfileVisibility("no_one"), "private");
  assert.equal(normalizeProfileVisibility("followers"), "friends");
  assert.equal(normalizeProfileVisibility("everyone"), "public");
});

check("public, friends, and private profiles have distinct access", () => {
  assert.equal(canViewAtVisibility({ visibility: "public" }), true);
  assert.equal(canViewAtVisibility({ visibility: "friends", isFriend: true }), true);
  assert.equal(canViewAtVisibility({ visibility: "friends" }), false);
  assert.equal(canViewAtVisibility({ visibility: "private", isFriend: true }), false);
  assert.equal(canViewAtVisibility({ visibility: "private", isSelf: true }), true);
});

check("no enforcement path reads profileVisibility off the raw profile row", () => {
  // Six of them did. Each fell back to its own default — one to "private",
  // five to "public" — for a key that existed on 0 of 40 live profiles.
  const guarded = [
    "backend-logic/roraArch/services/identityService.js",
    "backend-logic/roraArch/services/friendActivityService.js",
    "backend-logic/roraArch/services/mainContentService.js",
  ];
  // A read is permitted only where the surrounding code states that the row
  // was overlaid first — the marker keeps that non-local dependency visible at
  // the read site instead of leaving it to be rediscovered.
  const offenders = [];
  for (const file of guarded) {
    const lines = read(file).split("\n");
    lines.forEach((line, index) => {
      if (line.trim().startsWith("//")) return;
      if (!/privacy_settings\??\.\s*profileVisibility/.test(line)) return;
      const context = lines.slice(Math.max(0, index - 8), index).join("\n");
      if (context.includes("OVERLAY-RESOLVED")) return;
      offenders.push(`${file}: ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], `raw profileVisibility reads returned:\n  ${offenders.join("\n  ")}`);
});

check("DEFAULT_PRIVACY seeds profileVisibility", () => {
  // Its absence — while a comment claimed it was covered — is why the key
  // existed on no profile row.
  assert.ok(Object.hasOwn(DEFAULT_PRIVACY, "profileVisibility"));
});

// ─────────────────────────────────────────────────────────────────────
// 5. The nine profile field rules are reachable
// ─────────────────────────────────────────────────────────────────────

check("every enforced profile privacy key is either controlled or derived", () => {
  const enforced = Object.keys(DEFAULT_PRIVACY).filter((key) => key.endsWith("_visibility"));
  const controlled = new Set(PROFILE_FIELD_PRIVACY.map((rule) => rule.profileKey));
  const activityPair = new Set(["verse_activity_visibility", "friends_activity_visibility"]);

  const unreachable = enforced.filter((key) => (
    !controlled.has(key)
    && !activityPair.has(key)
    && key !== ONLINE_STATUS_PROFILE_KEY
  ));
  assert.deepEqual(unreachable, [], `enforced with no control: ${unreachable.join(", ")}`);
});

check("field privacy defaults reproduce the live values exactly", () => {
  // Exposing a control must not change anyone's current exposure.
  const resolved = resolveProfileFieldPrivacy({});
  for (const rule of PROFILE_FIELD_PRIVACY) {
    assert.equal(resolved[rule.profileKey], DEFAULT_PRIVACY[rule.profileKey], rule.profileKey);
  }
});

check("online status is derived from showOnlineStatus, not a second control", () => {
  assert.equal(resolveProfileFieldPrivacy({ mainSettings: { privacy: { showOnlineStatus: false } } })[ONLINE_STATUS_PROFILE_KEY], "self");
  assert.equal(resolveProfileFieldPrivacy({ mainSettings: { privacy: { showOnlineStatus: true } } })[ONLINE_STATUS_PROFILE_KEY], "friends");
  assert.ok(!registrySource.includes("onlineStatusVisibility"), "a duplicate online-status control appeared");
});

// ─────────────────────────────────────────────────────────────────────
// 6. Instance-native verse settings
// ─────────────────────────────────────────────────────────────────────

check("the schema accepts the coordinates that govern a self-verse", () => {
  // These were read by the joined-list endpoint and written by the Verse Hub,
  // but rejected by the settings API as unknown keys — so Settings could never
  // write the coordinate that actually marks a self-verse.
  assert.ok(validatePatch("verses", { defaultVerseId: 42 }).valid);
  assert.ok(validatePatch("verses", { favouriteVerseIds: [1, 2] }).valid);
  assert.ok(validatePatch("platform", { quickSwitchPinnedVerseIds: [7] }).valid);
  assert.ok(!validatePatch("verses", { defaultVerseId: -1 }).valid);
  assert.ok(!validatePatch("verses", { favouriteVerseIds: [1, 1] }).valid, "duplicates should be rejected");
});

check("the settings page writes both coordinates from one control", () => {
  const hook = read("rora-frontend/src/main/settings/hooks/useMainSettings.js");
  assert.ok(hook.includes("setVerseSelection"), "the two-coordinate setter is missing");
  assert.ok(hook.includes("decomposeVerseTokens"), "token decomposition is missing");
  assert.ok(registrySource.includes("idCompanion"), "fields do not declare their id companion");
});

check("verse options are built per instance, not per archetype", () => {
  const hook = read("rora-frontend/src/main/settings/hooks/useMainSettings.js");
  assert.ok(hook.includes("buildVerseToken"), "options are not tokenised per instance");
  assert.ok(hook.includes("row?.name"), "the per-Verse name is still being discarded");
});

// ─────────────────────────────────────────────────────────────────────
// 7. In-Verse settings declaration
// ─────────────────────────────────────────────────────────────────────

check("a self-verse gets a real settings surface, not a two-toggle stub", () => {
  const fields = getDeclaredFields("self_verse");
  assert.ok(fields.length >= 8, `self_verse declares only ${fields.length} fields`);
  const paths = fields.map((f) => f.path);
  assert.ok(paths.includes("notifications.muted"), "no way to mute a single Verse");
  assert.ok(paths.includes("profile"), "no per-Verse identity");
});

check("the aesthetics surface is preserved field-for-field", () => {
  // 30 users are on this verse; every field had a live consumer before the
  // repair and none should have been lost in the move to a declaration.
  const paths = new Set(getDeclaredFields("aesthetics").map((f) => f.path));
  for (const required of [
    "ui.theme", "ui.accent", "ui.reduceMotion", "ui.compactMode",
    "feed.defaultLane", "feed.defaultSort", "feed.autoplay", "feed.showSensitive",
    "discovery.showEmergentStyles", "discovery.showTasteRow", "discovery.saveSearchHistory",
    "tracker.showWidget", "tracker.autoRefresh", "tracker.refreshIntervalSec",
    "tracker.showPulse", "tracker.showExplanations", "tracker.showBadges",
    "notifications.likes", "notifications.comments", "notifications.follows", "notifications.dms",
    "privacy.allowDMs", "privacy.allowFollows", "privacy.profileVisibility", "privacy.accountPrivate",
  ]) {
    assert.ok(paths.has(required), `aesthetics lost ${required}`);
  }
});

check("the phone block's defaults match the declaration", () => {
  // The phone surface keeps its own bespoke layout, so its DEFAULT_SETTINGS is
  // the one remaining hand-maintained copy. This is what stops it drifting.
  const phone = read("rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx");
  const declared = buildDefaultsFromDeclaration("aesthetics");
  const drift = [];
  for (const [group, fields] of Object.entries(declared)) {
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === "boolean" || typeof value === "number") {
        const re = new RegExp(`${key}:\\s*${value}\\b`);
        if (!re.test(phone)) drift.push(`${group}.${key} = ${value}`);
      } else if (typeof value === "string") {
        if (!phone.includes(`${key}: "${value}"`)) drift.push(`${group}.${key} = "${value}"`);
      }
    }
  }
  assert.deepEqual(drift, [], `phone defaults drifted from the declaration:\n  ${drift.join("\n  ")}`);
});

check("the in-Verse PATCH is validated against the declaration", () => {
  assert.ok(validateVerseSettingsPatch("self_verse", { notifications: { muted: true } }).valid);
  assert.ok(!validateVerseSettingsPatch("self_verse", { anything: { at: "all" } }).valid,
    "arbitrary JSON is still accepted");
  assert.ok(!validateVerseSettingsPatch("aesthetics", { ui: { theme: "neon" } }).valid,
    "an undeclared enum value is still accepted");

  const service = read("backend-logic/verseArch/verseService.js");
  assert.ok(service.includes("validateVerseSettingsPatch"), "the route does not call the validator");
});

check("the settings surface carries no owner controls", () => {
  // Owner controls over the Verse itself belong to the Command Panel. Two
  // authorities over one concern is what this repair exists to remove.
  const paths = getDeclaredFields("self_verse").map((f) => f.path).join(" ");
  for (const owner of ["joinPolicy", "visibility", "invitePolicy", "moderation"]) {
    assert.ok(!paths.includes(owner), `owner control '${owner}' leaked onto the member surface`);
  }
});

// ─────────────────────────────────────────────────────────────────────
// 8. Removed surfaces stay removed
// ─────────────────────────────────────────────────────────────────────

check("the verse override plane is gone from both sides", () => {
  const backend = read("backend-logic/roraArch/contracts/verseRootSettingsSchema.js");
  assert.ok(backend.includes("const OVERRIDE_ALLOWED_KEYS = {}"), "override keys came back");
  const feRegistry = read("rora-frontend/src/main/verseSettings/verseSettingsRegistry.js");
  assert.ok(!feRegistry.includes("OVERRIDE_FIELD_DEFINITIONS"), "override definitions came back");
  for (const gone of ["defaultAllowDMs", "defaultShowInDirectory", "defaultProfileVisibility"]) {
    assert.ok(!backend.includes(gone), `${gone} came back to the verse root schema`);
    assert.ok(!feRegistry.includes(gone), `${gone} came back to the verse root registry`);
  }
});

check("the instance-blind verse settings writers stay deleted", () => {
  const model = read("backend-logic/verseArch/verseModel.js");
  assert.ok(!model.includes("export async function setVerseSettingsForUserVerse"),
    "an instance-blind settings writer came back");
});

// ─────────────────────────────────────────────────────────────────────
// 9. Direct message policy
// ─────────────────────────────────────────────────────────────────────

check("the DM policy gates a new thread three ways", () => {
  assert.equal(resolveDirectMessagePolicy({ policy: "everyone", isFriend: false }).allowed, true);
  assert.equal(resolveDirectMessagePolicy({ policy: "friends", isFriend: false }).allowed, false);
  assert.equal(resolveDirectMessagePolicy({ policy: "friends", isFriend: true }).allowed, true);
  assert.equal(resolveDirectMessagePolicy({ policy: "none", isFriend: true }).allowed, false);
});

check("an unknown policy value defaults open, not closed", () => {
  // The floor for a setting nobody has chosen is the platform's current
  // behaviour: anyone may message you.
  assert.equal(resolveDirectMessagePolicy({ policy: undefined }).allowed, true);
});

check("current DM policy protects creation and sends, including Verse personas", () => {
 const service=read("backend-logic/roraArch/services/messagingService.js");
 assert.ok((service.match(/checkDirectMessagePolicy\(/g)||[]).length>=2);
 const verse=read("backend-logic/verseArch/verseService.js");
 assert.ok((verse.match(/assertDirectMessagePersonas\(userId,/g)||[]).length>=2);
});

// ─────────────────────────────────────────────────────────────────────
// 10. Defaults are internally consistent
// ─────────────────────────────────────────────────────────────────────

check("buildDefaults covers every declared section", () => {
  const defaults = buildDefaults();
  for (const section of getSectionNames()) {
    assert.ok(defaults[section], `defaults missing section '${section}'`);
  }
  assert.equal(defaults.settings_version, MAIN_SETTINGS_VERSION);
});

check("every user-settable default passes its own validation", () => {
  // Service-owned keys are stripped first: they are part of the document but
  // never part of a user patch, and validatePatch refuses them by design.
  const owned = new Set(getServiceOwnedKeys());
  const defaults = buildDefaults();

  for (const section of getSectionNames()) {
    const patchable = Object.fromEntries(
      Object.entries(defaults[section]).filter(([key]) => !owned.has(`${section}.${key}`)),
    );
    if (Object.keys(patchable).length === 0) continue;
    const result = validatePatch(section, patchable);
    assert.ok(result.valid, `defaults for '${section}' fail validation: ${result.errors.join(", ")}`);
  }
});

// ─────────────────────────────────────────────────────────────────────
// 11. Account security — sessions and passwords
// ─────────────────────────────────────────────────────────────────────

check("a session is described by device, never by raw user-agent", () => {
  assert.equal(
    describeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"),
    "Chrome on Windows",
  );
  assert.equal(
    describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1"),
    "Safari on iPhone",
  );
  // Edge and Opera both claim Chrome; Chrome claims Safari. Order matters.
  assert.equal(describeUserAgent("Mozilla/5.0 Chrome/120 Safari/537.36 Edg/120"), "Edge");
  assert.equal(describeUserAgent(""), "Unknown device");
});

check("addresses are coarsened, not stored whole", () => {
  assert.equal(coarsenAddress("203.0.113.42"), "203.0.113.x");
  assert.equal(coarsenAddress("2001:db8:85a3:0:0:8a2e:370:7334"), "2001:db8:85a3::x");
  assert.equal(coarsenAddress(""), null);
  // An x-forwarded-for chain must not leak the whole hop list.
  assert.equal(coarsenAddress("203.0.113.42, 198.51.100.7"), "203.0.113.x");
});

check("the session listing marks the caller's own session", () => {
  const row = { sid: "abc", sess: { device: { label: "Chrome on Windows" } }, expire: new Date().toISOString() };
  assert.equal(projectSessionRow(row, "abc").current, true);
  assert.equal(projectSessionRow(row, "other").current, false);
});

check("a session with no device stamp degrades honestly", () => {
  // The 23 sessions that predate stamping have no descriptor. Inventing a
  // signed-in time from the expiry would be a plausible-looking lie.
  const projected = projectSessionRow({ sid: "x", sess: {}, expire: null }, "y");
  assert.equal(projected.label, "Unknown device");
  assert.equal(projected.signedInAt, null);
});

check("every sign-in path stamps a device descriptor", () => {
  // A path that sets req.session.user without stamping produces a session the
  // owner cannot recognise in the listing, which is how it silently rots.
  for (const file of [
    "backend-logic/roraArch/services/identityService.js",
    "backend-logic/roraArch/services/authOnboardingService.js",
  ]) {
    assert.ok(read(file).includes("stampSessionDevice"), `${file} does not stamp session devices`);
  }
});

check("changing a password revokes the other sessions", () => {
  // A password change that leaves other sessions alive does not remove
  // whoever you changed it because of.
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const changeStart = service.indexOf("export async function changePassword");
  const changeEnd = service.indexOf("export async function requestPasswordReset");
  const body = service.slice(changeStart, changeEnd);
  assert.ok(body.includes("deleteOtherSessionsForUser"), "changePassword does not revoke other sessions");
  assert.ok(body.includes("bcrypt.compare"), "changePassword does not verify the current password");
});

check("a password reset revokes EVERY session, not just the others", () => {
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const start = service.indexOf("export async function confirmPasswordReset");
  const body = service.slice(start);
  // Release 2.2.17a: the call gained a third argument on 3 Oct (2f7dc6a2, the push binding revocation in the delete's
  // own transaction), so the old pattern (`[]` closing the call) went stale. Still required: the empty keep-list, and
  // the revocation covering every binding of the account.
  assert.ok(
    /deleteOtherSessionsForUser\(\s*user\.id\s*,\s*\[\]\s*(?:\)|,\s*\{)/.test(body),
    "reset must pass an empty keep-list so no session survives",
  );
  assert.ok(/revokeSignedOutBindings\(client, \{ userId: user\.id, all: true, reason: "password_reset" \}\)/.test(body),
    "reset must revoke every signed-out binding of the account");
});

check("the reset request is not an account-existence oracle", () => {
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const start = service.indexOf("export async function requestPasswordReset");
  const end = service.indexOf("export async function confirmPasswordReset");
  const body = service.slice(start, end);
  // Every non-rate-limit exit must return the same generic payload — including
  // the catch, since a 500 that only fires for real accounts is the same oracle.
  assert.ok(body.includes("genericResponse"), "no generic response defined");
  assert.ok(!/404|not_found|no_account/.test(body), "reset request distinguishes missing accounts");
  const catchBlock = body.slice(body.indexOf("} catch"));
  assert.ok(catchBlock.includes("genericResponse"), "the catch path leaks account existence");
});

check("password endpoints are rate limited", () => {
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const limiters = service.match(/rateLimitKeyed\(/g) || [];
  assert.ok(limiters.length >= 3, `expected a limiter on each password path, found ${limiters.length}`);
});

check("the model never accepts a plaintext password", () => {
  const model = read("backend-logic/roraArch/models/identityModel.js");
  const start = model.indexOf("export async function updatePassword");
  const body = model.slice(start, model.indexOf("\n}", start));
  assert.ok(body.includes('startsWith("$2")'), "updatePassword does not assert a bcrypt hash");
});

check("password reset is reachable without auth, and only it", () => {
  const controller = read("backend-logic/roraArch/mainController.js");
  for (const [route, needsAuth] of [
    ['"/auth/password/forgot"', false],
    ['"/auth/password/reset"', false],
    ['"/account/change-password"', true],
    ['"/account/sessions"', true],
  ]) {
    const index = controller.indexOf(route);
    assert.ok(index > 0, `${route} is not routed`);
    const declaration = controller.slice(index, index + 260);
    assert.equal(
      declaration.includes("requireAuth"),
      needsAuth,
      `${route} auth requirement is wrong — reset must work for someone locked out`,
    );
  }
});

// ─────────────────────────────────────────────────────────────────────
// 12. Email digest — the second delivery channel
// ─────────────────────────────────────────────────────────────────────

check("the digest groups by category and skips what it must not batch", () => {
  const { total, groups } = buildDigestGroups([
    { event_type: "verse_join_requested" },
    { event_type: "verse_join_requested" },
    { event_type: "verse_post_liked" },
    { event_type: "moderation_notice" },
    { event_type: "platform_notice" },
    { event_type: "not_a_real_event" },
  ]);
  assert.equal(total, 3, "ungated or unknown events leaked into the digest");
  assert.deepEqual(groups.map((g) => g.category), ["versePostEngagement", "verseJoinRequests"]);
  assert.equal(groups[1].label, "2 join requests");
  assert.equal(groups[0].label, "1 reaction", "singular form not used for a count of one");
});

check("every category has a digest heading", () => {
  for (const category of NOTIFICATION_CATEGORIES) {
    assert.ok(CATEGORY_HEADINGS[category], `no digest heading for '${category}'`);
  }
});

check("the digest window is a floor, not a schedule", () => {
  assert.equal(isDigestDue({ frequency: "daily", lastSentAt: null }), true);
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  assert.equal(isDigestDue({ frequency: "daily", lastSentAt: hourAgo }), false);
  const twoDaysAgo = new Date(Date.now() - 48 * 3600e3).toISOString();
  assert.equal(isDigestDue({ frequency: "daily", lastSentAt: twoDaysAgo }), true);
  assert.equal(isDigestDue({ frequency: "weekly", lastSentAt: twoDaysAgo }), false);
  // A corrupt marker must not wedge a user out of digests forever.
  assert.equal(isDigestDue({ frequency: "daily", lastSentAt: "not-a-date" }), true);
});

check("an unknown frequency falls back rather than throwing", () => {
  assert.equal(normalizeDigestFrequency("hourly"), "daily");
  assert.equal(normalizeDigestFrequency("weekly"), "weekly");
});

check("the digest carries no content", () => {
  // A digest is a doorbell. Content in email means a mailbox breach is a Rora
  // breach, and that the email must honour every privacy rule the app does.
  const { text, html } = renderDigest({
    groups: [{ category: "directMessages", count: 2, label: "2 messages" }],
    total: 2,
    frequency: "daily",
    inboxUrl: "https://example.test/main/inbox",
    settingsUrl: "https://example.test/settings",
  });
  for (const body of [text, html]) {
    assert.ok(body.includes("2 messages"), "the count is missing");
    assert.ok(body.includes("/settings"), "no way to turn it off");
  }
  const contract = read("backend-logic/roraArch/contracts/notificationDigest.js");
  assert.ok(!/event\.(body|content|message|preview|text)/.test(contract),
    "the digest reads event content");
});

check("the digest is a channel, not a second set of preferences", () => {
  const service = read("backend-logic/roraArch/services/notificationDigestService.js");
  // It must read what already survived the emission gate, never re-decide.
  assert.ok(!service.includes("settingForEvent"), "the digest re-evaluates category gating");
  assert.ok(!service.includes("isNotificationEnabled"), "the digest re-runs the notification gate");
  assert.ok(service.includes('"unread", "actionable"'), "the digest emails already-read events");
});

check("an empty period does not advance the digest marker", () => {
  const service = read("backend-logic/roraArch/services/notificationDigestService.js");
  const start = service.indexOf("if (total === 0)");
  const body = service.slice(start, start + 400);
  assert.ok(!body.includes("upsertSettingsRow"), "an empty digest pushes the next one a window away");
});

// ─────────────────────────────────────────────────────────────────────
// 13. Two-factor authentication
// ─────────────────────────────────────────────────────────────────────

check("service-owned keys are refused from a user patch", () => {
  // Before this guard a user could POST themselves a legal consent record they
  // never gave — and a `twoFactorEnabled` flag would have been switch-offable
  // the same way, which is no second factor at all.
  const owned = getServiceOwnedKeys();
  assert.ok(owned.includes("account.twoFactorEnabled"), "the 2FA flag is not service-owned");
  assert.ok(owned.includes("legal.acceptedTermsVersion"), "consent is not service-owned");

  for (const keyPath of owned) {
    const [section, key] = keyPath.split(".");
    const result = validatePatch(section, { [key]: false });
    assert.equal(result.valid, false, `${keyPath} is patchable by a user`);
  }
});

check("2FA defaults OFF, including for an unreadable document", () => {
  // The opposite of the fail-closed posture used elsewhere, on purpose:
  // demanding a factor the account never enrolled would lock people out over
  // a transient read error, and the password check has already passed.
  assert.equal(isTwoFactorEnabled(undefined), false);
  assert.equal(isTwoFactorEnabled({}), false);
  assert.equal(isTwoFactorEnabled({ account: {} }), false);
  assert.equal(isTwoFactorEnabled({ account: { twoFactorEnabled: true } }), true);
  assert.equal(isTwoFactorEnabled({ account: { twoFactorEnabled: "true" } }), false, "only a real boolean counts");
});

check("a pending challenge expires, and a missing one is not valid", () => {
  const now = Date.now();
  const fresh = buildPendingChallenge({ userId: 7, email: "A@Example.COM ", now });
  assert.equal(fresh.email, "a@example.com", "email is not normalised");
  assert.equal(checkPendingChallenge(fresh, { now }).valid, true);
  assert.equal(
    checkPendingChallenge(fresh, { now: now + TWO_FACTOR_CHALLENGE_TTL_MS + 1 }).reason,
    "challenge_expired",
  );
  assert.equal(checkPendingChallenge(null).reason, "no_challenge");
  assert.equal(checkPendingChallenge({ userId: 0, expiresAt: new Date(now + 1000).toISOString() }).reason, "no_challenge");
});

check("the verify step takes the user id from the SESSION, never the body", () => {
  // Reading it from the request would let anyone skip the password step and
  // brute-force a code against someone else's account.
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const start = service.indexOf("export async function verifyTwoFactorLogin");
  const body = service.slice(start);
  assert.ok(body.includes("req.session?.pendingTwoFactor"), "challenge is not read from the session");
  assert.ok(!/req\.body\?\.(userId|email)/.test(body), "verify trusts a user id or email from the body");
});

check("a correct password alone does not create a session when 2FA is on", () => {
  const identity = read("backend-logic/roraArch/services/identityService.js");
  const start = identity.indexOf("if (isTwoFactorEnabled(");
  assert.ok(start > 0, "login does not check the 2FA flag");
  const branch = identity.slice(start, identity.indexOf("const sessionUser = await establishSession", start));
  assert.ok(branch.includes("twoFactorRequired: true"), "login does not signal the challenge");
  assert.ok(!branch.includes("req.session.user ="), "login sets a session user before the second factor");
});

check("both login paths build the session through ONE function", () => {
  // Two hand-rolled session constructions would drift on rotation, device
  // stamping, or what the session carries.
  const identity = read("backend-logic/roraArch/services/identityService.js");
  const constructions = identity.match(/req\.session\.regenerate\(/g) || [];
  assert.equal(constructions.length, 1, `expected one session builder, found ${constructions.length}`);
  assert.ok(identity.includes("export async function establishSessionForUserId"), "no id-based session builder");
});

check("turning 2FA off requires the password", () => {
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const start = service.indexOf("export async function disableTwoFactor");
  const body = service.slice(start, service.indexOf("export async function beginTwoFactorChallenge"));
  assert.ok(body.includes("bcrypt.compare"), "2FA can be disabled without proving the password");
});

check("enrolment sends the code BEFORE the flag flips", () => {
  // Flipping first would let someone enable a factor they cannot receive.
  const service = read("backend-logic/roraArch/services/accountSecurityService.js");
  const start = service.indexOf("export async function startTwoFactorEnrollment");
  const body = service.slice(start, service.indexOf("export async function confirmTwoFactorEnrollment"));
  assert.ok(body.includes("issueCode"), "enrolment does not send a code");
  assert.ok(!body.includes("setTwoFactorFlag"), "enrolment enables 2FA before verifying delivery");
});

check("the 2FA flag is readable by the client but never patchable", () => {
  assert.ok(registrySource.includes('key: "twoFactorEnabled"'), "the client cannot read the flag");
  const start = registrySource.indexOf('key: "twoFactorEnabled"');
  const field = registrySource.slice(start, start + 700);
  assert.ok(field.includes("readOnly: true"), "the flag would ride along in a patch and be rejected");
});

check("an inbox notice survives an explicit null focusTarget", () => {
  // `focusTarget = {}` only defaults an ABSENT argument. Callers pass an
  // explicit null — emitModerationNotice always has — and `Object.keys(null)`
  // throws, inside a fire-and-forget catch. Every moderation notice was dying
  // there silently.
  const model = read("backend-logic/roraArch/models/inboxModel.js");
  assert.ok(
    /focus_target:\s*focusTarget && Object\.keys\(focusTarget\)/.test(model),
    "createInboxEvent still throws on an explicit null focusTarget",
  );
});

check("ownership changes only inside the atomic recipient-accept RPC", () => {
  const service = read("backend-logic/roraArch/services/verseOwnershipService.js");
  const migration = read("backend-logic/scripts/sql/2026-09-01_verse_ownership_transfer_offers.sql");
  assert.ok(service.includes("request_verse_ownership_transfer_v1") || service.includes("requestOwnershipTransfer"));
  assert.ok(!service.includes('.update({ owner_user_id:'), "the offer endpoint still changes ownership immediately");
  const acceptStart = migration.indexOf("accept_verse_ownership_transfer_v1");
  const acceptBody = migration.slice(acceptStart, migration.indexOf("reject_verse_ownership_transfer_v1", acceptStart));
  const unpublish = acceptBody.indexOf("delete from public.profile_verse_publications");
  const update = acceptBody.indexOf("set owner_user_id = p_recipient_user_id");
  assert.ok(unpublish > 0, "accept does not drop the old profile publication");
  assert.ok(update > unpublish, "publication must be dropped before the owner changes");
  assert.ok(acceptBody.includes("set role = 'owner', status = 'active'"), "recipient is not promoted to full owner authority");
  assert.ok(acceptBody.includes("ensure_self_verse_identity_v1"), "a friend who is not already a member is not added during acceptance");
});

check("ownership handover is friend-based rather than membership-based", () => {
  const service = read("backend-logic/roraArch/services/verseOwnershipService.js");
  const migration = read("backend-logic/scripts/sql/2026-09-01_verse_ownership_transfer_offers.sql");
  assert.ok(service.includes('.from("friends")'), "handover candidates do not come from the owner's friends");
  assert.ok(service.includes('code: "recipient_not_friend"'), "the service does not reject non-friend recipients");
  assert.ok(migration.includes("ownership can only be handed over to a friend"), "the database does not enforce the friendship boundary");
  assert.ok(!migration.includes("active member of every populated Verse"), "the request RPC still requires existing Verse membership");
  assert.ok(!migration.includes("proposed owner is no longer an active member"), "the accept RPC still reimposes the old membership constraint");
});

check("verse display names never come from a `verses.name` column", () => {
  // There is no such column. Selecting it raises 42703, and this codebase has
  // already had that error swallowed as "recoverable" once, silently dropping
  // every joined self-verse to a legacy fallback.
  const service = read("backend-logic/roraArch/services/verseOwnershipService.js");
  // Only selects against `verses` — `rora.name` is a real column and fine.
  const verseSelects = [...service.matchAll(/\.from\("verses"\)\s*\n\s*\.select\("([^"]*)"\)/g)]
    .map((match) => match[1]);
  assert.ok(verseSelects.length > 0, "no verses select found — did the shape change?");
  for (const columns of verseSelects) {
    const asked = columns.split(",").map((c) => c.trim());
    assert.ok(!asked.includes("name"), `a verses select asks for \`name\`: ${columns}`);
  }
  assert.ok(service.includes("compiled_payload?.name"), "display name is not read from compiled_payload");
});

check("the idle session window and the cookie agree", () => {
  // Two different lifetimes means one silently wins and nobody knows which.
  const middleware = read("backend-logic/middlewares/sessionTimeout.js");
  const server = read("backend-logic/server.js");
  assert.ok(/SESSION_IDLE_MAX_AGE_MS = 30 \* 24 \* 60 \* 60 \* 1000/.test(middleware), "idle window is not 30 days");
  assert.ok(server.includes("maxAge: SESSION_IDLE_MAX_AGE_MS"), "the cookie does not use the same constant");
  assert.ok(server.includes("rolling: true"), "without rolling, an active user is still signed out on a fixed date");
});

check("reading counts as activity", () => {
  // The old middleware refreshed lastActivity only on non-GET requests, so an
  // hour of browsing ended in a 440 — and with 2FA, a fresh emailed code.
  const middleware = read("backend-logic/middlewares/sessionTimeout.js");
  assert.ok(!middleware.includes('req.method !== "GET"'), "GET requests still do not count as activity");
});

check("the verse lifecycle notifies its members", () => {
  // archive/restore/discard all changed `verses.status` and told nobody, so a
  // Verse could disappear from under the people using it.
  const service = read("backend-logic/verseArch/lifecycle/verseLifecycleService.js");
  assert.ok(service.includes("emitVerseLifecycleChanged"), "lifecycle emits no notice");
  assert.ok(service.includes("LIFECYCLE_NOTICE_EVENT"), "no status to event-type map");
  // Only REAL transitions notify — re-archiving an archived Verse says nothing.
  assert.ok(/if \(before !== nextStatus\)/.test(service), "a no-op transition would still notify");
});

check("moderation notifies the owner from the ACTION path, not just the portal", () => {
  // Only the privilege portal notified anyone. The automated path that runs on
  // posts, comments, DMs and Verse content told nobody — 118 actions had been
  // taken platform-wide with zero notices delivered.
  const repo = read("backend-logic/moderationArch/moderation/repository.js");
  assert.ok(repo.includes("emitModerationNotice"), "the moderation write path emits no notice");
  assert.ok(repo.includes("VISIBILITY_STATES.VISIBLE"), "a clean verdict would notify as if actioned");
  assert.ok(/idempotencyKey: `mod_notice_\$\{subjectType\}/.test(repo),
    "no idempotency key — a re-evaluation would notify twice");
});

check("a removed Verse's notice navigates nowhere", () => {
  // There is no Verse left to open. Sending someone to a 404 is worse than a
  // card that only reads.
  const service = read("backend-logic/roraArch/services/inboxService.js");
  assert.ok(/eventType === "verse_removed" \? null :/.test(service),
    "verse_removed still carries a navTarget");
});

// ─────────────────────────────────────────────────────────────────────

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  PASS  ${result.name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${result.name}\n        ${result.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed > 0 ? 1 : 0);

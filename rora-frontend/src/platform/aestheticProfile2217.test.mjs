// Release 2.2.17, owner items 7, 11, 12 and 14 (Aesthetic profile and tracker), client side.
//   node --test src/platform/aestheticProfile2217.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  announceAestheticProfileSaved,
  dmOpenFailure,
  forgetPendingProfileMedia,
  profileMediaUploadResult,
  profileSaveMessage,
  readDmThreadId,
  readPendingProfileMedia,
  rememberPendingProfileMedia,
  settlePendingProfileMedia,
  subscribeAestheticProfileSaved,
} from "../verses/aestheticPhone/aestheticProfileActions.js";
import { settingsHeldFields, settingsPatchWithoutHeld, settingsSaveRejection } from "../verses/settingsReview.js";
import {
  CORE_READINESS,
  NEUTRAL_TRACKER_ACCENT,
  buildTrackerDisplay,
  buildTrackerTagView,
  coreReadiness,
  readinessProgressLabel,
  readinessSentence,
  isTrackerActivity,
  trackerActivityCopy,
  trackerActivityIntent,
  trackerSectionState,
} from "../verses/aestheticTrackerDisplay.js";
import { AESTHETIC_THEMES } from "../verses/aestheticThemeMap.js";
import { __resetSharedTracker, loadSharedTracker, publishSharedTracker, sharedTrackerSnapshot } from "../verses/aestheticTrackerShared.js";
import { __resetTrackerStore, getTrackerSnapshot } from "../verses/trackerStore.js";

const src = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const httpError = (status, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });

// ── Item 7: Message button ──────────────────────────────────────────────────

test("7: every DM-open failure has an in-place reason; the Verse policy block names the person", () => {
  assert.equal(dmOpenFailure(httpError(403, { error: "Contact is unavailable", code: "dm_policy_blocked" }), "Maya").kind, "policy");
  assert.match(dmOpenFailure(httpError(403, { error: "Contact is unavailable", code: "dm_policy_blocked" }), "Maya").message, /^Maya isn't accepting messages/);
  assert.equal(dmOpenFailure(httpError(403, { code: "blocked_contact" })).message, "You can't message this account.");
  assert.equal(dmOpenFailure(httpError(503, { code: "contact_authority_unavailable" })).kind, "retry");
  assert.equal(dmOpenFailure(httpError(403, { error: "This user only accepts DMs from followers" })).message, "This user only accepts DMs from followers.");
  assert.equal(dmOpenFailure(httpError(404, { error: "Participant not found" })).kind, "unavailable");
  assert.equal(dmOpenFailure(new Error("Network Error")).kind, "network");
  assert.equal(dmOpenFailure(httpError(500, {})).kind, "retry");
  for (const error of [httpError(403, {}), httpError(404), new Error("x"), httpError(500)]) {
    assert.ok(dmOpenFailure(error).message.length > 10, "never an empty or silent failure");
  }
});

test("7: the thread id is read from the unchanged response contract only", () => {
  assert.equal(readDmThreadId({ data: { thread: { id: 42 } } }), 42);
  assert.equal(readDmThreadId({ data: { thread: { id: "" } } }), null);
  assert.equal(readDmThreadId({ data: {} }), null);
  assert.equal(readDmThreadId(null), null);
});

test("7: the profile no longer swallows a failed Message tap and shows Main's pull spinner", () => {
  const profile = src("../verses/aestheticPhone/AestheticPhoneProfile.jsx");
  assert.doesNotMatch(profile, /failed creates leave the UI unchanged/);
  assert.match(profile, /setMessageError\(dmOpenFailure\(error, identity\.displayName\)\.message\)/);
  assert.match(profile, /axios\.post\("\/verses\/dm\/thread", \{\s*verseType: resolvedVerseType,\s*verseId: resolvedVerseId,\s*participantSubAccIds: \[profileSubAccId\],\s*isGroup: false,\s*\}\)/);
  assert.match(profile, /className=\{`av-phone-pull-indicator\$\{pullSpinning \? " is-refreshing" : ""\}`\}/);
  assert.doesNotMatch(profile, /Refreshing profile…' : ''/);
  const css = src("../verses/aestheticPhone/verse-aesthetic-phone.css");
  // 2.2.18 item 8: Main's spinner is now a 40px glass disc with a thin white edge, and this copy matches it.
  assert.match(css, /\.av-phone-pull-indicator \{[^}]*width: 40px;[^}]*border-radius: 50%;[^}]*background: transparent;[^}]*border: 1px solid rgba\(255, 255, 255, \.7\);/s);
});

// ── Item 11: profile editor ─────────────────────────────────────────────────

test("11: only the held field locks; the rest of the patch still goes, without resending the held text", () => {
  const items = [{ heldFields: ["patch.profile.bio"] }, { heldFields: ["patch.profile.displayName", "patch.profile.bio"] }];
  const held = settingsHeldFields(items);
  assert.deepEqual([...held].sort(), ["bio", "displayName"]);
  assert.deepEqual(settingsPatchWithoutHeld({ profile: { bio: "x", username: "new" }, ui: { theme: "dark" } }, held),
    { profile: { username: "new" }, ui: { theme: "dark" } });
  assert.deepEqual(settingsPatchWithoutHeld({ profile: { bio: "x" } }, held), {});
  assert.deepEqual(settingsPatchWithoutHeld({ profile: { bio: "x" } }, new Set()), { profile: { bio: "x" } });
  assert.equal(settingsHeldFields([{ heldFields: ["patch.profile.pfp"] }]).size, 0, "only text fields can be held");
});

test("11: a taken username is a definitive refusal said under the username; unknown outcomes are not", () => {
  const taken = settingsSaveRejection(httpError(409, { error: "That username is already taken in this verse.", code: "username_taken" }));
  assert.deepEqual([taken.field, taken.code], ["username", "username_taken"]);
  assert.equal(settingsSaveRejection(httpError(429, { code: "username_cooldown", error: "You can change your username again in 3 days." })).message,
    "You can change your username again in 3 days.");
  assert.equal(settingsSaveRejection(httpError(400, { code: "invalid_username_length", error: "Username must be between 3 and 30 characters." })).field, "username");
  assert.equal(settingsSaveRejection(httpError(400, { error: "Invalid verse settings patch" })).field, null);
  for (const unknown of [httpError(500), httpError(502), new Error("Network Error"), httpError(202, { code: "content_held" }),
    httpError(409, { heldId: "x", code: "content_held" })]) {
    assert.equal(settingsSaveRejection(unknown), null);
  }
});

test("11: an uploaded picture that is being checked is 'pending', not a failure", () => {
  assert.deepEqual(profileMediaUploadResult({ data: { ok: true, url: "/m/a.jpg", pending: true, _moderation: { admission: { state: "checking" } } } }),
    { status: "pending", url: "/m/a.jpg", state: "checking" });
  assert.equal(profileMediaUploadResult({ data: { ok: true, url: "/m/a.jpg", pending: false } }).status, "live");
  assert.equal(profileMediaUploadResult({ data: { ok: true, url: "/m/a.jpg", pending: true, _moderation: { admission: { state: "refused" } } } }).status, "refused");
  assert.equal(profileMediaUploadResult({ data: {} }).status, "unknown");
});

test("11: the editor remembers a picture under review until the live one changes", () => {
  rememberPendingProfileMedia("acct:7", "pfp", { preview: "blob:x", liveAtUpload: "/old.jpg" });
  assert.equal(settlePendingProfileMedia("acct:7", "pfp", "/old.jpg").preview, "blob:x");
  assert.equal(settlePendingProfileMedia("acct:7", "pfp", "").preview, "blob:x");
  assert.equal(settlePendingProfileMedia("acct:7", "pfp", "/new.jpg"), null, "released");
  assert.equal(readPendingProfileMedia("acct:7", "pfp"), null);
  rememberPendingProfileMedia("acct:7", "banner", { preview: "blob:y", liveAtUpload: "" });
  forgetPendingProfileMedia("acct:7", "banner");
  assert.equal(readPendingProfileMedia("acct:7", "banner"), null);
});

test("11: a confirmed save is announced (the profile refreshes itself) and confirmed in words", () => {
  const seen = [];
  const stop = subscribeAestheticProfileSaved((detail) => seen.push(detail));
  announceAestheticProfileSaved({ outcome: "saved" });
  stop();
  announceAestheticProfileSaved({ outcome: "saved" });
  assert.deepEqual(seen, [{ outcome: "saved" }]);
  assert.equal(profileSaveMessage({ outcome: "saved", profile: true }), "Profile saved");
  assert.equal(profileSaveMessage({ outcome: "saved", profile: false }), "Settings saved");
  assert.equal(profileSaveMessage({ outcome: "held", fields: ["bio"] }), "Your bio is waiting for review");
  assert.equal(profileSaveMessage({ outcome: "held", fields: ["username", "displayName"] }), "Your username and display name are waiting for review");
});

test("11: the phone editor opts into field-scoped saving and confirms through the Rora island", () => {
  const settings = src("../verses/aestheticPhone/AestheticPhoneSettings.jsx");
  assert.match(settings, /fieldScoped: true/);
  assert.match(settings, /confirmRora\(profileSaveMessage\(outcome\)\)/);
  assert.doesNotMatch(settings, /react-hot-toast/);
  const hook = src("../verses/useVerseSettingsReview.js");
  // Desktop (no fieldScoped) keeps the whole-form lock exactly as before.
  assert.match(hook, /: state\.loading \|\| state\.busy \|\| Boolean\(state\.error \|\| state\.pending \|\| review\.loading \|\| review\.error \|\| review\.items\.length\);/);
  const utils = src("../verses/aestheticPhone/aestheticPhoneUtils.js");
  assert.match(utils, /const avatar = safeUrl\(pickProfileAvatar\(profile, user\) \|\| settingsProfile\.pfp\);/);
});

// ── Item 12: tracker display ────────────────────────────────────────────────

const snapshot = ({ status = "forming", primary = "dark_academia", label = "Dark Academia", interactions = 12, keys = 3, confidence = 0.2,
  evolution = "forming", mayDisplayIdentity, revision } = {}) => ({
  status,
  ...(revision != null ? { revision } : {}),
  ...(mayDisplayIdentity != null ? { widget: { mayDisplayIdentity } } : {}),
  layers: {
    core: {
      status,
      identity: { primaryAestheticId: primary, label, confidence },
      signals: { evolutionStatus: evolution },
      stats: { interactionCount: interactions, nonZeroTasteKeys: keys },
    },
  },
});

test("12: a forming core is never presented as the core; it leans, with honest progress", () => {
  const display = buildTrackerDisplay(snapshot({ interactions: 12 }));
  assert.equal(display.state, "forming");
  assert.equal(display.label, "");
  assert.equal(display.headline, "Leaning towards Dark Academia");
  assert.equal(display.readiness.blocker, "interactions");
  assert.equal(display.readiness.remainingInteractions, CORE_READINESS.interactions - 12);
  // 2.2.18a: the fallback threshold is 150 (the server's own readiness, when sent, decides).
  assert.match(display.subline, new RegExp(`^${CORE_READINESS.interactions - 12} more likes, saves or views`));
  assert.ok(display.readiness.fraction > 0 && display.readiness.fraction < 1);
});

test("12: enough activity but no clear lead says why (the embedding-wide taste case)", () => {
  const display = buildTrackerDisplay(snapshot({ interactions: CORE_READINESS.interactions + 10, keys: 100, confidence: 0.06 }));
  assert.equal(display.state, "forming");
  assert.equal(display.readiness.blocker, "confidence");
  assert.match(display.subline, /spread across several aesthetics/);
  assert.equal(Math.round(display.readiness.fraction * 100), Math.round((0.06 / 0.34) * 100));
});

test("12: the colour follows the displayed aesthetic, not gold", () => {
  const formed = buildTrackerDisplay(snapshot({ status: "ready", evolution: "stable", interactions: 30, confidence: 0.5 }));
  assert.equal(formed.state, "formed");
  assert.equal(formed.headline, "Dark Academia");
  assert.equal(formed.accent, AESTHETIC_THEMES.dark_academia.accent);
  const leaning = buildTrackerDisplay(snapshot({ primary: "cybercore", label: "Cybercore" }));
  assert.equal(leaning.accent, AESTHETIC_THEMES.cybercore.accent);
  assert.equal(buildTrackerDisplay(null).accent, NEUTRAL_TRACKER_ACCENT);
  assert.notEqual(formed.accent.toLowerCase(), "#d6b56a");
});

test("12: the backend's identity gate wins over a ready-looking status", () => {
  assert.equal(buildTrackerDisplay(snapshot({ status: "ready", mayDisplayIdentity: false })).state, "forming");
  assert.equal(buildTrackerDisplay({ ...snapshot({ status: "paused" }) }).state, "paused");
});

test("12: server readiness, when sent, replaces the client copy of the thresholds", () => {
  const snap = snapshot({ interactions: 5 });
  snap.layers.core.readiness = { interactions: { have: 25, need: 30 }, tasteKeys: { have: 3, need: 2 }, confidence: { have: 0.4, need: 0.34 }, reason: "not_enough_interactions" };
  const readiness = coreReadiness(snap);
  assert.equal(readiness.need.interactions, 30);
  assert.equal(readiness.remainingInteractions, 5);
  assert.equal(readiness.blocker, "interactions");
});

test("2.2.18a: a core held back by time says how many hours and days are left", () => {
  const snap = snapshot({ interactions: 200 });
  snap.layers.core.readiness = { interactions: { have: 200, need: 150 }, tasteKeys: { have: 6, need: 2 }, confidence: { have: 0.6, need: 0.34 },
    activeHours: { have: 3, need: 8 }, activeDays: { have: 2, need: 3 }, reason: "not_enough_time" };
  const readiness = coreReadiness(snap);
  assert.equal(readiness.blocker, "time");
  assert.equal(readiness.remainingHours, 5);
  assert.equal(readiness.remainingDays, 1);
  assert.ok(readiness.fraction < 0.4);
  assert.equal(readinessSentence(readiness), "Your core takes time: about 5 more hours of exploring, over 1 more day.");
  assert.equal(readinessProgressLabel(readiness), `3 of 8 active hours · ${Math.round(readiness.fraction * 100)}%`);
  snap.layers.core.readiness.activeHours.have = 9;
  const daysLeft = coreReadiness(snap);
  assert.equal(readinessSentence(daysLeft), "Your core settles over a few days. Come back another day to set it.");
  assert.equal(readinessProgressLabel(daysLeft), `2 of 3 days · ${Math.round(daysLeft.fraction * 100)}%`);
  snap.layers.core.readiness.activeDays.have = 1;
  assert.equal(readinessSentence(coreReadiness(snap)), "Your core settles over a few days. Come back on 2 different days to set it.");
});

test("12: locked sections say what opens them and how close; details win when present", () => {
  const readiness = coreReadiness(snapshot({ interactions: 9 }));
  const locked = trackerSectionState("people", { readiness });
  assert.equal(locked.available, false);
  assert.match(locked.reason, /core aesthetic forms/);
  // Release 2.2.18a: the fallback (an older server sending no readiness) is today's 150 interactions.
  assert.equal(locked.progressLabel, "9 of 150 interactions · 6%");
  assert.equal(trackerSectionState("yourAesthetic", { readiness }).available, true);
  const details = { sectionAvailability: { people: { available: false, lockedReason: "Server reason.", lockedHint: "Server hint." } } };
  assert.deepEqual([trackerSectionState("people", { details, readiness }).reason, trackerSectionState("people", { details, readiness }).hint],
    ["Server reason.", "Server hint."]);
  assert.equal(trackerSectionState("people", { readiness: coreReadiness(snapshot({ status: "ready" })) }).available, true);
});

test("12: the tracker screen drops the misleading eyebrow, keeps sections reachable, and has no gradient", () => {
  const tracker = src("../verses/aestheticPhone/AestheticPhoneTracker.jsx");
  assert.doesNotMatch(tracker, /core aesthetic is still forming/);
  assert.doesNotMatch(tracker, /disabled=\{locked\}/);
  assert.match(tracker, /style=\{\{ "--trk-accent": model\.display\.accent \}\}/);
  const css = src("../verses/aestheticPhone/verse-aesthetic-phone.css");
  const section = css.slice(css.indexOf("2.2.17: Aesthetic tracker"), css.indexOf("2.2.17: Aesthetic profile editor"));
  assert.ok(section.length > 1000);
  assert.doesNotMatch(section, /gradient\(/);
  assert.match(section, /prefers-reduced-motion: reduce/);
  for (const animated of section.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
    assert.doesNotMatch(animated[1], /(width|height|left|top|box-shadow|background)\s*:/, "keyframes move transform/opacity only");
  }
});

// ── Item 14: one source for tag and tracker; inbox item ─────────────────────

test("14: the banner tag reads the same words and colour as the tracker hero", () => {
  const forming = snapshot();
  assert.equal(buildTrackerTagView(forming).text, "Leaning Dark Academia");
  assert.equal(buildTrackerTagView(forming).accent, buildTrackerDisplay(forming).accent);
  const formed = snapshot({ status: "ready", evolution: "evolving" });
  assert.deepEqual([buildTrackerTagView(formed).text, buildTrackerTagView(formed).statusLabel], ["Dark Academia", "evolving"]);
  assert.equal(buildTrackerTagView(null), null);
  assert.equal(buildTrackerTagView(snapshot({ primary: "", label: "" })).text, "Core forming");
});

test("14: tag and tracker share one request and the newest revision always wins", async () => {
  __resetTrackerStore();
  __resetSharedTracker();
  let calls = 0;
  let answer = snapshot({ revision: 5 });
  const http = { get: async (path, { params }) => {
    calls += 1;
    assert.equal(path, "/verses/aesthetic/tracker");
    assert.equal(params.detail, 0);
    return { data: { tracker: { snapshot: answer } } };
  } };
  const scope = { subaccountId: 7, verseType: "aesthetics", verseId: null, now: () => 1000 };
  const [a, b] = await Promise.all([loadSharedTracker(http, scope), loadSharedTracker(http, scope)]);
  assert.equal(calls, 1, "concurrent readers share one request");
  assert.equal(a.revision, 5);
  assert.equal(b.revision, 5);
  await loadSharedTracker(http, scope);
  assert.equal(calls, 1, "a fresh read is reused");
  // The tracker screen published a newer snapshot; an older answer cannot replace it.
  publishSharedTracker({ subaccountId: 7, verseType: "aesthetics", snapshot: snapshot({ revision: 9, status: "ready" }) });
  answer = snapshot({ revision: 6 });
  const forced = await loadSharedTracker(http, { ...scope, force: true });
  assert.equal(calls, 2);
  assert.equal(forced.revision, 9);
  assert.equal(sharedTrackerSnapshot({ subaccountId: 7, verseType: "aesthetics" }).status, "ready");
  assert.equal(sharedTrackerSnapshot({ subaccountId: 8, verseType: "aesthetics" }), null, "another persona never reads it");
  __resetTrackerStore();
  __resetSharedTracker();
});

test("14: an empty store answers with one stable value (useSyncExternalStore would otherwise re-render forever)", () => {
  __resetTrackerStore();
  const first = getTrackerSnapshot({ subaccountId: 404, verseType: "aesthetics" });
  assert.equal(first.present, false);
  assert.equal(getTrackerSnapshot({ subaccountId: 404, verseType: "aesthetics" }), first);
  assert.equal(getTrackerSnapshot({ subaccountId: 405, verseType: "aesthetics" }), first);
});

test("14: the screen hook publishes every response and the profile tag reads the shared store", () => {
  const hook = src("../verses/useAestheticTracker.js");
  assert.match(hook, /publishSharedTracker\(\{ subaccountId, verseType, snapshot: result\.tracker\.snapshot \}\)/);
  const profile = src("../verses/aestheticPhone/AestheticPhoneProfile.jsx");
  assert.match(profile, /useTrackerSnapshot\(\{ subaccountId: trackerOwnerId, verseType: resolvedVerseType \}\)/);
  assert.match(profile, /buildTrackerTagView\(trackerSnapshot\)/);
  assert.doesNotMatch(profile, /buildTrackerTagModel\(readTrackerSnapshot\(userSubAccount\)\)/);
});

test("14: a tracker update in the inbox is recognised, worded, coloured, and opens the tracker only", () => {
  const item = { id: 1, activity_type: "aesthetic_tracker_update", payload: {
    eventType: "core_formed", aestheticId: "witchcore", aestheticLabel: "Witchcore",
    intent: { type: "OPEN_DM_THREAD", payload: { threadId: 9 } } } };
  assert.equal(isTrackerActivity(item), true);
  assert.equal(isTrackerActivity({ activity_type: "like" }), false);
  assert.equal(isTrackerActivity({ activity_type: "x", payload: { kind: "aesthetic_tracker" } }), true);
  const copy = trackerActivityCopy(item);
  assert.equal(copy.title, "Your core aesthetic is now Witchcore");
  assert.equal(copy.accent, AESTHETIC_THEMES.witchcore.accent);
  assert.equal(trackerActivityCopy({ activity_type: "aesthetic_tracker_update", payload: { headline: "Server words" } }).title, "Server words");
  assert.equal(trackerActivityCopy({ activity_type: "aesthetic_tracker_update" }).title, "Your aesthetic tracker updated");
  const intent = trackerActivityIntent({ verseType: "aesthetics", verseId: null });
  assert.equal(intent.type, "OPEN_AESTHETIC_TRACKER", "never the payload's own intent");
  // 2.2.18 item 17: the opening moved into aestheticPhoneUtils.openActivityTarget, shared by the Activity list and the
  // notice island; the tracker still opens through the fixed intent first.
  const utils = src("../verses/aestheticPhone/aestheticPhoneUtils.js");
  assert.match(utils, /if \(isTrackerActivity\(item\)\) \{\s*emitIntent\(trackerActivityIntent\(\{ verseType, verseId \}\)\);\s*return true;/);
  const activity = src("../verses/aestheticPhone/AestheticPhoneActivity.jsx");
  assert.match(activity, /openActivityTarget\(item, \{ emitIntent, verseType, verseId, onOpenBoardsDetail \}\)/);
});

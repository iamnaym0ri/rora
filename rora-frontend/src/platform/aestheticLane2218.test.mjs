// Release 2.2.18, laptop lane (Aesthetic Verse): the owner's items 1, 11, 12, 15, 17, 18, 19 and 20.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  pendingMediaOutcome,
  rememberPendingProfileMedia,
  readPendingProfileMedia,
  watchPendingProfileMedia,
  subscribePendingProfileMedia,
  isWatchingProfileMedia,
  forgetPendingProfileMedia,
  PENDING_UNSETTLED_LOOKS,
} from "../verses/aestheticPhone/aestheticProfileActions.js";
import { dmUnreadSummary, nextNotice, isDmActivity, activityNoticeView } from "../verses/aestheticPhone/aestheticNotices.js";
import { connectionRows, filterConnections, connectionAction } from "../verses/aestheticPhone/aestheticConnections.js";
import { personaPresenceLabel } from "./personaPresenceLabel.js";

const src = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

// A scheduler the test drives by hand.
function manualClock() {
  const queue = [];
  return {
    schedule: (fn) => { queue.push(fn); return queue.length; },
    cancel: () => {},
    async step() { const fn = queue.shift(); if (fn) await fn(); },
    get pending() { return queue.length; },
  };
}

// ── Item 15: a picture being checked ───────────────────────────────────────

test("15: a look decides pending, released, refused or unsettled", () => {
  const entry = { liveAtUpload: "https://cdn/old.jpg" };
  assert.deepEqual(pendingMediaOutcome({ entry, pendingView: { admission: { state: "checking" } } }), { outcome: "pending", state: "checking" });
  assert.deepEqual(pendingMediaOutcome({ entry, pendingView: { admission: { state: "awaiting_review" } } }), { outcome: "pending", state: "awaiting_review" });
  assert.deepEqual(pendingMediaOutcome({ entry, live: "https://cdn/new.jpg" }), { outcome: "released", live: "https://cdn/new.jpg" });
  assert.deepEqual(pendingMediaOutcome({ entry, decision: { state: "refused" }, live: "https://cdn/old.jpg" }), { outcome: "refused" });
  assert.deepEqual(pendingMediaOutcome({ entry, decision: { state: "failed" } }), { outcome: "refused" });
  assert.deepEqual(pendingMediaOutcome({ entry, live: "https://cdn/old.jpg" }), { outcome: "unsettled" });
  assert.deepEqual(pendingMediaOutcome({ entry: null }), { outcome: "none" });
});

test("15: the watcher follows a picture to its release, even with no editor open", async () => {
  const clock = manualClock();
  rememberPendingProfileMedia("owner-a", "pfp", { liveAtUpload: "old", preview: "blob:x" });
  let look = 0;
  let released = null;
  watchPendingProfileMedia({
    owner: "owner-a", kind: "pfp", schedule: clock.schedule, cancel: clock.cancel,
    get: async () => (look++ < 2 ? { pendingProfileMedia: { pfp: { admission: { state: "checking" } } } } : {}),
    readLive: async () => "new",
    onReleased: (live) => { released = live; },
  });
  assert.equal(isWatchingProfileMedia("owner-a", "pfp"), true);
  await clock.step();
  await clock.step();
  assert.equal(released, null, "still checking");
  await clock.step();
  assert.equal(released, "new");
  assert.equal(readPendingProfileMedia("owner-a", "pfp"), null, "Checking ends with the release");
  assert.equal(isWatchingProfileMedia("owner-a", "pfp"), false);
});

test("15: a refusal is said in place when an editor listens, by the island when none does", async () => {
  const clock = manualClock();
  rememberPendingProfileMedia("owner-b", "banner", { liveAtUpload: "old" });
  const heard = [];
  const stop = subscribePendingProfileMedia((detail) => heard.push(detail));
  let unseen = 0;
  watchPendingProfileMedia({
    owner: "owner-b", kind: "banner", schedule: clock.schedule, cancel: clock.cancel,
    get: async () => ({ profileMediaDecisions: { banner: { state: "refused" } } }),
    readLive: async () => "old", onRefusedUnseen: () => { unseen += 1; },
  });
  await clock.step();
  stop();
  assert.equal(heard.at(-1)?.outcome, "refused");
  assert.equal(unseen, 0, "an editor was listening");

  rememberPendingProfileMedia("owner-c", "pfp", { liveAtUpload: "old" });
  watchPendingProfileMedia({
    owner: "owner-c", kind: "pfp", schedule: clock.schedule, cancel: clock.cancel,
    get: async () => ({ profileMediaDecisions: { pfp: { state: "failed" } } }),
    readLive: async () => "old", onRefusedUnseen: () => { unseen += 1; },
  });
  await clock.step();
  assert.equal(unseen, 1, "nobody listening: the island says it");
});

test("15: 'Checking' can't outlive its check: no pending slot and no change lets go after a few looks", async () => {
  const clock = manualClock();
  rememberPendingProfileMedia("owner-d", "pfp", { liveAtUpload: "old" });
  watchPendingProfileMedia({
    owner: "owner-d", kind: "pfp", schedule: clock.schedule, cancel: clock.cancel,
    get: async () => ({}), readLive: async () => "old",
  });
  for (let i = 0; i < PENDING_UNSETTLED_LOOKS; i += 1) await clock.step();
  assert.equal(readPendingProfileMedia("owner-d", "pfp"), null);
  forgetPendingProfileMedia("owner-d", "pfp");
});

test("15: the editor restores 'Checking' from the server and is shaped like the profile", () => {
  const editor = src("../verses/aestheticPhone/AestheticPhoneProfileEditor.jsx");
  assert.match(editor, /pendingProfileMedia/);
  assert.match(editor, /watchPendingProfileMedia\(/);
  assert.match(editor, /"In review"/);
  const css = src("../verses/aestheticPhone/verse-aesthetic-phone.css");
  assert.match(css, /\.av-phone-settings-media__avatar \.av-phone-settings-media__frame \{[^}]*border-radius: 50%/);
});

// ── Item 17: notices in the Verse ──────────────────────────────────────────

test("17: DM unread counts and the newest unread conversation", () => {
  const summary = dmUnreadSummary([
    { id: "t1", unreadCount: 2, lastMessageAt: "2026-11-13T10:00:00Z", other: { profiledata: { name: "A", username: "a" } }, lastMessageText: "hi" },
    { id: "t2", unreadCount: 0, lastMessageAt: "2026-11-13T12:00:00Z" },
    { id: "t3", unreadCount: 1, lastMessageAt: "2026-11-13T11:00:00Z", other: { profiledata: { name: "B" } } },
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.newest.threadId, "t3");
  assert.equal(summary.newest.preview, "Sent you a message");
});

test("17: a notice only for something new, never for the open chat or over the Activity page", () => {
  const dm = (total, at, threadId = "t1") => ({ total, newest: total ? { threadId, at } : null });
  assert.equal(nextNotice(null, { activity: 3, dm: dm(2, 5) }), null, "entering the Verse shows nothing old");
  assert.equal(nextNotice({ activity: 3, dm: dm(2, 5) }, { activity: 3, dm: dm(3, 9) })?.kind, "dm");
  assert.equal(nextNotice({ activity: 3, dm: dm(2, 5) }, { activity: 3, dm: dm(3, 9) }, { activeThreadId: "t1" }), null);
  assert.equal(nextNotice({ activity: 3, dm: dm(0, 0) }, { activity: 4, dm: dm(0, 0) })?.kind, "activity");
  assert.equal(nextNotice({ activity: 3, dm: dm(0, 0) }, { activity: 4, dm: dm(0, 0) }, { viewingActivity: true }), null);
  assert.equal(nextNotice({ activity: 4, dm: dm(1, 9) }, { activity: 3, dm: dm(1, 9) }), null, "reading lowers counts quietly");
});

test("17: a DM's activity row belongs to Messages, and says it is a message", () => {
  assert.equal(isDmActivity({ activity_type: "dm_message" }), true);
  assert.equal(isDmActivity({ activity_type: "follow" }), false);
  const view = activityNoticeView({ id: 7, activity_type: "follow", payload: { actor: { displayName: "C", pfp: "p.jpg" } } }, { title: "C followed you", body: "@c" });
  assert.equal(view.name, "C followed you");
  assert.equal(view.avatar, "p.jpg");
  const utils = src("../verses/aestheticPhone/aestheticPhoneUtils.js");
  assert.match(utils, /sent you a message/);
  const activity = src("../verses/aestheticPhone/AestheticPhoneActivity.jsx");
  assert.match(activity, /!isDmActivity\(item\)/);
});

test("17: the shell taps the phone once, badges Messages and shows the island", () => {
  const shell = src("../verses/aestheticPhone/AestheticPhoneShell.jsx");
  assert.match(shell, /badges=\{\{ messages: dmUnread \}\}/);
  assert.match(shell, /<AestheticNoticeIsland/);
  const hook = src("../verses/aestheticPhone/useAestheticNotices.js");
  assert.match(hook, /noticeHaptic\(\)/);
  assert.match(hook, /subscribeToMessageSignals/);
  const pkg = JSON.parse(src("../../package.json"));
  assert.equal(pkg.dependencies["@capacitor/haptics"], "8.0.2");
});

// ── Item 19: followers and following ───────────────────────────────────────

test("19: rows, their order, search and each row's button", () => {
  const raw = [
    { id: 3, username: "zed", displayName: "Zed" },
    { id: 1, username: "ann", displayName: "Ann", isFollowing: true },
    { id: 9, username: "me", displayName: "Me" },
  ];
  const others = connectionRows(raw, { viewerId: 9 });
  assert.deepEqual(others.map((row) => row.id), ["9", "1", "3"], "you, then people you follow, then the rest");
  assert.deepEqual(filterConnections(others, "@AN").map((row) => row.id), ["1"]);
  assert.equal(connectionAction(others[0]), null, "no button on your own row");
  assert.equal(connectionAction(others[1]).label, "Following");
  assert.equal(connectionAction(others[2]).label, "Follow");
  const own = connectionRows(raw, { own: true, followerIds: new Set(["3"]), viewerId: 9 });
  assert.deepEqual(own.map((row) => row.id), ["3", "1", "9"], "your own lists keep the server's order");
  assert.equal(own[0].followsYou, true);
  assert.equal(connectionAction(own[0], { own: true, tab: "following" }).label, "Follow back");
  assert.equal(connectionAction(own[0], { own: true, tab: "followers" }).kind, "remove");
});

test("19: the counts open the list; profiles and lists stack in the shell", () => {
  const profile = src("../verses/aestheticPhone/AestheticPhoneProfile.jsx");
  assert.match(profile, /onOpenConnections\(profileSubAccId, stat, identity\.username\)/);
  const shell = src("../verses/aestheticPhone/AestheticPhoneShell.jsx");
  assert.match(shell, /pageStack\.map\(/);
  assert.match(shell, /kind: "connections"/);
});

// ── Item 20: activity ──────────────────────────────────────────────────────

test("20: presence reads as the Verse shows it", () => {
  assert.equal(personaPresenceLabel({ status: "active" }), "Active now");
  assert.equal(personaPresenceLabel({ status: "idle" }), "Idle");
  assert.equal(personaPresenceLabel({ status: "offline", lastActiveAt: new Date(Date.now() - 5 * 60_000).toISOString() }), "Active 5m ago");
  assert.equal(personaPresenceLabel({ status: "offline" }), "Offline");
  assert.equal(personaPresenceLabel(null), "");
  const view = src("../main/messages/components/MessageView.jsx");
  assert.match(view, /lookIntoPresence/);
});

// ── Items 1, 12, 18: source pins ───────────────────────────────────────────

test("1: board edits carry verseType in the validated body (phone and desktop)", () => {
  assert.match(src("../verses/aestheticPhone/AestheticPhoneBoards.jsx"), /form\.append\("verseType", verseType\);/);
  assert.match(src("../blocks/features/overlays/boardCreation.jsx"), /fd\.append\("verseType", verseType\);/);
});

test("12: the phone shows only settings that work, in their own scroller", () => {
  const settings = src("../verses/aestheticPhone/AestheticPhoneSettings.jsx");
  for (const gone of ['label="Theme"', 'label="Accent color"', 'label="Compact mode"', 'label="Autoplay media"', 'label="Show my taste profile"', 'label="Show tracker widget"', 'label="Refresh interval"']) {
    assert.ok(!settings.includes(gone), `${gone} still shows on the phone`);
  }
  assert.match(settings, /className="av-phone-settings__scroll"/);
  assert.match(src("../verses/aestheticPhone/AestheticPhoneFeed.jsx"), /sort: feedSort \|\| undefined/);
  assert.match(src("../verses/aestheticPhone/AestheticPhoneShell.jsx"), /setVerseReducedMotion\(verseReduceMotion\)/);
});

test("18: in a DM, what you send is on the right and the chat is on the back stack", () => {
  const css = src("../verses/aestheticPhone/verse-aesthetic-phone.css");
  assert.match(css, /data-kind="dm"\] \.av-phone-chat-msg\.is-self \.av-phone-chat-msg__text \{\n  justify-self: end;/);
  assert.match(src("../verses/aestheticPhone/AestheticPhoneMessages.jsx"), /useDismissLayer\(true, handleBackPress\)/);
});

// After the iMac's push (a8f2b84c): the pieces it left for the laptop's files.
test("7: the app's Discord link asks for the profile import only when Settings asks", () => {
  const oauth = src("./mobileOAuth.js");
  assert.match(oauth, /export async function startMobileOAuth\(provider, intent = 'login', next = '\/app', options = \{\}\)/);
  assert.match(oauth, /options\?\.profileImport === true && provider === 'discord' && intent === 'link' \? \{ profileImport: true \} : \{\}/);
  assert.match(src("../main/settings/SettingsPage.jsx"), /startMobileOAuth\(cleanProvider, "link", undefined, \{ profileImport: importProfile === true && cleanProvider === "discord" \}\)/);
});

test("a shared post deleted after it was shared says so, with no Try again", () => {
  const card = src("../main/messages/components/SharedFeedPost.jsx");
  assert.match(card, /error\?\.response\?\.status === 404 && error\?\.response\?\.data\?\.code === 'post_unavailable'/);
  assert.match(card, /current\?\.gone \? <p className="main-dm-feed-post-gone" role="status">This post is no longer available\.<\/p>/);
});

test("5: the post a Verse is entered on shows at once, not rising over the feed", () => {
  const shell = src("../verses/aestheticPhone/AestheticPhoneShell.jsx");
  assert.match(shell, /entryQuery\.get\("focusPostId"\)/);
  assert.match(shell, /arrival=\{postFocusArrival\}/);
  assert.match(src("../verses/aestheticPhone/AestheticPhonePostFocus.jsx"), /arrival \? "arrive" : undefined/);
  assert.match(src("../verses/aestheticPhone/verse-aesthetic-phone.css"), /\.av-phone-postFocus\[data-direction="arrive"\] \{\n  animation: none;/);
});

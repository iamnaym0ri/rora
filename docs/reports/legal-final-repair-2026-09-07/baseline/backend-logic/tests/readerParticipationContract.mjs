import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  READER_PRESENCE_TTL_MS,
  summarizeReaderPresence,
} from "../verseArch/recipes/readerParticipationPolicy.js";
import {
  readerArchiveShareUrl,
  readerPresenceCopy,
} from "../../rora-frontend/src/blocks/features/reader/readerRuntimeModel.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");
let passed = 0;
let failed = 0;

function check(name, run) {
  try {
    run();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

check("presence is TTL-driven, work-scoped, current-viewer omitted and tab-deduplicated", () => {
  const now = Date.parse("2026-08-06T20:00:00.000Z");
  const iso = (offset) => new Date(now + offset).toISOString();
  const profiles = new Map([
    [1, { subaccountId: "1", displayName: "Current", avatar: null }],
    [2, { subaccountId: "2", displayName: "Alex", avatar: null }],
    [3, { subaccountId: "3", displayName: "Mina", avatar: null }],
    [4, { subaccountId: "4", displayName: "Jo", avatar: null }],
    [5, { subaccountId: "5", displayName: "Stale", avatar: null }],
  ]);
  const summary = summarizeReaderPresence({
    nowMs: now,
    currentSubaccountId: 1,
    allowedChannelKeys: ["work:100", "work:101"],
    profileMap: profiles,
    rows: [
      { channel_key: "work:100", subaccount_id: 1, last_seen_at: iso(-1_000) },
      { channel_key: "work:100", subaccount_id: 2, last_seen_at: iso(-2_000) },
      { channel_key: "work:100", subaccount_id: 2, last_seen_at: iso(-3_000) },
      { channel_key: "work:100", subaccount_id: 3, last_seen_at: iso(-1_000) },
      { channel_key: "work:100", subaccount_id: 4, last_seen_at: iso(-4_000) },
      { channel_key: "work:100", subaccount_id: 5, last_seen_at: iso(-READER_PRESENCE_TTL_MS - 1) },
      { channel_key: "work:101", subaccount_id: 2, last_seen_at: iso(-1_000) },
      { channel_key: "work:999", subaccount_id: 3, last_seen_at: iso(-1_000) },
    ],
  });
  assert.equal(summary.get("work:100").total, 3);
  assert.deepEqual(summary.get("work:100").members.map((member) => member.displayName), ["Mina", "Alex"]);
  assert.equal(summary.get("work:101").total, 1);
  assert.equal(summary.has("work:999"), false);
});

check("presence copy names at most two viewers and carries a bounded remainder", () => {
  assert.equal(readerPresenceCopy({ total: 0, members: [] }), "");
  assert.equal(readerPresenceCopy({ total: 1, members: [{ displayName: "Alex" }] }), "Alex actively viewing");
  assert.equal(readerPresenceCopy({ total: 6, members: [{ displayName: "Alex" }, { displayName: "Mina" }, { displayName: "Ignored" }] }), "Alex, Mina and 4 others actively viewing");
});

check("share navigation strips every query and fragment coordinate", () => {
  assert.equal(readerArchiveShareUrl("https://rora.test/verses/41?section=saved&work=100#private"), "/verses/41");
});

const service = read("backend-logic/verseArch/recipes/readerRuntimeService.js");
const routes = read("backend-logic/verseArch/recipes/readerRoutes.js");
const readerView = read("rora-frontend/src/blocks/features/reader/ReaderView.jsx");
const readerBlock = read("rora-frontend/src/blocks/features/readerArchiveBlock.jsx");
const hook = read("rora-frontend/src/blocks/features/reader/useReaderRuntime.js");
const css = read("rora-frontend/src/verse-reader.css");
const shapeV2 = read("backend-logic/verseArch/designStudio/core/recipes/reader/readerShapeContractV2.mjs");

check("profile save projection is same-Verse, bounded and batch-resolved", () => {
  const start = service.indexOf("async function loadReaderProfileSavedWorks");
  const end = service.indexOf("export async function getReaderMemberProfile", start);
  const source = service.slice(start, end);
  assert.match(source, /\.eq\("source_verse_key", `verse:\$\{context\.verseId\}`\)/);
  assert.match(source, /\.limit\(pageSize\)/);
  assert.match(source, /\.in\("id", ids\)/);
  assert.match(source, /evaluateSelfVersePostVisibility/);
  assert.match(source, /archivedAt/);
  assert.doesNotMatch(source, /for[\s\S]*await|Promise\.all\([^)]*ids\.map/);
  assert.match(service, /resolveReaderProfileAvatars\(context, \[projectMemberProfile\(subaccount, membership\)\]\)/);
  assert.match(service, /profile: \{ \.\.\.profile, savedWorks \}/);
});

check("save mutation uses the canonical unique saved_content coordinate", () => {
  assert.match(service, /\.from\("saved_content"\)\.upsert/);
  assert.match(service, /onConflict: "user_id,content_id,content_type"/);
  assert.match(service, /content_type: "reader_work"/);
  assert.match(service, /nav_target: \{ kind: "reader_work"/);
  assert.doesNotMatch(service.slice(service.indexOf("updateReaderMemberProfile"), service.indexOf("fetchOwnerSubaccount")), /savedWorks|readerSaves/);
});

check("member profile mutation is self-bound, closed-keyed and managed-avatar-only", () => {
  assert.match(service, /const EDITABLE_MEMBER_FIELDS = new Set\(\["displayName", "bio", "links", "avatar"\]\)/);
  assert.match(service, /updateProfileDataForSubAccId\(context\.actorSubaccount\.id/);
  assert.match(service, /Avatar must be a managed resource/);
  assert.match(service, /validateProfileImageResources/);
  assert.match(service, /resolveProfileImageRenditions/);
  assert.match(service, /READER_AVATAR_RENDITION = "avatar\.sq"/);
  const avatarProjection = service.slice(service.indexOf("function safeAvatar"), service.indexOf("function storedProfileResourceId"));
  assert.match(avatarProjection, /typeof value === "string"/);
  assert.match(avatarProjection, /normalizeChannelHubAccountUrl\(value, \{ allowRelative: true \}\)/);
  assert.match(service, /commitProfileImageResourceChange/);
  assert.match(service, /if \(avatar === null\) return \{ stored: "", descriptor: null \}/);
});

check("Reader profile media routes stage and discard only the authenticated member's managed avatar", () => {
  assert.match(routes, /\/:id\/reader\/profile\/media/);
  assert.match(routes, /uploadResource\.single\("file"\)/);
  assert.match(routes, /uploadReaderProfileMedia/);
  assert.match(routes, /discardReaderProfileMedia/);
  assert.match(routes, /rateLimit\("reader-profile-media", 60, 10\)/);
  assert.match(service, /createProfileImageResource/);
  assert.match(service, /discardProfileImageResource/);
});

check("both Reader profile editors expose display-name and managed-avatar controls", () => {
  assert.match(hook, /displayName: String\(current\.displayName/);
  assert.match(hook, /selectCuratorAvatar/);
  assert.match(hook, /selectOpenProfileAvatar/);
  assert.match(hook, /avatarChanged/);
  assert.match(readerBlock, /function ReaderAvatarEditor/);
  assert.match(readerBlock, /readerAvatarSrc/);
});

check("owner uses the curator identity while members retain self-subaccount editing", () => {
  assert.match(service, /canEditOwnProfile: !context\.isOwner/);
  assert.match(readerBlock, /disabled=\{!capabilities\.canEditOwnProfile\}/);
  assert.match(readerBlock, /Your Reader profile is the curator profile/);
  const memberMutation = service.slice(service.indexOf("export async function updateReaderMemberProfile"), service.indexOf("export async function uploadReaderProfileMedia"));
  assert.match(memberMutation, /context\.actorSubaccount\.id/);
  assert.doesNotMatch(memberMutation, /patch\.(?:subaccountId|userId)|targetSubaccount|targetUser/);
});

check("notes and favourites are owner-only, bounded and stored through one profile writer", () => {
  assert.match(service, /READER_NOTE_BOUNDS = Object\.freeze\(\{ count: 7, text: 500 \}\)/);
  assert.match(service, /READER_FAVOURITE_MAX = 3/);
  assert.match(service, /updateReaderNotes[\s\S]*requireOwner: true/);
  assert.match(service, /updateReaderFavourites[\s\S]*requireOwner: true/);
  assert.match(service, /readerNotes: normalized/);
  assert.match(service, /readerFavourites: ids\.map\(String\)/);
  assert.doesNotMatch(shapeV2, /readerNotes|readerFavourites|savedWorks/);
});

check("participation routes authenticate, rate-limit and derive actor identity", () => {
  for (const route of ["/saved", "/save", "/presence", "/discussion", "/profiles/:subaccountId", "/profiles/me", "/notes", "/curator/favourites"]) {
    assert.ok(routes.includes(route), route);
  }
  assert.match(routes, /reader-presence", 60, 6/);
  assert.match(routes, /reader-comment", 60, 20/);
  assert.doesNotMatch(routes, /req\.body\.(?:userId|subaccountId|displayName|role)/);
  assert.match(routes, /userId: req\.user\?\.id/);
});

check("Archive extras are one saved batch, one presence batch and one preview RPC", () => {
  const start = service.indexOf("async function loadReaderWorkExtras");
  const end = service.indexOf("export async function getReaderWorkProjection", start);
  const source = service.slice(start, end);
  assert.equal((source.match(/from\("saved_content"\)/g) || []).length, 1);
  assert.equal((source.match(/from\("verse_chat_presence"\)/g) || []).length, 1);
  assert.equal((source.match(/reader_discussion_previews_v1/g) || []).length, 1);
  assert.match(source, /\.in\("channel_key", keys\)/);
  assert.match(source, /loadProfileMap\(context/);
});

check("discussion adapter keeps fixed enablement, moderation, two-level UI and safe identity", () => {
  assert.match(service, /discussionEnabled !== true/);
  assert.match(service, /filterComments/);
  assert.match(service, /moderateSharedContent\("comment"/);
  assert.match(service, /verse_subaccount_id/);
  assert.match(readerView, /No responses yet\./);
  assert.match(readerView, /thread\.replies/);
  assert.match(readerView, /onOpenProfile\(thread\.author\.subaccountId\)/);
});

check("long-form view is one semantic body with measured pages and a modal focus state", () => {
  assert.match(readerView, /ResizeObserver/);
  assert.match(readerView, /bodyParas\.map/);
  assert.doesNotMatch(readerView, /dangerouslySetInnerHTML/);
  assert.match(readerView, /role=\{focusMode \? "dialog"/);
  assert.match(readerView, /aria-modal=\{focusMode/);
  assert.match(readerView, /event\.key === "Escape"/);
  assert.match(readerView, /focusTriggerRef\.current\.focus/);
  assert.match(css, /column-count: 1/);
  assert.match(css, /--rd-sheet: 880px/);
  assert.match(css, /inline-size: min\(100%, var\(--rd-sheet\)\)/);
  assert.match(css, /\.rd-rv-body\.rd-paged[\s\S]*overflow: hidden/);
  assert.match(readerView, /const goToPage = useCallback/);
  assert.match(readerView, /addEventListener\("wheel", onWheel, \{ passive: false \}\)/);
  assert.match(css, /overflow-wrap: anywhere/);
  assert.match(hook, /focusPostId|workId/);
});

process.stdout.write(`Reader participation contract — ${passed}/${passed + failed} passed\n`);
if (failed) process.exit(1);

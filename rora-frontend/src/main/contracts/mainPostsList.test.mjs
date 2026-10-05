import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAIN_POST_STATE, applyLikeAnswer, createMainPostsMemory, mainPostDetailError, mainPostLikeError, mainPostState,
  mainPostView, mainPostsEmptyCopy, mainPostsHeading, mainPostsListParams, mainPostsLoadError, mergeMainPostsPage,
  pageContinuation, patchMainPost, rememberMainPosts, rememberedMainPosts, removeMainPost,
} from "../profile/mainPostsList.js";
import { EDIT_IN_REVIEW_DETAIL } from "./editOutcome.js";

/**
 * A profile's Main posts (coordinator's settled decision, 8B Main acceptance
 * follow-up): "Main posts" in a profile's actions lists the author's Main
 * posts the viewer may see (GET /rora/main/content/list?authorUserId=), says
 * how each of one's own is doing, and deletes one's own after a confirmation.
 * The rules are tested on the pure module; the wiring inside the components
 * by source-text assertions (as mainPostDelete.test.mjs does).
 *
 * Run: node --test src/main/contracts/mainPostsList.test.mjs
 */

const row = (id, extra = {}) => ({
  id,
  postType: "tweet",
  author: { userId: 30, username: "josh", displayName: "Josh", pfp: "" },
  textContent: `post ${id}`,
  caption: null,
  media: [],
  counters: { likeCount: 2, commentCount: 1 },
  likedByMe: false,
  contentPolicy: { allowLikes: true, allowComments: true, replyPermission: "everyone" },
  createdAt: "2026-10-05T12:00:00.000Z",
  cursor: `2026-10-05T12:00:00.000|${id}`,
  _moderation: { viewerVisibility: "full", reportable: true },
  ...extra,
});

test("a list is only ever asked for one author", () => {
  assert.deepEqual(mainPostsListParams({ authorUserId: 30 }), { authorUserId: 30, limit: 20 });
  assert.deepEqual(mainPostsListParams({ authorUserId: "30", before: "2026-10-05T12:00:00|9", limit: 500 }), { authorUserId: 30, limit: 80, before: "2026-10-05T12:00:00|9" });
  // Negative control: the server reads an unparseable authorUserId as no
  // filter and lists everyone's Main posts.
  for (const bad of [null, undefined, 0, -3, 1.5, "abc", ""]) assert.equal(mainPostsListParams({ authorUserId: bad }), null, String(bad));
});

test("pages merge by id, newest first, and a refresh replaces the list", () => {
  const first = mergeMainPostsPage(null, { items: [row(9), row(8), { id: "x" }], hasMore: true, nextCursor: "c8" });
  assert.deepEqual(first.items.map((r) => r.id), [9, 8], "a row without an id is dropped");
  assert.equal(first.nextCursor, "c8");
  const appended = mergeMainPostsPage(first, { items: [row(8, { likedByMe: true }), row(7)], hasMore: false, nextCursor: null }, { append: true, requestCursor: "c8" });
  assert.deepEqual(appended.items.map((r) => r.id), [9, 8, 7]);
  assert.equal(appended.items[1].likedByMe, true, "a post that comes again takes the newer copy");
  assert.equal(appended.hasMore, false);
  const refreshed = mergeMainPostsPage(appended, { items: [row(10)], hasMore: true, nextCursor: "c10" });
  assert.deepEqual(refreshed.items.map((r) => r.id), [10], "a first page replaces");
});

test("a page that ends on a removed post still continues, and never asks for the same page twice", () => {
  // The server takes nextCursor from the last row; a stripped row has none.
  const stripped = { id: 5, _removed: true, media: [], _moderation: { viewerVisibility: "stripped" } };
  assert.deepEqual(pageContinuation({ items: [row(7), row(6), stripped], hasMore: true, nextCursor: null }), { hasMore: true, nextCursor: row(6).cursor });
  assert.deepEqual(pageContinuation({ items: [stripped], hasMore: true, nextCursor: null }), { hasMore: false, nextCursor: null });
  assert.deepEqual(pageContinuation({ items: [row(6)], hasMore: true, nextCursor: null }, row(6).cursor), { hasMore: false, nextCursor: null });
  assert.deepEqual(pageContinuation({ items: [row(6)], hasMore: false, nextCursor: "c" }), { hasMore: false, nextCursor: null });
});

test("each server marker reads as its state, and an unknown one never as visible", () => {
  const marked = (viewerVisibility) => mainPostState(row(1, { _moderation: { viewerVisibility } }));
  assert.equal(marked("full"), MAIN_POST_STATE.VISIBLE);
  assert.equal(mainPostState(row(1, { _moderation: undefined })), MAIN_POST_STATE.VISIBLE);
  assert.equal(marked("under_review_notice"), MAIN_POST_STATE.IN_REVIEW);
  assert.equal(marked("own_content"), MAIN_POST_STATE.HIDDEN);
  assert.equal(marked("removed_notice"), MAIN_POST_STATE.REMOVED);
  assert.equal(marked("stripped"), MAIN_POST_STATE.GONE);
  assert.equal(mainPostState({ id: 1, _removed: true }), MAIN_POST_STATE.GONE);
  assert.equal(mainPostState({ id: 1, cursor: "c", restricted: true, restrictedReason: "under_18", contentUnavailable: true }), MAIN_POST_STATE.RESTRICTED);
  assert.equal(marked("something_new"), MAIN_POST_STATE.RESTRICTED);
});

test("one's own visible post: Delete, Like by its policy, no Report; who it is for only when the row says", () => {
  const own = mainPostView(row(4), { viewerUserId: 30 });
  assert.equal(own.isOwn, true);
  assert.equal(own.canDelete, true);
  assert.equal(own.canLike, true);
  assert.equal(own.canReport, false);
  assert.equal(own.status, null, "MainContentRow carries no visibility today, so nothing is claimed");
  assert.equal(mainPostView(row(4, { visibility: "followers" }), { viewerUserId: 30 }).status.label, "Friends");
  assert.equal(mainPostView(row(4, { contentPolicy: { allowLikes: false, allowComments: false } }), { viewerUserId: 30 }).canLike, false);
});

test("another member's post: Like and Report, never Delete", () => {
  const theirs = mainPostView(row(4), { viewerUserId: 28 });
  assert.equal(theirs.canDelete, false);
  assert.equal(theirs.canReport, true);
  assert.equal(theirs.canLike, true);
  assert.equal(mainPostView(row(4, { _moderation: { viewerVisibility: "full", reportable: false } }), { viewerUserId: 28 }).reportable, false, "already reported");
});

test("a held post shows its author it is in review, and nothing to like", () => {
  const held = mainPostView(row(4, { _moderation: { viewerVisibility: "under_review_notice" } }), { viewerUserId: 30 });
  assert.equal(held.status.label, "In review");
  assert.equal(held.status.detail, EDIT_IN_REVIEW_DETAIL);
  assert.equal(held.text, "post 4", "its author still sees what they wrote");
  assert.equal(held.canOpen, true);
  assert.equal(held.canLike, false);
  assert.equal(held.canDelete, true);
  const hidden = mainPostView(row(4, { _moderation: { viewerVisibility: "own_content" } }), { viewerUserId: 30 });
  assert.equal(hidden.status.label, "Hidden");
});

test("a removed post: its author gets the notice and Delete, never its words; anyone else a bare notice", () => {
  const removed = mainPostView(row(4, {
    caption: "[This content has been removed]",
    _moderation: { viewerVisibility: "removed_notice", removalReasonCode: "spam" },
  }), { viewerUserId: 30 });
  assert.equal(removed.status.label, "Removed");
  assert.match(removed.status.detail, /Only you can see this notice\. Reason: Spam or scams\./);
  assert.equal(removed.text, "", "the server leaves textContent unredacted; it is not shown");
  assert.equal(removed.canOpen, false);
  assert.equal(removed.canDelete, true);
  const gone = mainPostView({ id: 4, _removed: true, media: [], _moderation: { viewerVisibility: "stripped" } }, { viewerUserId: 28, listAuthorUserId: 30 });
  assert.equal(gone.state, MAIN_POST_STATE.GONE);
  assert.equal(gone.author, null);
  assert.equal(gone.canDelete, false);
  assert.equal(gone.status.detail, "This post was removed.");
});

test("a placeholder is still the list author's own to delete, and says why it is withheld", () => {
  const placeholder = { id: 6, cursor: "c6", restricted: true, restrictedReason: "under_18", sensitive: true, contentUnavailable: true };
  const own = mainPostView(placeholder, { viewerUserId: 30, listAuthorUserId: 30 });
  assert.equal(own.canDelete, true);
  assert.equal(own.canOpen, false);
  assert.equal(own.sensitive, false);
  assert.equal(own.status.detail, "It's marked for adults.");
  assert.equal(mainPostView(placeholder, { viewerUserId: 28, listAuthorUserId: 30 }).canDelete, false);
  assert.equal(mainPostView({ ...placeholder, restrictedReason: "prohibited_content" }, { viewerUserId: 28, listAuthorUserId: 30 }).status.detail, "It goes against Rora's rules.");
});

test("media: pictures and videos only, behind the warning when the server marks it sensitive", () => {
  const view = mainPostView(row(4, {
    postType: "post",
    textContent: null,
    caption: "sunset",
    media: [{ url: "https://media.example/a.jpg", kind: "image" }, { url: "https://media.example/b.mp4", kind: "video" }, { url: "https://media.example/c.mp3", kind: "audio" }, { url: "" }],
    sensitive: true,
  }), { viewerUserId: 28 });
  assert.equal(view.kind, "post");
  assert.equal(view.text, "sunset");
  assert.deepEqual(view.media.map((m) => m.kind), ["image", "video"]);
  assert.equal(view.sensitive, true);
});

test("a like takes the server's answer; without one it moves by one, never below zero", () => {
  const base = row(4);
  assert.deepEqual(applyLikeAnswer(base, { liked: true, likeCount: 9 }).counters.likeCount, 9);
  assert.equal(applyLikeAnswer(base, { liked: true, likeCount: 9 }).likedByMe, true);
  assert.equal(applyLikeAnswer(base, {}).counters.likeCount, 3);
  assert.equal(applyLikeAnswer({ ...base, likedByMe: true, counters: { likeCount: 0 } }, {}).counters.likeCount, 0);
  const page = { items: [row(1), row(2)], hasMore: false, nextCursor: null };
  assert.equal(patchMainPost(page, 2, (r) => ({ ...r, likedByMe: true })).items[1].likedByMe, true);
  assert.deepEqual(removeMainPost(page, "2").items.map((r) => r.id), [1]);
});

test("an empty list makes no claim about posts the viewer cannot see", () => {
  assert.equal(mainPostsEmptyCopy({ isSelf: true }).title, "You haven't posted on Main yet.");
  assert.equal(mainPostsEmptyCopy({ isFriend: true }).detail, "");
  assert.equal(mainPostsEmptyCopy({}).detail, "Posts shared with friends only show to their friends.", "said to every non-friend alike");
  assert.equal(mainPostsHeading({ isSelf: true }).kicker, "Your profile");
  assert.equal(mainPostsHeading({ username: "@mara", displayName: "Mara" }).subtitle, "Posts by @mara that you can see.");
});

test("failures are said in words to act on; a 404 covers deleted and not shared alike", () => {
  const status = (code, data = {}) => ({ response: { status: code, data } });
  assert.match(mainPostsLoadError(status(401)), /Sign in again/);
  assert.match(mainPostsLoadError(new Error("Network Error")), /Check your connection/);
  assert.deepEqual(mainPostDetailError(status(404)).missing, true);
  assert.equal(mainPostDetailError(status(500)).missing, false);
  assert.equal(mainPostLikeError(status(403, { error: "Likes disabled" })), "Likes are turned off for this post.");
  assert.match(mainPostLikeError(status(500)), /Tap the heart to try again/);
});

test("only one's own list is remembered between opens", () => {
  const memory = createMainPostsMemory();
  const page = { items: [row(1)], hasMore: true, nextCursor: "c1" };
  assert.equal(rememberMainPosts(memory, { viewerUserId: 30, authorUserId: 30 }, page), true);
  assert.deepEqual(rememberedMainPosts(memory, { viewerUserId: 30, authorUserId: 30 }), page);
  assert.equal(rememberMainPosts(memory, { viewerUserId: 28, authorUserId: 30 }, page), false, "someone else's posts load fresh");
  assert.equal(rememberedMainPosts(memory, { viewerUserId: 28, authorUserId: 30 }), null);
  assert.equal(rememberedMainPosts(memory, { viewerUserId: 31, authorUserId: 31 }), null, "another account starts empty");
});

// ── Wiring ──────────────────────────────────────────────────────────────────
const surface = readFileSync(new URL("../profile/ProfileMainPosts.jsx", import.meta.url), "utf8");
const profile = readFileSync(new URL("../sections/ProfileSection.jsx", import.meta.url), "utf8");

test("the surface lists by the author through the shared rules, and deletes only through the confirmation", () => {
  assert.match(surface, /const LIST_URL = "\/rora\/main\/content\/list";/);
  assert.match(surface, /mainPostsListParams\(\{ authorUserId: author \}\)/);
  assert.match(surface, /<MainPostDeleteConfirm[\s\S]*?onDeleted=\{handleDeleted\}/);
  const deleted = surface.slice(surface.indexOf("const handleDeleted = useCallback("), surface.indexOf("const reveal = useCallback("));
  assert.match(deleted, /removeMainPost\(current, postId\)/, "removed only once the server answered");
  assert.equal((surface.match(/removeMainPost\(/g) || []).length, 1, "nothing else removes a post");
  assert.doesNotMatch(surface, /from "react-hot-toast"|\btoast\.(?:success|error)\(|\btoast\(/, "no toast: errors are said in place");
});

test("media goes through the protected renderers, never a raw element", () => {
  assert.doesNotMatch(surface, /<img\b|<video\b/);
  assert.match(surface, /<ProtectedImage/);
  assert.match(surface, /<ProtectedVideo/);
});

test("phones get the app's sheet, wider screens its surface modal; Back closes the post first", () => {
  assert.match(surface, /<MobileBottomSheet[\s\S]*?className="main-posts-sheet"/);
  assert.match(surface, /<MainSurfaceModal[\s\S]*?cardClassName="main-posts-modal"/);
  assert.match(surface, /useDismissLayer\(Boolean\(open && detailId\), backToList\);/);
  assert.match(surface, /if \(rootRef\.current\?\.closest\("\[inert\]"\)\) return;/, "Escape is left to a dialog opened over it");
});

test("\"Main posts\" is in the phone sheet and every corner menu, where the profile is open to the viewer", () => {
  assert.match(profile, /const canOpenMainPosts = Boolean\(user\?\.id\) && !isGuestProfileShareMode && !isLimitedPrivateProfile/);
  const sheet = profile.slice(profile.indexOf('title="Profile actions"'), profile.indexOf("<MobileBottomSheet", profile.indexOf('title="Profile actions"')));
  assert.match(sheet, /\.\.\.\(canOpenMainPosts \? \[\{ key: "main-posts", label: "Main posts", onClick: openMainPosts \}\] : \[\]\)/);
  assert.equal((profile.match(/onClick=\{openMainPosts\}/g) || []).length, 3, "own, friend's and other member's corner menus");
  assert.match(profile, /<ProfileMainPosts[\s\S]*?authorUserId=\{targetUserId\}[\s\S]*?viewerUserId=\{user\?\.id\}/);
  const reset = profile.slice(profile.indexOf("// ── Profile reset: fires when targetUserId changes ──"), profile.indexOf("// ── Deep-link intent"));
  assert.match(reset, /setMainPosts\(\{ open: false, postId: null \}\);/, "the surface belongs to the profile it opened on");
});

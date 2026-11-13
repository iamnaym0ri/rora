/**
 * Release 2.2.17, owner items 4, 3 and 8 (server side).
 *   4  Comment avatars missing in the Aesthetic Verse: the Verse comment routes sent the persona's raw
 *      profiledata.pfp; pictures still stored on the retired Supabase Storage host (51 production comments by 2
 *      authors) never loaded. Now projected through the media gateway like every other surface.
 *   8  POST /verses/posts/:id/comments answers with the author's (projected) profile.
 *   3/8 GET /verses/users/subacc/:id/posts carries the viewer's liked_by_me / saved_by_me.
 *
 * Run: npx vitest run tests/release2217VerseEngagement.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.fixture.invalid";
process.env.RORA_MEDIA_REFERENCE_SECRET = "fixture-media-reference-secret-2217";
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
const { presentVerseComment, presentVerseComments } = await import("../verseArch/shared/verseCommentPresenter.js");
const { resetMediaReferenceKeys } = await import("../mediaArch/mediaReference.js");
const { getViewerEngagementForPosts } = await import("../verseArch/verseModel.js");
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

const LEGACY = "https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/verse/9001/pfp.jpg";
const PINTEREST = "https://i.pinimg.com/736x/aa/bb/cc/picture.jpg";
const row = (user) => ({ id: 1, post_id: 5, user_id: 7, text: "nice", parent_comment_id: null, created_at: "2026-11-12T22:00:00Z", user });

describe("item 4: comment authors' pictures", () => {
  beforeEach(() => resetMediaReferenceKeys());
  test("a picture on the retired storage host is served through the media gateway", () => {
    const out = presentVerseComment(row({ id: 9001, userId: 7, username: "a", name: "A", displayName: "A", pfp: LEGACY }));
    expect(out.user.pfp.startsWith("https://api.fixture.invalid/media/v1/o/")).toBe(true);
    expect(out.user.profile_picture).toBe(out.user.pfp);
    expect(JSON.stringify(out)).not.toContain("supabase.co");
  });
  test("an outside or provider link is left alone; no picture stays null (the client's default avatar)", () => {
    expect(presentVerseComment(row({ username: "b", pfp: PINTEREST })).user.pfp).toBe(PINTEREST);
    const none = presentVerseComment(row({ username: "c", name: null, displayName: null, pfp: "" })).user;
    expect(none).toMatchObject({ pfp: null, profile_picture: null, displayName: "c" });
  });
  test("a list keeps its order and rows without an author are returned unchanged", () => {
    const rows = presentVerseComments([row({ username: "a", pfp: LEGACY }), { id: 2, text: "x" }]);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual({ id: 2, text: "x" });
    expect(presentVerseComments(null)).toEqual([]);
  });
});

describe("items 3/8: the viewer's own like and save for a page of profile posts", () => {
  test("liked by this account; saved in one of this persona's boards of this Verse type", async () => {
    h.store = createMemoryTables({
      rora_post_likes: [{ post_id: 11, user_id: 7 }, { post_id: 12, user_id: 99 }],
      verse_boards: [{ id: 1, subaccount_id: 70, verse_type: "aesthetics" }, { id: 2, subaccount_id: 70, verse_type: "anime" }, { id: 3, subaccount_id: 71, verse_type: "aesthetics" }],
      verse_board_items: [{ board_id: 1, post_id: 12 }, { board_id: 2, post_id: 11 }, { board_id: 3, post_id: 13 }],
    });
    const flags = await getViewerEngagementForPosts({ postIds: [11, 12, 13, "x"], userId: 7, viewerSubAccId: 70, verseType: "aesthetics" });
    expect(Object.fromEntries(flags)).toEqual({ 11: { liked: true, saved: false }, 12: { liked: false, saved: true }, 13: { liked: false, saved: false } });
  });
});

describe("wiring (read from source)", () => {
  const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
  test("the comment list, a new comment and an edited comment all go through the presenter", () => {
    expect(src).toContain("comments: presentVerseComments(filteredComments)");
    expect(src).toContain("comment: presentVerseComment(item)");
    expect(src).toContain("comment: presentVerseComment(mutation.result)");
  });
  test("both profile post lists (another viewer's and the owner's) carry the flags", () => {
    expect(src.match(/posts: await withViewerEngagement\(/g)).toHaveLength(2);
  });
});

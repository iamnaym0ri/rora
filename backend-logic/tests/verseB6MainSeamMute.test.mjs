/**
 * VERSE-B6 owner Q5 (21 Oct): the Verse mute holds on Main's comment path for
 * that Verse's posts. Comment create/reply and the comment sheet's read
 * (`canComment`, `mutedUntil`). The edit path is in
 * tests/verseB6MainSeamMuteEdit.test.mjs.
 *
 * The real feed interaction handlers and the real mute rule
 * (`roraArch/services/verseCommentMute.js` → `resolveMuteState`) run over an
 * isolated in-memory database; post access, persona projection and receipts
 * are doubled as in tests/feedBatch1CommentBoundary.test.mjs.
 *
 * Run: npx vitest run tests/verseB6MainSeamMute.test.mjs
 */
import { beforeEach, expect, test, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-main-seam-mute.env";
  process.env.SUPABASE_URL = "https://storage.b6-mute.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-mute-tests-not-a-real-key";
  return { memory: null, post: null, participant: true, replay: null, inserts: [] };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({ supabase: {
  from: (...args) => h.memory.client.from(...args),
  rpc: vi.fn(async () => ({ data: null, error: null })),
} }));
vi.mock("../shared/logger.js", () => ({ logger: { error() {}, warn() {}, info() {}, debug() {} } }));
vi.mock("../roraArch/services/mainPostAccess.js", () => ({
  accessiblePostReference: async () => h.post,
  versePostParticipation: async () => ({ participant: h.participant, subaccountId: h.participant ? 18 : null }),
  verseMembershipRequired: () => ({ code: "VERSE_MEMBERSHIP_REQUIRED" }),
}));
vi.mock("../roraArch/reliability/reliableCommentAccess.js", () => ({ reliableCommentAccess: async () => ({ subaccountId: 18 }) }));
vi.mock("../roraArch/reliability/operationIdentity.js", () => ({
  requestOperation: async () => null,
  readOperationResult: async () => h.replay,
  insertOperationRow: async (_table, payload) => { h.inserts.push(payload); return { ...payload, id: 90, created_at: "2026-10-21T00:00:00Z" }; },
  operationError: () => null,
}));
vi.mock("../roraArch/services/mainContentService.js", () => ({}));
vi.mock("../roraArch/services/verseCommentProjection.js", () => ({
  projectVerseComments: async ({ rows }) => rows.map((row) => ({ id: row.id, postId: row.post_id, text: row.text })),
}));
vi.mock("../roraArch/services/inboxService.js", () => ({
  emitPostLiked: vi.fn(), emitPostUnliked: vi.fn(), emitCommentCreated: vi.fn(async () => {}),
  emitContentShared: vi.fn(), emitVersePostShared: vi.fn(),
}));
vi.mock("../roraArch/models/messagingModel.js", () => ({ findOrCreateDirectThread: vi.fn(), addMessage: vi.fn(), getThreadForUser: vi.fn() }));
vi.mock("../roraArch/models/messageSignalModel.js", () => ({}));
vi.mock("../moderationArch/moderationHooks.js", () => ({ moderateComment: vi.fn(async () => {}), filterComments: async (rows) => rows }));
vi.mock("../roraArch/services/profileVerseLibraryService.js", () => ({ getAccessibleVerseForShare: vi.fn(), recordShare: vi.fn() }));

const { createInteractionV2, getInteractionsV2 } = await import("../roraArch/services/feedInteractionService.js");

const LATER = "2999-01-01T00:00:00.000Z";
const membership = (userId, metadata = {}) => ({ id: userId, verse_id: 41, user_id: userId, role: "member", status: "active", metadata });

beforeEach(() => {
  h.post = { id: 20, user_id: 7, verse_type: "self_verse", verse_id: "41", metadata: {} };
  h.participant = true; h.replay = null; h.inserts = [];
  h.memory = createMemoryTables({
    rora_comments: [{ id: 5, post_id: 20, user_id: 9, text: "Earlier", parent_comment_id: null, created_at: "2026-10-20T00:00:00Z" }],
    verses: [{ verse_id: 41, owner_user_id: 7, is_predefined: false }],
    verse_memberships: [membership(8), membership(7)],
  });
});
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
async function comment(userId = 8, body = { text: "A response" }) {
  const res = response();
  await createInteractionV2({ params: { postId: "20" }, body, session: { user: { id: userId, username: "member" } }, headers: {} }, res);
  return res;
}
async function sheet(userId = 8) {
  const res = response();
  await getInteractionsV2({ params: { postId: "20" }, session: { user: { id: userId } } }, res);
  return res;
}
const mute = (userId, until = LATER) => { h.memory.tables.verse_memberships.find((m) => m.user_id === userId).metadata = { muted_until: until }; };

test("a muted member can't comment on this Verse's post from Main: 403 comment_muted with the lift time, nothing written", async () => {
  mute(8);
  const res = await comment();
  expect(res.statusCode).toBe(403);
  expect(res.body).toEqual({ error: "You're muted in this Verse for now.", code: "comment_muted", details: { mutedUntil: LATER } });
  expect(h.inserts).toEqual([]);
});
test("a reply is refused the same way", async () => {
  mute(8);
  h.memory.tables.rora_comments[0].parent_comment_id = null;
  const res = await comment(8, { text: "Reply", parentCommentId: 5 });
  expect(res.statusCode).toBe(403);
  expect(h.inserts).toEqual([]);
});
test("an expired mute no longer applies; an unmuted member comments as before", async () => {
  mute(8, "2020-01-01T00:00:00.000Z");
  expect((await comment()).statusCode).toBe(201);
  expect(h.inserts).toHaveLength(1);
});
test("the owner is never muted (a drifted mute row on the owner is ignored)", async () => {
  mute(7);
  expect((await comment(7)).statusCode).toBe(201);
});
test("a comment committed before the mute still answers its own retry", async () => {
  mute(8);
  h.replay = Object.defineProperty({ id: 90, post_id: 20, user_id: 8, text: "A response", parent_comment_id: null }, "operationReplayed", { value: true });
  const res = await comment();
  expect(res.statusCode).toBe(201);
  expect(res.body.comment.id).toBe(90);
  expect(h.inserts).toEqual([]);
});
test("a predefined (name-keyed) Verse post has no memberships to mute", async () => {
  h.post = { ...h.post, verse_type: "aesthetics", verse_id: "aesthetics" };
  mute(8);
  expect((await comment()).statusCode).toBe(201);
});
test("the comment sheet says whether this viewer may comment, and until when a mute lasts", async () => {
  expect((await sheet()).body).toMatchObject({ canComment: true });
  expect((await sheet()).body.mutedUntil).toBeUndefined();
  mute(8);
  const muted = await sheet();
  expect(muted.body).toMatchObject({ canComment: false, mutedUntil: LATER });
  expect(muted.body.interactions).toHaveLength(1);
  h.memory.tables.rora_comments = [];
  expect((await sheet()).body).toEqual({ interactions: [], canComment: false, mutedUntil: LATER });
});
test("canComment also reflects the existing gates (no seat; comments off; Reader discussion not opted in)", async () => {
  h.participant = false;
  expect((await sheet()).body.canComment).toBe(false);
  h.participant = true;
  h.post.metadata = { allowComments: false };
  expect((await sheet()).body.canComment).toBe(false);
  h.post.metadata = { reader: { kind: "work", discussionEnabled: false } };
  expect((await sheet()).body.canComment).toBe(false);
});
test("Main-native posts keep their response exactly (no new fields)", async () => {
  h.post = { id: 20, user_id: 7, verse_type: null, verse_id: null, metadata: {} };
  h.memory.tables.rora = [{ id: 9, username: "someone" }];
  h.memory.tables.user_profiles = [];
  const body = (await sheet()).body;
  expect(Object.keys(body)).toEqual(["interactions"]);
});
test("if the mute can't be read, the sheet claims nothing; the write still refuses to guess", async () => {
  h.memory = createMemoryTables({ rora_comments: [], verses: [{ verse_id: 41, owner_user_id: 7, is_predefined: false }], verse_memberships: [] },
    { failures: { "verse_memberships:select": { code: "57014", message: "statement timeout" } } });
  expect((await sheet()).body).toEqual({ interactions: [] });
  expect((await comment()).statusCode).toBe(500);
  expect(h.inserts).toEqual([]);
});

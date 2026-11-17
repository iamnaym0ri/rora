// PS-FUNC-API-066 (composer-stage-2026-11-01.1): the stage-on-attach rules for Verse posts, Main posts and native
// rooms. The real shared/composerStagedMedia.js runs over a doubled stage table, upload step and prescreen queue
// (the upload step itself is the multipart path's uploadToBucket, covered by its own suites). Plus source pins for
// the routes, the schemas that carry stagedMedia into the keyed fingerprints, and the Look Into wiring (#290).
import fs from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const stage = await import("../shared/composerStagedMedia.js");
const { uploadRegistryKey } = await import("../shared/stagedMediaUpload.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const sha = (value) => createHash("sha256").update(value).digest("hex");

const OP = "1d2c3b4a-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const BYTES = Buffer.from("[sweep-test] a generated square");
const SOURCE = { name: "square.png", type: "image/png", size: BYTES.length, sha256: sha(BYTES) };
// PS-TEST-API-739 (release 2.2.3): a live stage's expiry, relative to the clock. It was the fixed
// "2026-11-02T10:00:00.000Z", so from that moment every tree's whole suite failed 4 tests here ("This upload
// expired"). Expired stages keep their fixed past date (2020-01-01), so the expiry rule is still tested both ways.
const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const intent = (kind, source = SOURCE) => `${kind}-media-v1:${sha(JSON.stringify([source.name, source.type, source.size, source.sha256]))}:`;

function rowFor(target, { kind = target.kind, source = SOURCE, status = "stored", owner = target.userId, objectKey, expires = FUTURE, mime = "image/png" } = {}) {
  return { id: "s1", request_key: target.key, object_id: "00000000-0000-4000-8000-0000000000a1", bucket: "rora-media",
    object_key: objectKey || `${target.folder}/00000000-0000-4000-8000-0000000000a1.png`, owner_user_id: owner, authority: "owned",
    intended_audience: "owner", intended_use: `${intent(kind, source)}image`, sha256: "b".repeat(64), size_bytes: 1500,
    mime_type: mime, status, expires_at: expires };
}
function fakeDb(rows = [], { hidden = false } = {}) {
  const calls = { from: [], rpc: [] };
  return {
    calls,
    rpc: async (name, args) => { calls.rpc.push({ name, args }); return { data: name === "account_is_hidden" ? hidden : null, error: null }; },
    from: (table) => ({ select: () => ({ eq: (_c, owner) => ({ in: async (_c2, keys) => {
      calls.from.push({ table, owner, keys });
      return { data: rows.filter((r) => keys.includes(r.request_key) && Number(r.owner_user_id) === Number(owner)), error: null };
    } }) }) }),
  };
}
const code = async (promise) => { try { await promise; return "resolved"; } catch (e) { return e.code; } };

describe("bindings: one stage per (account, kind, Verse, operation, slot)", () => {
  test("each kind stages into its surface's folder, keyed by the ONE uploadRegistryKey", () => {
    const post = stage.composerStageBinding({ kind: "verse_post", userId: 30, scope: { verseType: "Aesthetics" }, operationId: OP.toUpperCase(), slot: 2 });
    expect(post.folder).toBe("verse/aesthetics/posts/30");
    expect(post.attempt).toBe(`composer-stage-v1:verse_post:${OP}:slot:2`);
    expect(post.key).toBe(uploadRegistryKey({ ownerId: 30, authority: "owned", folder: post.folder, requestKey: post.attempt }));
    expect(stage.composerStageBinding({ kind: "main_post", userId: 30, operationId: OP, slot: 0 }).folder).toBe("shell/posts/30");
    expect(stage.composerStageBinding({ kind: "verse_room", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0 }).folder).toBe("verse/anime/chat/staged-v1/30");
  });
  test("another account, kind, Verse, operation or slot is another stage", () => {
    const base = { kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0 };
    const key = stage.composerStageBinding(base).key;
    for (const change of [{ userId: 28 }, { kind: "verse_room" }, { scope: { verseType: "tech" } }, { operationId: "2d3c4b5a-6e7f-4a8b-9c0d-1e2f3a4b5c6d" }, { slot: 1 }]) {
      expect(stage.composerStageBinding({ ...base, ...change }).key).not.toBe(key);
    }
  });
  test.each([
    [{ operationId: "not-a-uuid" }], [{ slot: 6 }], [{ slot: "x" }], [{ scope: { verseType: "../etc" } }], [{ scope: {} }],
  ])("a malformed identity is 400 invalid_attachment_identity (%o)", (change) => {
    expect(() => stage.composerStageBinding({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0, ...change }))
      .toThrow(expect.objectContaining({ status: 400, code: "invalid_attachment_identity" }));
  });
  test("rooms carry exactly one file (slot 0); posts up to 6 (slots 0..5)", () => {
    expect(() => stage.composerStageBinding({ kind: "verse_room", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 1 })).toThrow();
    expect(stage.composerStageBinding({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 5 }).slot).toBe(5);
  });
  test("an unauthenticated caller is 401", () => {
    expect(() => stage.composerStageBinding({ kind: "main_post", userId: 0, operationId: OP, slot: 0 })).toThrow(expect.objectContaining({ status: 401 }));
  });
});

describe("parsing stagedMedia (strict; never ignored)", () => {
  test("a JSON string or an object; absent is null", () => {
    const value = { operationId: OP, items: [{ slot: 0, source: SOURCE }] };
    expect(stage.parseComposerStagedMedia("verse_post", JSON.stringify(value))).toEqual(value);
    expect(stage.parseComposerStagedMedia("verse_post", value)).toEqual(value);
    expect(stage.parseComposerStagedMedia("verse_post", undefined)).toBeNull();
    expect(stage.parseComposerStagedMedia("verse_post", "")).toBeNull();
  });
  test.each([
    ["unknown field", { operationId: OP, items: [{ slot: 0, source: SOURCE, url: "https://elsewhere.invalid/x.png" }] }],
    ["duplicate slots", { operationId: OP, items: [{ slot: 0, source: SOURCE }, { slot: 0, source: SOURCE }] }],
    ["no items", { operationId: OP, items: [] }],
    ["a type the surface refuses", { operationId: OP, items: [{ slot: 0, source: { ...SOURCE, type: "application/pdf" } }] }],
    ["over the byte limit", { operationId: OP, items: [{ slot: 0, source: { ...SOURCE, size: 8 * 1024 * 1024 + 1 } }] }],
    ["a storage descriptor in the source", { operationId: OP, items: [{ slot: 0, source: { ...SOURCE, objectKey: "x" } }] }],
    ["bad JSON", "{"],
  ])("%s is 400 invalid_attachment_source", (_label, value) => {
    expect(() => stage.parseComposerStagedMedia("verse_post", value)).toThrow(expect.objectContaining({ status: 400, code: "invalid_attachment_source" }));
  });
  test("each kind takes its surface's types: QuickTime for rooms only", () => {
    const qt = { operationId: OP, items: [{ slot: 0, source: { ...SOURCE, type: "video/quicktime" } }] };
    expect(stage.parseComposerStagedMedia("verse_room", qt).items[0].source.type).toBe("video/quicktime");
    expect(() => stage.parseComposerStagedMedia("verse_post", qt)).toThrow();
  });
});

describe("staging a picked file", () => {
  const target = stage.composerStageBinding({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0 });
  const file = () => ({ buffer: Buffer.from(BYTES), mimetype: "image/png", originalname: "legacy-name.png" });
  test("the multipart path's upload step stages the bytes; the stored bytes get the prescreen; the answer is the stage", async () => {
    const uploads = [], prescreens = [];
    const db = fakeDb([rowFor(target)]);
    const out = await stage.stageComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0, source: SOURCE, file: file() },
      { db, upload: async (args) => { uploads.push(args); return { mediaClass: "image" }; }, prescreen: async (args) => { prescreens.push(args); return "queued"; } });
    expect(out).toEqual({ state: "stored", media: { slot: 0, source: SOURCE }, expiresAt: FUTURE });
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({ folder: "verse/anime/posts/30", ownerId: 30, requestKey: target.attempt });
    expect(uploads[0].file.originalname).toBe("square.png");
    expect(uploads[0].intendedUse({ mediaClass: "image" })).toBe(`${intent("verse_post")}image`);
    expect(prescreens).toEqual([{ ownerId: 30, sha256: "b".repeat(64), bucket: "rora-media", objectKey: rowFor(target).object_key,
      mime: "image/png", mediaClass: "image", surface: "message_stage", stageExpiresAt: FUTURE }]);
  });
  test.each([
    ["other bytes", () => ({ buffer: Buffer.from("other"), mimetype: "image/png" })],
    ["another type", () => ({ buffer: Buffer.from(BYTES), mimetype: "image/jpeg" })],
  ])("%s than the declared source: invalid_media_bytes before any upload", async (_l, make) => {
    let uploaded = false;
    expect(await code(stage.stageComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0, source: SOURCE, file: make() },
      { db: fakeDb([]), upload: async () => { uploaded = true; }, prescreen: async () => {} }))).toBe("invalid_media_bytes");
    expect(uploaded).toBe(false);
  });
  test("a stage that is not stored after the upload is never reported stored, and nothing is prescreened", async () => {
    let prescreened = false;
    expect(await code(stage.stageComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0, source: SOURCE, file: file() },
      { db: fakeDb([rowFor(target, { status: "reserved" })]), upload: async () => ({}), prescreen: async () => { prescreened = true; } }))).toBe("media_upload_transient");
    expect(prescreened).toBe(false);
  });
});

describe("inspecting a stage (never trusts a client descriptor)", () => {
  const target = stage.composerStageBinding({ kind: "verse_room", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: 0 });
  test("stored, published and absent", () => {
    expect(stage.inspectComposerStage(rowFor(target), target, SOURCE)).toBe("stored");
    expect(stage.inspectComposerStage(rowFor(target, { status: "published", expires: "2020-01-01T00:00:00Z" }), target, SOURCE)).toBe("published");
    expect(stage.inspectComposerStage(null, target, SOURCE)).toBe("absent");
  });
  test.each([
    ["another account", { owner: 28 }],
    ["an object outside the stage folder", { objectKey: "verse/anime/chat/general/x.png" }],
    ["another declared source", { source: { ...SOURCE, name: "other.png" } }],
    ["another kind's stage", { kind: "verse_post" }],
    ["a stored type that differs from the source", { mime: "image/jpeg" }],
  ])("%s is media_upload_key_conflict", (_l, change) => {
    expect(() => stage.inspectComposerStage(rowFor(target, change), target, SOURCE)).toThrow(expect.objectContaining({ code: "media_upload_key_conflict" }));
  });
  // Release 2.2.19i: the decoder stores an uploaded ANIMATED GIF as animated WebP. A stage declared image/gif whose
  // stored object is image/webp of class animated_image is the same upload; a still class or another type is not.
  test("an animated GIF stored as animated WebP is the declared upload; anything else stays a conflict", () => {
    const gif = { ...SOURCE, name: "loop.gif", type: "image/gif" };
    const animated = { ...rowFor(target, { source: gif, mime: "image/webp" }), intended_use: `${intent(target.kind, gif)}animated_image` };
    expect(stage.inspectComposerStage(animated, target, gif)).toBe("stored");
    expect(() => stage.inspectComposerStage({ ...animated, intended_use: `${intent(target.kind, gif)}image` }, target, gif))
      .toThrow(expect.objectContaining({ code: "media_upload_key_conflict" }));
    const png = { ...SOURCE, type: "image/png" };
    expect(() => stage.inspectComposerStage({ ...rowFor(target, { source: png, mime: "image/webp" }), intended_use: `${intent(target.kind, png)}animated_image` }, target, png))
      .toThrow(expect.objectContaining({ code: "media_upload_key_conflict" }));
  });
  test("an expired or cleaned stage is media_upload_expired", () => {
    expect(() => stage.inspectComposerStage(rowFor(target, { expires: "2020-01-01T00:00:00Z" }), target, SOURCE)).toThrow(expect.objectContaining({ code: "media_upload_expired" }));
    expect(() => stage.inspectComposerStage(rowFor(target, { status: "cleaned" }), target, SOURCE)).toThrow(expect.objectContaining({ code: "media_upload_expired" }));
  });
});

describe("consuming stages at Create/Send", () => {
  const items = [{ slot: 1, source: { ...SOURCE, name: "b.png" } }, { slot: 0, source: SOURCE }];
  const targets = items.map((item) => stage.composerStageBinding({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, operationId: OP, slot: item.slot }));
  test("this account's stored stages, in display order, as the multipart upload step returns them", async () => {
    const db = fakeDb([rowFor(targets[0], { source: items[0].source }), rowFor(targets[1])]);
    const out = await stage.resolveComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, stagedMedia: { operationId: OP, items } }, { db });
    expect(out.map((entry) => entry.slot)).toEqual([1, 0]);
    expect(out[1]).toMatchObject({ bucket: "rora-media", objectKey: rowFor(targets[1]).object_key, mediaId: "00000000-0000-4000-8000-0000000000a1",
      sha256: "b".repeat(64), mime: "image/png", bytes: 1500, mediaClass: "image", source: SOURCE });
    expect(out[1].publicUrl).toMatch(/00000000-0000-4000-8000-0000000000a1|staged|rora-media/);
    expect(db.calls.rpc[0]).toEqual({ name: "account_is_hidden", args: { p_user_id: 30 } });
  });
  test("a published stage (already a committed post's media) is never reused", async () => {
    const db = fakeDb([rowFor(targets[0], { source: items[0].source, status: "published" }), rowFor(targets[1])]);
    expect(await code(stage.resolveComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, stagedMedia: { operationId: OP, items } }, { db }))).toBe("media_upload_transient");
  });
  test("a missing stage is media_upload_expired; a hidden account is 403", async () => {
    expect(await code(stage.resolveComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, stagedMedia: { operationId: OP, items } }, { db: fakeDb([rowFor(targets[1])]) }))).toBe("media_upload_expired");
    expect(await code(stage.resolveComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, stagedMedia: { operationId: OP, items } }, { db: fakeDb([], { hidden: true }) }))).toBe("media_owner_unavailable");
  });
  test("another account's stage is never found (the read is scoped to the caller)", async () => {
    const theirs = rowFor(stage.composerStageBinding({ kind: "verse_post", userId: 28, scope: { verseType: "anime" }, operationId: OP, slot: 0 }));
    expect(await code(stage.resolveComposerMedia({ kind: "verse_post", userId: 30, scope: { verseType: "anime" }, stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] } }, { db: fakeDb([theirs]) }))).toBe("media_upload_expired");
  });
});

describe("pins: routes, schemas and Look Into (#290)", () => {
  test("stage and status routes run authority before multipart bytes are buffered", () => {
    const verse = read("verseArch/verseController.js"), main = read("roraArch/mainController.js");
    expect(verse).toMatch(/router\.post\("\/aesthetic\/posts\/uploads\/:operationId\/:slot", requireAuth, rateLimit\("vpost-upload", 60, 30\), versePostStage\.preAuthorize, upload\.single\("file"\), versePostStage\.stage\);/);
    expect(verse).toMatch(/router\.post\("\/chat\/uploads\/:operationId\/:slot", requireAuth, rateLimit\("vchat-upload", 60, 30\), verseRoomStage\.preAuthorize, uploadChat\.single\("file"\), verseRoomStage\.stage\);/);
    expect(main).toMatch(/router\.post\("\/content\/uploads\/:operationId\/:slot", requireAuth, rateLimit\("create-upload", 60, 30\), mainPostStage\.preAuthorize, upload\.single\("file"\), mainPostStage\.stage\);/);
    for (const src of [verse, main]) expect(src).toMatch(/uploads\/:operationId\/:slot\/status", requireAuth/);
  });
  test("stagedMedia reaches the keyed fingerprints (room schema field; Main schema field AND transform)", () => {
    expect(read("verseArch/schemas/verseChatSendSchema.js")).toMatch(/stagedMedia: z\.any\(\)\.optional\(\),/);
    const main = read("roraArch/schemas/createContentSchema.js");
    expect(main).toMatch(/stagedMedia: z\.any\(\)\.optional\(\),/);
    expect(main).toMatch(/stagedMedia: value\.stagedMedia,/);
  });
  test("Look Into stages through the shared message staging (L1 at stage, then the prescreen) and sends from the stage's object", () => {
    expect(read("roraArch/services/lookIntoMessageAttachments.js")).toMatch(/await stageMessageAttachmentUpload\(\{ file, surface: 'chat'/);
    const shared = read("shared/stagedMediaUpload.js");
    expect(shared).toMatch(/const known = await admitKnownContent\(\{/);
    expect(shared).toMatch(/await enqueueMediaPrescreen\(\{ ownerId: args\.ownerId, sha256: staged\.sha256[\s\S]{0,200}surface: 'message_stage'/);
    expect(read("roraArch/services/stagedLookIntoMessage.js")).toMatch(/objects\.push\(admissionObjectFromUpload\(uploaded\)\)/);
  });
  test("the composer stage prescreens on the same surface and the upload step is the multipart path's", () => {
    const src = read("shared/composerStagedMedia.js");
    expect(src).toMatch(/import \{ uploadToBucket \} from '\.\/mediaUpload\.js';/);
    expect(src).toMatch(/surface: 'message_stage', stageExpiresAt: row\.expires_at/);
  });
  test("Main create consumes stagedMedia after its receipt check, applies the media policy to the declared sources, never mixes", () => {
    const src = read("roraArch/services/mainContentService.js");
    expect(src).toMatch(/parseComposerStagedMedia\('main_post', req\.body\.stagedMedia\)/);
    expect(src).toMatch(/code: 'staged_media_mixed'/);
    expect(src).toMatch(/validateMediaPolicy\(stagedMedia\s*\? stagedMedia\.items\.map/);
    const receipt = src.indexOf("const previous = await readOperationResult(operation);");
    const resolve = src.indexOf("resolveComposerMedia({ kind: 'main_post'");
    expect(receipt).toBeGreaterThan(0);
    expect(resolve).toBeGreaterThan(receipt);
  });
  test("the room send consumes the stage after the keyed receipt check and the authority boundary", () => {
    const src = read("verseArch/verseService.js");
    const receipt = src.indexOf("if (receipt) return sendRoomOperationReplay(res, roomOperation, receipt");
    const resolve = src.indexOf('resolveComposerMedia({ kind: "verse_room"');
    expect(receipt).toBeGreaterThan(0);
    expect(resolve).toBeGreaterThan(receipt);
  });
  test("728: the database refusal maps to the definite typed conflict; other errors do not", () => {
    const typed = stage.composerStageConsumedError(Object.assign(new Error("media_upload_already_used"), { code: "P0001" }));
    expect(typed).toMatchObject({ code: "media_upload_key_conflict", reason: "media_upload_already_used" });
    expect(stage.composerStageConsumedError({ message: "x", details: "media_upload_already_used" })?.code).toBe("media_upload_key_conflict");
    for (const other of [new Error("media_upload_not_ready"), new Error("duplicate key value"), null, undefined]) expect(stage.composerStageConsumedError(other)).toBeNull();
  });
  test("728: each consumer answers a same-key race from its receipt BEFORE the definite 409 (Main reads the operation result)", () => {
    const main = read("roraArch/services/mainContentService.js");
    expect(main).toMatch(/req\.__mainPostOperation = operation;/);
    expect(main).toMatch(/const consumedStage = composerStageConsumedError\(err\);[\s\S]{0,400}readOperationResult\(keyed\)[\s\S]{0,400}sendMediaError\(res, consumedStage\)/);
    const verse = read("verseArch/verseService.js");
    expect(verse).toMatch(/const consumedStage = composerStageConsumedError\(e\);[\s\S]{0,500}recoverReaderCreate\(readerOperation, readerScope\)[\s\S]{0,300}sendVerseMediaError\(res, consumedStage\)/);
    expect(verse).toMatch(/const consumedStage = composerStageConsumedError\(err\);[\s\S]{0,300}roomOperationReceipt\(roomOperationRequest\)[\s\S]{0,600}sendVerseMediaError\(res, consumedStage\)/);
  });
  test("728: migration 26 is in the CI security proofs", () => {
    expect(fs.readFileSync(new URL("../../.github/workflows/backend-suites.yml", import.meta.url), "utf8")).toMatch(/tests\/composerStageConsumers\.pgproof\.mjs/);
  });
});


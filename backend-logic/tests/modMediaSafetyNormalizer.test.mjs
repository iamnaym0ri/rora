// MEDIA PAYLOAD PROBES — every surface must hand its media to moderation
// (media-safety D-002/D-003).
//
//   SUPABASE_URL=http://normalizer.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     node --test tests/modMediaSafetyNormalizer.test.mjs
//
// Each case feeds the normalizer the row shape the real writer produces (file
// and line noted) and asserts the media reaches `media_payload`. Before this
// change Verse DMs, Look Into DMs, user profile pictures and Verse profile
// pictures all produced `media_payload: null` (or an empty list), so their
// media was never queued for screening. No database, no network, no .env.

import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://normalizer.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "normalizer-tests-not-a-key";

const normalizer = await import("../moderationArch/moderation/subjectNormalizer.js");

const urls = (subject) => (subject.media_payload || []).map((item) => item.url);

test("Verse DM (verseService.sendDmMessage → insertDmMessage): media_url reaches the payload", () => {
  const subject = normalizer.normalizeVerseDm({
    id: "6c1f0000-0000-4000-8000-000000000001", thread_id: "t1", sender_subaccount_id: 77, sender_id: 12,
    content: "[attachment]", media_url: "https://api.invalid/media/owned/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    media_type: "video/quicktime", media_storage_provider: "supabase", media_storage_bucket: "rora-media",
    media_storage_object_key: "verse/aesthetics/dm/t1/clip.mov",
  }, "aesthetics");
  assert.deepEqual(urls(subject), ["https://api.invalid/media/owned/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"]);
  assert.equal(subject.media_payload[0].type, "video", "the declared MIME class travels with the URL");
  assert.equal(subject.media_payload[0].storage_object_key, "verse/aesthetics/dm/t1/clip.mov");
  assert.equal(subject.user_id, 12);
  assert.equal(subject.metadata_snapshot.has_media, true);
});

test("Look Into DM (lookIntoService passes the stored row): attachments array and media_url both read, no NaN owner", () => {
  const subject = normalizer.normalizeVerseDm({
    id: "6c1f0000-0000-4000-8000-000000000002", thread_id: "t2", sender_subaccount_id: 9,
    content: null, media_url: "https://cdn.invalid/one.jpg", media_type: "image",
    attachments: [
      { type: "image", url: "https://cdn.invalid/one.jpg", mime: "image/jpeg" },
      { type: "video", url: "https://cdn.invalid/two.mp4", mime: "video/mp4" },
      { type: "file", url: "https://cdn.invalid/three.pdf", mime: "application/pdf" },
    ],
  }, "aesthetics");
  assert.deepEqual(urls(subject), ["https://cdn.invalid/one.jpg", "https://cdn.invalid/two.mp4", "https://cdn.invalid/three.pdf"],
    "every file is queued once, the primary is not duplicated");
  assert.equal(subject.user_id, null, "never NaN; the hook resolves it from the persona");
  assert.equal(subject.verse_subaccount_id, 9);
});

test("Look Into DM with attachments stored as a JSON string is still read", () => {
  const subject = normalizer.normalizeVerseDm({
    id: "x", thread_id: "t", sender_subaccount_id: 1,
    attachments: JSON.stringify([{ type: "image", url: "https://cdn.invalid/s.png" }]),
  });
  assert.deepEqual(urls(subject), ["https://cdn.invalid/s.png"]);
});

test("Verse chat (sendRoomMessage): media_url read as before", () => {
  const subject = normalizer.normalizeVerseChatMessage({
    id: "c1", user_id: 5, subaccount_id: 6, content: "hi", media_url: "https://cdn.invalid/c.webp", media_type: "image/webp",
    channel_key: "general",
  }, "aesthetics");
  assert.deepEqual(urls(subject), ["https://cdn.invalid/c.webp"]);
  assert.equal(subject.media_payload[0].type, "image");
});

test("Channel Hub reliable send: attachments passed by the hook reach the payload", () => {
  const subject = normalizer.normalizeVerseChatMessage({
    id: "c2", user_id: 5, sender_subaccount_id: 6, content: "",
    attachments: [{ url: "/verses/3/channel-hub/messages/c2/attachments/a1/content", type: "image", mime: "image/png",
      sha256: "ab".repeat(32), attachmentId: "a1", stageId: "s1", storageBucket: "channel-hub-private", storageObjectKey: "channel-hub/stages/s1/x" }],
    channel_id: 4, room_id: 2,
  });
  assert.equal(subject.media_payload.length, 1);
  assert.equal(subject.media_payload[0].attachment_id, "a1");
  assert.equal(subject.media_payload[0].sha256, "ab".repeat(32));
  assert.equal(subject.verse_subaccount_id, 6, "sender_subaccount_id is accepted when subaccount_id is absent");
});

test("Main user profile (identityService.updateProfile passes pfp/banner/background): all three reach the payload", () => {
  const subject = normalizer.normalizeUserProfile(42, {
    bio: "b", pfp: "https://cdn.invalid/p.jpg", banner: "https://cdn.invalid/b.jpg", background: "https://cdn.invalid/g.jpg",
    _textPayload: "user b", _mediaPayload: ["https://cdn.invalid/p.jpg", "https://cdn.invalid/b.jpg", "https://cdn.invalid/g.jpg"],
  });
  assert.deepEqual(urls(subject).sort(), ["https://cdn.invalid/b.jpg", "https://cdn.invalid/g.jpg", "https://cdn.invalid/p.jpg"]);
  assert.equal(subject.text_payload, "user b", "the hook's explicit text payload is used");
  assert.equal("_mediaPayload" in subject.metadata_snapshot, false, "hook transport fields are not stored in the snapshot");
});

test("Main user profile from the stored row (fetchAndNormalize): profile_picture/banner_picture/background_image", () => {
  const subject = normalizer.normalizeUserProfile(42, {
    profile_picture: "https://cdn.invalid/p.jpg", banner_picture: "https://cdn.invalid/b.jpg", background_image: "https://cdn.invalid/g.jpg",
  });
  assert.equal(subject.media_payload.length, 3);
  assert.ok(subject.media_payload.every((item) => item.type === "image"));
});

test("Verse profile (updateProfileDataForSubAccId hook): pfp is read, not only profilePicture", () => {
  const subject = normalizer.normalizeVerseProfile({
    id: 7, user_id: 3, versetype: "aesthetics",
    profiledata: { displayName: "d", pfp: "https://cdn.invalid/vp.jpg", banner: "https://cdn.invalid/vb.jpg" },
    _textPayload: "d", _mediaPayload: ["https://cdn.invalid/vp.jpg", "https://cdn.invalid/vb.jpg"],
  });
  assert.deepEqual(urls(subject).sort(), ["https://cdn.invalid/vb.jpg", "https://cdn.invalid/vp.jpg"]);
});

test("Verse profile with Channel Hub / Reader descriptors keeps the resource reference", () => {
  const subject = normalizer.normalizeVerseProfile({
    id: 7, user_id: 3, versetype: "aesthetics",
    profiledata: { pfp: { resourceId: "r-1", renditionKey: "avatar" }, profilePicture: "https://cdn.invalid/legacy.jpg" },
  });
  assert.equal(subject.media_payload.length, 2);
  assert.ok(subject.media_payload.some((item) => item.resource_id === "r-1"));
  assert.ok(subject.media_payload.some((item) => item.url === "https://cdn.invalid/legacy.jpg"));
});

test("message snapshots carry the insert-hold admission so the text pass cannot write a clean baseline", () => {
  const admission = { schema: "rora.media-admission.v1", state: "checking", revision: "r" };
  assert.deepEqual(normalizer.normalizeVerseDm({ id: "d", media_admission: admission }).metadata_snapshot.media_admission, admission);
  assert.deepEqual(normalizer.normalizeVerseChatMessage({ id: "c", media_admission: admission }).metadata_snapshot.media_admission, admission);
});

test("a text-only Verse DM still produces no media", () => {
  const subject = normalizer.normalizeVerseDm({ id: "t", content: "hello", sender_id: 1 });
  assert.equal(subject.media_payload, null);
  assert.equal(subject.metadata_snapshot.has_media, false);
});

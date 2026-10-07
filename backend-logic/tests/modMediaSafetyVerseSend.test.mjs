// VERSE DM / CHAT SENDS — private media admission (media safety M04.2–M04.3).
//
//   SUPABASE_URL=http://vs.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     npx vitest run tests/modMediaSafetyVerseSend.test.mjs
//
// The real verseService handlers over an in-memory verseModel and mocked
// storage. Proves:
//   - every file of a Verse DM is admitted (no silent drop of files[1..]);
//   - a media send inserts the row with `media_admission` and produces NO
//     recipient effect (thread preview, activity row) — release does that;
//   - the sender gets the additive owner view (_moderation.admission/review);
//   - a URL string is refused (external_media_unverified), never stored;
//   - refuse_new / an unready schema refuse media with 503, text unaffected;
//   - staging failures map to the typed contract errors;
//   - PDF/text are held for a person (unsupported class);
//   - Verse chat refuses a second file with a typed error.

import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://vs.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "verse-send-tests-not-a-key";

const mocks = vi.hoisted(() => {
  const state = { inserts: [], touches: 0, activities: 0, uploads: [], uploadError: null, schemaReady: true, dispatches: 0, pending: 0, hooks: [] };
  const sha = (n) => String(n).repeat(64).slice(0, 64);
  return {
    state,
    model: {
      isSubAccMemberOfThread: vi.fn(async () => true),
      getDmThreadMemberSubAccIds: vi.fn(async () => [110, 120]),
      getVerseSettingsForSubAccId: vi.fn(async () => ({ privacy: { allowDMs: "everyone" } })),
      insertDmMessage: vi.fn(async (args) => {
        state.inserts.push(args);
        return {
          id: "6c1f0000-0000-4000-8000-000000000001", thread_id: args.threadId, sender_subaccount_id: args.senderSubAccId,
          content: args.content, media_url: args.mediaUrl, media_type: args.mediaType, attachments: args.attachments || null,
          created_at: "2026-10-06T10:00:00.000000+00:00",
          media_admission: args.mediaAdmission ? { ...args.mediaAdmission, admissionId: "adm-1", state: args.mediaAdmission.hold ? "awaiting_review" : "checking", heldAt: "2026-10-06T10:00:00Z" } : null,
        };
      }),
      touchDmThread: vi.fn(async () => { state.touches += 1; }),
      upsertDmMessageActivity: vi.fn(async () => { state.activities += 1; }),
      fetchSubAccountById: vi.fn(async () => ({ id: 110, user_id: 10, profiledata: { displayName: "Sender" } })),
    },
    upload: vi.fn(async ({ file, folder }) => {
      if (state.uploadError) throw state.uploadError;
      const index = state.uploads.push({ name: file.originalname, folder });
      const mime = file.mimetype;
      return {
        publicUrl: `https://api.invalid/media/owned/00000000-0000-4000-8000-00000000000${index}`,
        bucket: "rora-media", mediaId: `00000000-0000-4000-8000-00000000000${index}`, objectKey: `${folder}/f${index}`,
        sha256: sha(index), mime, bytes: 100 * index,
        mediaClass: mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime === "application/pdf" ? "pdf" : "text",
      };
    }),
  };
});

vi.mock("../verseArch/verseModel.js", () => mocks.model);
vi.mock("../verseArch/shared/verseContentSubstrate.js", () => ({
  fetchSubAccountUserForRequest: vi.fn(async () => ({ id: 110, user_id: 10, acc_settings: { following: ["120"] } })),
  fetchSelfVerseFeedPool: vi.fn(), verseIsPredefined: vi.fn(), fetchAuthorizedSelfVersePost: vi.fn(), resolveSelfVersePostVerseId: vi.fn(),
}));
vi.mock("../roraArch/services/contactBoundary.js", () => ({
  assertContactPersonas: vi.fn(async () => {}), assertDirectMessagePersonas: vi.fn(async () => {}),
  assertContactUsers: vi.fn(async () => {}), filterContactContent: vi.fn(async (items) => items),
}));
vi.mock("../shared/mediaUpload.js", () => ({ uploadToBucket: mocks.upload }));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  moderateVerseDm: vi.fn(async (row) => { mocks.state.hooks.push(row); return {}; }),
  moderateVerseChatMessage: vi.fn(async () => ({})), moderateVerseIdentityField: vi.fn(), invalidateVerseInternalModerationCache: vi.fn(),
  filterVerseDmMessages: vi.fn(async (x) => x), filterVerseChatMessages: vi.fn(async (x) => x), filterComments: vi.fn(async (x) => x),
  filterSinglePost: vi.fn(async (x) => x), moderateComment: vi.fn(), moderateVerseProfile: vi.fn(async () => ({})),
}));
vi.mock("../shared/schemaCapabilities.js", () => ({
  columnAvailable: vi.fn(async () => mocks.state.schemaReady), tableAvailable: vi.fn(async () => mocks.state.schemaReady),
  isMissingSchemaObject: () => false,
}));
vi.mock("../shared/mediaWorkerDispatch.js", () => ({ requestMediaWorkerDispatch: vi.fn(() => { mocks.state.dispatches += 1; }) }));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", () => ({
  noteMediaAdmissionPending: vi.fn(() => { mocks.state.pending += 1; }), registerReleaseEffect: vi.fn(), wakeMediaReleaseDrainer: vi.fn(),
}));
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicyId: vi.fn(async () => "11111111-2222-4333-8444-555555555555"),
  getActivePolicy: vi.fn(async () => ({ id: "11111111-2222-4333-8444-555555555555", is_active: true })),
  isClassifierEnabled: vi.fn(async () => true), getAutoRemovePatterns: vi.fn(async () => []), getTextBlocklist: vi.fn(async () => []),
  getPolicyConfig: vi.fn(async () => ({})), invalidatePolicyCache: vi.fn(),
}));
vi.mock("../shared/db.js", () => ({ supabase: { rpc: vi.fn(async () => ({ data: null, error: null })), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) } }));

const service = await import("../verseArch/verseService.js");

function response() {
  const res = { statusCode: 200, headers: {}, body: undefined, headersSent: false };
  res.status = (code) => { res.statusCode = code; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.setHeader = res.set;
  res.json = (payload) => { res.body = payload; res.headersSent = true; return res; };
  return res;
}
const file = (name, mimetype) => ({ originalname: name, mimetype, size: 10, buffer: Buffer.from(name) });
const dm = async ({ body = {}, files = [] } = {}) => {
  const res = response();
  await service.sendDmMessage({ verseCtx: { userId: 10, verseType: "aesthetics", verseId: null }, body: { threadId: "t1", ...body },
    files, headers: {}, query: {}, params: {} }, res);
  return res;
};

beforeEach(() => {
  Object.assign(mocks.state, { inserts: [], touches: 0, activities: 0, uploads: [], uploadError: null, schemaReady: true, dispatches: 0, pending: 0, hooks: [] });
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
});

describe("Verse DM send", () => {
  test("every file is admitted, the row carries the admission, and no recipient effect fires", async () => {
    const res = await dm({ files: [file("a.jpg", "image/jpeg"), file("b.mp4", "video/mp4"), file("c.webp", "image/webp")] });
    expect(res.statusCode).toBe(200);
    expect(mocks.state.uploads).toHaveLength(3);
    const insert = mocks.state.inserts[0];
    expect(insert.attachments).toHaveLength(3);
    expect(insert.mediaAdmission.objects.map((o) => o.sha256)).toHaveLength(3);
    expect(insert.mediaAdmission.requiredCapabilities).toEqual(["suitability.image", "suitability.video"]);
    expect(insert.mediaAdmission.policyVersionId).toBe("11111111-2222-4333-8444-555555555555");
    expect(insert.mediaUrl).toContain("/media/owned/");
    expect(mocks.state.touches).toBe(0);
    expect(mocks.state.activities).toBe(0);
    expect(mocks.state.dispatches).toBe(1);
    expect(mocks.state.pending).toBe(1);
    expect(res.body.message._moderation).toMatchObject({ admission: { state: "checking" }, review: { stage: "automated" } });
    expect(res.body.message.media_admission).toBeUndefined();
    expect(mocks.state.hooks[0].media_admission).toBeTruthy();
  });

  test("a text-only DM keeps every existing effect", async () => {
    const res = await dm({ body: { content: "hello" } });
    expect(res.statusCode).toBe(200);
    expect(mocks.state.inserts[0].mediaAdmission).toBeNull();
    expect(mocks.state.touches).toBe(1);
    // (The activity write's guard skips non-integer thread ids — pre-existing
    // behaviour for UUID threads, reported separately; not asserted here.)
    expect(mocks.state.dispatches).toBe(0);
    expect(res.body.message._moderation).toBeUndefined();
  });

  test("a URL string is refused, never stored", async () => {
    const res = await dm({ body: { content: "look", mediaUrl: "https://elsewhere.invalid/x.gif", mediaType: "gif" } });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("external_media_unverified");
    expect(mocks.state.inserts).toHaveLength(0);
  });

  test("refuse_new and an unready schema pause media only", async () => {
    process.env.RORA_MEDIA_ADMISSION_MODE = "refuse_new";
    let res = await dm({ files: [file("a.jpg", "image/jpeg")] });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("media_uploads_paused");
    expect(mocks.state.uploads).toHaveLength(0);
    res = await dm({ body: { content: "text still works" } });
    expect(res.statusCode).toBe(200);
    delete process.env.RORA_MEDIA_ADMISSION_MODE;
    mocks.state.schemaReady = false;
    res = await dm({ files: [file("a.jpg", "image/jpeg")] });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("media_uploads_paused");
  });

  test("hold_all admits for a person", async () => {
    process.env.RORA_MEDIA_ADMISSION_MODE = "hold_all";
    const res = await dm({ files: [file("a.jpg", "image/jpeg")] });
    expect(mocks.state.inserts[0].mediaAdmission.hold).toEqual({ stage: "human", reason: "admission_mode_hold_all" });
    expect(res.body.message._moderation.admission.state).toBe("awaiting_review");
  });

  test("a storage MIME refusal is a typed permanent 400, a transient failure a 503 with Retry-After", async () => {
    mocks.state.uploadError = Object.assign(new Error("refused"), { code: "unsupported_media_type", status: 400, source: "storage" });
    let res = await dm({ files: [file("a.mov", "video/quicktime")] });
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ code: "unsupported_media_type", source: "storage" });
    mocks.state.uploadError = Object.assign(new Error("later"), { code: "media_upload_incomplete" });
    res = await dm({ files: [file("a.jpg", "image/jpeg")] });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("media_upload_transient");
    expect(res.headers["Retry-After"]).toBeTruthy();
    expect(mocks.state.inserts).toHaveLength(0);
  });

  test("a PDF is held for a person (no automated check exists)", async () => {
    const res = await dm({ files: [file("doc.pdf", "application/pdf")] });
    expect(mocks.state.inserts[0].mediaAdmission.hold).toEqual({ stage: "human", reason: "unsupported_media_class" });
    expect(res.body.message._moderation.review.stage).toBe("human");
  });

  test("an insert error with no database answer is outcome_unknown (reconcile, do not resend)", async () => {
    mocks.model.insertDmMessage.mockImplementationOnce(async () => { throw new TypeError("fetch failed"); });
    const res = await dm({ files: [file("a.jpg", "image/jpeg")] });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("outcome_unknown");
  });
});

describe("Verse chat send", () => {
  const chat = async ({ body = {}, files = [] } = {}) => {
    const res = response();
    await service.sendChatMessage({ verseCtx: { userId: 10, verseType: "aesthetics", verseId: null },
      body: { channelKey: "general", ...body }, files, headers: {}, query: {}, params: {} }, res);
    return res;
  };

  test("a second file is refused with a typed error instead of silently dropped", async () => {
    const res = await chat({ files: [file("a.jpg", "image/jpeg"), file("b.jpg", "image/jpeg")] });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("too_many_files");
    expect(mocks.state.uploads).toHaveLength(0);
  });

  test("a URL string is refused", async () => {
    const res = await chat({ body: { content: "x", mediaUrl: "https://elsewhere.invalid/x.png" } });
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("external_media_unverified");
  });
});

describe("Verse design visuals: the owner sees a pending image", () => {
  test("pendingVerseVisuals reports open and refused admissions per slot, never a released one", async () => {
    const { pendingVerseVisuals } = await import("../verseArch/services/verseSlotMediaAdmission.js");
    const rows = [
      { subject_id: "41:heroImageUrl", state: "checking", admitted_at: "2026-10-06T10:00:00.000001+00:00" },
      { subject_id: "41:backgroundImageUrl", state: "awaiting_review", hold_reason: "screening_unavailable", admitted_at: "2026-10-06T09:00:00+00:00" },
      { subject_id: "41:browseAnimationUrl", state: "released", admitted_at: "2026-10-06T08:00:00+00:00", released_at: "2026-10-06T08:01:00+00:00" },
    ];
    const calls = [];
    const db = { from: (table) => ({ select: () => ({ eq: (c, v) => ({ in: (c2, ids) => ({ order: async () => {
      calls.push({ table, subjectType: v, ids });
      return { data: rows.filter((r) => ids.includes(r.subject_id)), error: null };
    } }) }) }) }) };
    const out = await pendingVerseVisuals(41, { hero: "heroImageUrl", background: "backgroundImageUrl", search: "browseAnimationUrl" }, { db });
    expect(calls).toEqual([{ table: "media_admissions", subjectType: "verse_visual", ids: ["41:heroImageUrl", "41:backgroundImageUrl", "41:browseAnimationUrl"] }]);
    expect(out.hero).toEqual({ admission: { state: "checking", since: "2026-10-06T10:00:00.000001+00:00" }, review: { stage: "automated" } });
    expect(out.background.admission).toMatchObject({ state: "awaiting_review", reasonCode: "screening_unavailable" });
    expect(out.background.review.stage).toBe("human");
    expect(out.search).toBeNull();
  });
});

describe("slot admissions the worker can release", () => {
  test("a slot with no mapped capability starts with a person, never as an unreleasable 'checking' row", async () => {
    const { releasableSlotAdmission } = await import("../verseArch/services/verseSlotMediaAdmission.js");
    expect(releasableSlotAdmission({ requiredCapabilities: [], hold: null }).hold).toEqual({ stage: "human", reason: "unsupported_media_class" });
    const image = { requiredCapabilities: ["suitability.image"], hold: null };
    expect(releasableSlotAdmission(image)).toBe(image);
    const held = { requiredCapabilities: [], hold: { stage: "human", reason: "admission_mode_hold_all" } };
    expect(releasableSlotAdmission(held)).toBe(held);
  });
});

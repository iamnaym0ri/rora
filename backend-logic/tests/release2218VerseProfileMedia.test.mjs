/**
 * Release 2.2.18 (owner item 15): "Editing profile in aesthetic verse is not working, checks are stuck … doesn't even
 * show on the profile." Owner decision (13 Nov): a Verse picture or banner works exactly like Rora Main's.
 *
 * Production (read-only, counts only): the only two verse_profile admissions ever made were both awaiting_review,
 * hold reason screening_unavailable, because their admission object had no bucket and no key
 * (object_reference_missing). Main's three profile admissions carried both and were released in about 4 seconds.
 *
 *   1. The admission object names the stored bucket and key, from the Verse upload helper's reshaped result
 *      (storageBucket/storageObjectKey, `admissionObject`), so the worker can read and screen it.
 *   2. The admission is Main's: same objects, same required capability, no "start with a person" hold; a type Rora
 *      can't screen is refused at upload (unsupported_media_type), as Main's route does.
 *   3. A save naming the pending picture writes nothing for that slot (it used to store the kept OLD value in the
 *      settings copy), and a settings sub-path save syncs only the field it wrote.
 *   4. Every profile read takes the persona's picture and banner; the settings copy only fills a missing one.
 *   5. GET /verses/settings carries profileMediaDecisions (last 24 h) and no unloadable previewUrl.
 *   6. The whole flow: upload → pending → released → the profile and the editor's watch (the app's own rule,
 *      aestheticProfileActions.pendingMediaOutcome) see the new picture; a refused picture reports `refused`.
 *
 * REAL: verseService's uploadVerseProfileMedia / getVerseSettings / patchVerseSettings / setVerseSettingPath and its
 * profile read merge, verseProfileMediaAdmission, Main's admitProfileSlotFile, buildMediaAdmission, and the release
 * mirror (mediaReleaseEffects.mirrorVerseProfileSetting). EMULATED: storage upload, the admission ledger, the persona
 * and settings rows (in memory).
 *
 * Run: npx vitest run tests/release2218VerseProfileMedia.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ persona: null, settings: new Map(), admissions: [], uploads: 0, profileWrites: [] }));

function chain(result) {
  const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, maybeSingle: async () => result, then: (ok, ko) => Promise.resolve(result).then(ok, ko) };
  return q;
}
vi.mock("../shared/db.js", () => ({
  supabase: {
    from(table) {
      if (table === "media_admissions") return chain({ data: [], error: null });
      throw new Error(`unexpected database IO: ${table}`);
    },
    rpc() { throw new Error("unexpected database IO"); },
  },
}));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../shared/mediaUpload.js", async (importOriginal) => ({
  ...(await importOriginal()),
  uploadToBucket: vi.fn(async ({ file, folder, ownerId }) => {
    h.uploads += 1;
    const objectKey = `${folder}/obj-${h.uploads}.jpg`;
    return { publicUrl: `https://media.example.test/v1/o/ref-${h.uploads}`, bucket: "rora-media", mediaId: `00000000-0000-4000-8000-00000000000${h.uploads}`,
      objectKey, sha256: "a".repeat(63) + String(h.uploads), mime: file.mimetype, bytes: file.buffer.length, mediaClass: "image", ownerId };
  }),
}));
vi.mock("../roraArch/models/mediaAdmissionModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  admitSlotMedia: vi.fn(async ({ subjectType, subjectId, ownerUserId, admission, pendingTarget }) => {
    const row = { id: `adm-${h.admissions.length + 1}`, subject_type: subjectType, subject_id: subjectId, revision: admission.revision, owner_user_id: ownerUserId,
      state: admission.hold ? "awaiting_review" : "checking", hold_reason: admission.hold?.reason || null, required_capabilities: admission.requiredCapabilities,
      objects: admission.objects, pending_target: pendingTarget, admitted_at: new Date().toISOString(), decided_at: null, released_at: null, human_decision: null };
    h.admissions.push(row);
    return row;
  }),
  latestAdmissions: vi.fn(async (subjectType, ids) => {
    const out = new Map();
    for (const row of [...h.admissions].reverse()) if (row.subject_type === subjectType && ids.includes(row.subject_id) && !out.has(row.subject_id)) out.set(row.subject_id, row);
    return out;
  }),
}));
vi.mock("../verseArch/shared/verseMediaAdmission.js", async (importOriginal) => ({
  ...(await importOriginal()),
  assertVerseMediaAdmissionReady: vi.fn(async () => "enforce"),
  requestMediaWorkerDispatch: vi.fn(() => {}),
}));
vi.mock("../roraArch/services/mediaReleaseDrainer.js", async (importOriginal) => ({ ...(await importOriginal()), noteMediaAdmissionPending: vi.fn(() => {}) }));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: vi.fn(async () => (h.persona ? structuredClone(h.persona) : null)),
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getVerseSettingsRow: vi.fn(async ({ userId, verseType }) => {
    const row = h.settings.get(`${userId}:${verseType}`);
    return row ? structuredClone(row) : null;
  }),
  upsertVerseSettings: vi.fn(async ({ userId, verseType, settings }) => {
    const row = { user_id: userId, verse_type: verseType, settings: structuredClone(settings), updated_at: "2026-11-14T00:00:00Z" };
    h.settings.set(`${userId}:${verseType}`, row);
    return structuredClone(row);
  }),
  isUsernameTakenInVerseSubaccounts: vi.fn(async () => false),
  updateProfileDataForSubAccId: vi.fn(async (id, patch) => {
    h.profileWrites.push(structuredClone(patch));
    h.persona = { ...h.persona, profiledata: { ...h.persona.profiledata, ...patch } };
    return structuredClone(h.persona);
  }),
}));

const verseService = await import("../verseArch/verseService.js");
const { admitProfileSlotFile } = await import("../roraArch/services/profileMediaAdmission.js");
const { profileMediaDecisionsFrom, sanitizeVerseProfileMediaFields } = await import("../verseArch/services/verseProfileMediaAdmission.js");
const { mirrorVerseProfileSetting } = await import("../verseArch/services/mediaReleaseEffects.js");
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { pendingMediaOutcome } = await import("../../rora-frontend/src/verses/aestheticPhone/aestheticProfileActions.js");

const USER = 501, PERSONA = 9001;
const OLD = "https://media.example.test/v1/o/old-pfp";
function response() {
  return { statusCode: 200, headers: {}, body: undefined, setHeader(k, v) { this.headers[k] = v; }, set(k, v) { this.headers[k] = v; return this; },
    status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } };
}
const req = (extra) => ({ headers: {}, session: { user: { id: USER } }, user: { id: USER }, query: {}, body: {}, ...extra });
async function call(handler, request) { const res = response(); await handler(request, res); return res; }
const jpeg = (mimetype = "image/jpeg") => ({ fieldname: "file", originalname: "me.jpg", mimetype, buffer: Buffer.from("not really a jpeg"), size: 17 });
const upload = (kind, file = jpeg()) => call(verseService.uploadVerseProfileMedia, req({ body: { verseType: "aesthetics", kind }, file }));
const getSettings = () => call(verseService.getVerseSettings, req({ query: { verseType: "aesthetics" } }));
const patch = (p) => call(verseService.patchVerseSettings, req({ body: { verseType: "aesthetics", patch: p } }));
const setPath = (path, value) => call(verseService.setVerseSettingPath, req({ body: { verseType: "aesthetics", path, value } }));

/** The database's release: install the pending value into profiledata.<slot>, then the API's release effect. */
async function release(row) {
  row.state = "released"; row.released_at = new Date().toISOString(); row.decided_at = row.released_at;
  h.persona = { ...h.persona, profiledata: { ...h.persona.profiledata, [row.pending_target.path[0]]: row.pending_target.value } };
  const store = createMemoryTables({
    verse_sub_accounts: [structuredClone(h.persona)],
    verse_user_settings: [...h.settings.values()].map((r) => structuredClone(r)),
  });
  await mirrorVerseProfileSetting(row.subject_id, { db: store.client });
  for (const r of store.tables.verse_user_settings || []) h.settings.set(`${r.user_id}:${r.verse_type}`, r);
}

beforeEach(() => {
  h.persona = { id: PERSONA, user_id: USER, verse_id: null, versetype: "aesthetics", acc_settings: {}, deactivated_at: null, purged_at: null,
    profiledata: { username: "roran", displayName: "Roran", bio: "hi", pfp: OLD, banner: "" } };
  h.settings.clear(); h.admissions.length = 0; h.uploads = 0; h.profileWrites.length = 0;
});

describe("the admission is readable by the worker, and is Main's", () => {
  test("a Verse picture's admission object names the stored bucket and key (it had neither)", async () => {
    const res = await upload("pfp");
    expect(res.statusCode).toBe(200);
    expect(res.body.pending).toBe(true);
    const [row] = h.admissions;
    expect(row.subject_type).toBe("verse_profile");
    expect(row.subject_id).toBe(`${PERSONA}:pfp`);
    expect(row.objects).toHaveLength(1);
    expect(row.objects[0]).toMatchObject({ bucket: "rora-media", objectKey: expect.stringMatching(/^verse\/aesthetics\/profile\/9001\/pfp\//), mime: "image/jpeg", class: "image" });
    expect(row.objects[0].objectId).toBeTruthy();
  });

  test("the same upload makes the same admission as Main's profile picture: checking, suitability.image, no person", async () => {
    await upload("pfp");
    await admitProfileSlotFile({ userId: USER, slotName: "pfp", file: jpeg(), mode: "enforce" });
    const [verse, main] = h.admissions;
    expect(main.subject_type).toBe("user_profile");
    for (const row of [verse, main]) {
      expect(row.state).toBe("checking");
      expect(row.hold_reason).toBeNull();
      expect(row.required_capabilities).toEqual(["suitability.image"]);
      expect(Object.keys(row.objects[0]).sort()).toEqual(["bucket", "bytes", "class", "mime", "objectId", "objectKey", "sha256"]);
    }
  });

  test("an image type Rora can't screen is refused at upload, as on Main, instead of waiting for a person", async () => {
    const res = await upload("banner", jpeg("image/heic"));
    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe("unsupported_media_type");
    expect(h.admissions).toHaveLength(0);
    expect(h.uploads).toBe(0);
  });

  test("Main's profile slot path and the Verse path are the same in source: no human-hold wrapper on verse_profile", () => {
    const src = fs.readFileSync(new URL("../verseArch/services/verseProfileMediaAdmission.js", import.meta.url), "utf8");
    expect(src).not.toMatch(/releasableSlotAdmission\(/);
    expect(src).toMatch(/const admission = buildMediaAdmission\(\{ objects: \[object\], mode \}\);/);
  });
});

describe("saving while a picture is pending", () => {
  test("PATCH naming the pending value writes nothing for that slot (it stored the kept old value)", async () => {
    const up = await upload("pfp");
    const res = await patch({ profile: { pfp: up.body.url, bio: "new bio" } });
    expect(res.statusCode).toBe(200);
    expect(res.body.pendingProfileMedia.pfp.admission.state).toBe("checking");
    const stored = h.settings.get(`${USER}:aesthetics`).settings.profile;
    // Only the settings defaults' blank placeholder: the kept old value is not written.
    expect(stored.pfp ?? "").toBe("");
    expect(stored.bio).toBe("new bio");
    expect(h.profileWrites.flatMap(Object.keys)).not.toContain("pfp");
    expect(h.persona.profiledata.pfp).toBe(OLD);
  });

  test("the sanitizer leaves a pending slot out instead of returning the live value", async () => {
    const pendingRow = { state: "checking", admitted_at: "2026-11-14T00:00:00Z", pending_target: { value: "https://media.example.test/v1/o/new" } };
    const out = await sanitizeVerseProfileMediaFields({ subAcc: h.persona, profile: { pfp: "https://media.example.test/v1/o/new", bio: "x" },
      state: { pending: { pfp: pendingRow }, released: {} } });
    expect(out.profile).toEqual({ bio: "x" });
    expect(out.pending.pfp.admission.state).toBe("checking");
  });

  test("setPath profile.pfp with the pending value writes nothing; profile.bio syncs only the bio", async () => {
    h.settings.set(`${USER}:aesthetics`, { settings: { profile: { pfp: "https://media.example.test/v1/o/stale", bio: "old" } } });
    const up = await upload("pfp");
    const a = await setPath("profile.pfp", up.body.url);
    expect(a.statusCode).toBe(200);
    expect(h.persona.profiledata.pfp).toBe(OLD);
    expect(h.profileWrites).toEqual([]);
    const b = await setPath("profile.bio", "new");
    expect(b.statusCode).toBe(200);
    // The stale settings copy's picture is no longer pushed into the persona on an unrelated save.
    expect(h.profileWrites).toEqual([{ bio: "new" }]);
    expect(h.persona.profiledata.pfp).toBe(OLD);
  });
});

describe("reads: the persona's picture wins", () => {
  test("the profile read's merge drops the settings copy's picture and banner when the persona has them", () => {
    expect(verseService.profileSettingsForRead({ pfp: "stale", banner: "stale-b", bio: "b" }, { pfp: "live", banner: "live-b" })).toEqual({ bio: "b" });
    expect(verseService.profileSettingsForRead({ pfp: "fallback", bio: "b" }, { pfp: "", banner: null })).toEqual({ pfp: "fallback", bio: "b" });
    const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    expect(src).toMatch(/normalizeProfileSettingsPatch\(\s*profileSettingsForRead\(rawProfileSettings, targetProfileBase\),/);
  });

  test("GET /verses/settings shows the persona's picture over a stale settings copy, and the copy fills a missing one", async () => {
    h.settings.set(`${USER}:aesthetics`, { settings: { profile: { pfp: "https://media.example.test/v1/o/stale", banner: "https://media.example.test/v1/o/b" } } });
    const res = await getSettings();
    expect(res.body.settings.profile.pfp).toBe(OLD);
    expect(res.body.settings.profile.banner).toBe("https://media.example.test/v1/o/b");
  });
});

describe("profileMediaDecisions", () => {
  const now = Date.parse("2026-11-14T12:00:00Z");
  test("the newest decision per slot within 24 hours; open, superseded and old ones are not decisions", () => {
    expect(profileMediaDecisionsFrom({
      pfp: { state: "refused", decided_at: "2026-11-14T11:00:00Z" },
      banner: { state: "released", released_at: "2026-11-13T11:00:00Z", decided_at: "2026-11-13T11:00:00Z" },
    }, { now })).toEqual({ pfp: { state: "refused", since: "2026-11-14T11:00:00.000Z" } });
    expect(profileMediaDecisionsFrom({ pfp: { state: "checking", admitted_at: "2026-11-14T11:59:00Z" }, banner: { state: "superseded", decided_at: "2026-11-14T11:00:00Z" } }, { now })).toEqual({});
    expect(profileMediaDecisionsFrom(undefined, { now })).toEqual({});
  });
});

describe("the whole flow, with the app's own watch rule", () => {
  test("upload → pending → released: the profile and the editor's watch see the new picture", async () => {
    const up = await upload("pfp");
    await patch({ profile: { pfp: up.body.url } });
    const entry = { liveAtUpload: OLD };
    let s = (await getSettings()).body;
    expect(s.pendingProfileMedia.pfp.admission.state).toBe("checking");
    expect(pendingMediaOutcome({ entry, pendingView: s.pendingProfileMedia.pfp, decision: s.profileMediaDecisions.pfp, live: s.settings.profile.pfp })).toEqual({ outcome: "pending", state: "checking" });

    await release(h.admissions[0]);
    s = (await getSettings()).body;
    expect(s.pendingProfileMedia).toEqual({});
    expect(s.profileMediaDecisions.pfp.state).toBe("released");
    expect(s.settings.profile.pfp).toBe(h.admissions[0].pending_target.value);
    expect(pendingMediaOutcome({ entry, pendingView: null, decision: s.profileMediaDecisions.pfp, live: s.settings.profile.pfp }))
      .toEqual({ outcome: "released", live: h.admissions[0].pending_target.value });
    // The profile read's merge now yields the released picture even with any settings copy beside it.
    const stored = h.settings.get(`${USER}:aesthetics`)?.settings?.profile || {};
    expect({ ...h.persona.profiledata, ...verseService.profileSettingsForRead(stored, h.persona.profiledata) }.pfp).toBe(h.admissions[0].pending_target.value);
  });

  test("a refused picture reports refused, and the old picture stays", async () => {
    await upload("banner");
    const row = h.admissions[0];
    row.state = "refused"; row.decided_at = new Date().toISOString();
    const s = (await getSettings()).body;
    expect(s.pendingProfileMedia).toEqual({});
    expect(s.profileMediaDecisions.banner.state).toBe("refused");
    expect(pendingMediaOutcome({ entry: { liveAtUpload: "" }, pendingView: null, decision: s.profileMediaDecisions.banner, live: s.settings.profile.banner || "" }))
      .toEqual({ outcome: "refused" });
    expect(h.persona.profiledata.pfp).toBe(OLD);
  });
});

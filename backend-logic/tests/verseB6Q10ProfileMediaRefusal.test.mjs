// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
/**
 * VERSE-B6, approved Main change "owner Q10 21 Oct": profile media.
 *
 * The REAL `updateProfile` handler runs the real `admitProfileSlotFile` →
 * `uploadToBucket` → `stageMediaUpload` → `uploadBytes` → byte inspector and
 * image-decode worker. Only the profile read, the media-admission tables, the
 * account-lifecycle RPC and the private bucket lookup are doubled. A mislabeled
 * image must answer the shared definite refusal (400 invalid_media_bytes,
 * reason content_inspection) and change nothing: no stage, no admission, no
 * profile write. Before the stage fix it escaped untyped (a 500).
 *
 * Run: npx vitest run tests/verseB6Q10ProfileMediaRefusal.test.mjs
 */
import { beforeEach, expect, test, vi } from "vitest";
import sharp from "sharp";

const h = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-q10-profile.env";
  process.env.SUPABASE_URL = "https://storage.b6-q10.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-q10-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.b6-q10.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6-q10-reference-secret";
  return { calls: [], profileWrites: 0, admissions: 0 };
});

vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/models/identityModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  findUserProfile: vi.fn(async () => ({ user_id: 7, bio: "fixture", profile_picture: null, banner_picture: null, background_image: null })),
  editUserProfile: vi.fn(async () => { h.profileWrites += 1; return true; }),
}));
vi.mock("../shared/mediaAdmission.js", async (importOriginal) => ({
  ...(await importOriginal()),
  assertMediaAdmissionReady: vi.fn(async () => "enforce"),
}));
vi.mock("../roraArch/models/mediaAdmissionModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  latestAdmissions: vi.fn(async () => new Map()),
  admitSlotMedia: vi.fn(async () => { h.admissions += 1; return null; }),
}));
vi.mock("../shared/supabaseAdmin.js", () => ({
  supabaseAdmin: {
    rpc: async (name) => { h.calls.push(`rpc:${name}`); return name === "account_is_hidden" ? { data: false, error: null } : { data: null, error: new Error(`unexpected ${name}`) }; },
    storage: {
      getBucket: async () => { h.calls.push("getBucket"); return { data: { public: false }, error: null }; },
      from: () => ({ upload: async () => { h.calls.push("upload"); return { error: new Error("unexpected upload") }; } }),
    },
  },
}));

const { updateProfile } = await import("../roraArch/services/identityService.js");

function response() {
  const res = { statusCode: 200, body: undefined, headers: {}, headersSent: false };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; res.headersSent = true; return res; };
  res.set = (name, value) => { res.headers[String(name).toLowerCase()] = value; return res; };
  return res;
}
const request = (pfp) => ({
  session: { user: { id: 7, username: "fixture" } },
  body: {},
  files: { pfp: [pfp] },
});

beforeEach(() => { h.calls.length = 0; h.profileWrites = 0; h.admissions = 0; });

test("owner Q10: a mislabeled profile picture is a typed 400 invalid_media_bytes (content_inspection); nothing is staged or written", async () => {
  const res = response();
  await updateProfile(request({ buffer: Buffer.from("isolated"), mimetype: "image/png", originalname: "bad.png", size: 8 }), res);
  expect(res.statusCode).toBe(400);
  expect(res.body).toEqual({ code: "invalid_media_bytes", message: expect.any(String), reason: "content_inspection" });
  expect(res.headers["retry-after"]).toBeUndefined();
  // The lifecycle check runs first; the bytes are refused before any bucket, stage or upload.
  expect(h.calls).toEqual(["rpc:account_is_hidden"]);
  expect(h.admissions).toBe(0);
  expect(h.profileWrites).toBe(0);
});

test("control: an undecodable PNG is still the decoder's invalid_media_bytes (no inspection reason)", async () => {
  const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("not really a png body")]);
  const res = response();
  await updateProfile(request({ buffer: bytes, mimetype: "image/png", originalname: "broken.png", size: bytes.length }), res);
  expect(res.statusCode).toBe(400);
  expect(res.body).toEqual({ code: "invalid_media_bytes", message: expect.any(String) });
  expect(h.admissions).toBe(0);
  expect(h.profileWrites).toBe(0);
});

test("control: a genuine PNG passes byte preparation and reaches the private bucket check", async () => {
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#335577" } }).png().toBuffer();
  const res = response();
  await updateProfile(request({ buffer: png, mimetype: "image/png", originalname: "fine.png", size: png.length }), res);
  // The isolated registry refuses the reservation, so the answer is the typed
  // transient; what matters is that the bytes were accepted and staging began.
  expect(h.calls).toEqual(["rpc:account_is_hidden", "getBucket", "rpc:reserve_media_upload_v1"]);
  expect(res.statusCode).toBe(503);
  expect(res.body.code).toBe("media_upload_transient");
  expect(h.profileWrites).toBe(0);
});

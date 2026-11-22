// REFINEMENT List 03 part 3: GET /me answered the SESSION copy of the account (req.session.user), written at sign-in
// and by that device's own profile update. A held picture is published later by the release worker, so the A16's dock
// kept the old picture after a relaunch; a change made on another device never reached a session at all.
// Fix: validateSessionUser refreshes the copy from the live rows whenever it re-reads the account (every /me), so /me
// and everything built from req.session.user carries the current picture, banner, background and names.
// Real: the /me route (mainController), validateSessionUser and the media projection. Faked: the two row reads.
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ account: null, profile: null, profileError: null }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../roraArch/models/identityModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  findUserById: async () => h.account,
  liveIdentityProfile: async () => { if (h.profileError) throw h.profileError; return h.profile; },
}));
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
process.env.RORA_MEDIA_REFERENCE_SECRET = "list03-me-live-secret-0123456789abcdef";
const ref = await import("../mediaArch/mediaReference.js");
ref.resetMediaReferenceKeys();
const { default: express } = await import("express");
const { default: request } = await import("supertest");
const { default: mainController } = await import("../roraArch/mainController.js");

const OLD = ref.mediaUrlForObject({ bucket: "rora-media", objectKey: "users/28/pfp/2abbdad4-35f1-4c80-9b5c-639d9f38f225.jpg" });
const NEW = ref.mediaUrlForObject({ bucket: "rora-media", objectKey: "users/28/pfp/7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5.jpg" });
const BANNER = ref.mediaUrlForObject({ bucket: "rora-media", objectKey: "users/28/banner/1780859999999-7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5.jpg" });
const BG = ref.mediaUrlForObject({ bucket: "rora-media", objectKey: "users/28/background/1780859999999-7f0e2d1c-3b4a-4c5d-8e6f-708192a3b4c5.jpg" });

let session;
const app = express();
app.use((req, _res, next) => { req.session = session; next(); });
app.use("/rora/main", mainController);

beforeEach(() => {
  h.profileError = null;
  h.account = { id: 28, username: "account28", name: "Account 28", birth_date: "2000-01-01", eligibility_review_required: false };
  h.profile = { profile_picture: OLD, banner_picture: null, background_image: null };
  // The session as sign-in (or this device's own upload, while the new picture was held) left it.
  session = { user: { id: 28, username: "account28", name: "Account 28", pfp: OLD, banner: null }, save: (cb) => cb?.() };
});

it("a picture held, then published: the very next /me has the new URL (and the session copy is refreshed)", async () => {
  const before = await request(app).get("/rora/main/me").expect(200);
  expect(before.body.user.pfp).toBe(OLD);
  // The release worker publishes the held picture: the live row changes; no session is told.
  h.profile = { profile_picture: NEW, banner_picture: BANNER, background_image: BG };
  const after = await request(app).get("/rora/main/me").expect(200);
  console.log("L03 /me after publish:", after.body.user.pfp === NEW ? "new URL" : "OLD URL");
  expect(after.body.user.pfp).toBe(NEW);
  expect(after.body.user.banner).toBe(BANNER);
  expect(after.body.user.backgroundImage).toBe(BG);
  expect(session.user.pfp).toBe(NEW);                     // replies built from req.session.user now carry it too
});

it("a display name or username changed elsewhere reaches /me too", async () => {
  h.account = { ...h.account, name: "Renamed", username: "account28b" };
  const r = await request(app).get("/rora/main/me").expect(200);
  expect(r.body.user).toMatchObject({ name: "Renamed", username: "account28b" });
});

it("unchanged values leave the session untouched; a failed profile read keeps the session's copy and still signs in", async () => {
  await request(app).get("/rora/main/me").expect(200);        // the first read fills in what sign-in left out
  const snapshot = JSON.stringify(session.user);
  await request(app).get("/rora/main/me").expect(200);
  expect(JSON.stringify(session.user)).toBe(snapshot);
  h.profileError = Object.assign(new Error("read failed"), { code: "57014" });
  const r = await request(app).get("/rora/main/me").expect(200);
  expect(r.body.user.pfp).toBe(OLD);
});

it("nothing here decides access: a missing account is still a 401", async () => {
  h.account = null;
  await request(app).get("/rora/main/me").expect(401);
});

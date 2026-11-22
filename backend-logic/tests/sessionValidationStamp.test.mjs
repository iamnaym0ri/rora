// REDIS SESSION SPEED-UPS (owner, 22 Nov 2026): validateSessionUser's 15 s "validated a moment ago" stamp lives in
// the process, not in the session. In the session it changed the session every 15 s, and express-session saved the
// whole session to Postgres each time (about two of every three session writes, live). Same window, same answers.
// Real: sessionGuard. Faked: the account and profile reads.
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ reads: 0, user: null }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../roraArch/models/identityModel.js", () => ({
  findUserById: async () => { h.reads += 1; return h.user; },
  liveIdentityProfile: async () => ({ profile_picture: null, banner_picture: null, background_image: null }),
}));
vi.mock("../roraArch/contracts/ageRepresentation.js", () => ({ readAgeStatus: () => ({ valid: true }) }));
vi.mock("../roraArch/contracts/profileDefaults.js", () => ({ resolveProfilePicture: () => "default.png" }));
const { validateSessionUser, clearSessionUser } = await import("../roraArch/contracts/sessionGuard.js");

const sessionFor = (id) => ({ user: { id, username: `u${id}`, name: null, pfp: "default.png", banner: null, backgroundImage: null, birthdayRequired: false, eligibilityReviewRequired: false } });
let n = 0;
const reqFor = (id, sessionID = `sid-${(n += 1)}`) => ({ sessionID, session: sessionFor(id) });

beforeEach(() => { h.reads = 0; h.user = { id: 28, username: "u28", name: null, eligibility_review_required: false }; vi.useRealTimers(); });

it("validates once per 15 s per session without modifying the session (no session write)", async () => {
  const req = reqFor(28);
  const before = JSON.stringify(req.session);
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("cache");
  expect((await validateSessionUser({ ...req, session: req.session }, null, { useCache: true })).source).toBe("cache");
  expect(h.reads).toBe(1);
  expect(JSON.stringify(req.session)).toBe(before);
  expect(Object.keys(req.session).some((k) => k.startsWith("_validated"))).toBe(false);
});

it("the stamp is per session id and per account: another session, or the same session on another account, validates again", async () => {
  const req = reqFor(28);
  await validateSessionUser(req, null, { useCache: true });
  expect((await validateSessionUser(reqFor(28), null, { useCache: true })).source).toBe("db");
  h.user = { id: 30, username: "u30", name: null, eligibility_review_required: false };
  expect((await validateSessionUser({ sessionID: req.sessionID, session: sessionFor(30) }, null, { useCache: true })).source).toBe("db");
});

it("expires after the window, and useCache:false always reads", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const req = reqFor(28);
  await validateSessionUser(req, null, { useCache: true });
  vi.setSystemTime(Date.now() + 15_001);
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
  expect((await validateSessionUser(req, null, { useCache: false })).source).toBe("db");
  expect(h.reads).toBe(3);
});

it("a missing account is still refused at once (and its stamp is cleared)", async () => {
  const req = reqFor(28);
  req.session.destroy = (cb) => cb();
  await validateSessionUser(req, null, { useCache: true });
  h.user = null;
  expect((await validateSessionUser(req, null, { useCache: false })).ok).toBe(false);
  h.user = { id: 28, username: "u28", name: null, eligibility_review_required: false };
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
});

it("clearSessionUser drops the stamp; a session written before the move loses its old fields only there", async () => {
  const req = reqFor(28);
  Object.assign(req.session, { _validatedUserId: 28, _validatedUserAt: Date.now(), _validatedUserExists: true });
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db"); // the old in-session stamp is not read
  req.session.destroy = (cb) => cb();
  await clearSessionUser(req, null);
  expect(req.session._validatedUserAt).toBeUndefined();
  req.session.user = sessionFor(28).user;
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
});

it("a request without a session id never uses or leaves a stamp", async () => {
  const req = { session: sessionFor(28) };
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
  expect((await validateSessionUser(req, null, { useCache: true })).source).toBe("db");
});

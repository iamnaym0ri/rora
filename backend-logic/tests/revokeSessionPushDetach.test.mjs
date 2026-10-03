/**
 * Ending ONE session from the account-security page detaches the push
 * installation that session registered — and only that one (contract r5 §8).
 *
 * The SQL side (session_ref written on registration, detach by ref, revision
 * bump) is rehearsed on the current-schema restore in
 * tests/r2MigrationRehearsal.restore.mjs; this proves the route wiring.
 *
 * Run: npx vitest run tests/revokeSessionPushDetach.test.mjs
 */
import { beforeEach, expect, test, vi } from "vitest";

const detachForSessionRefs = vi.fn(async () => 1);
const detachAllForUser = vi.fn(async () => 0);
const deleteSessionForUser = vi.fn(async () => true);

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../pushArch/pushInstallationModel.js", () => ({ detachForSessionRefs, detachAllForUser }));
vi.mock("../roraArch/models/sessionModel.js", () => ({ deleteSessionForUser, deleteOtherSessionsForUser: vi.fn(async () => 2), listSessionsForUser: vi.fn(async () => []) }));

const { revokeSession } = await import("../roraArch/services/accountSecurityService.js");
const { sessionRowKey } = await import("../roraArch/services/protectedSessionStore.js");

function res() {
  const out = { statusCode: 200, body: undefined };
  out.status = (code) => { out.statusCode = code; return out; };
  out.json = (body) => { out.body = body; return out; };
  return out;
}

beforeEach(() => { detachForSessionRefs.mockClear(); detachAllForUser.mockClear(); deleteSessionForUser.mockClear(); deleteSessionForUser.mockResolvedValue(true); });

test("revoking another session detaches the device that session registered, by either key form", async () => {
  const response = res();
  await revokeSession({ session: { user: { id: 30 } }, sessionID: "current-session", params: { sessionId: "stored-key-of-the-phone-session" } }, response);
  expect(response.statusCode).toBe(200);
  expect(detachForSessionRefs).toHaveBeenCalledOnce();
  expect(detachForSessionRefs).toHaveBeenCalledWith({
    userId: 30,
    sessionRefs: ["stored-key-of-the-phone-session", sessionRowKey("stored-key-of-the-phone-session")],
    reason: "session_revoked",
  });
  expect(detachAllForUser).not.toHaveBeenCalled();
});

test("a session that no longer exists detaches nothing", async () => {
  deleteSessionForUser.mockResolvedValue(false);
  const response = res();
  await revokeSession({ session: { user: { id: 30 } }, sessionID: "current-session", params: { sessionId: "gone" } }, response);
  expect(response.statusCode).toBe(404);
  expect(detachForSessionRefs).not.toHaveBeenCalled();
});

test("a detach failure does not fail the revoke", async () => {
  detachForSessionRefs.mockRejectedValueOnce(Object.assign(new Error("down"), { code: "08006" }));
  const response = res();
  await revokeSession({ session: { user: { id: 30 } }, sessionID: "current-session", params: { sessionId: "phone" } }, response);
  expect(response.statusCode).toBe(200);
});

test("the session in use cannot be revoked here (that is Log Out)", async () => {
  const response = res();
  await revokeSession({ session: { user: { id: 30 } }, sessionID: "current-session", params: { sessionId: "current-session" } }, response);
  expect(response.statusCode).toBe(400);
  expect(detachForSessionRefs).not.toHaveBeenCalled();
});

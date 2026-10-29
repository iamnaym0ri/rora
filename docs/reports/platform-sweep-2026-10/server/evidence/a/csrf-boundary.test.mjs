// PLATFORM-SWEEP iMac cross-check §3.1: isolated boundary proof of the ordinary API's CSRF
// double-submit (backend-logic/middlewares/csrfDoubleSubmit.js, mounted at server.js:500 with
// the server's real exemption list). No network, no database.
//   cd backend-logic && node --test <this file>
import assert from "node:assert/strict";
import { test } from "node:test";
import csrfDoubleSubmit from "../../../../../../backend-logic/middlewares/csrfDoubleSubmit.js";

const EXEMPT = ["/calls/webhook", "/auth/google/callback", "/auth/discord/callback", "/rora/main/csrf", "/p/", "/waitlist", "/verses/internal/"];
const mw = csrfDoubleSubmit(EXEMPT);
function run({ method = "POST", path = "/rora/main/content/create", cookie, header } = {}) {
  let status = null, nexted = false, cookieSet = false;
  const req = { method, path, cookies: cookie ? { "XSRF-TOKEN": cookie } : {}, get: (h) => (h === "x-csrf-token" ? header : undefined) };
  const res = { status(s) { status = s; return this; }, json() { return this; }, cookie() { cookieSet = true; } };
  mw(req, res, () => { nexted = true; });
  return { status, nexted, cookieSet };
}
const T = "a".repeat(43);

test("unsafe method without the header is refused 403", () => assert.equal(run({ cookie: T }).status, 403));
test("unsafe method without the cookie is refused 403", () => assert.equal(run({ header: T }).status, 403));
test("mismatched cookie and header are refused 403", () => assert.equal(run({ cookie: T, header: "b".repeat(43) }).status, 403));
test("matching cookie and header pass", () => assert.equal(run({ cookie: T, header: T }).nexted, true));
for (const method of ["PUT", "PATCH", "DELETE"]) test(`${method} is enforced too`, () => assert.equal(run({ method }).status, 403));
test("safe method passes and mints a cookie", () => { const r = run({ method: "GET" }); assert.equal(r.nexted, true); assert.equal(r.cookieSet, true); });
test("Apple form_post callback is exempt by EXACT path only", () => {
  assert.equal(run({ path: "/rora/main/auth/apple/callback" }).nexted, true);
  assert.equal(run({ path: "/rora/main/auth/apple/callbackX" }).status, 403);
});
test("listed exemptions pass (bearer/provider/portal/public routes)", () => {
  for (const p of ["/verses/internal/aesthetics/name", "/p/auth/login", "/waitlist", "/rora/main/csrf"]) assert.equal(run({ path: p }).nexted, true, p);
});
test("a Main or Verse mutation is not exempt", () => {
  for (const p of ["/rora/main/messages/send", "/verses/12/posts", "/rora/main/account/delete"]) assert.equal(run({ path: p }).status, 403, p);
});

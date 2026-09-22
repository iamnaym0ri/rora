/**
 * Phase 2 transport and account-boundary evidence, over real HTTP.
 *
 * Run against an isolated staging API with synthetic data only. It asserts
 * boundary behaviour; it never creates or mutates a real account, and it never
 * prints a cookie value, token or secret.
 *
 *   node docs/mobile/staging/phase2-transport.mjs http://rora-p2-api:5000
 *
 * Exit code 1 if any check fails.
 */

const base = process.argv[2] || "http://127.0.0.1:5000";
const SITE = process.env.PHASE2_SITE_ORIGIN || "https://mobile-trial.invalid";

const results = [];
let failures = 0;

function check(name, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  results.push({ name, ok, detail });
  process.stdout.write(`${ok ? "  ok  " : "FAIL  "}${name}${detail ? ` — ${detail}` : ""}\n`);
}

const call = async (path, init = {}) => {
  const response = await fetch(`${base}${path}`, { redirect: "manual", ...init });
  let body = null;
  try { body = await response.json(); } catch { /* not every response is JSON */ }
  return { response, body };
};

/** Set-Cookie attributes for one cookie name, without its value. */
function cookieAttributes(response, name) {
  const raw = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  const line = raw.find((entry) => entry.startsWith(`${name}=`));
  if (!line) return null;
  return line.split(";").slice(1).map((part) => part.trim().toLowerCase());
}

console.log(`Phase 2 transport evidence against ${base}\n`);

// ─── 1. The CSRF cookie is usable in a WebView ──────────────────────
{
  const { response } = await call("/rora/main/csrf");
  check("CSRF endpoint answers", response.status === 200, `HTTP ${response.status}`);

  const attrs = cookieAttributes(response, "XSRF-TOKEN");
  check("CSRF cookie is issued", Array.isArray(attrs));
  if (attrs) {
    const sameSiteNone = attrs.includes("samesite=none");
    const secure = attrs.includes("secure");
    check("CSRF cookie is SameSite=None", sameSiteNone, attrs.join("; "));
    // The Phase 2 repair. SameSite=None without Secure is discarded by every
    // current browser, which broke every unsafe mutation on this tier.
    check("CSRF cookie carries Secure alongside SameSite=None", !sameSiteNone || secure, attrs.join("; "));
    check("CSRF cookie stays readable by the client", !attrs.includes("httponly"));
  }
}

// ─── 2. Exact-origin CORS, including the WebView origins ────────────
for (const [origin, expected, label] of [
  ["capacitor://localhost", true, "iOS WebView origin is allowed on this tier"],
  ["https://localhost", true, "Android WebView origin is allowed on this tier"],
  ["https://evil.example", false, "an unknown origin receives no CORS grant"],
  ["null", false, "a null origin receives no CORS grant"],
]) {
  const { response } = await call("/rora/main/csrf", { headers: { Origin: origin } });
  const allow = response.headers.get("access-control-allow-origin");
  check(label, expected ? allow === origin : allow === null, `allow-origin=${allow ?? "none"}`);
  if (expected) {
    check(`${origin} is granted credentials`, response.headers.get("access-control-allow-credentials") === "true");
  }
}

// ─── 3. Protected reads stay closed to an anonymous caller ──────────
{
  const { response, body } = await call("/rora/main/me");
  check("/me refuses an anonymous caller", response.status === 401, `HTTP ${response.status}`);
  check("/me names why", body?.code === "not_authenticated" || body?.code === "session_user_missing", `code=${body?.code}`);
}

// ─── 4. CSRF is enforced on unsafe methods ──────────────────────────
{
  const { response, body } = await call("/rora/main/account/deletion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: "other" }),
  });
  check("an unsafe write with no CSRF token is refused", response.status === 403, `HTTP ${response.status}`);
  check("the refusal is a CSRF refusal", body?.code === "csrf_invalid", `code=${body?.code}`);
}

// ─── 5. Deletion re-authentication is not an open door ──────────────
{
  const { response } = await call("/rora/main/account/deletion/reauth", { method: "POST" });
  // CSRF first, then auth. Either way it must never be 200 for a stranger.
  check("deletion re-auth refuses an unauthenticated caller", response.status === 403 || response.status === 401, `HTTP ${response.status}`);
}

// ─── 6. A declared client capability grants nothing ─────────────────
{
  const forged = "platform=ios; app=9.9.9+1; contract=1; caps=admin,owner,service_role,editorial_journal";
  const { response, body } = await call("/rora/main/me", { headers: { "X-Rora-Client": forged } });
  check("a forged capability header still cannot read /me", response.status === 401, `HTTP ${response.status}`);
  check("and changes nothing about the answer", body?.code === "not_authenticated" || body?.code === "session_user_missing", `code=${body?.code}`);

  const overlong = `platform=ios; caps=${"a".repeat(900)}`;
  const { response: big } = await call("/rora/main/me", { headers: { "X-Rora-Client": overlong } });
  check("an over-long client header is ignored, not fatal", big.status === 401, `HTTP ${big.status}`);
}

// ─── 7. The handoff refuses what it does not implement ──────────────
{
  const attempt = async (intent) => {
    const csrf = await call("/rora/main/csrf");
    const token = csrf.body?.token;
    const cookies = (typeof csrf.response.headers.getSetCookie === "function"
      ? csrf.response.headers.getSetCookie()
      : [csrf.response.headers.get("set-cookie")].filter(Boolean))
      .map((line) => line.split(";")[0]).join("; ");
    return call("/rora/main/mobile-trial/attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token, Cookie: cookies },
      body: JSON.stringify({
        challenge: "A".repeat(43), state: "B".repeat(43), provider: "google", intent,
      }),
    });
  };

  const connect = await attempt("connect");
  check("an unimplemented handoff intent is refused", connect.response.status >= 400, `HTTP ${connect.response.status}`);
  check("and is named, not silently dropped", connect.body?.code === "mobile_intent_unsupported", `code=${connect.body?.code}`);

  // Asserted on a response that actually reached the handoff router. A request
  // rejected earlier by CSRF never gets there, so checking that one would prove
  // nothing about this surface.
  check(
    "handoff responses are private and uncached",
    String(connect.response.headers.get("cache-control") || "").includes("no-store"),
    connect.response.headers.get("cache-control") || "none",
  );
  check("handoff responses send no referrer", connect.response.headers.get("referrer-policy") === "no-referrer");

  // A signup attempt from an app session that never screened a birthday must
  // not start: the age gate is the thing the browser leg would inherit.
  const signup = await attempt("signup");
  check("a signup attempt from an unscreened app session is refused", signup.response.status >= 400, `HTTP ${signup.response.status}`);
  check(
    "and is refused on eligibility, not on something else",
    signup.body?.code === "eligibility_required" || signup.body?.code === "eligibility_review_required",
    `code=${signup.body?.code}`,
  );
}

console.log(`\n${results.length - failures}/${results.length} checks passed, ${failures} failed`);
console.log(JSON.stringify({ base, site: SITE, passed: results.length - failures, failed: failures, checks: results }, null, 2));
process.exit(failures ? 1 : 0);

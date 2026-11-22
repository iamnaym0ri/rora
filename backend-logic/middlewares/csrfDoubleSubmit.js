import crypto from "crypto";

const COOKIE_NAME = "XSRF-TOKEN";
const LEGACY_COOKIE_NAME = "csrf_token";
const HEADER_NAME = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function generateToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function cookieOptions() {
  const allowInsecureLocalCookies = String(process.env.ALLOW_INSECURE_LOCAL_COOKIES || "").trim() === "1";
  // `secure` is tied to the SAME flag as `sameSite`, exactly as the session
  // cookie does it (server.js). SameSite=None without Secure is rejected
  // outright by every current browser, so deriving `secure` from NODE_ENV
  // instead meant a non-production HTTPS deployment — the mobile trial tier —
  // issued a cookie the WebView threw away, failing every unsafe mutation
  // while the session cookie survived. The two flags cannot disagree.
  return {
    sameSite: allowInsecureLocalCookies ? "lax" : "none",
    secure: !allowInsecureLocalCookies,
    path: "/",
    httpOnly: false,
  };
}

// ─── Session-bound token (REFINEMENT List 02 follow-up 2) ──────────────────
// Before: every mint (the app calls GET /rora/main/csrf at each launch) set a
// fresh random token, so the cookie jar changed per launch and every private
// media answer (`Vary: Cookie`) missed the device cache after a cold start.
// After: for a signed-in session the token is derived from the session itself,
// HMAC(key from SESSION_SECRET, session id | user id). The same session gets the
// same token on every launch; a new session id or user (sign-in, sign-out,
// account switch: each regenerates the session) gets a new one. A signed-out
// request still gets a random token. Enforcement below is unchanged: an unsafe
// method needs the header to equal the cookie (timing-safe). The token is no
// easier to learn: deriving it needs the HttpOnly session id and the server
// secret, and a mint replaces any other value a cookie holds (no fixation).
const BINDING_LABEL = "rora.csrf.session-binding.v1";

function bindingKey(secret = process.env.SESSION_SECRET) {
  const material = String(secret || "").trim();
  return material ? crypto.createHmac("sha256", material).update(BINDING_LABEL).digest() : null;
}

/** The token for this signed-in session, or null (signed out, or no key). */
export function sessionCsrfToken(req, { secret } = {}) {
  const sessionId = req?.sessionID || req?.session?.id || null;
  const userId = req?.session?.user?.id;
  const key = bindingKey(secret);
  if (!key || !sessionId || userId == null || String(userId) === "") return null;
  return `s1.${crypto.createHmac("sha256", key).update(`${sessionId}|${userId}`).digest("base64url")}`;
}

/**
 * Mint the CSRF cookie and return the token value: this session's token when
 * signed in (re-set only when the cookie holds anything else), otherwise a
 * fresh random one.
 */
export function mintCsrfToken(req, res) {
  const bound = sessionCsrfToken(req);
  if (bound) {
    if (readCsrfCookie(req) !== bound) res.cookie(COOKIE_NAME, bound, cookieOptions());
    return bound;
  }
  const token = generateToken();
  res.cookie(COOKIE_NAME, token, cookieOptions());
  return token;
}

function readCsrfCookie(req) {
  const cookies = req.cookies || {};
  return cookies[COOKIE_NAME] || cookies[LEGACY_COOKIE_NAME] || "";
}

/**
 * Provider callbacks that arrive as a CROSS-SITE POST and therefore cannot
 * carry our header, whatever the caller does.
 *
 * Sign in with Apple is the only one. Asking Apple for the `name` or `email`
 * scope obliges it to use `response_mode=form_post`, so Apple finishes the
 * round trip by auto-submitting an HTML form from appleid.apple.com to this
 * path. There is no JavaScript of ours anywhere in that navigation, so there
 * is no opportunity to attach `x-csrf-token`. Double-submit cannot be
 * satisfied here by any correct client, only by none.
 *
 * WHAT PROTECTS THE ROUTE INSTEAD, and why this is not a hole:
 *
 *   - Every Apple callback verifies a single-use `state` held in the caller's
 *     own session (roraArch/contracts/oauthStateStore.js): 32 random bytes,
 *     compared with timingSafeEqual, expiring in 15 minutes, and bound to the
 *     signed-in account when the round trip is a link rather than a sign-in.
 *     A forged cross-site POST cannot know a victim's state, so it is refused
 *     before anything is exchanged.
 *   - The `id_token` Apple returns carries a per-attempt `nonce` that is also
 *     compared against the session. A token captured from somewhere else does
 *     not verify here.
 *
 * That is the same protection the Google and Discord callbacks rely on. Those
 * two are GET, which this middleware treats as a safe method, so they are
 * already unguarded by double-submit — Apple is not being given a weaker
 * position than the providers already live, only an explicitly stated one.
 *
 * Matched by EXACT path. A `startsWith` entry here could be widened by a
 * crafted suffix; this cannot.
 */
const CROSS_SITE_PROVIDER_CALLBACKS = Object.freeze([
  "/rora/main/auth/apple/callback",
]);

/**
 * CSRF Double-Submit Cookie middleware.
 *
 * @param {string[]} exemptPatterns - substrings; if req.path includes any, skip check
 */
export default function csrfDoubleSubmit(exemptPatterns = []) {
  return (req, res, next) => {
    // Skip exempt paths
    if (exemptPatterns.some((p) => req.path === p || req.path.startsWith(p))) {
      return next();
    }
    if (CROSS_SITE_PROVIDER_CALLBACKS.includes(req.path)) {
      return next();
    }

    // Safe methods: ensure cookie exists, but don't enforce
    if (SAFE_METHODS.has(req.method)) {
      if (!readCsrfCookie(req)) {
        mintCsrfToken(req, res);
      }
      return next();
    }

    // State-changing methods: validate double-submit
    const cookieVal = readCsrfCookie(req);
    const headerVal = req.get(HEADER_NAME) || "";

    if (!cookieVal || !headerVal) {
      return res.status(403).json({
        code: "csrf_invalid",
        message: "CSRF token missing or invalid",
      });
    }

    // Timing-safe comparison (buffers must be same length)
    const cookieBuf = Buffer.from(cookieVal);
    const headerBuf = Buffer.from(headerVal);

    if (
      cookieBuf.length !== headerBuf.length ||
      !crypto.timingSafeEqual(cookieBuf, headerBuf)
    ) {
      return res.status(403).json({
        code: "csrf_invalid",
        message: "CSRF token missing or invalid",
      });
    }

    next();
  };
}

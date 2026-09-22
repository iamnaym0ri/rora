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

/**
 * Mint (or refresh) the CSRF cookie and return the token value.
 */
export function mintCsrfToken(req, res) {
  const token = generateToken();
  res.cookie(COOKIE_NAME, token, cookieOptions());
  return token;
}

function readCsrfCookie(req) {
  const cookies = req.cookies || {};
  return cookies[COOKIE_NAME] || cookies[LEGACY_COOKIE_NAME] || "";
}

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

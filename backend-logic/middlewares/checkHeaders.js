import crypto from "crypto";

function timingSafeMatch(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default function checkHeaders(req, res, next) {
  const expectedKey = String(process.env.INTERNAL_API_KEY || "").trim();
  if (!expectedKey) {
    console.error("[checkHeaders] INTERNAL_API_KEY missing; rejecting internal route access.");
    return res.status(503).json({ message: "Internal auth unavailable", code: "internal_auth_unavailable" });
  }

  const presentedKey = String(req.headers["x-internal-key"] || "").trim();
  if (!timingSafeMatch(presentedKey, expectedKey)) {
    console.warn(
      `[checkHeaders] Unauthorized internal access attempt method=${req.method} path=${req.originalUrl || req.url}`
    );
    return res.status(401).json({ message: "Forbidden", code: "internal_auth_failed" });
  }

  next();
}

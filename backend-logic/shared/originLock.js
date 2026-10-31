/**
 * G-0 / PS-SEC-INFRA-047 (owner Part 4 §5): lock the API origin behind
 * Cloudflare. Railway's edge still answers api.rorasocial.com directly, so a
 * caller can skip Cloudflare and forge the location headers the country and
 * state gates read. A Cloudflare Transform Rule adds ORIGIN_LOCK_HEADER with a
 * secret value to every proxied request; this middleware refuses any request
 * that does not carry it, compared in constant time, and removes the header
 * before anything else sees it.
 *
 * Inert until the owner sets RORA_ORIGIN_LOCK_SECRET (Railway) together with
 * the Cloudflare rule (release step). Exempt:
 *   - GET/HEAD /health: Railway's healthcheck reaches the container directly;
 *   - /internal/*: bearer-authenticated non-browser interfaces (the in-process
 *     observer on loopback, the connector poller, the audience service), some
 *     of which call over Railway's private network; none reads location.
 * The secret is never logged or echoed.
 */
import crypto from "node:crypto";
import { logger } from "./logger.js";

export const ORIGIN_LOCK_ENV = "RORA_ORIGIN_LOCK_SECRET";
export const ORIGIN_LOCK_HEADER = "x-rora-origin-auth";
export const ORIGIN_LOCK_MIN_LENGTH = 32;

const digest = (value) => crypto.createHash("sha256").update(String(value), "utf8").digest();

export function originLockSecret(env = process.env) {
  const value = typeof env[ORIGIN_LOCK_ENV] === "string" ? env[ORIGIN_LOCK_ENV].trim() : "";
  return value || null;
}

export function originLockExempt(req) {
  const path = String(req.path || "");
  if ((req.method === "GET" || req.method === "HEAD") && path === "/health") return true;
  return path.startsWith("/internal/");
}

export function createOriginLock({ env = process.env } = {}) {
  const secret = originLockSecret(env);
  if (!secret) {
    return function originLockInert(req, _res, next) {
      delete req.headers[ORIGIN_LOCK_HEADER];
      next();
    };
  }
  if (secret.length < ORIGIN_LOCK_MIN_LENGTH) {
    logger.warn({ context: "originLock", minLength: ORIGIN_LOCK_MIN_LENGTH }, "Origin lock secret is shorter than the minimum; it is enforced anyway");
  }
  const expected = digest(secret);
  return function originLock(req, res, next) {
    const supplied = req.headers[ORIGIN_LOCK_HEADER];
    delete req.headers[ORIGIN_LOCK_HEADER];
    if (originLockExempt(req)) return next();
    if (typeof supplied === "string" && crypto.timingSafeEqual(digest(supplied.trim()), expected)) return next();
    return res.status(403).json({ ok: false, code: "origin_not_allowed", message: "Forbidden." });
  };
}

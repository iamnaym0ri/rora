/**
 * PS-OPS-API-057 (owner C4): the minimum supported app version. A declared
 * iOS or Android build (X-Rora-Client, installedClient.js) below its
 * platform's minimum gets a stable 426 update_required on every /rora/main
 * and /verses request, before authentication; the web app (no declaration,
 * or no known platform) is never gated. The version decides compatibility
 * only, never authorization. Contract: docs/reports/platform-sweep-2026-10/
 * server/contracts/app-version-contract.json.
 */
import fs from "node:fs";

export const appVersionPolicy = Object.freeze(JSON.parse(fs.readFileSync(new URL("./appVersionPolicy.json", import.meta.url), "utf8")));
export const UPDATE_REQUIRED = "update_required";
export const UPDATE_MESSAGE = "Update Rora to keep using it.";
const GATED_PLATFORMS = new Set(["ios", "android"]);
const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})(?:\+(\d{1,9}))?$/;

/** "1.4.0+212" → { parts: [1, 4, 0], build: 212 } (build null when not named); null when malformed. */
export function parseMinimum(value) {
  const match = typeof value === "string" ? VERSION.exec(value.trim()) : null;
  return match ? { parts: [Number(match[1]), Number(match[2]), Number(match[3])], build: match[4] == null ? null : Number(match[4]) } : null;
}

/**
 * Is this declared client below the platform minimum? Major, minor, patch;
 * the build only when the minimum names one (a client build that is not a
 * number then counts as below). A declared mobile client without a readable
 * version counts as below once a minimum exists (fail closed).
 */
export function belowMinimum(client, minimumValue) {
  const minimum = parseMinimum(minimumValue);
  if (!minimum) return false;
  const version = typeof client?.appVersion === "string" ? client.appVersion.split(".").map(Number) : null;
  if (!version || version.length !== 3 || version.some((n) => !Number.isInteger(n))) return true;
  for (let i = 0; i < 3; i += 1) {
    if (version[i] !== minimum.parts[i]) return version[i] < minimum.parts[i];
  }
  if (minimum.build == null) return false;
  const build = /^\d{1,9}$/.test(String(client?.build ?? "")) ? Number(client.build) : null;
  return build == null || build < minimum.build;
}

/** The 426 body for this client, or null when it may proceed. */
export function updateRequirement(client, policy = appVersionPolicy) {
  if (!client?.declared || !GATED_PLATFORMS.has(client.platform)) return null;
  const entry = policy[client.platform] || {};
  if (!belowMinimum(client, entry.minimumVersion)) return null;
  return { ok: false, code: UPDATE_REQUIRED, platform: client.platform, minimumVersion: entry.minimumVersion, storeUrl: entry.storeUrl ?? null, message: UPDATE_MESSAGE };
}

const EXEMPT = new Set(["GET /rora/main/app/version-policy", "GET /rora/main/legal/catalog", "POST /rora/main/logout"]);

/** Express middleware, after installedClientMiddleware and before sessions. */
export function createAppVersionGate({ policy = appVersionPolicy } = {}) {
  return function appVersionGate(req, res, next) {
    const path = String(req.path || "");
    if (!(path === "/rora/main" || path.startsWith("/rora/main/") || path === "/verses" || path.startsWith("/verses/"))) return next();
    if (EXEMPT.has(`${req.method === "HEAD" ? "GET" : req.method} ${path}`)) return next();
    const requirement = updateRequirement(req.installedClient, policy);
    if (!requirement) return next();
    res.set("Cache-Control", "no-store");
    return res.status(426).json(requirement);
  };
}

/** GET /rora/main/app/version-policy?platform=ios|android */
export function versionPolicyProbe(req, res, { policy = appVersionPolicy } = {}) {
  const client = req.installedClient;
  const requested = String(req.query?.platform || "").trim().toLowerCase();
  const platform = GATED_PLATFORMS.has(requested) ? requested : (client?.declared && GATED_PLATFORMS.has(client.platform) ? client.platform : null);
  if (!platform) return res.status(400).json({ ok: false, code: "invalid_platform", message: "platform must be ios or android." });
  const entry = policy[platform] || {};
  const updateRequired = Boolean(client?.declared && client.platform === platform && updateRequirement(client, policy));
  // Computed from the request's own header: private, and varies with it.
  res.set("Cache-Control", "private, max-age=300");
  res.set("Vary", "X-Rora-Client");
  return res.status(200).json({ ok: true, platform, minimumVersion: entry.minimumVersion ?? null, storeUrl: entry.storeUrl ?? null, updateRequired });
}

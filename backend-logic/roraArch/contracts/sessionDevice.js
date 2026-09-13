/**
 * Session device identity — what a person sees when they ask "who is logged
 * into my account?"
 *
 * Rora Main had no answer to that question. Sessions live in a Postgres
 * `session` table (connect-pg-simple) and every live row already carried
 * `sess.user.id`, so they were always listable — there was simply no surface
 * and no way to end one. A user who suspected someone else was signed in had
 * no recourse short of changing their password, which also did not exist.
 *
 * The stored row carries only `sid`, `sess` and `expire`, so a listing built
 * from it alone would read "session a3f9…, expires Tuesday" — true, and
 * useless for deciding whether it is yours. This stamps a small, non-sensitive
 * descriptor into the session at sign-in so the listing can say something a
 * person can actually recognise.
 *
 * DELIBERATELY NOT STORED: full user-agent strings and precise IPs. The label
 * is a coarse bucket ("Chrome on Windows") and the address is truncated to its
 * network prefix. It is enough to recognise your own devices, and not a
 * tracking record — a settings page is not a reason to start keeping one.
 */

import { sessionRowKey } from "../services/protectedSessionStore.js";

const BROWSERS = [
  // Order matters: Edge and Opera both claim Chrome, Chrome claims Safari.
  [/\bEdg[eA]?\//i, "Edge"],
  [/\bOPR\/|\bOpera\//i, "Opera"],
  [/\bSamsungBrowser\//i, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//i, "Firefox"],
  [/\bCriOS\//i, "Chrome"],
  [/\bChrome\//i, "Chrome"],
  [/\bSafari\//i, "Safari"],
];

const PLATFORMS = [
  [/\biPhone\b/i, "iPhone"],
  [/\biPad\b/i, "iPad"],
  [/\bAndroid\b/i, "Android"],
  [/\bWindows\b/i, "Windows"],
  [/\bMac OS X\b|\bMacintosh\b/i, "macOS"],
  [/\bCrOS\b/i, "ChromeOS"],
  [/\bLinux\b/i, "Linux"],
];

function matchFirst(table, value) {
  for (const [pattern, label] of table) {
    if (pattern.test(value)) return label;
  }
  return null;
}

/**
 * A short, recognisable label. Never the raw user-agent.
 * @returns {string} e.g. "Chrome on Windows", "Safari on iPhone", "Unknown device"
 */
export function describeUserAgent(userAgent) {
  const value = String(userAgent || "").trim();
  if (!value) return "Unknown device";

  const browser = matchFirst(BROWSERS, value);
  const platform = matchFirst(PLATFORMS, value);

  if (browser && platform) return `${browser} on ${platform}`;
  if (browser) return browser;
  if (platform) return platform;
  return "Unknown device";
}

/**
 * Coarsen an address to its network prefix — /24 for IPv4, /48 for IPv6.
 *
 * Enough to tell "this is my home network" from "this is not", without
 * retaining an address that identifies a person's exact connection.
 */
export function coarsenAddress(address) {
  const raw = String(address || "").split(",")[0].trim();
  if (!raw) return null;

  const v4 = raw.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.x`;

  if (raw.includes(":")) {
    const groups = raw.split(":").filter(Boolean).slice(0, 3);
    if (groups.length === 0) return null;
    return `${groups.join(":")}::x`;
  }

  return null;
}

/**
 * Build the descriptor stamped into `req.session.device` at sign-in.
 */
export function buildSessionDevice(req) {
  return {
    label: describeUserAgent(req?.headers?.["user-agent"]),
    network: coarsenAddress(req?.ip || req?.headers?.["x-forwarded-for"]),
    signedInAt: new Date().toISOString(),
  };
}

/**
 * Stamp the descriptor onto a session that has just been established.
 *
 * Call AFTER `req.session.user = ...` and before `persistSession(req)`, so the
 * descriptor is written in the same round trip as the session itself.
 */
export function stampSessionDevice(req) {
  if (!req?.session) return;
  req.session.device = buildSessionDevice(req);
}

/**
 * Project a stored session row for the settings list.
 *
 * `current` marks the row the request is being made from — a person must be
 * able to tell which one they are about to end.
 */
export function projectSessionRow(row, currentSid) {
  const device = row?.sess?.device || {};
  return {
    // `row.sid` is the STORED key — a hash of the session id for rows the
    // protected store wrote, the raw id for a legacy row. The request only
    // knows its raw id, so "current" is true for either representation.
    id: row.sid,
    current: row.sid === currentSid || row.sid === sessionRowKey(currentSid),
    label: String(device.label || "Unknown device"),
    network: device.network || null,
    // Sessions that predate device stamping have no signedInAt. Saying so is
    // better than inventing a time from the expiry.
    signedInAt: device.signedInAt || null,
    lastActiveAt: row?.sess?.lastActivity
      ? new Date(Number(row.sess.lastActivity)).toISOString()
      : null,
    expiresAt: row.expire ? new Date(row.expire).toISOString() : null,
  };
}

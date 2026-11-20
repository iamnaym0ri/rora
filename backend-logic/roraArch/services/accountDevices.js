/**
 * Release 2.2.19k S3 (owner brief J1–J5): the account switch, "exactly like Instagram's".
 *
 * ─── THE MODEL ─────────────────────────────────────────────────────────────
 *
 * Always on (owner, 19 Nov). A device holds ONE credential: the httpOnly cookie
 * `rora_device` (32 random bytes, base64url; Secure, SameSite=None, Path=/,
 * 400 days, re-issued every time the server reads it, so it lives exactly as
 * long as the device's `last_seen_at`). The server keeps only its SHA-256
 * (`account_devices`, migration 64), and deletes the device 400 days after it
 * was last seen, or as soon as it holds no account. Every
 * account that completes a FULL sign-in on that device (password + second
 * factor, OAuth, sign-up, the mobile browser handoff) is LINKED to it
 * (`account_device_links`); the link's id is the opaque `accountKey` the client
 * sees, never a user id. At most 5 live links per device, held by the database
 * under a per-device lock: a 6th sign-in still signs in, it is just not linked.
 *
 * A switch moves this device's session to another linked account without a
 * password. It is a sign-in minus the password, so it re-checks everything a
 * sign-in checks that a request does not (`switchDeviceAccount`): the device
 * credential, a live link, an unchanged security stamp (password hash + two-
 * factor state at link time; a change revokes the link and answers 409), no
 * ban or suspension, not dormant, not pending deletion, the region decision.
 * Legal, age, eligibility review and parent time limits stay where they are for
 * every session: `requireAuth` on the next request. Then the session rotates
 * exactly as a sign-in rotates it, and the old session's realtime streams end.
 *
 * Nothing here is ever the only gate, and nothing here fails a sign-in:
 * linking is best-effort after the sign-in has succeeded, and every read the
 * switch depends on fails closed.
 *
 * ─── WHERE A LINK ENDS ─────────────────────────────────────────────────────
 *
 * DELETED (the row, with its push secondary bindings):
 *   - logout of the account on this device, and its removal from the device;
 *   - a fresh sign-in on this device after a security revocation (the old row);
 *   - its device's deletion (no account left, or 400 days unseen), and the
 *     account's erasure.
 * MARKED (a security revocation; listed `signInRequired: true` on that device
 *   until the person removes the account or signs in to it there again):
 *   - ending the session from the account-security page (that session's device);
 *   - "log out of all" (every device but the one acting, whose session stays);
 *   - a password change or reset, two-factor on or off, a ban or suspension, a
 *     deletion request, a deactivation (every device, the acting one included);
 *   - the switch itself, when the stamp no longer matches.
 * A marked link detaches its push secondary bindings in the same transaction
 * (database trigger).
 */
import crypto from "node:crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { isTwoFactorEnabled } from "../contracts/twoFactor.js";

// Loaded when first needed, not at import: the sign-in modules import this file
// for its hooks, and must not pull the identity, settings and media graph in
// with it (their own test doubles stand in for parts of that graph).
const lazy = {
  identityModel: () => import("../models/identityModel.js"),
  settingsModel: () => import("../models/settingsModel.js"),
  sessionGuard: () => import("../contracts/sessionGuard.js"),
  profileDefaults: () => import("../contracts/profileDefaults.js"),
  mediaProjection: () => import("../../mediaArch/mediaProjection.js"),
  realtimeSessions: () => import("../../realtimeArch/realtimeSessions.js"),
};
async function projectMedia(value) {
  return (await lazy.mediaProjection()).projectMediaDeep(value);
}

export const DEVICE_COOKIE = "rora_device";
export const DEVICE_ACCOUNT_CAP = 5;
// Chrome caps a cookie's lifetime at 400 days; re-issued on every use, so an
// active device never reaches it.
export const DEVICE_COOKIE_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;
export const LINKED_VIA = Object.freeze(["login", "2fa", "oauth", "signup", "handoff", "session"]);
export const SWITCH_LIMITS = Object.freeze({
  devicePerMinute: 10,
  devicePerHour: 60,
  accountPerHour: 30,
});

const CREDENTIAL_SHAPE = /^[A-Za-z0-9_-]{43}$/;
const ACCOUNT_KEY_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAMP_DOMAIN = "rora.account-device.stamp.v1";
const DEVICE_MEMO = Symbol("rora.accountDevice");

// ─── The credential and the stamp (pure) ────────────────────────────────────

export function newDeviceCredential() {
  return crypto.randomBytes(32).toString("base64url");
}

export function deviceCredentialHash(credential) {
  return crypto.createHash("sha256").update(String(credential), "utf8").digest("hex");
}

/**
 * What a link remembers about the account's own security when it was made: the
 * password hash and whether a second factor was on. A password change or reset,
 * or turning two-factor on or off, gives a different stamp, and a switch into
 * that account then needs a fresh sign-in. Kept server-side only.
 */
export function securityStamp({ userId, passwordHash, twoFactorEnabled }) {
  return crypto.createHash("sha256")
    .update(`${STAMP_DOMAIN}|${Number(userId)}|${String(passwordHash ?? "")}|${twoFactorEnabled ? 1 : 0}`, "utf8")
    .digest("hex");
}

function stampsEqual(a, b) {
  const left = Buffer.from(String(a || ""), "utf8");
  const right = Buffer.from(String(b || ""), "utf8");
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

export function parseAccountKey(value) {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ACCOUNT_KEY_SHAPE.test(text) ? text : null;
}

/** Same Secure/SameSite as the session cookie, so the two always travel together. */
export function deviceCookieOptions(sessionCookie = null) {
  const insecure = String(process.env.ALLOW_INSECURE_LOCAL_COOKIES || "").trim() === "1";
  const sameSite = sessionCookie?.sameSite ?? (insecure ? "lax" : "none");
  const secure = typeof sessionCookie?.secure === "boolean" ? sessionCookie.secure : !insecure;
  return { httpOnly: true, secure, sameSite, path: "/" };
}

export function readDeviceCredential(req) {
  const value = req?.cookies?.[DEVICE_COOKIE];
  return typeof value === "string" && CREDENTIAL_SHAPE.test(value) ? value : null;
}

function setDeviceCookie(req, credential) {
  const res = req?.res;
  if (!res || typeof res.cookie !== "function" || res.headersSent) return;
  res.cookie(DEVICE_COOKIE, credential, { ...deviceCookieOptions(req.session?.cookie), maxAge: DEVICE_COOKIE_MAX_AGE_MS });
}

function clearDeviceCookie(req) {
  const res = req?.res;
  if (!res || typeof res.clearCookie !== "function" || res.headersSent) return;
  res.clearCookie(DEVICE_COOKIE, deviceCookieOptions(req.session?.cookie));
}

// ─── The database (migration 64), through its functions only ───────────────

export function isAccountDeviceStoreMissing(error) {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || "").toLowerCase();
  return code === "PGRST202" || code === "42883" || code === "42P01" || code === "PGRST205"
    || ((message.includes("account_device") || message.includes("push_installation_accounts"))
      && (message.includes("does not exist") || message.includes("could not find")));
}

/**
 * The migration 64 functions, on a PostgREST client (`client.rpc`). Exported so
 * the disposable-PostgreSQL proof drives this exact code.
 */
export function makeAccountDeviceStore({ client }) {
  async function call(fn, args) {
    const { data, error } = await client.rpc(fn, args);
    if (error) {
      throw Object.assign(new Error(String(error.message || `${fn} failed`)), { code: error.code ?? null, details: error.details ?? null });
    }
    return data;
  }
  const one = (data) => (Array.isArray(data) ? data[0] ?? null : data ?? null);
  return {
    issue: async (hash) => one(await call("account_device_issue_v1", { p_credential_hash: hash })),
    resolve: async (hash) => one(await call("account_device_resolve_v1", { p_credential_hash: hash })),
    link: async ({ deviceId, userId, via, stamp }) => one(await call("account_device_link_v1", {
      p_device: deviceId, p_user: Number(userId), p_via: via, p_stamp: stamp,
    })),
    list: async (deviceId) => {
      const rows = await call("account_device_links_v1", { p_device: deviceId });
      return Array.isArray(rows) ? rows : rows ? [rows] : [];
    },
    revokeLink: async ({ deviceId, linkId, reason }) => one(await call("account_device_link_revoke_v1", {
      p_device: deviceId, p_link: linkId, p_reason: reason,
    })),
    end: async ({ deviceId, userId, reason }) => one(await call("account_device_end_v1", {
      p_device: deviceId, p_user: Number(userId), p_reason: reason,
    })),
    revokeAccount: async ({ userId, reason, keepDeviceId = null }) => Number(one(await call("account_device_revoke_account_v1", {
      p_user: Number(userId), p_reason: reason, p_keep_device: keepDeviceId,
    })) || 0),
    prune: async () => Number(one(await call("account_device_prune_v1", {})) || 0),
    use: async ({ deviceId, linkId }) => one(await call("account_device_link_use_v1", { p_device: deviceId, p_link: linkId })) === true,
    syncPush: async ({ installationId, deviceId, userId }) => one(await call("push_installation_accounts_sync_v1", {
      p_installation: installationId, p_device: deviceId, p_user: Number(userId),
    })),
  };
}

let configuredStore = null;
let defaultStore = null;
/** The store this process uses. `setAccountDeviceStore` is the seam proofs and tests use; it answers a restore. */
export function accountDeviceStore() {
  return configuredStore || (defaultStore ||= makeAccountDeviceStore({ client: supabase }));
}
export function setAccountDeviceStore(store) {
  const previous = configuredStore;
  configuredStore = store || null;
  return () => { configuredStore = previous; };
}

let missingLoggedAt = 0;
function noteFailure(error, context, message) {
  if (isAccountDeviceStoreMissing(error)) {
    // Before migration 64 is applied every call answers "missing": say so once
    // a minute, not on every sign-in.
    if (Date.now() - missingLoggedAt > 60_000) {
      missingLoggedAt = Date.now();
      logger.warn({ context, code: error?.code || null }, "Account device links are not installed (migration 64); single-account behaviour");
    }
    return;
  }
  logger.warn({ context, code: error?.code || error?.name || null }, message);
}

// ─── This request's device ──────────────────────────────────────────────────

/**
 * The device this request's cookie names, if it exists and was seen within 400
 * days (memoised per request). Reading it moves the device's `last_seen_at`
 * and re-issues the cookie for another 400 days, so the cookie and the row
 * expire together; a cookie that names no device any more is cleared. Throws
 * on a store failure.
 */
export async function currentDevice(req, store = accountDeviceStore()) {
  if (req && req[DEVICE_MEMO] !== undefined) return req[DEVICE_MEMO];
  const credential = readDeviceCredential(req);
  let device = null;
  if (credential) {
    const id = await store.resolve(deviceCredentialHash(credential));
    if (id) {
      device = { id: String(id), credential, issued: false };
      setDeviceCookie(req, credential);
    } else {
      // The device is gone (no account left on it, an erased account, 400 days unseen): the cookie goes too.
      clearDeviceCookie(req);
    }
  }
  if (req) req[DEVICE_MEMO] = device;
  return device;
}

/** This request's device, issuing a new credential (and cookie) when it has none. Throws on a store failure. */
export async function ensureDevice(req, store = accountDeviceStore()) {
  const existing = await currentDevice(req, store);
  if (existing) return existing;
  const credential = newDeviceCredential();
  const id = await store.issue(deviceCredentialHash(credential));
  if (!id) throw Object.assign(new Error("account_device_not_issued"), { code: "account_device_not_issued" });
  const device = { id: String(id), credential, issued: true };
  req[DEVICE_MEMO] = device;
  setDeviceCookie(req, credential);
  return device;
}

/**
 * Called by every sign-in path (and the switch) while the new session is being
 * established, before it is saved: resolves this request's device (it never
 * issues one; linking does) and records its id in the session, so ending this
 * one session later (account security page) can end this device's link too.
 * Never throws; null without a device.
 */
export async function prepareSessionDevice(req, { store = accountDeviceStore() } = {}) {
  try {
    const device = await currentDevice(req, store);
    if (device && req.session) req.session.accountDeviceId = device.id;
    return device;
  } catch (error) {
    noteFailure(error, "accountDevices.prepare", "This sign-in could not prepare its device; the sign-in stands");
    return null;
  }
}

// ─── Accounts, stamps and gates ─────────────────────────────────────────────

async function readStamp(userId, { userRow = null, deps = defaultDeps } = {}) {
  const row = userRow && Object.prototype.hasOwnProperty.call(userRow, "password") ? userRow : await deps.findUser(userId);
  if (!row) return null;
  const settings = await deps.settingsRow(userId);
  return securityStamp({ userId, passwordHash: row.password, twoFactorEnabled: isTwoFactorEnabled(settings?.settings) });
}

/**
 * The ban/suspension a sign-in refuses on (`moderation_subject_state`, subject
 * `user_profile`), read-only: an expired suspension is not a block (the next
 * request lifts it, as requireAuth does). Throws when it cannot be read.
 */
export async function readAccountBlock(userId, db = supabase) {
  const { data, error } = await db
    .from("moderation_subject_state")
    .select("visibility_state, metadata")
    .eq("subject_type", "user_profile")
    .eq("subject_id", String(userId))
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.visibility_state !== "removed") return null;
  const meta = row.metadata || {};
  if (meta.ban_type === "suspension" && meta.suspended_until) {
    if (new Date(meta.suspended_until) <= new Date()) return null;
    return { code: "account_suspended", message: "That account has been suspended.", suspended_until: meta.suspended_until, appeal_eligible: true };
  }
  return { code: "account_banned", message: "That account has been permanently banned.", appeal_eligible: false };
}

async function defaultRegion(req, userId) {
  const { signInRegionDecision } = await import("./regionGateService.js");
  return signInRegionDecision(req, userId);
}

async function defaultDeactivation(userId) {
  const { resolveDeactivationForLogin } = await import("./accountLifecycleService.js");
  try {
    return await resolveDeactivationForLogin(userId);
  } catch (error) {
    const code = String(error?.code || "").toUpperCase();
    const message = String(error?.message || "").toLowerCase();
    // The same staged-deploy allowance login makes; anything else fails closed.
    if (code === "42P01" || code === "PGRST205" || message.includes("account_deactivation_requests")) return null;
    throw error;
  }
}

async function defaultPendingDeletion(userId) {
  const { getAccountLifecycle } = await import("../models/lifecycleVisibility.js");
  return getAccountLifecycle(userId);
}

async function defaultLoadAccounts(userIds, db = supabase) {
  const ids = [...new Set(userIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!ids.length) return new Map();
  const [users, profiles, settings] = await Promise.all([
    db.from("rora").select("id, username, name, password").in("id", ids),
    db.from("user_profiles").select("user_id, profile_picture").in("user_id", ids),
    db.from("rora_main_settings").select("user_id, settings").in("user_id", ids),
  ]);
  for (const result of [users, profiles, settings]) if (result.error) throw result.error;
  const out = new Map();
  for (const row of users.data || []) {
    out.set(Number(row.id), { id: Number(row.id), username: row.username, name: row.name || "", password: row.password, pfp: null, twoFactor: false });
  }
  for (const row of profiles.data || []) {
    const account = out.get(Number(row.user_id));
    if (account) account.pfp = row.profile_picture ?? null;
  }
  for (const row of settings.data || []) {
    const account = out.get(Number(row.user_id));
    if (account) account.twoFactor = isTwoFactorEnabled(row.settings);
  }
  return out;
}

async function defaultLoadSessionUser(userId) {
  const { loadSessionUserForId } = await import("./identityService.js");
  return loadSessionUserForId(userId);
}

async function defaultRotate(req, sessionUser) {
  const { rotateSignedInSession } = await import("./identityService.js");
  return rotateSignedInSession(req, sessionUser);
}

// 2.2.19n S1 (N12–N14): each account's unread counts in the account sheet. notifications = its inbox activity (no
// DMs, unreadInboxV2().activity); messages = its unread MESSAGES that alert (Main DMs without closed or muted threads,
// plus Look Into), the same number its Messages button shows (unread-summary messageCount). A part that cannot be
// read within UNREAD_TIMEOUT_MS is 0 (logged), never a failed list.
const UNREAD_TIMEOUT_MS = 2500;
export const ACCOUNT_LIST_LIMIT = Object.freeze({ windowSec: 60, limit: 40 });
function withinTime(promise, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error(`${label} timed out`), { code: "UNREAD_TIMEOUT" })), UNREAD_TIMEOUT_MS); }),
  ]).finally(() => clearTimeout(timer));
}
const countOr0 = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
};
let unreadModules = null;
const loadUnreadModules = () => (unreadModules ||= Promise.all([
  import("./inboxConversationService.js"),
  import("./messagingService.js"),
]).catch((error) => { unreadModules = null; throw error; }));
async function defaultUnread(userId) {
  const [{ unreadInboxV2 }, { unreadAlertMessageCount }] = await loadUnreadModules();
  const [inbox, messages] = await Promise.allSettled([
    withinTime(unreadInboxV2(userId), "inbox"),
    withinTime(unreadAlertMessageCount(userId), "messages"),
  ]);
  for (const [part, result] of [["notifications", inbox], ["messages", messages]]) {
    if (result.status === "rejected") {
      logger.warn({ context: "accountDevices.unread", part, code: result.reason?.code || result.reason?.name || null }, "An account's unread count could not be read; shown as 0");
    }
  }
  return {
    notifications: inbox.status === "fulfilled" ? countOr0(inbox.value?.activity) : 0,
    messages: messages.status === "fulfilled" ? countOr0(messages.value) : 0,
  };
}

/** Everything the routes reach outside this file, so a test can replace any of it. */
export const defaultDeps = Object.freeze({
  store: () => accountDeviceStore(),
  rateLimit: (opts) => rateLimitKeyed(opts),
  loadAccounts: (ids) => defaultLoadAccounts(ids),
  loadSessionUser: (userId) => defaultLoadSessionUser(userId),
  findUser: async (userId) => (await lazy.identityModel()).findUserById(userId),
  settingsRow: async (userId) => (await lazy.settingsModel()).getSettingsRow(Number(userId)),
  accountBlock: (userId) => readAccountBlock(userId),
  pendingDeletion: (userId) => defaultPendingDeletion(userId),
  deactivation: (userId) => defaultDeactivation(userId),
  region: (req, userId) => defaultRegion(req, userId),
  rotate: (req, sessionUser) => defaultRotate(req, sessionUser),
  startSession: async (req, sessionUser) => (await import("./identityService.js")).startSessionAfterSignOut(req, sessionUser),
  unread: (userId) => defaultUnread(userId),
  endStreams: async (args) => (await lazy.realtimeSessions()).endSessionStreams(args),
  validateSession: async (req, res) => (await lazy.sessionGuard()).validateSessionUser(req, res, { useCache: true }),
  profilePicture: async (value) => (await lazy.profileDefaults()).resolveProfilePicture(value),
});
const depsWith = (overrides) => ({ ...defaultDeps, ...(overrides || {}) });

// ─── Linking (every full sign-in path) ──────────────────────────────────────

/**
 * Link the account that just completed a FULL sign-in to this device. Called
 * after every gate of that sign-in has passed and its session exists. Never
 * throws and never fails the sign-in: answers `{ linked, linkId?, reason? }`.
 * A banned or suspended account is never linked; a device at the cap is left
 * as it is (DEVICE_FULL).
 */
export async function linkSignedInAccount(req, args, overrides = null) {
  const result = await linkSignedInAccountOnce(req, args, overrides);
  // 2.2.19n S3: the sign-in's answer says what happened to this device's list ("deviceLink"), so a full device is
  // shown ("This phone already has 5 accounts") instead of a silent no-op.
  if (req && typeof req === "object") req.accountDeviceLink = deviceLinkOutcome(result);
  return result;
}

/** 2.2.19n S3: "linked" | "full" | "failed" for a linkSignedInAccount result. */
export function deviceLinkOutcome(result) {
  if (result?.linked) return "linked";
  return result?.reason === "DEVICE_FULL" ? "full" : "failed";
}

/** 2.2.19n S3: `{ deviceLink }` for a sign-in or sign-up answer, when this request linked (or tried to). */
export function deviceLinkField(req) {
  const value = req?.accountDeviceLink;
  return value === "linked" || value === "full" || value === "failed" ? { deviceLink: value } : {};
}

async function linkSignedInAccountOnce(req, { userId = null, userRow = null, via }, overrides = null) {
  const deps = depsWith(overrides);
  const id = Number(userId ?? userRow?.id ?? req?.session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0 || !LINKED_VIA.includes(via)) return { linked: false, reason: "invalid" };
  try {
    if (await deps.accountBlock(id)) return { linked: false, reason: "restricted" };
    const stamp = await readStamp(id, { userRow, deps });
    if (!stamp) return { linked: false, reason: "account_missing" };
    const store = deps.store();
    const device = await ensureDevice(req, store);
    const result = await store.link({ deviceId: device.id, userId: id, via, stamp });
    if (!result?.ok) {
      if (result?.code === "DEVICE_FULL") logger.info({ context: "accountDevices.link", via }, "Signed in on a device already holding 5 accounts; not linked");
      // A credential issued for this sign-in that links nothing is not kept (the database deletes the empty device).
      if (device.issued) clearDeviceCookie(req);
      return { linked: false, reason: result?.code || "refused" };
    }
    if (req.session && req.session.user && Number(req.session.user.id) === id) req.session.accountDeviceId = device.id;
    return { linked: true, linkId: String(result.link_id), created: result.created === true };
  } catch (error) {
    noteFailure(error, "accountDevices.link", "The sign-in stands; this device did not link the account");
    return { linked: false, reason: "unavailable" };
  }
}

// ─── Revocation hooks ───────────────────────────────────────────────────────

async function twice(work) {
  try { return await work(); } catch (first) {
    if (isAccountDeviceStoreMissing(first)) throw first;
    return work();
  }
}

/**
 * End an account's links on every device, except `keepDeviceId` (the device the
 * owner acted from, whose session stays signed in). Tried twice; never throws.
 * Answers how many links ended, or null when it could not be done.
 */
export async function revokeAccountLinks(userId, reason, { keepDeviceId = null, store = accountDeviceStore() } = {}) {
  const id = Number(userId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  try {
    return await twice(() => store.revokeAccount({ userId: id, reason, keepDeviceId }));
  } catch (error) {
    if (isAccountDeviceStoreMissing(error)) { noteFailure(error, "accountDevices.revokeAccount"); return null; }
    logger.error({ context: "accountDevices.revokeAccount", reason, code: error?.code || null, userId: id },
      "Account links could not be revoked; a switch into this account still re-checks its stamp and gates");
    return null;
  }
}

/** End one device's live link for one account (a revoked session's device). Never throws. */
export async function endAccountOnDevice({ deviceId, userId, reason }, { store = accountDeviceStore() } = {}) {
  if (typeof deviceId !== "string" || !deviceId || !Number.isSafeInteger(Number(userId))) return null;
  try {
    return await twice(() => store.end({ deviceId, userId: Number(userId), reason }));
  } catch (error) {
    if (isAccountDeviceStoreMissing(error)) { noteFailure(error, "accountDevices.endOnDevice"); return null; }
    logger.error({ context: "accountDevices.endOnDevice", reason, code: error?.code || null }, "A device link could not be ended");
    return null;
  }
}

/**
 * Logout of `userId` on THIS device: that account's rows on this device are
 * deleted (and its push secondary bindings with them). When the device is left
 * with no account, the device row is deleted and the cookie cleared. Never
 * throws.
 */
export async function endThisDeviceLink(req, { userId, reason = "logout", sessionDeviceId = null }, { store = accountDeviceStore() } = {}) {
  try {
    const device = await currentDevice(req, store);
    // Without a readable cookie, the device the session itself was established
    // on (recorded at sign-in) is the one this sign-out belongs to.
    const deviceId = device?.id ?? (typeof sessionDeviceId === "string" && sessionDeviceId ? sessionDeviceId : null);
    if (!deviceId) return null;
    const result = await twice(() => store.end({ deviceId, userId: Number(userId), reason }));
    if (result?.device_revoked && device) clearDeviceCookie(req);
    return result;
  } catch (error) {
    if (isAccountDeviceStoreMissing(error)) { noteFailure(error, "accountDevices.endThisDevice"); return null; }
    logger.error({ context: "accountDevices.endThisDevice", reason, code: error?.code || null },
      "This device's link could not be ended at sign-out");
    return null;
  }
}

/**
 * A password or sign-in security change (password change, two-factor on or
 * off): the account's link is marked on EVERY device, the one the change was
 * made from included, so every device asks for a fresh sign-in before it can
 * switch to the account again (privacy notice r16). The session the change
 * was made in stays signed in. Never throws.
 */
export async function securityChangedHere(req, userId, reason, { store = accountDeviceStore() } = {}) {
  return revokeAccountLinks(Number(userId), reason, { store });
}

/** "Log out of all": every other device's link ends; this one's stays. Never throws. */
export async function revokeOtherDeviceLinks(req, userId, reason = "sessions_revoked", { store = accountDeviceStore() } = {}) {
  let device = null;
  try { device = await currentDevice(req, store); } catch (error) { noteFailure(error, "accountDevices.revokeOthers", "This device could not be read; every device's link ends"); }
  return revokeAccountLinks(userId, reason, { keepDeviceId: device?.id ?? null, store });
}

// ─── Push secondary bindings (registration) ─────────────────────────────────

/**
 * After a successful push registration by this request's (active) account:
 * every other live link on this device is bound to the installation, and any
 * binding that no longer belongs (the active account itself, an account no
 * longer linked here) is detached. A request with no device detaches them all.
 * A one-account device changes nothing. Never throws.
 */
export async function syncInstallationAccounts(req, { installationId, userId }, { store = accountDeviceStore() } = {}) {
  if (typeof installationId !== "string" || !installationId) return null;
  try {
    const device = await currentDevice(req, store);
    return await store.syncPush({ installationId, deviceId: device?.id ?? null, userId: Number(userId) });
  } catch (error) {
    noteFailure(error, "accountDevices.syncPush", "Push secondary bindings were not refreshed; the active account's binding stands");
    return null;
  }
}

// ─── The routes ─────────────────────────────────────────────────────────────

const MESSAGES = Object.freeze({
  UNAUTHORIZED: { error: "Unauthorized", userMessage: "Sign in to switch accounts." },
  ACCOUNT_NOT_ON_DEVICE: { error: "That account is not on this device.", userMessage: "That account isn't on this device anymore." },
  SIGN_IN_REQUIRED: { error: "Sign in to that account again.", userMessage: "Sign in to that account again to switch to it." },
  RATE_LIMITED: { error: "Too many account switches.", userMessage: "Too many switches. Try again in a minute." },
  ACCOUNTS_UNAVAILABLE: { error: "Switching accounts is not available.", userMessage: "Switching accounts isn't available yet." },
  ACCOUNTS_FAILED: { error: "Accounts could not be read.", userMessage: "Couldn't load your accounts. Try again." },
  SWITCH_FAILED: { error: "The switch did not complete.", userMessage: "Couldn't switch accounts. Try again." },
});

function refuse(res, status, code, extra = {}) {
  const base = MESSAGES[code] || {};
  return res.status(status).json({ ok: false, error: base.error || "Refused", code, userMessage: base.userMessage || "Something went wrong. Try again.", ...extra });
}

function storeFailure(res, error, context, fallbackCode = "ACCOUNTS_FAILED") {
  if (isAccountDeviceStoreMissing(error)) {
    noteFailure(error, context);
    return refuse(res, 501, "ACCOUNTS_UNAVAILABLE");
  }
  logger.error({ context, code: error?.code || error?.name || null }, "Account switch request failed");
  return refuse(res, 503, fallbackCode);
}

async function signedInUserId(req, res, deps) {
  const auth = await deps.validateSession(req, res);
  const id = Number(auth?.ok ? req.session?.user?.id : NaN);
  if (!auth?.ok || !Number.isSafeInteger(id) || id <= 0) {
    refuse(res, 401, "UNAUTHORIZED");
    return null;
  }
  return id;
}

const handle = (value) => String(value || "").replace(/^@/, "");

/**
 * GET /rora/main/auth/accounts →
 *   200 { ok, cap: 5, accounts: [{ accountKey, username, displayName, pfp, active, signInRequired,
 *         unread: { notifications, messages } }], full? }   (2.2.19n S1: unread; 40 per 60 s per account)
 * A signed-in session with no device credential gets one now, and its account
 * is linked from the session (it came from a full sign-in). A listed live link
 * whose stamp no longer matches is revoked here and shown `signInRequired`.
 */
export async function listDeviceAccounts(req, res, overrides = null) {
  const deps = depsWith(overrides);
  const me = await signedInUserId(req, res, deps);
  if (!me) return undefined;
  res.set?.("Cache-Control", "private, no-store");
  // 2.2.19n S1: the sheet polls (focus, every 60 s, every 10 s while open), and each list now reads counts.
  {
    const { allowed } = await deps.rateLimit({ key: `auth-accounts:${me}`, ...ACCOUNT_LIST_LIMIT });
    if (!allowed) return refuse(res, 429, "RATE_LIMITED", { error: "Too many account list reads.", userMessage: "Couldn't refresh your accounts. Try again in a moment." });
  }
  try {
    const store = deps.store();
    let device = await currentDevice(req, store);
    if (!device) {
      // No credential yet: the signed-in account is linked from its session (issuing the credential). An account
      // that cannot be linked (restricted, or the store refused) gets no credential and an empty list.
      await linkSignedInAccount(req, { userId: me, via: "session" }, { ...overrides, store: () => store });
      device = await currentDevice(req, store);
      if (!device) return res.status(200).json({ ok: true, cap: DEVICE_ACCOUNT_CAP, accounts: [] });
    }
    const rows = await store.list(device.id);
    const accounts = await deps.loadAccounts(rows.map((row) => row.user_id));
    const listed = [];
    for (const row of rows) {
      const userId = Number(row.user_id);
      const account = accounts.get(userId);
      if (!account) continue;
      let signInRequired = Boolean(row.revoked_at);
      if (!signInRequired) {
        const stamp = securityStamp({ userId, passwordHash: account.password, twoFactorEnabled: account.twoFactor });
        if (!stampsEqual(stamp, row.security_stamp)) {
          await store.revokeLink({ deviceId: device.id, linkId: String(row.link_id), reason: "security_changed" });
          signInRequired = true;
        }
      }
      listed.push({
        userId,
        linkedAt: Date.parse(row.linked_at) || 0,
        live: !row.revoked_at && !signInRequired,
        row: {
          accountKey: String(row.link_id),
          username: handle(account.username),
          displayName: String(account.name || ""),
          pfp: await deps.profilePicture(account.pfp),
          active: userId === me,
          signInRequired,
        },
      });
    }
    listed.sort((a, b) => Number(b.row.active) - Number(a.row.active) || a.linkedAt - b.linkedAt);
    const live = listed.filter((entry) => entry.live).length;
    // 2.2.19n S1: counts for every account, the active one included; "sign in again" accounts show 0s.
    await Promise.all(listed.map(async (entry) => {
      entry.row.unread = entry.row.signInRequired
        ? { notifications: 0, messages: 0 }
        : await Promise.resolve(deps.unread(entry.userId)).catch(() => ({ notifications: 0, messages: 0 }));
    }));
    return res.status(200).json(await projectMedia({
      ok: true,
      cap: DEVICE_ACCOUNT_CAP,
      accounts: listed.map((entry) => entry.row),
      ...(live >= DEVICE_ACCOUNT_CAP ? { full: true } : {}),
    }));
  } catch (error) {
    return storeFailure(res, error, "accountDevices.list");
  }
}

function gateRefusal(res, status, body, username) {
  const who = handle(username);
  const userMessage = {
    account_banned: who ? `@${who} has been permanently banned.` : "That account has been permanently banned.",
    account_suspended: who ? `@${who} is suspended.` : "That account is suspended.",
    account_deactivated: who ? `@${who} is deactivated for now.` : "That account is deactivated for now.",
    account_pending_deletion: who ? `@${who} is scheduled for deletion. Sign in to it to restore it.` : "That account is scheduled for deletion.",
  }[body.code] || String(body.message || "You can't switch to that account right now.");
  return res.status(status).json({ ok: false, error: String(body.message || "Refused"), ...body, userMessage });
}

/**
 * POST /rora/main/auth/accounts/switch { accountKey } → 200 { ok, user } (the /me user; the session id rotates).
 * 404 ACCOUNT_NOT_ON_DEVICE · 409 SIGN_IN_REQUIRED · 403 the gate's own code · 429 RATE_LIMITED.
 */
export async function switchDeviceAccount(req, res, overrides = null) {
  const deps = depsWith(overrides);
  const me = await signedInUserId(req, res, deps);
  if (!me) return undefined;
  res.set?.("Cache-Control", "private, no-store");
  const accountKey = parseAccountKey(req.body?.accountKey);
  if (!accountKey) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");

  let store;
  let device;
  try {
    store = deps.store();
    device = await currentDevice(req, store);
  } catch (error) {
    return storeFailure(res, error, "accountDevices.switch", "SWITCH_FAILED");
  }
  if (!device) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");

  // Per device before anything about any account is read, so a stolen
  // credential cannot sweep keys or targets quickly.
  for (const [key, windowSec, limit] of [
    [`account_switch:device:${device.id}`, 60, SWITCH_LIMITS.devicePerMinute],
    [`account_switch:device_hour:${device.id}`, 3600, SWITCH_LIMITS.devicePerHour],
  ]) {
    const { allowed } = await deps.rateLimit({ key, windowSec, limit });
    if (!allowed) return refuse(res, 429, "RATE_LIMITED");
  }

  let link;
  try {
    link = (await store.list(device.id)).find((row) => String(row.link_id).toLowerCase() === accountKey) || null;
  } catch (error) {
    return storeFailure(res, error, "accountDevices.switch", "SWITCH_FAILED");
  }
  if (!link) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");
  const targetId = Number(link.user_id);

  if (targetId === me) {
    // Already this account (a push for the active account, a double tap): nothing rotates.
    return res.status(200).json(await projectMedia({ ok: true, user: req.session.user }));
  }
  if (link.revoked_at) return refuse(res, 409, "SIGN_IN_REQUIRED", { reason: link.revoked_reason || "revoked" });

  {
    const { allowed } = await deps.rateLimit({ key: `account_switch:account:${targetId}`, windowSec: 3600, limit: SWITCH_LIMITS.accountPerHour });
    if (!allowed) return refuse(res, 429, "RATE_LIMITED");
  }

  let loaded;
  let username = "";
  try {
    loaded = await deps.loadSessionUser(targetId);
    if (!loaded?.userRow) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    username = loaded.userRow.username;

    // The link must still describe the account's own security. A changed
    // password or second factor means a fresh sign-in, never a switch.
    const settingsRow = await deps.settingsRow(targetId);
    const stamp = securityStamp({ userId: targetId, passwordHash: loaded.userRow.password, twoFactorEnabled: isTwoFactorEnabled(settingsRow?.settings) });
    if (!stampsEqual(stamp, link.security_stamp)) {
      await store.revokeLink({ deviceId: device.id, linkId: String(link.link_id), reason: "security_changed" });
      logger.info({ context: "accountDevices.switch", reason: "security_changed" }, "A switch found the account's password or second factor changed; the link is revoked");
      return refuse(res, 409, "SIGN_IN_REQUIRED", {
        reason: "security_changed",
        userMessage: username ? `Sign in to @${handle(username)} again to switch to it.` : MESSAGES.SIGN_IN_REQUIRED.userMessage,
      });
    }

    // A login minus the password: everything a sign-in refuses on that a request does not.
    const block = await deps.accountBlock(targetId);
    if (block) return gateRefusal(res, 403, block, username);
    const deactivation = await deps.deactivation(targetId);
    if (deactivation) {
      return gateRefusal(res, 403, { code: "account_deactivated", message: "That account is dormant.", reactivateAfter: deactivation.reactivateAfter }, username);
    }
    const lifecycle = await deps.pendingDeletion(targetId);
    if (lifecycle) {
      return gateRefusal(res, 403, { code: "account_pending_deletion", message: "That account is scheduled for deletion.", pendingDeletion: { status: lifecycle.status, purgeAfter: lifecycle.purge_after } }, username);
    }
    const region = await deps.region(req, targetId);
    if (region?.outcome === "refused") return gateRefusal(res, region.status || 403, { ...region.body }, username);
    if (region?.outcome === "unavailable") {
      return res.status(region.status || 503).json({ ok: false, error: "Account state unavailable", ...region.body, userMessage: "Couldn't switch accounts. Try again shortly." });
    }
    if (region?.outcome === "region_required") {
      // The state is declared only during a sign-in; the switch has no step for it.
      return refuse(res, 409, "SIGN_IN_REQUIRED", {
        reason: "region_required",
        userMessage: username ? `Sign in to @${handle(username)} to confirm your state.` : "Sign in to that account to confirm your state.",
      });
    }
  } catch (error) {
    if (isAccountDeviceStoreMissing(error)) return storeFailure(res, error, "accountDevices.switch", "SWITCH_FAILED");
    logger.error({ context: "accountDevices.switch", code: error?.code || error?.name || null }, "The switch could not check the account; nothing changed");
    return res.status(503).json({ ok: false, error: "Account state unavailable", code: "account_status_unavailable", userMessage: MESSAGES.SWITCH_FAILED.userMessage });
  }

  // Rotate exactly as a sign-in does. The old session's row is gone with the
  // regenerate; its realtime streams end now rather than at their next check.
  const previousSessionId = req.sessionID;
  try {
    await deps.rotate(req, loaded.sessionUser);
  } catch (error) {
    logger.error({ context: "accountDevices.switch", code: error?.code || error?.name || null }, "The session could not rotate; the switch did not happen");
    return refuse(res, 503, "SWITCH_FAILED");
  }
  await Promise.resolve(deps.endStreams({ userId: me, session: previousSessionId })).catch((error) => {
    logger.warn({ context: "accountDevices.switch", code: error?.code || null }, "The old session's streams were not ended now; their heartbeat ends them");
  });
  await store.use({ deviceId: device.id, linkId: String(link.link_id) }).catch((error) => noteFailure(error, "accountDevices.use", "Link use not recorded"));
  logger.info({ context: "accountDevices.switch", fromUserId: me, toUserId: targetId }, "Account switched on this device");
  return res.status(200).json(await projectMedia({ ok: true, user: req.session.user }));
}

// ─── Logout that switches (2.2.19n S2) ──────────────────────────────────────
// Owner, 20 Nov 2026: "if i log out of an account and there is atlease 1 account available to switch too then i will
// be automatically be switched over to it, not taken back to the login page".

/**
 * Before POST /logout { switchToNext: true } signs `userId` out: the account to switch to afterwards, or null. The
 * device's other live links, most recently used first; the first that passes every gate the switch route applies
 * (the security stamp, block, deactivation, pending deletion, region) is chosen. A link whose stamp changed is revoked
 * here, as the list and the switch do. Never throws: anything unreadable means no switch (a plain logout).
 */
export async function planLogoutSwitch(req, userId, overrides = null) {
  const deps = depsWith(overrides);
  const me = Number(userId);
  try {
    const store = deps.store();
    const device = await currentDevice(req, store);
    if (!device) return null;
    const links = (await store.list(device.id))
      .filter((row) => Number(row.user_id) !== me && !row.revoked_at)
      .sort((a, b) => (Date.parse(b.last_used_at) || 0) - (Date.parse(a.last_used_at) || 0)
        || (Date.parse(b.linked_at) || 0) - (Date.parse(a.linked_at) || 0));
    for (const link of links) {
      const targetId = Number(link.user_id);
      const loaded = await deps.loadSessionUser(targetId);
      if (!loaded?.userRow || !loaded.sessionUser) continue;
      const settingsRow = await deps.settingsRow(targetId);
      const stamp = securityStamp({ userId: targetId, passwordHash: loaded.userRow.password, twoFactorEnabled: isTwoFactorEnabled(settingsRow?.settings) });
      if (!stampsEqual(stamp, link.security_stamp)) {
        await store.revokeLink({ deviceId: device.id, linkId: String(link.link_id), reason: "security_changed" });
        continue;
      }
      if (await deps.accountBlock(targetId)) continue;
      if (await deps.deactivation(targetId)) continue;
      if (await deps.pendingDeletion(targetId)) continue;
      const region = await deps.region(req, targetId);
      if (region && region.outcome && region.outcome !== "allowed") continue;
      return { store, device, link, targetId, sessionUser: loaded.sessionUser, username: handle(loaded.userRow.username) };
    }
    return null;
  } catch (error) {
    if (isAccountDeviceStoreMissing(error)) noteFailure(error, "accountDevices.logoutSwitch");
    else logger.warn({ context: "accountDevices.logoutSwitch", code: error?.code || error?.name || null }, "The next account could not be checked; a plain logout follows");
    return null;
  }
}

/**
 * After this session signed out (its row and cookie gone): start the planned account's session on a fresh session id.
 * Answers { switched: true, account: { accountKey, username }, user } or { switched: false }. Never throws.
 */
export async function switchAfterLogout(req, plan, { fromUserId = null } = {}, overrides = null) {
  const deps = depsWith(overrides);
  if (!plan?.link || !plan.sessionUser) return { switched: false };
  try {
    await deps.startSession(req, plan.sessionUser);
  } catch (error) {
    logger.error({ context: "accountDevices.logoutSwitch", code: error?.code || error?.name || null }, "Signed out; the next account's session could not start");
    return { switched: false };
  }
  await plan.store.use({ deviceId: plan.device.id, linkId: String(plan.link.link_id) }).catch((error) => noteFailure(error, "accountDevices.use", "Link use not recorded"));
  logger.info({ context: "accountDevices.logoutSwitch", fromUserId, toUserId: plan.targetId }, "Signed out and switched to the next account on this device");
  return {
    switched: true,
    account: { accountKey: String(plan.link.link_id), username: plan.username },
    user: (await projectMedia({ user: req.session.user })).user,
  };
}

/**
 * DELETE /rora/main/auth/accounts/:accountKey → 200 { ok, removed, signedOut }
 * Removes the account from this device: its rows here are deleted (a live or a
 * "sign in again" one). Removing the ACTIVE account is a full logout of it,
 * through `signOut` (the same path POST /logout runs), which deletes them too.
 */
export async function removeDeviceAccount(req, res, { signOut } = {}, overrides = null) {
  const deps = depsWith(overrides);
  const me = await signedInUserId(req, res, deps);
  if (!me) return undefined;
  res.set?.("Cache-Control", "private, no-store");
  const accountKey = parseAccountKey(req.params?.accountKey);
  if (!accountKey) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");
  let store;
  let device;
  let link;
  try {
    store = deps.store();
    device = await currentDevice(req, store);
    if (!device) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    link = (await store.list(device.id)).find((row) => String(row.link_id).toLowerCase() === accountKey) || null;
  } catch (error) {
    return storeFailure(res, error, "accountDevices.remove");
  }
  if (!link) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");

  if (Number(link.user_id) === me) {
    if (typeof signOut !== "function") return refuse(res, 503, "SWITCH_FAILED");
    const outcome = await signOut(req, res);
    if (!outcome?.ok) {
      return res.status(outcome?.status || 503).json({ ok: false, ...(outcome?.body || {}), userMessage: "Signing out didn't finish. Please try again." });
    }
    return res.status(200).json({ ok: true, removed: true, signedOut: true });
  }

  try {
    const result = await store.revokeLink({ deviceId: device.id, linkId: String(link.link_id), reason: "removed" });
    if (!result?.ok) return refuse(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    // The account's rows on this device are deleted; a device left with no account is deleted too.
    if (result.device_revoked) clearDeviceCookie(req);
    return res.status(200).json({ ok: true, removed: true, signedOut: false });
  } catch (error) {
    return storeFailure(res, error, "accountDevices.remove");
  }
}

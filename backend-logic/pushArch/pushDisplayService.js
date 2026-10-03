/**
 * The three routes a phone uses to draw a conversation notification and keep
 * its badge honest (docs/mobile/phase8b-notification-contract-v2.md §4, §6).
 *
 *   GET /rora/main/push/display?e=<eventId>          bearer display credential
 *   GET /rora/main/push/display/avatar?e=<eventId>   bearer display credential
 *   GET /rora/main/push/badge                        session (requireAuth)
 *
 * The two display routes accept ONLY the display credential: no cookie is
 * read, nothing is written, and the credential is accepted nowhere else. Every
 * refusal about the event is the same `404 unavailable`, so a denied request
 * cannot learn who a sender is or whether a picture exists. Credential
 * failures are 401 with a code the phone acts on (contract §4).
 */
import { logger } from "../shared/logger.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { CACHE_POLICY, MEDIA_ERROR } from "../mediaArch/mediaContract.js";
import * as installationModelDefault from "./pushInstallationModel.js";
import { readStoredProtocol } from "./pushProtocol.js";
import { DISPLAY_CREDENTIAL_TTL_SECONDS, bindingStillCurrent, parseDisplayCredential } from "./pushDisplayCredential.js";
import { badgeTotal, displayDeps, displayDetails } from "./pushConversation.js";
import { accountEligible } from "./pushEligibility.js";

const DISPLAY_RATE = Object.freeze({ windowSec: 60, limit: 60 });
const AVATAR_STREAM_LIMIT_MS = 15_000;

export const displayServiceDeps = Object.freeze({
  installationModel: installationModelDefault,
  readStoredProtocol: (installationId) => readStoredProtocol(installationId),
  rateLimit: (key) => rateLimitKeyed({ key, ...DISPLAY_RATE }),
  details: (args) => displayDetails(args, displayDeps),
  badgeTotal: (userId) => badgeTotal(userId),
  stream: async (args) => (await import("../mediaArch/storageObjectStream.js")).streamStorageObject(args),
  sendMediaFailure: async (res, error) => (await import("../mediaArch/storageObjectStream.js")).sendMediaFailure(res, error),
  privateCorp: async () => (await import("../mediaArch/mediaContract.js")).privateCorpPolicy(),
  accountEligible: (userId) => accountEligible(userId),
  now: () => Date.now(),
});

function bearer(req) {
  const header = String(req.get?.("authorization") || req.headers?.authorization || "");
  const match = /^Bearer\s+(\S{1,512})$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * Who a display request is for, or the 401/429 to answer.
 *
 * Authenticity and age are checked before any database read, so a forged or
 * mangled credential costs one HMAC and learns nothing.
 */
export async function authenticateDisplay(req, deps = displayServiceDeps) {
  const parsed = parseDisplayCredential(bearer(req), { now: deps.now() });
  if (!parsed.ok) return { status: 401, body: { code: parsed.code } };
  const { allowed } = await deps.rateLimit(`push-display:${parsed.installationId}`);
  if (!allowed) return { status: 429, body: { code: "rate_limited" } };
  const installation = await deps.installationModel.findByInstallationId(parsed.installationId);
  const protocol = installation ? await deps.readStoredProtocol(parsed.installationId) : null;
  const current = bindingStillCurrent(parsed, installation, { protocol, now: deps.now() });
  if (!current.ok) return { status: 401, body: { code: current.code } };
  const credentialExpiry = (parsed.issuedAt + DISPLAY_CREDENTIAL_TTL_SECONDS) * 1000;
  const attachmentExpiry = Date.parse(installation.expires_at);
  return {
    ok: true, userId: parsed.userId, installationId: parsed.installationId,
    expiresAt: new Date(Number.isFinite(attachmentExpiry) ? Math.min(credentialExpiry, attachmentExpiry) : credentialExpiry).toISOString(),
  };
}

function answer(res, result) {
  res.set("Cache-Control", CACHE_POLICY.PRIVATE);
  return res.status(result.status).json(result.body);
}

async function guarded(res, context, work) {
  try {
    return await work();
  } catch (error) {
    // A store or authority failure: the phone shows its generic version.
    logger.warn({ context, code: error?.code }, "Display request failed; the phone falls back to the generic notification");
    if (!res.headersSent) return answer(res, { status: 503, body: { code: "temporarily_unavailable" } });
    res.destroy?.();
    return undefined;
  }
}

export function getDisplayDetails(deps = displayServiceDeps) {
  return (req, res) => guarded(res, "push.display", async () => {
    const auth = await authenticateDisplay(req, deps);
    if (!auth.ok) return answer(res, auth);
    return answer(res, await deps.details({ userId: auth.userId, eventId: req.query?.e }));
  });
}

/**
 * The counterpart's picture for a DM notification: `200` bytes, `204` for no
 * picture (none, default, external, or not one this recipient may see -- the
 * same answer for all four), or the details route's own refusals.
 */
export function getDisplayAvatar(deps = displayServiceDeps) {
  return (req, res) => guarded(res, "push.display.avatar", async () => {
    const auth = await authenticateDisplay(req, deps);
    if (!auth.ok) return answer(res, auth);
    const details = await deps.details({ userId: auth.userId, eventId: req.query?.e, withAvatarObject: true });
    if (details.status !== 200) return answer(res, details);
    if (!details.avatarObject) {
      res.set("Cache-Control", CACHE_POLICY.PRIVATE);
      return res.status(204).end();
    }
    try {
      await deps.stream({
        req, res,
        bucket: details.avatarObject.bucket,
        objectKey: details.avatarObject.objectKey,
        cacheControl: CACHE_POLICY.PRIVATE,
        corp: await deps.privateCorp(),
        maxDurationMs: AVATAR_STREAM_LIMIT_MS,
      });
    } catch (error) {
      if (error?.code !== MEDIA_ERROR.NOT_FOUND) {
        logger.warn({ context: "push.display.avatar", code: error?.code }, "Avatar bytes unavailable");
      }
      return deps.sendMediaFailure(res, error);
    }
    return undefined;
  });
}

/**
 * Is this installation's notification binding still valid? (contract r5 §8)
 *
 * The narrow question a client needs answered after its web session ends, so
 * it never has to guess from a 401: an ordinary session expiry leaves the
 * binding active (keep the enrollment); a logout, account switch, device
 * revoke, revoke-all, password change or reset, deletion or downgrade has
 * revoked it (clear). A restricted or deletion-pending account answers
 * revoked too: it is sent nothing and may read nothing. Same bearer, same
 * codes and rate limit as the display routes; nothing about the account is
 * returned.
 */
export function getDisplayBinding(deps = displayServiceDeps) {
  return (req, res) => guarded(res, "push.display.binding", async () => {
    const auth = await authenticateDisplay(req, deps);
    if (!auth.ok) return answer(res, auth);
    if (!(await deps.accountEligible(auth.userId))) return answer(res, { status: 401, body: { code: "credential_revoked" } });
    return answer(res, { status: 200, body: { v: 2, status: "active", expiresAt: auth.expiresAt } });
  });
}

/**
 * The app's own badge reconciliation, on foreground and after a read.
 *
 * `account` is the session's own account id, so a client can discard a late
 * answer that started before a logout or account switch instead of restoring
 * the previous account's count (r5).
 */
export function getBadge(deps = displayServiceDeps) {
  return (req, res) => guarded(res, "push.badge", async () => {
    const userId = Number(req.session?.user?.id ?? req.user?.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) return answer(res, { status: 401, body: { code: "unauthenticated" } });
    return answer(res, { status: 200, body: { ...(await deps.badgeTotal(userId)), account: userId } });
  });
}

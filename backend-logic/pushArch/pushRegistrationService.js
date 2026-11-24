import crypto from "node:crypto";
import { checkCurrentEvent } from "./pushEligibility.js";
/**
 * Registration, attachment, rotation, detachment and preferences.
 *
 * ─── THE ACCOUNT COMES FROM THE SESSION ────────────────────────────────────
 *
 * Every entry point here reads the account from `req.session.user` and from
 * nowhere else. No body field names a user, and none would be honoured if it
 * did. An installation id is a reference, never a credential: presenting one
 * lets a caller update the row it points at ONLY when their session already
 * owns it, or when it is unattached.
 *
 * ─── WHAT MAKES REPEATED REGISTRATION SAFE ─────────────────────────────────
 *
 * The same device registers again on every cold start, after a token
 * rotation, after a reinstall, and whenever the OS decides to. Those must be
 * idempotent, must not multiply rows, and must not be mistaken for a new
 * person. The resolution order is: the installation id the client holds, else
 * the live row already holding this exact token, else a new installation. A
 * person may legitimately carry several devices, so a second installation for
 * one account is never treated as an error.
 *
 * ─── AND WHAT MAKES A LATE CALLBACK HARMLESS ───────────────────────────────
 *
 * Every write is conditional on the attachment revision the caller was issued.
 * A detach replayed after another account has attached matches nothing and
 * changes nothing. This is the half that `unregister()` on the device cannot
 * do, because the device may be offline, flat, or no longer its owner's.
 *
 * ─── SHAPE ─────────────────────────────────────────────────────────────────
 *
 * The decisions live in exported functions that take their dependencies and
 * return `{ status, body }`. The Express handlers underneath are three lines
 * each. That is so the interesting behaviour — takeover refusal, rotation,
 * revision conflict, A→B switch — is testable without a socket.
 */
import { logger } from "../shared/logger.js";
import * as settingsModelDefault from "../roraArch/models/settingsModel.js";
import { validatePatch } from "../roraArch/contracts/mainSettingsSchema.js";
import { resolveTapDestination } from "./pushContract.js";
import * as installationModelDefault from "./pushInstallationModel.js";
import { stampMicros } from "./pushInstallationModel.js";
import * as deliveryModelDefault from "./pushDeliveryModel.js";
import { attachmentTag } from "./pushIdentity.js";
import { pushProviderStatus } from "./providers/providerConfig.js";
import {
  PROTOCOL_V1, PROTOCOL_V2, cohortAllows, protocolKeysAvailable, requestedProtocol, writeStoredProtocol,
} from "./pushProtocol.js";
import { conversationSecret, issueDisplayCredential } from "./pushDisplayCredential.js";
import { sessionRowKey } from "../roraArch/services/protectedSessionStore.js";

export const registrationDeps = Object.freeze({
  checkCurrentEvent,
  installationModel: installationModelDefault,
  settingsModel: settingsModelDefault,
  deliveryModel: deliveryModelDefault,
  providerStatus: () => pushProviderStatus(),
  protocol: {
    write: (args) => writeStoredProtocol(args),
    cohortAllows: (userId) => cohortAllows(userId),
    keysAvailable: () => protocolKeysAvailable(),
  },
  now: () => Date.now(),
});

export const DISPLAY_DETAILS_PATH = "/rora/main/push/display";
export const DISPLAY_AVATAR_PATH = "/rora/main/push/display/avatar";
// r5: where native asks whether this enrollment still holds after the web
// session ends (contract §4 binding route, §8).
export const DISPLAY_BINDING_PATH = "/rora/main/push/display/binding";

/**
 * Negotiate the notification protocol for a registration that succeeded.
 *
 * Stores what this registration advertised (latest registration wins, so a
 * build that stops advertising v2 drops back to 1), then answers protocol 2
 * only when the stored capability AND the server's activation cohort allow it.
 * Only then does the answer carry the display credential and the
 * conversation secret (contract §3-4).
 *
 * A failure here never fails the registration: the device is answered
 * protocol 1, which every build renders.
 */
export async function negotiateProtocol({ status, installation, userId, capabilities }, deps = registrationDeps) {
  const view = registrationView(installation);
  const requested = requestedProtocol(capabilities);
  let stored = PROTOCOL_V1;
  if (deps.protocol) {
    try {
      stored = (await deps.protocol.write({ installationId: installation.installation_id, userId, protocol: requested })).protocol;
    } catch (error) {
      logger.warn({ context: "push.register", code: error?.code }, "Notification capability could not be stored; answering protocol 1");
    }
  }
  let display = null;
  if (stored === PROTOCOL_V2 && deps.protocol.cohortAllows(userId) && deps.protocol.keysAvailable()) {
    const issued = issueDisplayCredential({ installation, now: deps.now() });
    const secret = conversationSecret({ installationId: installation.installation_id, revision: installation.attachment_revision });
    if (issued && secret) {
      display = {
        credential: issued.credential,
        expiresAt: issued.expiresAt,
        detailsPath: DISPLAY_DETAILS_PATH,
        avatarPath: DISPLAY_AVATAR_PATH,
        bindingPath: DISPLAY_BINDING_PATH,
        conversationSecret: secret.toString("base64url"),
      };
    }
  }
  return {
    status,
    body: { registration: { ...view, protocol: display ? PROTOCOL_V2 : PROTOCOL_V1, ...(display ? { display } : {}) } },
  };
}

/** APNs hands back hex; FCM hands back a longer opaque string. */
export function tokenLooksRight(platform, token) {
  if (platform === "ios") return /^[a-fA-F0-9]{64,200}$/.test(token);
  return /^[A-Za-z0-9_:.\-]{100,4096}$/.test(token);
}

const providerFor = (platform) => (platform === "ios" ? "apns" : "fcm");

function sessionUserId(req) {
  const id = Number(req?.session?.user?.id ?? req?.user?.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * What a client is told about its own registration.
 *
 * Carries the attachment tag, which the device needs in order to recognise
 * its own pushes, and never the token, its hash, or any other device's row.
 */
export function registrationView(installation) {
  return {
    installationId: installation.installation_id,
    platform: installation.platform,
    attachmentTag: attachmentTag({
      installationId: installation.installation_id,
      revision: installation.attachment_revision,
    }),
    notificationsEnabled: installation.notifications_enabled,
    expiresAt: installation.expires_at,
  };
}

const STORE_MISSING = {
  status: 503,
  body: { code: "push_unavailable", reason: "store_missing", message: "Notifications are not available yet." },
};

/**
 * Register this installation and attach it to the account that asked.
 *
 * ─── A REGISTRATION RACING ITS OWN SESSION'S END (8B round 3) ──────────────
 *
 * The request loaded its session before it ran, and a sign-out (or "end this
 * session" from another device) can delete that session while it is in
 * flight. A look at the session before the write cannot settle it alone: the
 * session can end between that look and the write. So the order is
 * write-then-look, against the sign-out's delete-then-look:
 *
 *   - every write that creates or renews a binding names its session
 *     (`session_ref`) in the same statement;
 *   - a write that CREATES a binding (a new installation, or attaching an
 *     unattached one) or RE-LABELS one another session wrote is followed by
 *     `sessionLive()`, a fresh read of the session store. Gone: this request
 *     undoes exactly its own write (revision and session scoped) and answers
 *     401; unreadable: it undoes and answers 503;
 *   - the sign-out deletes its session row first and only then looks for that
 *     session's bindings (`detachSignedOutSession`).
 *
 * If the look after the write still saw the session, the delete came later,
 * so the sign-out's search (after its delete) sees this write. Either way the
 * signed-out phone ends detached.
 *
 * Those same writes also look BEFORE writing, so a request whose session has
 * already ended writes nothing. That matters when the binding now belongs to
 * a newer sign-in on the same phone: a stale request must not re-label it to
 * its dead session (the newer session's sign-out would then miss it). When
 * the look before finds this session gone and the binding is this account's
 * under another label, the phone this request came from has signed out: the
 * binding is detached, unless its label names a session that is still live
 * (a newer sign-in holds it). A renewal of a binding this session already
 * names needs no look: it attaches nothing, and the sign-out finds it by its
 * label.
 *
 * A conditional write that matched nothing means the binding changed between
 * this request's read and its write (a sign-out, a revoke, another
 * registration); the decision is taken again once from a fresh read.
 *
 * ─── CONFIRMED BEFORE IT IS DELIVERED TO (8B follow-up) ────────────────────
 *
 * The undo above is a write too, and it can fail (twice). So every write that
 * creates, attaches, transfers or re-labels a binding stores it as NOT
 * confirmed, and only the look after the write -- session still live --
 * confirms it (`confirmBinding`). The dispatcher does not send to an
 * unconfirmed binding, and its sweep settles one left behind: confirmed if the
 * session that wrote it is still live, detached otherwise. A request that
 * could neither confirm nor undo therefore leaves a binding nobody is
 * notified through, instead of one that is notified for 90 days.
 *
 * ─── ACCOUNT REPLACEMENT ON ONE PHONE (8B follow-up) ───────────────────────
 *
 * The same provider token is the same app on the same phone. When it is still
 * another account's live binding, the phone has changed accounts without the
 * old one signing out on the server (its session expired, was revoked, or was
 * replaced by this sign-in), and the binding moves to the account that asks
 * (`transferOnce`) -- only when the old binding names its session and that
 * session has ended. A binding whose session is still live, or that names no
 * session, stays where it is (409 `token_in_use`): that is also what stops a
 * stale request from the previous account taking the phone back after the
 * move, because the moved binding names this live session.
 */
export async function attachInstallation({
  userId, platform, token, installationId, capabilities, sessionRef = null, sessionLive = null, sessionKeyLive = null,
}, deps = registrationDeps) {
  const { installationModel } = deps;

  if (!tokenLooksRight(platform, token)) {
    return { status: 400, body: { code: "invalid_registration", message: "That registration token is not the shape this platform issues." } };
  }

  const status = deps.providerStatus();
  const provider = providerFor(platform);
  const config = provider === "apns" ? status.apns : status.fcm;
  if (!status.enabled || !config.ready) {
    // Specific enough for the client to show a useful state, with no detail
    // about which credential is missing or where it should have been.
    return {
      status: 503,
      body: {
        code: "push_unavailable",
        reason: status.enabled ? "provider_not_configured" : "push_disabled",
        message: "Notifications are not available on this build yet.",
      },
    };
  }

  // This request's session, read from the store again: "live", "ended" or
  // "unknown" (the store could not answer).
  const look = typeof sessionLive === "function" ? async () => {
    try {
      return (await sessionLive()) === true ? "live" : "ended";
    } catch (error) {
      logger.warn({ context: "push.register", code: error?.code || error?.name || null, userId }, "Session could not be re-read during registration");
      return "unknown";
    }
  } : null;
  const refused = (verdict) => (verdict === "ended"
    ? { status: 401, body: { code: "unauthenticated", reason: "session_ended" } }
    : { status: 503, body: { code: "push_registration_failed" } });

  try {
    for (let attempt = 1; ; attempt += 1) {
      const outcome = await bindOnce({ userId, platform, token, installationId, provider, config, status, sessionRef, look, sessionKeyLive }, deps);
      if (outcome.refused) return refused(outcome.refused);
      if (outcome.held) {
        return { status: 409, body: { code: "registration_conflict", reason: "token_in_use", message: "This device is still registered to another signed-in account." } };
      }
      if (outcome.written) {
        // Created, attached, transferred or re-labelled to this session (and
        // stored unconfirmed): look again after the write.
        const verdict = look ? await look() : "live";
        if (verdict !== "live") {
          await undoOwnWrite(outcome.written, sessionRef, deps);
          return refused(verdict);
        }
        await confirmOwnWrite(outcome.written, userId, sessionRef, deps);
        await followPhoneGrant({ userId, installation: outcome.written }, deps);
        return withGeneration(await negotiateProtocol({ status: outcome.status, installation: outcome.written, userId, capabilities }, deps), outcome.written);
      }
      if (outcome.renewed) {
        await followPhoneGrant({ userId, installation: outcome.renewed }, deps);
        return withGeneration(await negotiateProtocol({ status: 200, installation: outcome.renewed, userId, capabilities }, deps), outcome.renewed);
      }
      // No generation: a superseded renewal records no zone (timeZoneRecorded false).
      if (outcome.superseded) return await negotiateProtocol({ status: 200, installation: outcome.superseded, userId, capabilities }, deps);
      if (outcome.conflict && attempt < 2) continue;
      return { status: 409, body: { code: "registration_conflict", message: "Registration changed while updating; register again." } };
    }
  } catch (error) {
    if (installationModel.isPushStoreMissing(error)) return STORE_MISSING;
    // The logger keeps no error message (privacy), so the code is what makes a
    // failure diagnosable: one unexplained 500 on 2026-10-02 23:56:25Z had none.
    logger.error({ err: error, code: error?.code || error?.name || null, context: "push.register", userId }, "Push registration failed");
    return { status: 500, body: { code: "push_registration_failed" } };
  }
}

/**
 * 2.2.19z (#2695, owner 23 Nov: "it should switch Rora's notifications on"):
 * a device registers only once the phone has granted notification permission,
 * so a registration (create, attach, transfer, renewal) whose row has
 * notifications on for this device turns the account's push switch on, ONCE,
 * when the person never set it (`notifications.push.setByUser` not true). An
 * account whose person turned it off stays off. Compare-and-set like every
 * settings writer; a failure is logged and never fails the registration.
 */
export const PHONE_GRANT_RULE = "push_follows_phone_grant";

export async function followPhoneGrant({ userId, installation }, deps = registrationDeps) {
  if (installation?.notifications_enabled !== true) return false;
  const update = deps.settingsModel?.updateSettingsDocument;
  if (typeof update !== "function") return false;
  let switched = false;
  try {
    await update(userId, (settings) => {
      const push = settings?.notifications?.push || {};
      switched = false;
      if (push.enabled === true || push.setByUser === true) return null;
      switched = true;
      return { ...(settings || {}), notifications: { ...(settings?.notifications || {}), push: { ...push, enabled: true } } };
    });
  } catch (error) {
    logger.warn({ context: "push.register", rule: PHONE_GRANT_RULE, code: error?.code || null }, "Push switch could not follow the phone's grant");
    return false;
  }
  if (switched) logger.info({ context: "push.register", rule: PHONE_GRANT_RULE, platform: installation.platform }, "Push switched on: the phone allowed notifications and the person never set the switch");
  return switched;
}

/** The binding as read is still this account's, under the same revision and session, and was refreshed since the read. */
function supersededBy(current, read, userId) {
  return Boolean(current && read)
    && Number(current.user_id) === Number(userId)
    && String(current.attachment_revision) === String(read.attachment_revision)
    && (current.session_ref ?? null) === (read.session_ref ?? null)
    && !current.disabled_at
    && stampMicros(current.last_seen_at) > stampMicros(read.last_seen_at);
}

/**
 * PS-AGE-API-903 (the iMac's review of 7d5d944b, D): every successful
 * registration is a write that set `last_seen_at`; that value is this
 * registration's generation. It rides on the result (never in the response
 * body) so the zone this registration carried is written ONLY while the row
 * still carries the same generation (recordInstallationTimeZone).
 */
function withGeneration(result, row) {
  if (result && result.status < 300 && row?.last_seen_at) {
    Object.defineProperty(result, "registrationGeneration", { value: row.last_seen_at, enumerable: false });
  }
  return result;
}

/**
 * Undo exactly one write this request made: its revision, its session. A
 * newer binding (another registration, another account) has moved the
 * revision or the label and is left alone. Tried twice. A binding left behind
 * here was stored unconfirmed: nothing is sent to it, and the dispatcher's
 * sweep detaches it once its session is found ended.
 */
async function undoOwnWrite(written, sessionRef, deps) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await deps.installationModel.detachAccount({
        installationId: written.installation_id,
        expectedRevision: written.attachment_revision,
        reason: "session_ended",
        boundTo: sessionRef ? { sessionRef } : null,
      });
      return;
    } catch (error) {
      if (attempt === 2) logger.error({ err: error, code: error?.code || null, context: "push.register" }, "A binding written by an ended session could not be undone; it stays unconfirmed (not notified) until the dispatcher's sweep detaches it");
    }
  }
}

/**
 * The look after the write saw this request's session live: the binding it
 * wrote may now be delivered to. Conditional on the write's own revision,
 * account and label (see `confirmBinding`). Tried twice; a binding left
 * unconfirmed here is only delayed -- the dispatcher's sweep confirms it while
 * its session is live.
 */
async function confirmOwnWrite(written, userId, sessionRef, deps) {
  if (typeof deps.installationModel?.confirmBinding !== "function") return;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await deps.installationModel.confirmBinding({
        installationId: written.installation_id,
        expectedRevision: written.attachment_revision,
        userId,
        sessionRef,
      });
      return;
    } catch (error) {
      if (attempt === 2) logger.warn({ code: error?.code || null, context: "push.register" }, "A binding could not be confirmed; the dispatcher's sweep confirms it while its session is live");
    }
  }
}

/**
 * Whether the session that last wrote another account's binding of this very
 * token has ended: `true`, `false` (still live, or not knowable), or "unknown"
 * (the store could not answer). A binding that names no session (written
 * before bindings named one, or read without the column) gives nothing to
 * decide with: it stays, as it did before, rather than moving on knowledge of
 * the token alone. Every binding written since names its session. Without a
 * store lookup there is nothing to decide with either.
 */
async function holderSessionEnded(holder, sessionKeyLive) {
  if (typeof sessionKeyLive !== "function") return false;
  const label = holder.session_ref;
  if (typeof label !== "string" || !label) return false;
  try {
    return !(await sessionKeyLive(label));
  } catch (error) {
    logger.warn({ context: "push.register", code: error?.code || null }, "Previous holder's session could not be checked; not moving the device");
    return "unknown";
  }
}

/**
 * Account replacement on one phone: this token is `holder`'s live binding,
 * another account's. Moved to this account -- a new revision, which retires
 * the previous account's queued work and its display credential -- only when
 * this request's session is live and the holder's session has ended. The
 * write is conditional on the holder's account, revision and label as read.
 */
async function transferOnce({ holder, userId, sessionRef, lookFirst, sessionKeyLive }, deps) {
  const verdict = await lookFirst();
  if (verdict !== "live") return { refused: verdict };
  const ended = await holderSessionEnded(holder, sessionKeyLive);
  if (ended === "unknown") return { refused: "unknown" };
  if (!ended) {
    logger.warn({ context: "push.register", userId }, "Registration presented a token another account's live session still holds; not moved");
    return { held: true };
  }
  const moved = await deps.installationModel.attachAccount({
    installation: holder, userId, sessionRef, unconfirmed: true,
    from: { userId: Number(holder.user_id), sessionRef: holder.session_ref },
  });
  if (!moved) return { conflict: true };
  logger.info({ context: "push.register", userId }, "Device moved from an ended session's account to the account signing in");
  return { status: 201, written: moved };
}

/**
 * This request's session has ended, and the binding it came to renew is this
 * account's under another session's label: the phone it came from signed out
 * (or was signed out). Detach the binding, unless its label names a session
 * that is still live -- then a newer sign-in holds it. Scoped to the revision
 * and the label read, so a binding renewed in between is left alone.
 */
async function releaseEndedDevice(installation, sessionRef, sessionKeyLive, deps) {
  const label = installation.session_ref;
  try {
    if (typeof label === "string" && label && typeof sessionKeyLive === "function" && await sessionKeyLive(label)) return;
  } catch (error) {
    // Unknown: the conservative answer for a phone that has signed out is to
    // stop notifying it; a live holder registers again at its next foreground.
    logger.warn({ context: "push.register", code: error?.code || null }, "Binding holder's session could not be checked; detaching");
  }
  const boundTo = label === undefined ? null
    : label === null ? (sessionRef ? { sessionRef, allowUnknown: true } : null)
      : { sessionRef: label };
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await deps.installationModel.detachAccount({
        installationId: installation.installation_id,
        expectedRevision: installation.attachment_revision,
        reason: "session_ended",
        boundTo,
      });
      return;
    } catch (error) {
      // Not this request's write: the binding was confirmed by the session
      // that wrote it, so the sweep does not settle it. It stays until the
      // phone's next sign-in moves or re-labels it, a revoke, or its expiry.
      if (attempt === 2) logger.warn({ context: "push.register", code: error?.code || null }, "Signed-out device could not be detached; it stays until the phone signs in again or the attachment expires");
    }
  }
}

/**
 * One read-decide-write pass. Answers `{ written, status }` (a binding this
 * request created or re-labelled to its session), `{ renewed }` (a binding
 * this session already names, renewed), `{ refused }` (this request's session
 * has ended, or could not be read, before it wrote), or `{ conflict }` (the
 * row changed between the read and the conditional write).
 */
async function bindOnce({ userId, platform, token, installationId, provider, config, status, sessionRef, look, sessionKeyLive }, deps) {
  const { installationModel } = deps;
  const lookFirst = async () => (look ? look() : "live");

  // 1. The installation the client says it is — usable only when it is
  //    unattached or already this account's. Otherwise it belongs to
  //    someone else, and presenting its id must not move it: only the token
  //    below can (an installation id is a reference, never a credential).
  let installation = installationId ? await installationModel.findByInstallationId(installationId) : null;
  if (installation && installation.user_id != null && Number(installation.user_id) !== userId) {
    logger.warn({ context: "push.register", userId }, "Registration presented an installation attached to another account; not using it");
    installation = null;
  }

  const tokenHash = installationModel.hashToken(token);

  // 2. Otherwise, a live row already holding this exact token: the reinstall
  //    and OS-restore case, where the id is new but the token is not -- and
  //    the account-replacement case, where the token is another account's.
  let holder = null;
  if (!installation) {
    const byToken = await installationModel.findLiveByTokenHash({
      provider, appNamespace: config.appNamespace, environment: status.environment, tokenHash,
    });
    // Adoptable when unattached or already ours. Another account's live
    // binding of this token moves only through `transferOnce`.
    if (byToken && (byToken.user_id == null || Number(byToken.user_id) === userId)) installation = byToken;
    else if (byToken) holder = byToken;
  }

  if (!installation && holder) return transferOnce({ holder, userId, sessionRef, lookFirst, sessionKeyLive }, deps);

  if (!installation) {
    const verdict = await lookFirst();
    if (verdict !== "live") return { refused: verdict };
    try {
      return { status: 201, written: await installationModel.createAttachedInstallation({
        platform, provider, appNamespace: config.appNamespace, environment: status.environment, token, userId, sessionRef, unconfirmed: true,
      }) };
    } catch (error) {
      // This token became another binding's live registration after the read
      // above (the live-token unique index): decide again from a fresh read.
      if (String(error?.code) === "23505") return { conflict: true };
      throw error;
    }
  }

  const sameToken = installation.token_hash === tokenHash;
  const sameAccount = Number(installation.user_id) === userId;

  if (sameAccount) {
    // This account's binding. Renewing a binding this session already names
    // needs no look; one another session wrote (or one with no label, or a
    // row read without the column) is re-labelled, so it looks first. A
    // binding not yet confirmed (its writer is in flight, or could neither
    // confirm nor undo) is looked at after the renewal too, like a write.
    const relabels = Boolean(sessionRef) && installation.session_ref !== sessionRef;
    const unconfirmed = installation.binding_confirmed_at === null;
    if (relabels) {
      const verdict = await lookFirst();
      if (verdict === "ended") await releaseEndedDevice(installation, sessionRef, sessionKeyLive, deps);
      if (verdict !== "live") return { refused: verdict };
    }
    // Same token: an ordinary app launch. Renew the window and answer with
    // the same tag. A new token: a rotation, which is not a new device and
    // not a new person. Neither changes the revision, so queued work survives.
    const renewed = sameToken
      ? await installationModel.touchAttachment({
        installationId: installation.installation_id, userId, sessionRef, unconfirmed: relabels,
        // Conditional on the binding as read: a renewal that lands after a
        // sign-out and a newer sign-in rewrote it matches nothing (decided
        // again), instead of putting this session's label back on it.
        expectedRevision: installation.attachment_revision, expectedLabel: installation.session_ref,
        expectedSeen: installation.last_seen_at,
      })
      : await installationModel.replaceToken({ installation, token, sessionRef, unconfirmed: relabels });
    if (!renewed) {
      // PS-AGE-API-903 (the iMac's review of 35a36bb9, D): a newer registration
      // of this same binding (same account, revision and session) committed
      // after this one read it. This renewal is superseded: it writes nothing
      // and records no zone; the newer registration's state stands.
      const current = await installationModel.findByInstallationId(installation.installation_id);
      if (supersededBy(current, installation, userId)) return { superseded: current };
      return { conflict: true };
    }
    return relabels || unconfirmed ? { status: 200, written: renewed } : { renewed };
  }

  // Unattached: attach, which bumps the revision and retires everything
  // issued under the previous binding — including account A's queued work.
  const verdict = await lookFirst();
  if (verdict !== "live") return { refused: verdict };
  const attached = await installationModel.attachAccount({ installation, userId, token: sameToken ? null : token, sessionRef, unconfirmed: true });
  return attached ? { status: 201, written: attached } : { conflict: true };
}

/**
 * The device's half of signing out.
 *
 * `sessionRef` (the sign-out's own session) leaves alone a binding that a
 * newer session has renewed since: the same phone signed in again before a
 * slow sign-out got here.
 */
export async function detachInstallationFor({ userId, installationId, reason = "client_detach", sessionRef = null }, deps = registrationDeps) {
  const { installationModel } = deps;
  try {
    const installation = await installationModel.findByInstallationId(installationId);
    // One answer whether the row is absent, already detached, or someone
    // else's. Distinguishing them would turn a cleanup into an oracle for
    // guessing installation ids.
    if (!installation || installation.user_id == null || Number(installation.user_id) !== userId) {
      return { status: 200, body: { detached: false } };
    }
    const detached = await installationModel.detachAccount({
      installationId: installation.installation_id,
      expectedRevision: installation.attachment_revision,
      reason,
      ...(sessionRef ? { boundTo: { sessionRef, allowUnknown: true } } : {}),
    });
    return { status: 200, body: { detached: Boolean(detached) } };
  } catch (error) {
    // A detach that cannot reach the store is not worth a 500: the attachment
    // expires on its own and the caller is signing out either way.
    if (installationModel.isPushStoreMissing(error)) return { status: 200, body: { detached: false } };
    logger.error({ err: error, context: "push.detach", userId }, "Push detach failed");
    return { status: 500, body: { code: "push_detach_failed" } };
  }
}

// Signing out detaches the device that signs out, and only that one.
//
// `/logout` used to detach every installation of the account, so signing out
// of the website, or of one phone, silently stopped push on every other phone
// still signed in, until each app next came to the foreground and re-registered
// (8B device test, 2026-10-01). The installation is remembered in the session
// that registered it, so the server knows which device a sign-out belongs to
// without trusting anything the client sends. A browser session never
// registers one, so it detaches nothing. Revoking all sessions, changing or
// resetting the password, and deleting the account still detach every device.
//
// The session blob alone does not hold it reliably. Every request rewrites the
// whole session (`sessionTimeout` stamps `lastActivity`; the protected store
// upserts the entire sealed blob), so a request that loaded the session before
// the registration saved -- the realtime stream, a poll -- writes it back
// without the id when it ends. In the 2026-10-01/02 production logs 83% of the
// phones' registrations overlapped such a request (96% counting the stream).
// Losing the id would leave a signed-out phone attached to the account, still
// receiving its notifications. So the id ALSO travels in a cookie this server
// sets on the registration response: HMAC-bound to the session id, scoped to
// the logout path, and written only by a registration, so no concurrent
// request can erase it. Neither carrier grants anything: the detach below
// still requires the installation to belong to the signed-in account.
const SESSION_INSTALLATION_KEY = "pushInstallationId";
export const SESSION_INSTALLATION_COOKIE = "rora_push_install";
export const SESSION_INSTALLATION_COOKIE_PATH = "/rora/main/logout";
const SESSION_INSTALLATION_BINDING = "rora.push.session-installation.v1";
const INSTALLATION_ID_SHAPE = /^[A-Za-z0-9-]{1,64}$/;
const DEFAULT_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function sessionBindingKey(secret = process.env.SESSION_SECRET) {
  const material = String(secret || "").trim();
  return material ? crypto.createHmac("sha256", material).update(SESSION_INSTALLATION_BINDING).digest() : null;
}

function sessionBindingTag(installationId, sessionId, key) {
  return crypto.createHmac("sha256", key).update(`${installationId}|${sessionId}`).digest("base64url");
}

/** The cookie value naming this session's installation, or null without a key. */
export function sessionInstallationCookieValue({ installationId, sessionId, secret } = {}) {
  const key = sessionBindingKey(secret);
  if (!key || !sessionId || typeof installationId !== "string" || !INSTALLATION_ID_SHAPE.test(installationId)) return null;
  return `v1.${installationId}.${sessionBindingTag(installationId, String(sessionId), key)}`;
}

/** The installation a cookie names, only if it was issued to THIS session. */
export function sessionInstallationFromCookie({ value, sessionId, secret } = {}) {
  const key = sessionBindingKey(secret);
  if (!key || !sessionId || typeof value !== "string") return null;
  const match = /^v1\.([A-Za-z0-9-]{1,64})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match) return null;
  const expected = Buffer.from(sessionBindingTag(match[1], String(sessionId), key));
  const presented = Buffer.from(match[2]);
  return expected.length === presented.length && crypto.timingSafeEqual(expected, presented) ? match[1] : null;
}

/** Same attributes as the session cookie, so the two live and travel together. */
export function sessionInstallationCookieOptions(sessionCookie = null) {
  return {
    httpOnly: true,
    secure: sessionCookie?.secure ?? true,
    sameSite: sessionCookie?.sameSite ?? "none",
    path: SESSION_INSTALLATION_COOKIE_PATH,
  };
}

/** After a successful registration, the session remembers its installation. */
export function rememberSessionInstallation(session, result, { res = null, sessionId = null, secret } = {}) {
  const installationId = result?.body?.registration?.installationId;
  if (!session || result?.status >= 300 || typeof installationId !== "string") return false;
  session[SESSION_INSTALLATION_KEY] = installationId;
  const cookie = res && sessionId ? sessionInstallationCookieValue({ installationId, sessionId, secret }) : null;
  if (cookie) {
    res.cookie(SESSION_INSTALLATION_COOKIE, cookie, {
      ...sessionInstallationCookieOptions(session.cookie),
      maxAge: Number(session.cookie?.originalMaxAge) || DEFAULT_COOKIE_MAX_AGE_MS,
    });
  }
  return true;
}

/**
 * After a successful registration, the installation row remembers which
 * session registered it (the store's row key, never the id), so ending that
 * one session elsewhere -- or this session's own logout -- detaches exactly
 * this device. Never fails the registration (contract r5 §8).
 */
export async function rememberSessionRef({ result, userId, sessionId }, deps = registrationDeps) {
  const installationId = result?.body?.registration?.installationId;
  if (result?.status >= 300 || typeof installationId !== "string" || !userId || !sessionId
    || typeof deps.installationModel?.recordSessionRef !== "function") return false;
  try {
    return await deps.installationModel.recordSessionRef({ installationId, userId, sessionRef: sessionRowKey(sessionId) });
  } catch (error) {
    logger.warn({ context: "push.register", code: error?.code }, "Registering session not recorded; logout and device revoke use the other carriers");
    return false;
  }
}

/** The installation this session registered, if any. */
export function sessionInstallationId(session) {
  const value = session?.[SESSION_INSTALLATION_KEY];
  return typeof value === "string" && value ? value : null;
}

/**
 * `/logout`'s half: detach only the signing-out session's own device.
 *
 * Both carriers come from the session object and the request's cookie, which
 * the caller captures before it destroys the session. No carrier means no
 * detach: a missing mapping never falls back to detaching the whole account.
 * Each detach is scoped to this session's binding, so a slow sign-out cannot
 * detach the same phone's newer sign-in.
 */
export async function detachSessionInstallation({ userId, session, sessionId = null, cookieValue = null, secret } = {}, deps = registrationDeps) {
  const installationIds = [...new Set([
    sessionInstallationId(session),
    sessionInstallationFromCookie({ value: cookieValue, sessionId, secret }),
  ].filter(Boolean))];
  if (!userId) return { detached: false };
  const sessionRef = sessionId ? sessionRowKey(sessionId) : null;
  let detached = false;
  for (const installationId of installationIds) {
    const result = await detachInstallationFor({ userId, installationId, reason: "logout", sessionRef }, deps);
    detached = detached || result.body?.detached === true;
  }
  // Third carrier: the installation row names the session that registered it
  // (r5). It survives both of the above being lost, and still detaches only
  // this session's device. A browser session matches nothing.
  if (sessionId && typeof deps.installationModel?.detachForSessionRefs === "function") {
    try {
      const count = await deps.installationModel.detachForSessionRefs({ userId, sessionRefs: [sessionRowKey(sessionId)], reason: "logout" });
      detached = detached || count > 0;
    } catch (error) {
      logger.warn({ context: "push.logout", code: error?.code }, "Session-ref detach failed; the other carriers already ran");
    }
  }
  return { detached };
}

/**
 * `/logout`'s revocation, for the session store to run in the SAME transaction
 * as the session delete (`ProtectedSessionStore.signOut`): this session's
 * bindings, by its label and by the two carriers for a binding that names no
 * session. The detach after the delete (`detachSignedOutSession`) still runs
 * and is what finds a binding a registration wrote in between; this one is
 * what a failure after the delete can no longer lose. Null when there is
 * nothing to revoke with.
 */
export function signOutRevocation({ userId, session, sessionId = null, cookieValue = null, secret } = {}, deps = registrationDeps) {
  if (!userId || typeof deps.installationModel?.revokeSignedOutBindings !== "function") return null;
  const installationIds = [...new Set([
    sessionInstallationId(session),
    sessionInstallationFromCookie({ value: cookieValue, sessionId, secret }),
  ].filter(Boolean))];
  const sessionRefs = sessionId ? [sessionRowKey(sessionId)] : [];
  if (!sessionRefs.length && !installationIds.length) return null;
  return (client) => deps.installationModel.revokeSignedOutBindings(client, { userId, sessionRefs, installationIds, reason: "logout" });
}

/** How long a sign-out waits for its device's detach before answering anyway. */
export const SIGN_OUT_DETACH_WAIT_MS = 4_000;

/**
 * `/logout`'s push half, as the route runs it: AFTER the session row is
 * deleted, and awaited (bounded) before the sign-out answers.
 *
 * After the delete, because that is what closes the race with a registration
 * still in flight on this session (see `attachInstallation`). Awaited, so a
 * phone told "signed out" is detached by then, and does not sign in again
 * while its old binding is still being taken down. Bounded and never thrown:
 * a slow or failed detach must not keep anyone signed in; it keeps running,
 * it is logged, and the attachment's own expiry is the backstop.
 */
export async function detachSignedOutSession(args, deps = registrationDeps, { waitMs = SIGN_OUT_DETACH_WAIT_MS } = {}) {
  const work = detachSessionInstallation(args, deps).catch((error) => {
    logger.warn({ err: error, code: error?.code || null, context: "push.logout" }, "Push detach on logout failed; the attachment will expire on its own");
    return { detached: false };
  });
  let timer;
  const bound = new Promise((resolve) => {
    timer = setTimeout(() => {
      logger.warn({ context: "push.logout", waitMs }, "Push detach on logout is slow; answering now, the detach continues");
      resolve({ detached: false, pending: true });
    }, waitMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([work, bound]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the settings surface needs. */
export async function readPushState({ userId }, deps = registrationDeps) {
  const { installationModel, settingsModel } = deps;
  const status = deps.providerStatus();
  try {
    const [settingsRow, installations] = await Promise.all([
      settingsModel.getSettingsRow(userId),
      installationModel.listForUser(userId).catch((error) => {
        if (installationModel.isPushStoreMissing(error)) return null;
        throw error;
      }),
    ]);

    return {
      status: 200,
      body: {
        // Whether to offer the switch. No credential detail: a person cannot
        // act on "the key file is unreadable", and it is not theirs to know.
        available: installations === null ? { ios: false, android: false } : status.available,
        environment: status.environment,
        enabled: settingsRow?.settings?.notifications?.push?.enabled === true,
        devices: (installations || []).map((row) => ({
          installationId: row.installation_id,
          platform: row.platform,
          notificationsEnabled: row.notifications_enabled,
          // "Stopped working", not the provider's reason. A person can act on
          // the first and not on the second.
          unavailable: Boolean(row.disabled_at) || new Date(row.expires_at).getTime() <= deps.now(),
          lastSeenAt: row.last_seen_at,
        })),
      },
    };
  } catch (error) {
    logger.error({ err: error, context: "push.state", userId }, "Push state could not be read");
    return { status: 500, body: { code: "push_state_failed" } };
  }
}

/**
 * The account switch, the per-device switch, or both.
 *
 * Turning push off for the account deliberately does NOT detach any device.
 * The registration is what lets it be turned back on without asking the OS
 * for permission a second time, and someone silencing notifications has not
 * asked to be un-registered.
 */
export async function savePushPreferences({ userId, enabled, installationId, deviceEnabled }, deps = registrationDeps) {
  const { installationModel, settingsModel } = deps;
  try {
    if (enabled !== undefined) {
      // Validated against the same declaration the ordinary settings PATCH
      // uses, so this convenience route cannot write a shape that surface
      // would reject.
      const check = validatePatch("notifications", { push: { enabled: Boolean(enabled) } });
      if (!check.valid) return { status: 400, body: { code: "validation_error", details: check.errors } };

      // Compare-and-set like every other settings writer (iMac #1387 R1): a
      // blind whole-document write could put back a value a linked parent, or
      // any other save, changed after this read.
      await settingsModel.updateSettingsDocument(userId, (settings) => ({
        ...settings,
        notifications: {
          ...(settings.notifications || {}),
          // The person set it (#2695): a phone's grant no longer changes it.
          push: { ...(settings.notifications?.push || {}), enabled: Boolean(enabled), setByUser: true },
        },
      }));
    }

    if (installationId !== undefined && deviceEnabled !== undefined) {
      const updated = await installationModel.setDevicePreference({
        installationId, userId, notificationsEnabled: deviceEnabled,
      });
      if (!updated) return { status: 404, body: { code: "installation_not_found" } };
    }

    return await readPushState({ userId }, deps);
  } catch (error) {
    if (installationModel.isPushStoreMissing(error)) return STORE_MISSING;
    logger.error({ err: error, context: "push.preferences", userId }, "Push preferences could not be saved");
    return { status: 500, body: { code: "push_preferences_failed" } };
  }
}

/**
 * Where a tap goes.
 *
 * The payload carried an event reference and no destination, so this is what
 * turns one into the other — and what checks that the account asking is the
 * account the notification was written for. An event id is a reference, not a
 * bearer grant: a caller presenting someone else's gets exactly the answer
 * they would get for a number that was never an event.
 */
export async function resolveTap({ userId, eventId, installationId, tag }, deps = registrationDeps) {
  const { deliveryModel } = deps;
  try {
    const event = await deliveryModel.readEventForDelivery(String(eventId));
    if (!event || Number(event.user_id) !== userId) {
      return { status: 404, body: { code: "notification_unavailable", destination: "/app" } };
    }
    if (installationId || tag) {
      const installation = await deps.installationModel.findByInstallationId(installationId);
      if (!installation || Number(installation.user_id)!==Number(userId) || installation.disabled_at
        || Date.parse(installation.expires_at)<=deps.now() || attachmentTag({ installationId: installation.installation_id, revision: installation.attachment_revision })!==tag) {
        return { status: 404, body: { code: 'notification_unavailable', destination: '/app' } };
      }
    }
    const verdict = await deps.checkCurrentEvent(event, { now: deps.now(), mode: 'tap' });
    if (!verdict.ok) return { status: verdict.retry ? 503 : 404, body: { code: 'notification_unavailable', destination: '/app' } };
    return {
      status: 200,
      body: {
        destination: resolveTapDestination(event.nav_target),
        eventId: String(event.id),
        // Receiving or displaying a push is not reading it. The tap
        // navigates; /inbox/read is what marks anything read.
        status: event.status,
      },
    };
  } catch (error) {
    if (deliveryModel.isPushStoreMissing(error)) {
      return { status: 503, body: { code: "push_authority_unavailable" } };
    }
    logger.error({ err: error, context: "push.resolve", userId }, "Push tap could not be resolved");
    return { status: 503, body: { code: "push_resolve_failed", destination: "/app" } };
  }
}

// ─── Express handlers ────────────────────────────────────────────────

const respond = (res, result) => res.status(result.status).json(result.body);

function withUser(handler) {
  return async (req, res) => {
    const userId = sessionUserId(req);
    if (!userId) return res.status(401).json({ code: "unauthenticated" });
    return respond(res, await handler(req, userId, res));
  };
}

/**
 * Whether the session this request came in on still exists, read from the
 * store itself rather than the copy the request loaded when it started.
 */
function sessionStillLive(req, userId) {
  const store = req.sessionStore;
  if (!store || typeof store.get !== "function" || !req.sessionID) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    store.get(req.sessionID, (error, stored) => (error ? reject(error) : resolve(Number(stored?.user?.id) === userId)));
  });
}

/**
 * Whether a live session is stored under this row key -- the key a binding's
 * `session_ref` holds. The protected store answers it directly; a store
 * without that lookup (express-session's MemoryStore, in tests) is scanned.
 */
function sessionKeyStillLive(store, rowKey) {
  if (typeof store?.hasLiveKey === "function") return store.hasLiveKey(rowKey);
  if (typeof store?.all === "function") {
    return new Promise((resolve, reject) => store.all((error, sessions) => (error ? reject(error)
      : resolve(Object.keys(sessions || {}).some((sid) => sessionRowKey(sid) === rowKey)))));
  }
  return Promise.resolve(false);
}

export const registerInstallation = withUser(async (req, userId, res) => {
  // The binding is written naming this session (`session_ref`, r5 §8), and a
  // write that creates or re-labels a binding is checked against the session
  // store before and after (see attachInstallation).
  const result = await attachInstallation({
    userId, platform: req.body.platform, token: req.body.token, installationId: req.body.installationId,
    capabilities: req.body.capabilities,
    sessionRef: req.sessionID ? sessionRowKey(req.sessionID) : null,
    sessionLive: () => sessionStillLive(req, userId),
    sessionKeyLive: (key) => sessionKeyStillLive(req.sessionStore, key),
  });
  rememberSessionInstallation(req.session, result, { res, sessionId: req.sessionID });
  // PS-AGE-API-903: every successful registration records the zone it carried
  // (absent or malformed: unknown), stamped with THIS registration's
  // generation and written only while the row still carries it. A delayed
  // write from an older registration therefore matches nothing, and a zone
  // stamped before the latest refresh reads as unknown
  // (currentInstallationTimeZone), which suppresses a minor's push until a
  // registration records one. The registration itself stands (a phone that
  // cannot register gets no notifications at all) and says so truthfully:
  // `timeZoneRecorded` is false on a failed or superseded write.
  const installationId = result?.body?.registration?.installationId;
  if (result?.status < 300 && typeof installationId === "string") {
    let recorded = false;
    if (result.registrationGeneration) {
      recorded = await installationModelDefault.recordInstallationTimeZone({ installationId, userId, timeZone: req.body.timeZone ?? null, generation: result.registrationGeneration })
        .then((outcome) => outcome.recorded)
        .catch((error) => { logger.warn({ code: error?.code, context: "push.timeZone" }, "Installation time zone not recorded; it reads as unknown"); return false; });
    }
    result.body.registration.timeZoneRecorded = recorded;
    // 2.2.19k S3: the other accounts linked to this device (the account
    // switch) are bound to this installation as secondary bindings, so their
    // pushes reach the phone too, each labelled; bindings that no longer belong
    // here are detached. Only the installation's own attached account speaks
    // for it (the database checks), and a one-account device changes nothing.
    // Never fails the registration.
    const { syncInstallationAccounts } = await import("../roraArch/services/accountDevices.js");
    await syncInstallationAccounts(req, { installationId, userId });
  }
  return result;
});

export const detachInstallation = withUser((req, userId) => detachInstallationFor({
  userId, installationId: req.body.installationId,
}));

export const getPushState = withUser((req, userId) => readPushState({ userId }));

export const updatePushPreferences = withUser((req, userId) => savePushPreferences({
  userId, enabled: req.body.enabled, installationId: req.body.installationId, deviceEnabled: req.body.deviceEnabled,
}));

export const resolvePushTap = withUser((req, userId) => resolveTap({ userId, eventId: req.body.eventId, installationId: req.body.installationId, tag: req.body.tag }));

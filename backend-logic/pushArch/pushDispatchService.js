import { checkCurrentEvent, logDenial } from "./pushEligibility.js";
/**
 * Enqueue, and then send.
 *
 * ─── THE EVENT-COMMIT / ENQUEUE GAP, STATED PLAINLY ────────────────────────
 *
 * `inboxModel.createInboxEvent()` commits the notification and then calls
 * `enqueueForInboxEvent`. Those are two writes, not one, and a process that
 * dies between them leaves a durable notification that no phone was told
 * about. There are three ways to close that and this code takes the third:
 *
 *   1. A trigger on `inbox_events`. Atomic, and the wrong trade: it puts Track
 *      B's delivery concern inside a shared, high-traffic table that Track A
 *      also reads, and a bug in it would fail the product write itself.
 *   2. A transaction spanning both. PostgREST cannot express one, and the
 *      emitters are not written to carry a transaction handle.
 *   3. Enqueue inline for speed, and RECONCILE on a bounded window. The sweep
 *      re-reads recent notifications that have no delivery row and enqueues
 *      them. Because the outbox has a unique index on
 *      (event_id, installation_id), the sweep's work is free when the inline
 *      path already succeeded.
 *
 * So the guarantee is: a notification is enqueued inline, or within one sweep
 * interval, or never — and "never" only if it was already ineligible. It is
 * not exactly-once, and nothing here claims it is.
 *
 * ─── WHY ENQUEUE NEVER THROWS ──────────────────────────────────────────────
 *
 * The same rule `realtimeEmit.js` states for the doorbell: the notification is
 * already committed and already readable over HTTP. A `sendMessage` must not
 * fail because a push could not be queued, and a provider outage must not
 * fail a product action that already happened.
 *
 * ─── WHY ELIGIBILITY IS CHECKED TWICE ──────────────────────────────────────
 *
 * The gate ran at emission. Then the row sat in a queue. In between, the
 * person may have read the notification in the app, turned the category off,
 * muted the Verse, left it, signed out, or handed the phone to someone else.
 * An old authorisation decision is not evidence about the present, so every
 * mutable fact is re-read immediately before the send — and a lookup that
 * FAILS causes a retry, never a speculative send.
 */
import { readEffectiveAgeStatus } from "../roraArch/services/accountAgeSignalService.js";
import { quietHoursActive } from "../roraArch/contracts/minorQuietHours.js";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import * as settingsModel from "../roraArch/models/settingsModel.js";
import { settingForEvent } from "../roraArch/contracts/inboxEventVocabulary.js";
import {
  FAILURE_CLASS, BASE_BACKOFF_SECONDS, PUSHABLE_EVENT_TYPES,
  buildPushPayload, buildConversationPayload, assertPayloadIsPrivacySafe, isPushableEvent,
  isRetryableFailure, retiresRegistration, ttlSecondsFor, withBadge, accountLabel, withAccountLabel,
} from "./pushContract.js";
import * as installationModel from "./pushInstallationModel.js";
import { currentInstallationTimeZone } from "./pushInstallationModel.js";
import * as deliveryModel from "./pushDeliveryModel.js";
import { attachmentTag } from "./pushIdentity.js";
import { effectiveProtocol, PROTOCOL_V1, PROTOCOL_V2 } from "./pushProtocol.js";
import { conversationKey } from "./pushDisplayCredential.js";
import {
  DM_EVENT_TYPE, alertDecision, badgeTotal, conversationUnread, supersededByNewer, threadIdOf,
} from "./pushConversation.js";
import { assertSendableBinding, pushProviderStatus } from "./providers/providerConfig.js";
import { invalidTokenAppliesToCurrentRow } from "./providers/providerClassification.js";
import { sendApns } from "./providers/apnsAdapter.js";
import { sendFcm } from "./providers/fcmAdapter.js";

/**
 * Everything that talks to something outside this file, in one place, so a
 * test can replace any of it without a database, a provider or a clock.
 */
export const defaultDeps = Object.freeze({
  db: supabase,
  installationModel,
  deliveryModel,
  providerStatus: () => pushProviderStatus(),
  sendApns,
  sendFcm,
  authority: {
    checkCurrentEvent,
    getSettingsRow: (userId) => settingsModel.getSettingsRow(userId),
    // PS-AGE-API-903: the account's effective age status (lowest-age rule).
    ageStatus: (userId) => readEffectiveAgeStatus(userId),
  },
  // Protocol 2 (conversation notifications). With the cohort unset,
  // `protocolFor` answers 1 without a query and nothing below it runs.
  conversation: {
    protocolFor: (installation, db) => effectiveProtocol(installation, { db }),
    superseded: supersededByNewer,
    unread: conversationUnread,
    alertDecision,
    badgeTotal: (userId) => badgeTotal(userId),
  },
  now: () => Date.now(),
});

/** Push is opt-in. An absent key means off, never on. */
export function accountPushEnabled(settings) {
  return settings?.notifications?.push?.enabled === true;
}

export function accountCategoryEnabled(settings, category) {
  if (!category) return true; // ungated platform / moderation notices
  return settings?.notifications?.[category] !== false;
}

/**
 * Queue a notification to every device its recipient is currently reachable
 * on. Called from the one choke point every emitter already passes through.
 *
 * `attachedBefore` is set only by the recovery sweep. Inline, the set of
 * devices IS the set that existed when the notification was written, because
 * the two happen moments apart. A sweep runs minutes later, and by then a
 * phone may have attached that was not there at the time — handing it the
 * backlog would be backfill wearing recovery's clothes. Passing the event's
 * own timestamp limits recovery to what the inline path would have done.
 */
export async function enqueueForInboxEvent(event, deps = defaultDeps, { attachedBefore = null } = {}) {
  try {
    if (!event?.id || !event?.user_id || !isPushableEvent(event.event_type)) return 0;

    const status = deps.providerStatus();
    if (!status.enabled) return 0;

    const settingsRow = await deps.authority.getSettingsRow(event.user_id);
    // 2.2.19z (#2693): a denial is logged (rule + event kind, no ids): the
    // owner's switch being off was invisible in #2684.
    if (!accountPushEnabled(settingsRow?.settings)) { logDenial("push_off", event.event_type, "enqueue"); return 0; }

    let installations = await deps.installationModel.listDispatchable(event.user_id, deps.db);
    if (attachedBefore) {
      const cutoff = Date.parse(attachedBefore);
      installations = installations.filter(
        (installation) => installation.attached_at && Date.parse(installation.attached_at) <= cutoff,
      );
    }
    if (!installations.length) { logDenial("no_device", event.event_type, "enqueue"); return 0; }

    if (!event.created_at) {
      event = await deps.deliveryModel.readEventForDelivery(event.id, deps.db);
      if (!event) return 0;
    }
    const category = settingForEvent(event.event_type);
    const expiresAt = new Date(Date.parse(event.created_at) + ttlSecondsFor(category) * 1000).toISOString();
    if (Date.parse(expiresAt) <= deps.now()) { logDenial("event_expired", event.event_type, "enqueue"); return 0; }

    const rows = installations.map((installation) => ({
      event_id: event.id,
      user_id: event.user_id,
      installation_id: installation.installation_id,
      attachment_revision: installation.attachment_revision,
      category,
      expires_at: expiresAt,
    }));

    return await deps.deliveryModel.enqueueDeliveries(rows, deps.db);
  } catch (error) {
    // An unapplied migration must not turn into a retry storm or a log flood
    // on every notification the product writes.
    if (deps.deliveryModel.isPushStoreMissing?.(error) || installationModel.isPushStoreMissing(error)) {
      logger.debug({ context: "push.enqueue" }, "Push store is not present; notification queued nowhere");
      return 0;
    }
    logger.warn({ err: error, context: "push.enqueue", eventId: event?.id }, "Push could not be queued; the notification is unaffected");
    return 0;
  }
}

/**
 * Is this delivery still worth making?
 *
 * Returns `{ ok }`, `{ suppress, reason }` — a decision that will never become
 * true again — or `{ retry, reason }` for a lookup that failed and might
 * succeed shortly. The distinction matters: suppressing a transient failure
 * silently drops a real notification, and retrying a permanent one burns the
 * budget for nothing.
 */
export async function evaluateEligibility({ delivery, installation, event, account }, deps = defaultDeps) {
  if (!installation) return { suppress: true, reason: "installation_gone" };
  if (installation.disabled_at) return { suppress: true, reason: "installation_disabled" };
  if (!installation.notifications_enabled) return { suppress: true, reason: "device_off" };
  if (new Date(installation.expires_at).getTime() <= deps.now()) {
    return { suppress: true, reason: "attachment_expired" };
  }
  if (Number(delivery.attachment_revision) < 0) {
    // 2.2.19k S3: queued under a SECONDARY binding (another account is active
    // on this device; this one is linked to it). The same two checks, against
    // that binding: still this account's, still the same revision. The device
    // switch, expiry and provider state above are the installation's and
    // apply to every account on it.
    if (Number(installation.user_id) === Number(delivery.user_id)) {
      // The account became the device's active one: its secondary binding has
      // ended, and the primary binding carries its notifications from now on.
      return { suppress: true, reason: "binding_superseded" };
    }
    let binding = account;
    if (binding === undefined) {
      if (typeof deps.installationModel?.findAccountBinding !== "function") return { suppress: true, reason: "account_changed" };
      try {
        binding = await deps.installationModel.findAccountBinding({ installationId: installation.installation_id, userId: delivery.user_id }, deps.db);
      } catch (error) {
        logger.warn({ code: error?.code || null, context: "push.eligibility" }, "Secondary binding unreadable; retrying rather than sending");
        return { retry: true, reason: "binding_unavailable" };
      }
    }
    if (binding?.binding !== "secondary") return { suppress: true, reason: "account_changed" };
    if (-Number(binding.revision) !== Number(delivery.attachment_revision)) {
      return { suppress: true, reason: "binding_superseded" };
    }
    // Never sent unlabelled: the app could neither name the account nor switch to it.
    if (!accountLabel({ key: binding.linkId, username: binding.username })) return { suppress: true, reason: "account_unlabelled" };
  } else {
    // The two checks that stop account A's notification reaching account B.
    if (Number(installation.user_id) !== Number(delivery.user_id)) {
      return { suppress: true, reason: "account_changed" };
    }
    if (Number(installation.attachment_revision) !== Number(delivery.attachment_revision)) {
      return { suppress: true, reason: "binding_superseded" };
    }
    // The request that wrote this binding has not (yet) seen its session live
    // after the write: it may be a phone that signed out while registering.
    // Never sent to; retried until the writer or the sweep settles it (a
    // detach then suppresses this delivery above). Absent column: confirmed.
    if (installation.binding_confirmed_at === null) {
      return { retry: true, reason: "binding_unconfirmed" };
    }
  }

  if (!event) return { suppress: true, reason: "event_gone" };
  if (Number(event.user_id) !== Number(delivery.user_id)) {
    return { suppress: true, reason: "recipient_mismatch" };
  }
  // Already dealt with in the app. A push now would be an interruption about
  // something the person has already seen.
  if (event.event_type !== "direct_message_received" && ["read", "resolved", "dismissed", "archived"].includes(String(event.status))) {
    return { suppress: true, reason: "already_seen" };
  }

  let settings;
  try {
    settings = (await deps.authority.getSettingsRow(delivery.user_id))?.settings;
  } catch (error) {
    logger.warn({ err: error, context: "push.eligibility" }, "Preference lookup failed; retrying rather than sending");
    return { retry: true, reason: "settings_unavailable" };
  }
  if (!accountPushEnabled(settings)) return { suppress: true, reason: "push_off" };
  if (!accountCategoryEnabled(settings, delivery.category)) return { suppress: true, reason: "category_off" };

  // PS-AGE-API-903 (owner 16-8): no push to a 16-17 account (or one whose age
  // is unknown) during quiet hours in the device's local time; an unknown
  // zone is quiet. Only the push is suppressed: the in-app notification stays.
  // An age status that can't be read retries rather than sends.
  let age;
  try {
    age = await deps.authority.ageStatus(delivery.user_id);
  } catch (error) {
    logger.warn({ code: error?.code, context: "push.eligibility" }, "Age status unavailable; retrying rather than sending");
    return { retry: true, reason: "age_status_unavailable" };
  }
  // A restricted or held account (under 16, revoked consent, an unstored
  // sign-up signal) gets no push at all.
  if (age?.restricted === true || age?.held === true) return { suppress: true, reason: "age_restricted" };
  if (age?.minorMode !== false) {
    // Only a zone recorded by the latest registration counts (a stale one is unknown: quiet).
    const quiet = quietHoursActive({ now: new Date(deps.now()), timeZone: currentInstallationTimeZone(installation) });
    if (quiet.quiet) return { suppress: true, reason: "minor_quiet_hours" };
  }

  try {
    return await deps.authority.checkCurrentEvent(event, { db: deps.db, now: deps.now(), mode: 'dispatch' });
  } catch (error) {
    logger.warn({ code: error?.code, context: 'push.eligibility' }, 'Current authority unavailable; retrying');
    return { retry: true, reason: 'authority_unavailable' };
  }

}

/**
 * The payload for one eligible delivery.
 *
 * Protocol 1 (every installation unless both the device and the cohort say
 * otherwise): exactly the v1 payload. Protocol 2: a DM becomes the
 * conversation's current notification -- dropped when a newer one has already
 * replaced it or the conversation is read, otherwise carrying the unread
 * count, the run's alert decision and the badge. Other categories stay v1 and
 * gain the badge on an iPhone.
 *
 * Returns `{ payload, protocol, alert }` or `{ suppress: reason }`; throws
 * when a read fails.
 */
export async function payloadFor({ delivery, installation, event, account = null }, deps = defaultDeps) {
  const label = account?.linkId && account?.username ? { key: account.linkId, username: account.username } : null;
  if (account?.binding === "secondary") {
    // 2.2.19k S3: a push for a linked account that is NOT the device's active
    // one. Always protocol 1: the device's renderer holds only the active
    // account's display credential and conversation secret, so a conversation
    // payload could be neither authorised nor grouped for this account, and no
    // badge (the icon's number is the active account's). Its tag is the one
    // this installation's binding WILL carry once this account is its active
    // one (the revision after the current), which is what a tap that switches
    // to the account and is replayed afterwards is checked against. Until then
    // it matches no binding the device holds, so a client that does not read
    // `acct` ignores it, as it ignores any other account's push.
    const tag = attachmentTag({ installationId: installation.installation_id, revision: Number(installation.attachment_revision) + 1 });
    const payload = withAccountLabel(buildPushPayload({ eventType: event.event_type, eventId: event.id, attachmentTag: tag, category: delivery.category }), label);
    return { protocol: PROTOCOL_V1, payload };
  }
  const tag = attachmentTag({
    installationId: installation.installation_id,
    revision: installation.attachment_revision,
  });
  // A caller without the conversation dependencies (the v1 test harnesses)
  // is protocol 1, as every installation was before v2.
  const protocol = deps.conversation ? await deps.conversation.protocolFor(installation, deps.db) : PROTOCOL_V1;

  if (protocol === PROTOCOL_V2 && event.event_type === DM_EVENT_TYPE) {
    const threadId = threadIdOf(event);
    if (!threadId) return { suppress: "not_pushable" };
    if (await deps.conversation.superseded({ event, installationId: installation.installation_id, db: deps.db })) {
      return { suppress: "superseded" };
    }
    const unread = await deps.conversation.unread({ userId: Number(event.user_id), threadId, db: deps.db });
    if (unread < 1) return { suppress: "already_seen" };
    const { alert } = await deps.conversation.alertDecision({ delivery, event, installationId: installation.installation_id, db: deps.db });
    const { badge } = await deps.conversation.badgeTotal(Number(event.user_id));
    const groupKey = conversationKey({
      installationId: installation.installation_id, revision: installation.attachment_revision, threadId,
    });
    if (!groupKey) return { suppress: "not_pushable" };
    return {
      protocol, alert,
      payload: withAccountLabel(buildConversationPayload({ eventId: event.id, attachmentTag: tag, groupKey, unread, alert, badge }), label),
    };
  }

  let payload = buildPushPayload({ eventType: event.event_type, eventId: event.id, attachmentTag: tag, category: delivery.category });
  if (payload && protocol === PROTOCOL_V2 && installation.provider === "apns") {
    payload = withBadge(payload, (await deps.conversation.badgeTotal(Number(event.user_id))).badge);
  }
  // On a device that carries other accounts too, the active account's pushes
  // are labelled as well (`acct`); on a one-account device `label` is null.
  return { protocol, payload: withAccountLabel(payload, label) };
}

/**
 * The account binding a delivery goes through (2.2.19k S3): a secondary
 * binding (negative revision) or, on a multi-account device, the label of the
 * installation's own account. Null on a one-account device, and for a harness
 * without the lookup. A failed read: thrown for a secondary delivery (it
 * retries), and for a primary one answered as null (it is sent unlabelled,
 * exactly as before 2.2.19k).
 */
async function deliveryAccount({ delivery, installation }, deps) {
  if (!installation || typeof deps.installationModel?.findAccountBinding !== "function") return null;
  const secondary = Number(delivery.attachment_revision) < 0;
  if (!secondary && Number(installation.user_id) !== Number(delivery.user_id)) return null;
  try {
    return await deps.installationModel.findAccountBinding({ installationId: installation.installation_id, userId: delivery.user_id }, deps.db);
  } catch (error) {
    if (secondary) throw error;
    logger.debug?.({ code: error?.code || null, context: "push.send" }, "Account label unavailable; sending unlabelled");
    return null;
  }
}

/**
 * 2.2.19z (#2704): which APNs host an iPhone's token belongs to, learned per
 * installation. The app reports no environment, and the one this server
 * stamps on the row (`environment`, the deployment's partition) says nothing
 * about the build: a devicectl build's token is a sandbox token, an App Store
 * or TestFlight build's is a production one, and each answers
 * `BadDeviceToken` on the other host.
 *
 * So: the host that last accepted this token (`apns_environment`), or
 * production for a token nothing has accepted yet. On `BadDeviceToken`, ONE
 * retry on the other host, logged with the rule and both environments (never
 * the token). Whatever accepts is remembered on the row (only while the row
 * still holds the token that was sent), so the next send goes straight there;
 * a remembered host that later answers `BadDeviceToken` is re-learned the same
 * way. Both hosts refusing returns the second answer, which retires the
 * registration as any invalid token does.
 */
export const APNS_ENVIRONMENT_RULE = "apns_environment_fallback";

// The answers that mean "try the other host". `BadDeviceToken`: the token belongs to the other environment.
// `BadEnvironmentKeyInToken` (2.2.19z live, 24 Nov): Rora's signing key is not enabled for this host's environment
// (an APNs key can be limited to sandbox or to production), so only the other host can carry it.
const APNS_HOST_FALLBACK_CODES = new Set(["BadDeviceToken", "BadEnvironmentKeyInToken"]);

export async function sendApnsLearningEnvironment({ installation, token, payload, config }, deps = defaultDeps) {
  const learned = installation.apns_environment === "development" || installation.apns_environment === "production"
    ? installation.apns_environment : null;
  let environment = learned || "production";
  let result = await deps.sendApns({ token, payload, config, environment, now: deps.now() });
  if (!result.accepted && APNS_HOST_FALLBACK_CODES.has(result.code)) {
    const first = environment, firstResult = result;
    environment = first === "production" ? "development" : "production";
    result = await deps.sendApns({ token, payload, config, environment, now: deps.now() });
    logger.info({
      context: "push.apns", rule: APNS_ENVIRONMENT_RULE, platform: installation.platform,
      learned: learned || "none", refused: first, refusedCode: firstResult.code, retried: environment,
      accepted: Boolean(result.accepted), code: result.accepted ? null : result.code,
    }, result.accepted
      ? "APNs refused one environment and accepted the other; remembered"
      : "APNs refused both environments");
    if (!result.accepted && firstResult.code === "BadEnvironmentKeyInToken" && result.code === "BadDeviceToken") {
      // The token belongs to the first host, which our key can't reach: a fault in Rora's key, not the token. Never
      // retire the registration for it; answer the key's configuration failure (retried later) instead.
      return { ...firstResult, environment: first };
    }
  }
  if (result.accepted && environment !== learned && typeof deps.installationModel.rememberApnsEnvironment === "function") {
    try {
      await deps.installationModel.rememberApnsEnvironment({
        installationId: installation.installation_id, tokenHash: installation.token_hash, environment,
      }, deps.db);
    } catch (error) {
      // The send succeeded; the next one simply learns again.
      logger.warn({ context: "push.apns", rule: APNS_ENVIRONMENT_RULE, code: error?.code || null }, "APNs environment could not be remembered");
    }
  }
  return { ...result, environment };
}

/**
 * One delivery, end to end. Returns the outcome for the caller's summary; the
 * durable state transition has already been written before it returns.
 */
export async function sendOne(delivery, deps = defaultDeps) {
  const installation = await deps.installationModel.findByInstallationId(delivery.installation_id, deps.db);
  const event = await deps.deliveryModel.readEventForDelivery(delivery.event_id, deps.db);

  let account;
  try {
    account = await deliveryAccount({ delivery, installation }, deps);
  } catch (error) {
    logger.warn({ code: error?.code || null, context: "push.send" }, "Secondary binding unreadable; retrying rather than sending");
    await deps.deliveryModel.failDelivery({ id: delivery.id, code: "binding_unavailable", retryable: true }, deps.db);
    return { outcome: "retry", reason: "binding_unavailable" };
  }

  const eligibility = await evaluateEligibility({ delivery, installation, event, account }, deps);
  if (eligibility.suppress) {
    await deps.deliveryModel.suppressDelivery({ id: delivery.id, reason: eligibility.reason }, deps.db);
    return { outcome: "suppressed", reason: eligibility.reason };
  }
  if (eligibility.retry) {
    await deps.deliveryModel.failDelivery({
      id: delivery.id, code: eligibility.reason, retryable: true,
    }, deps.db);
    return { outcome: "retry", reason: eligibility.reason };
  }

  const status = deps.providerStatus();
  const binding = assertSendableBinding(installation, status);
  if (!binding.ok) {
    // A namespace or environment that belongs to a different deployment can
    // never become sendable here, so it is terminal rather than a retry that
    // would run out the budget slowly. Missing configuration IS retryable: an
    // operator fix away, and bounded by the attempt budget.
    const permanent = binding.reason === "namespace_mismatch" || binding.reason === "environment_mismatch";
    if (permanent) {
      await deps.deliveryModel.suppressDelivery({ id: delivery.id, reason: binding.reason }, deps.db);
      return { outcome: "suppressed", reason: binding.reason };
    }
    await deps.deliveryModel.failDelivery({
      id: delivery.id, code: binding.reason, retryable: true,
    }, deps.db);
    return { outcome: "retry", reason: binding.reason };
  }

  let built;
  try {
    built = await payloadFor({ delivery, installation, event, account }, deps);
  } catch (error) {
    // The protocol, count or run could not be read. Retry rather than send a
    // guess: a wrong guess splits one conversation into two notifications.
    logger.warn({ code: error?.code, context: "push.send" }, "Conversation state unavailable; retrying");
    await deps.deliveryModel.failDelivery({ id: delivery.id, code: "conversation_unavailable", retryable: true }, deps.db);
    return { outcome: "retry", reason: "conversation_unavailable" };
  }
  if (built.suppress) {
    await deps.deliveryModel.suppressDelivery({ id: delivery.id, reason: built.suppress }, deps.db);
    return { outcome: "suppressed", reason: built.suppress };
  }
  const { payload } = built;
  if (!payload) {
    await deps.deliveryModel.suppressDelivery({ id: delivery.id, reason: "not_pushable" }, deps.db);
    return { outcome: "suppressed", reason: "not_pushable" };
  }
  // Runs on every send, not only in tests. See the note in pushContract.js.
  assertPayloadIsPrivacySafe(payload);

  const token = await deps.installationModel.readToken(installation.installation_id, deps.db);
  if (!token) {
    await deps.deliveryModel.suppressDelivery({ id: delivery.id, reason: "token_unreadable" }, deps.db);
    return { outcome: "suppressed", reason: "token_unreadable" };
  }

  const result = installation.provider === "apns"
    ? await sendApnsLearningEnvironment({ installation, token, payload, config: binding.provider }, deps)
    : await deps.sendFcm({ token, payload, config: binding.provider, now: deps.now() });

  if (result.accepted) {
    await deps.deliveryModel.completeDelivery({
      id: delivery.id, providerMessageId: result.messageId, uncertain: false,
    }, deps.db);
    return built.protocol === PROTOCOL_V2 ? { outcome: "accepted", protocol: PROTOCOL_V2, alert: built.alert } : { outcome: "accepted" };
  }

  if (retiresRegistration(result.failureClass)) {
    // Apple's 410 carries the moment it decided the token was dead. If our
    // token is NEWER than that, it is talking about a registration this device
    // has already replaced, and acting on it would delete the live one.
    const applies = invalidTokenAppliesToCurrentRow({
      providerTimestampMs: result.providerTimestampMs,
      tokenUpdatedAt: installation.token_updated_at,
    });
    if (applies) {
      await deps.installationModel.disableInstallation({
        installationId: installation.installation_id,
        expectedRevision: installation.attachment_revision,
        tokenHash: installation.token_hash,
        reason: result.code,
      }, deps.db);
      await deps.deliveryModel.failDelivery({
        id: delivery.id, code: result.code, retryable: false, uncertain: false,
      }, deps.db);
      return { outcome: "failed", reason: result.code, retiredInstallation: true };
    }
    // The token moved on. Retry against the new one.
    await deps.deliveryModel.failDelivery({
      id: delivery.id, code: `${result.code}_stale`, retryable: true,
    }, deps.db);
    return { outcome: "retry", reason: `${result.code}_stale` };
  }

  if (result.failureClass !== FAILURE_CLASS.UNCERTAIN) {
    await deps.installationModel.noteFailure({ installationId: installation.installation_id }, deps.db).catch(() => {});
  }

  const state = await deps.deliveryModel.failDelivery({
    id: delivery.id,
    code: result.code,
    retryable: isRetryableFailure(result.failureClass),
    uncertain: Boolean(result.uncertain),
    // Both providers may ask us to wait. Raising the base interval is the
    // honest way to honour it through a backoff the database computes: the
    // first retry is then never sooner than they asked, and later ones are
    // further out still.
    baseBackoffSeconds: result.retryAfterSeconds
      ? Math.max(BASE_BACKOFF_SECONDS, result.retryAfterSeconds)
      : BASE_BACKOFF_SECONDS,
  }, deps.db);

  return { outcome: state === "failed" ? "failed" : "retry", reason: result.code, uncertain: Boolean(result.uncertain) };
}

/**
 * The reconciliation sweep. See the header.
 *
 * `untilIso` deliberately stops short of the present so the sweep never races
 * the inline enqueue for an event written moments ago.
 *
 * ─── HOW THE BUDGET IS SPENT ───────────────────────────────────────────────
 *
 * The read returns only events that still need work, so `pageSize` is a page
 * of real candidates rather than a slice of the window. The pass walks the
 * window forward by keyset cursor until it runs out of candidates or out of
 * `maxEvents`, which is what bounds the database work.
 *
 * ─── WHY THE CURSOR RESETS WHEN THE WINDOW IS EXHAUSTED ────────────────────
 *
 * Carrying a cursor forever would be a one-way scan: an event that commits
 * with a timestamp behind the cursor — a long transaction, a clock that moved
 * — would be stepped over and never revisited. So the cursor is kept ONLY
 * when the budget stopped the pass mid-window, and dropped the moment the
 * window is finished. Every unbudgeted pass therefore starts at the beginning
 * of the window again, which costs nothing now that already-covered work is
 * filtered in SQL. A worker restart loses the cursor, which is the same safe
 * state as finishing a window.
 *
 * Returns a summary that distinguishes what was recovered from what is still
 * waiting, what can no longer be delivered, and whether the pass ran out of
 * budget before the window ended — `exhausted: true` is the signal that
 * recovery is falling behind, and it is the only one an operator can act on.
 */
export async function reconcileMissedEvents({
  lookbackMs = 15 * 60 * 1000,
  settleMs = 60 * 1000,
  pageSize = 200,
  maxEvents = 1000,
  resumeAfter = null,
} = {}, deps = defaultDeps) {
  const now = deps.now();
  const sinceIso = new Date(now - lookbackMs).toISOString();
  const untilIso = new Date(now - settleMs).toISOString();

  // Nothing to reconcile towards. `runDispatchPass` returns here for the same
  // reason: scanning for work that cannot be sent is work for nothing.
  if (!deps.providerStatus().enabled) {
    return {
      scanned: 0, queued: 0, recovered: 0, pending: 0, expired: 0,
      exhausted: false, resumeAfter: null, skipped: "push_disabled",
    };
  }

  // A cursor from a previous pass that has since fallen out of the window is
  // meaningless; start again rather than skip the events that replaced it.
  let cursor = resumeAfter && Date.parse(resumeAfter.createdAt) >= Date.parse(sinceIso)
    ? resumeAfter
    : null;

  const summary = {
    scanned: 0, queued: 0, recovered: 0, pending: 0, expired: 0,
    exhausted: false, resumeAfter: null,
  };

  while (summary.scanned < maxEvents) {
    const limit = Math.min(pageSize, maxEvents - summary.scanned);
    let events;
    try {
      events = await deps.deliveryModel.findRecoverableEvents({
        sinceIso, untilIso, eventTypes: PUSHABLE_EVENT_TYPES, limit, after: cursor,
      }, deps.db);
    } catch (error) {
      // Recovery silently doing nothing is worse than recovery failing
      // loudly: the inline path would keep working and the holes would keep
      // accumulating unseen. Say so at warn level and let the caller report it.
      if (deps.deliveryModel.isPushStoreMissing?.(error)) {
        logger.warn({ context: "push.reconcile" },
          "Recovery is not running: apply the Phase 7 push migration before this build");
        return { ...summary, unavailable: "recovery_read_missing" };
      }
      throw error;
    }
    if (!events.length) break;

    for (const event of events) {
      summary.scanned += 1;
      cursor = { createdAt: event.created_at, id: event.id };

      // An event past its own TTL will never get a delivery row, so it would
      // otherwise come back every pass and hold the front of the queue.
      // Counted separately because it is a loss, not a backlog.
      const ttlMs = ttlSecondsFor(settingForEvent(event.event_type)) * 1000;
      if (Date.parse(event.created_at) + ttlMs <= now) { summary.expired += 1; continue; }

      const written = await enqueueForInboxEvent(event, deps, { attachedBefore: event.created_at });
      if (written > 0) { summary.recovered += 1; summary.queued += written; }
      else summary.pending += 1;
    }

    if (events.length < limit) break; // the window is finished
  }

  if (summary.scanned >= maxEvents) {
    summary.exhausted = true;
    summary.resumeAfter = cursor;
  }

  if (summary.queued || summary.exhausted) {
    logger.info({ context: "push.reconcile", ...summary },
      "Reconciliation queued notifications the inline path missed");
  }
  return summary;
}

/** How long a binding may stay unconfirmed before the sweep settles it. */
export const UNCONFIRMED_BINDING_MIN_AGE_SECONDS = 120;

/**
 * The sweep for bindings their writer could neither confirm nor undo (see
 * `attachInstallation`): confirmed when the session that wrote one is still
 * live, detached otherwise. Never throws; answers the counts, or null before
 * the migration.
 */
export async function settleUnconfirmedBindings(deps = defaultDeps, { minAgeSeconds = UNCONFIRMED_BINDING_MIN_AGE_SECONDS } = {}) {
  try {
    const settled = await deps.installationModel.settleUnconfirmedBindings({ minAgeSeconds }, deps.db);
    if (settled && (settled.confirmed || settled.detached)) {
      logger.info({ context: "push.settle", confirmed: settled.confirmed, detached: settled.detached }, "Unconfirmed push bindings settled");
    }
    return settled;
  } catch (error) {
    logger.warn({ code: error?.code || null, context: "push.settle" }, "Unconfirmed push bindings could not be settled; the next pass tries again");
    return null;
  }
}

/**
 * One pass of the worker: recover, expire, claim, send.
 *
 * Order matters. Lapsed leases go back in the queue BEFORE the claim, so a
 * crashed worker's rows are picked up in the same pass rather than the next
 * one; expiry runs before the claim so nothing is claimed only to be found
 * stale.
 */
export async function runDispatchPass({ worker, batch = 20, leaseSeconds = 120 } = {}, deps = defaultDeps) {
  const summary = { reclaimed: 0, expired: 0, claimed: 0, accepted: 0, retried: 0, failed: 0, suppressed: 0, uncertain: 0 };

  const status = deps.providerStatus();
  if (!status.enabled) return { ...summary, skipped: "push_disabled" };
  if (!status.apns.ready && !status.fcm.ready) {
    // Claiming work we cannot possibly send would burn the attempt budget of
    // every queued notification against a configuration problem.
    return { ...summary, skipped: "no_provider_configured" };
  }

  summary.reclaimed = await deps.deliveryModel.reclaimExpiredLeases(100, deps.db);
  summary.expired = await deps.deliveryModel.expireDeliveries(500, deps.db);

  const claimed = await deps.deliveryModel.claimDeliveries({ worker, limit: batch, leaseSeconds }, deps.db);
  summary.claimed = claimed.length;

  for (const delivery of claimed) {
    try {
      const result = await sendOne(delivery, deps);
      if (result.uncertain) summary.uncertain += 1;
      if (result.outcome === "accepted") summary.accepted += 1;
      else if (result.outcome === "retry") summary.retried += 1;
      else if (result.outcome === "failed") summary.failed += 1;
      else if (result.outcome === "suppressed") summary.suppressed += 1;
    } catch (error) {
      // One bad row must not abandon the rest of the batch, and must not hold
      // its lease until it lapses either.
      logger.error({ err: error, context: "push.send", deliveryId: delivery.id }, "Delivery failed unexpectedly");
      await deps.deliveryModel.failDelivery({
        id: delivery.id, code: "worker_exception", retryable: true,
      }, deps.db).catch(() => {});
      summary.retried += 1;
    }
  }

  return summary;
}

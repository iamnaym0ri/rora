/**
 * The push contract — the one place that decides what a push says, what it
 * carries, and when it is worth sending at all.
 *
 * Pure. No database, no provider, no network, so every branch here is
 * exercisable by a contract test and every rule below is readable in one file
 * instead of being spread across a sender and a worker.
 *
 * ─── PUSH IS THE THIRD CHANNEL, NOT A SECOND SET OF PREFERENCES ────────────
 *
 * Rora already decides what a person is told. `inboxService.gateEvent()` runs
 * the account category gate (fails closed), the per-Verse mute (fails open by
 * design) and the block check; `inboxModel.createInboxEvent()` is the single
 * choke point all ~19 emitters pass through. The email digest is built on
 * exactly that fact, and says so in its own header: "a CHANNEL, not a second
 * set of preferences … the gate ran once, at emission, and this reads what
 * survived."
 *
 * Push obeys the same rule. A delivery points at an `inbox_events` row that
 * already passed every gate. There is no second vocabulary, no second
 * recipient rule and no second unread counter — and critically, a push that
 * fails changes nothing about the authoritative notification, which is
 * already durable and already readable over HTTP.
 *
 * ─── WHY THE PAYLOAD IS NEARLY EMPTY ───────────────────────────────────────
 *
 * `realtimeEmit.js` states the house doctrine: "DOORBELL BY DEFAULT … the
 * client is told which topic changed and rereads from the endpoint that is
 * authoritative anyway … a realtime bug can never show a viewer data they are
 * not entitled to, because the authoritative read applies the same privacy
 * filters it always did."
 *
 * A push leaves Rora entirely — Apple and Google handle it, it may sit on a
 * lock screen, and it cannot be recalled. So it gets LESS than the realtime
 * doorbell, not more. What crosses the wire is: a schema version, an opaque
 * event reference, an attachment tag, and a category. No account id, no user
 * name, no Verse name or slug, no message text, no media URL, no token, no
 * membership or audience fact. The visible copy names a KIND of event and
 * nothing that happened.
 *
 * That is also why there is no destination path in the payload. The device
 * asks Rora where to go after it authenticates, and Rora answers only if that
 * account still owns the event. An event id in a payload is a reference, not
 * a grant.
 *
 * ─── WHY THE ATTACHMENT TAG ────────────────────────────────────────────────
 *
 * A phone can hold account A's queued notification and account B's session,
 * because a push already handed to the OS cannot be recalled. The device must
 * be able to tell that a notification is not for whoever is signed in now,
 * WITHOUT the payload naming either account. So each attachment gets a random
 * tag, returned once to the client that made it and echoed in every push for
 * that attachment. A tag the client does not recognise means "not for this
 * account": ignore it, never route it, and never switch accounts to make it
 * fit.
 */

/** Bumped when the payload's shape changes. A client refuses what it cannot read. */
export const PUSH_PAYLOAD_VERSION = 1;

/** The single Android channel. One channel, because one kind of thing is sent. */
export const ANDROID_CHANNEL_ID = "rora_notifications";
export const ANDROID_CHANNEL_NAME = "Rora notifications";
export const ANDROID_CHANNEL_DESCRIPTION =
  "Friend requests, Verse activity and account notices.";

/**
 * How long a push is worth delivering. After this the notification is still in
 * the inbox — it simply stops being worth interrupting someone for.
 */
export const DEFAULT_TTL_SECONDS = 24 * 60 * 60;

/** Terser for things that stop being true quickly. */
export const TTL_SECONDS_BY_CATEGORY = Object.freeze({
  directMessages: 4 * 60 * 60,
  versePostEngagement: 12 * 60 * 60,
});

export const MAX_ATTEMPTS = 6;
export const BASE_BACKOFF_SECONDS = 20;

/** How long an attachment stays dispatchable without an authenticated refresh. */
export const ATTACHMENT_TTL_DAYS = 90;

/** Terminal states, for readers that care whether a row is still moving. */
export const DELIVERY_STATES = Object.freeze({
  QUEUED: "queued",
  SENDING: "sending",
  ACCEPTED: "accepted",
  RETRY: "retry",
  FAILED: "failed",
  EXPIRED: "expired",
  SUPPRESSED: "suppressed",
});

export const TERMINAL_STATES = Object.freeze([
  DELIVERY_STATES.ACCEPTED,
  DELIVERY_STATES.FAILED,
  DELIVERY_STATES.EXPIRED,
  DELIVERY_STATES.SUPPRESSED,
]);

/**
 * Which inbox events are worth a phone buzzing, and what it says.
 *
 * Keyed by the vocabulary's own event types, so this file cannot drift into
 * inventing an event — `assertCoversVocabulary()` below fails if the
 * vocabulary gains a type nobody decided about.
 *
 * `push: false` is a deliberate product decision, not an oversight:
 *
 *   * RETIRED types (`post_liked`, `tweet_replied`, …) are not emitted at all
 *     any more; they stay renderable from history and nothing new produces one.
 *   * Events that report a REFUSAL or a LOSS to the person on the receiving
 *     end — a friend request rejected, a friend removed, a join request
 *     declined — are in the inbox where someone can read them in their own
 *     time. Interrupting a person's day to tell them they were turned down is
 *     a cruelty a notification system should not perform.
 *   * `friend_request_accepted` and `verse_invite_accepted` DO push: those are
 *     the good half of the same pair.
 *
 * `title`/`body` name a KIND of event. No actor name, no Verse name, no
 * content preview. Anything more specific is a separate product decision with
 * its own privacy review, not something to slip in here.
 */
export const PUSH_EVENT_POLICY = Object.freeze({
  // ── Social graph ──────────────────────────────────────────────────────
  friend_request_received: { push: true, title: "Friend request", body: "Someone sent you a friend request." },
  friend_request_accepted: { push: true, title: "Friend request", body: "Someone accepted your friend request." },
  friend_request_rejected: { push: false, reason: "a refusal is not worth an interruption" },
  friend_removed: { push: false, reason: "a loss is not worth an interruption" },

  // ── Retired Main post surface ─────────────────────────────────────────
  post_liked: { push: false, reason: "retired" },
  tweet_liked: { push: false, reason: "retired" },
  post_commented: { push: false, reason: "retired" },
  tweet_replied: { push: false, reason: "retired" },

  // ── Cross-surface ─────────────────────────────────────────────────────
  mention: { push: true, title: "Mention", body: "Someone mentioned you." },
  content_shared: { push: true, title: "Shared with you", body: "Someone shared something with you." },
  platform_notice: { push: true, title: "Rora", body: "There's an update about your account." },
  moderation_notice: { push: true, title: "Moderation", body: "There's an update about your content." },

  // ── Self-Verse engagement ─────────────────────────────────────────────
  verse_post_liked: { push: true, title: "New reaction", body: "Someone reacted to your Verse." },
  verse_post_commented: { push: true, title: "New comment", body: "Someone commented on your Verse." },
  verse_post_reply: { push: true, title: "New reply", body: "Someone replied to your comment." },

  // ── Self-Verse membership ─────────────────────────────────────────────
  verse_invite_received: { push: true, title: "Verse invite", body: "You've been invited to a Verse." },
  verse_invite_accepted: { push: true, title: "Verse invite", body: "Someone accepted your Verse invite." },
  verse_member_joined: { push: true, title: "New member", body: "Someone joined a Verse you're in." },
  verse_join_requested: { push: true, title: "Join request", body: "Someone asked to join your Verse." },
  verse_join_accepted: { push: true, title: "Join request", body: "Your request to join a Verse was accepted." },
  verse_join_declined: { push: false, reason: "retired: a decline is silent" },

  // ── Verse lifecycle ───────────────────────────────────────────────────
  verse_archived: { push: false, reason: "routine and reversible; the inbox is enough" },
  verse_restored: { push: false, reason: "routine and reversible; the inbox is enough" },
  // Ungated in the vocabulary for the same reason it pushes: afterwards there
  // is no Verse left to go and look at.
  verse_removed: { push: true, title: "Verse removed", body: "A Verse you were in was removed." },
  verse_ownership_transfer_requested: {
    push: true, title: "Verse ownership", body: "You've been asked to take over a Verse.",
  },

  direct_message_received: { push: true, title: "New message", body: "You have a new message." },

  // ── Main group threads ────────────────────────────────────────────────
  group_ownership_transferred: {
    push: true, title: "Group ownership", body: "You're now the owner of a group.",
  },
});

/**
 * Event types whose recipient must STILL be able to reach the Verse for the
 * push to make sense. Re-checked immediately before sending, because
 * membership can end between the notification being written and the phone
 * being reached.
 *
 * Deliberately excludes the lifecycle events: `verse_removed` goes to someone
 * whose membership has just ended BY DEFINITION, and suppressing it would
 * withhold the one notice they cannot get any other way. It also excludes
 * invites, whose recipient is not a member yet.
 */
export const REQUIRES_VERSE_MEMBERSHIP = Object.freeze(new Set([
  "verse_post_liked",
  "verse_post_commented",
  "verse_post_reply",
  "verse_member_joined",
  "verse_join_requested",
  // The requester is a member by the time it is written; if that has ended
  // before the phone is reached, the push no longer makes sense.
  "verse_join_accepted",
]));

export function pushPolicyFor(eventType) {
  return PUSH_EVENT_POLICY[String(eventType || "").trim().toLowerCase()] || null;
}

export function isPushableEvent(eventType) {
  return pushPolicyFor(eventType)?.push === true;
}

/**
 * The same decision as `isPushableEvent`, as a list.
 *
 * The recovery sweep has to ask the database "which of these types is worth
 * recovering" before it limits, and a type the policy refuses must never
 * reach the candidate set — left in, it comes back every pass and holds a
 * place ahead of a notification someone is actually waiting for. Derived from
 * the policy rather than written out again, so the two cannot disagree.
 */
export const PUSHABLE_EVENT_TYPES = Object.freeze(
  Object.entries(PUSH_EVENT_POLICY).filter(([, policy]) => policy.push === true).map(([type]) => type),
);

export function ttlSecondsFor(category) {
  return TTL_SECONDS_BY_CATEGORY[category] ?? DEFAULT_TTL_SECONDS;
}

/**
 * Fails if the inbox vocabulary has gained an event type this file never
 * decided about. Called by the contract test, and deliberately loud: an
 * undecided type silently defaulting to "don't push" is a notification nobody
 * gets and nobody notices, while defaulting to "push" is a phone buzzing with
 * copy written for a different event.
 */
export function assertCoversVocabulary(eventTypeList) {
  const missing = eventTypeList.filter((type) => !Object.hasOwn(PUSH_EVENT_POLICY, type));
  const extra = Object.keys(PUSH_EVENT_POLICY).filter((type) => !eventTypeList.includes(type));
  if (missing.length || extra.length) {
    throw new Error(
      `pushContract is out of step with inboxEventVocabulary. ` +
      `Undecided event types: [${missing.join(", ")}]. ` +
      `Unknown to the vocabulary: [${extra.join(", ")}]. ` +
      `Add the type to PUSH_EVENT_POLICY with an explicit push decision.`,
    );
  }
  return true;
}

/**
 * Build what actually leaves the building.
 *
 * `visible` is what a person reads. `data` is what the app reads. Both are
 * asserted by `assertPayloadIsPrivacySafe` before any adapter sees them.
 */
export function buildPushPayload({ eventType, eventId, attachmentTag, category }) {
  const policy = pushPolicyFor(eventType);
  if (!policy?.push) return null;
  if (eventId == null || String(eventId).length === 0) return null;
  if (!attachmentTag) return null;

  return {
    visible: { title: policy.title, body: policy.body },
    data: {
      v: String(PUSH_PAYLOAD_VERSION),
      e: String(eventId),
      a: String(attachmentTag),
      ...(category ? { c: String(category) } : {}),
    },
    // Stable per event: an uncertain retry collapses onto the first attempt
    // rather than showing the same thing twice. It is a mitigation, not a
    // delivery guarantee — see the delivery-state notes in the contract doc.
    collapseId: `e${eventId}`,
    // Groups a person's notifications by kind on the lock screen. A category,
    // never an account or a Verse.
    threadId: category ? `rora.${category}` : "rora.notices",
    ttlSeconds: ttlSecondsFor(category),
  };
}

// ─── v2: conversation notifications (docs/mobile/phase8b-notification-contract-v2.md) ───
//
// Sent only to installations that registered protocol 2 while the server
// cohort allows it. Everything above stays the v1 contract for every other
// installation and every other category.
//
// Still nothing personal crosses the wire: the conversation is an opaque keyed
// digest, the count and badge are numbers, and the visible copy is a fixed
// grammar over that number. Names and pictures are fetched by the phone from
// Rora (the display-details routes), never carried by Apple or Google.

export const PUSH_PAYLOAD_VERSION_V2 = 2;
export const CONVERSATION_CATEGORY = "directMessages";
/** A run of messages ends after this long with no new incoming message. */
export const ALERT_RUN_GAP_MS = 10 * 60 * 1000;
const V2_TITLE = "Rora";

/** 1-9 as is, then "9+". Wording only: the iPhone badge carries the real number. */
export function countLabel(count) {
  const value = Math.max(0, Math.floor(Number(count) || 0));
  return value > 9 ? "9+" : String(value);
}

/** "1 new message", "3 new messages", "9+ new messages". */
export function newMessagesPhrase(count) {
  const label = countLabel(count);
  return label === "1" ? "1 new message" : `${label} new messages`;
}

/** The generic (lock-screen / fallback) text for a conversation notification. */
export function genericConversationText(count) {
  return { title: V2_TITLE, body: `You have ${newMessagesPhrase(count)}` };
}

// iOS hidden previews. With previews off, iOS shows the category's
// placeholder instead of the body, and its `%u` is the number of notification
// OBJECTS in the thread -- always 1 here, because a conversation's
// notification is replaced, not stacked. So the count travels as one of a
// bounded set of categories, each registered by the app with its fixed
// placeholder ("You have 3 new messages", "You have 9+ new messages"). The
// fallback category has no number: "You have new messages".
export const CONVERSATION_FALLBACK_CATEGORY = "rora.conversation";

/** `rora.conversation.n1` .. `n9`, then `rora.conversation.n9plus`. */
export function conversationCountCategory(count) {
  const value = Math.floor(Number(count));
  if (!(value >= 1)) return CONVERSATION_FALLBACK_CATEGORY;
  return value > 9 ? `${CONVERSATION_FALLBACK_CATEGORY}.n9plus` : `${CONVERSATION_FALLBACK_CATEGORY}.n${value}`;
}

/**
 * One conversation's current notification.
 *
 * `alert` is the run decision (first of a run may sound; updates are quiet).
 * `badge` is the authoritative total, or null when unknown -- never a fake 0.
 */
export function buildConversationPayload({ eventId, attachmentTag, groupKey, unread, alert, badge = null }) {
  const count = Math.floor(Number(unread));
  if (eventId == null || String(eventId).length === 0 || !attachmentTag || !groupKey || !(count >= 1)) return null;
  const data = {
    v: String(PUSH_PAYLOAD_VERSION_V2),
    e: String(eventId),
    a: String(attachmentTag),
    c: CONVERSATION_CATEGORY,
    g: String(groupKey),
    n: String(Math.min(count, 9999)),
    s: alert ? "1" : "0",
  };
  const knownBadge = Number.isInteger(badge) && badge >= 0;
  if (knownBadge) data.b = String(Math.min(badge, 99999));
  return {
    visible: genericConversationText(count),
    data,
    // Same key for replacement (collapse) and stacking (thread): one current
    // notification per conversation.
    collapseId: String(groupKey),
    threadId: String(groupKey),
    ttlSeconds: ttlSecondsFor(CONVERSATION_CATEGORY),
    // Both providers reserve their urgent lane for something the person should
    // notice now: Apple's 10 is for a notification that "requires immediate
    // action", otherwise 5; FCM may deprioritize an app whose high-priority
    // data messages do not end in a visible notification. A quiet update only
    // refreshes a count already on screen, so it takes the power-efficient lane.
    apns: {
      mutableContent: true,
      category: conversationCountCategory(count),
      sound: Boolean(alert),
      interruptionLevel: alert ? "active" : "passive",
      priority: alert ? 10 : 5,
      ...(knownBadge ? { badge: Number(data.b) } : {}),
    },
    // The app draws it (picture, name, count, public lock-screen version).
    fcm: { dataOnly: true, priority: alert ? "high" : "normal" },
  };
}

// ─── 2.2.19k S3: which account a push is for ─────────────────────────────────
//
// With several accounts signed in on one device (the account switch), every
// push that device receives names the account it is for, so the app can label
// it and, on a tap, switch to that account before opening the item. It is the
// one exception to "no account in the payload", made by the owner ("all
// accounts, labelled", 19 Nov 2026): the account's opaque per-device link key
// (never a user id) and its @username. It travels in `data` only, as one JSON
// string (FCM data values must be strings; the client reads either form):
// `acct: '{"key":"<link key>","username":"<username>"}'`. The visible copy is
// unchanged: no name on the lock screen. A device with one account gets no
// `acct` at all, so its payloads are exactly what they were.

export const ACCOUNT_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const ACCOUNT_USERNAME_PATTERN = /^[A-Za-z0-9._]{1,30}$/;
const ACCOUNT_LABEL_PATTERN = /^\{"key":"[A-Za-z0-9_-]{1,128}","username":"[A-Za-z0-9._]{1,30}"\}$/;

/** The `acct` value for a key and username, or null when either is not in the shape the client accepts. */
export function accountLabel({ key, username } = {}) {
  const k = String(key ?? "");
  const u = String(username ?? "").replace(/^@/, "");
  if (!ACCOUNT_KEY_PATTERN.test(k) || !ACCOUNT_USERNAME_PATTERN.test(u)) return null;
  return JSON.stringify({ key: k, username: u });
}

/** A payload naming its account (2.2.19k S3). Unchanged when there is no valid label. */
export function withAccountLabel(payload, account) {
  const label = accountLabel(account || {});
  if (!payload || !label) return payload;
  return { ...payload, data: { ...payload.data, acct: label } };
}

function assertAccountLabel(data) {
  if (data.acct !== undefined && (typeof data.acct !== "string" || !ACCOUNT_LABEL_PATTERN.test(data.acct))) {
    throw new Error("push_payload_bad_account");
  }
}

/** A v1 payload for a protocol-2 iPhone, carrying the badge snapshot. */
export function withBadge(payload, badge) {
  if (!payload || !(Number.isInteger(badge) && badge >= 0)) return payload;
  return { ...payload, apns: { ...(payload.apns || {}), badge: Math.min(badge, 99999) } };
}

/**
 * The keys a payload may contain, and the things it may never contain.
 *
 * This runs on every send, not only in tests. A payload builder is exactly the
 * kind of code that grows a helpful extra field years later, and the cost of
 * that mistake is private data on a stranger's lock screen — so the check is
 * in the send path where it cannot be skipped.
 */
const ALLOWED_DATA_KEYS = new Set(["v", "e", "a", "c", "acct"]);
const FORBIDDEN_SUBSTRINGS = [
  "token", "secret", "password", "cookie", "authorization", "bearer",
  "slug", "username", "email", "@", "http://", "https://",
];

const ALLOWED_DATA_KEYS_V2 = new Set(["v", "e", "a", "c", "g", "n", "s", "b", "acct"]);
const ALLOWED_APNS_KEYS = new Set(["badge", "sound", "interruptionLevel", "mutableContent", "priority", "category"]);

function assertProviderOptionsAreSafe(payload, version) {
  if (payload.apns !== undefined) {
    if (!payload.apns || typeof payload.apns !== "object") throw new Error("push_payload_bad_apns");
    const extra = Object.keys(payload.apns).filter((key) => !ALLOWED_APNS_KEYS.has(key));
    if (extra.length) throw new Error(`push_payload_unexpected_apns:${extra.join(",")}`);
    const { badge, sound, interruptionLevel, mutableContent, priority, category } = payload.apns;
    if (badge !== undefined && !(Number.isInteger(badge) && badge >= 0 && badge <= 99999)) throw new Error("push_payload_bad_badge");
    if (sound !== undefined && typeof sound !== "boolean") throw new Error("push_payload_bad_sound");
    if (interruptionLevel !== undefined && !["active", "passive"].includes(interruptionLevel)) throw new Error("push_payload_bad_interruption");
    if (mutableContent !== undefined && typeof mutableContent !== "boolean") throw new Error("push_payload_bad_mutable");
    if (priority !== undefined && priority !== 10 && priority !== 5) throw new Error("push_payload_bad_priority");
    if (version === 1 && (sound !== undefined || interruptionLevel !== undefined || mutableContent !== undefined || priority !== undefined || category !== undefined)) {
      throw new Error("push_payload_v1_presentation_fixed");
    }
  }
  if (payload.fcm !== undefined) {
    if (!payload.fcm || typeof payload.fcm !== "object" || Object.keys(payload.fcm).some((key) => key !== "dataOnly" && key !== "priority")) {
      throw new Error("push_payload_bad_fcm");
    }
    if (payload.fcm.priority !== undefined && !["high", "normal"].includes(payload.fcm.priority)) throw new Error("push_payload_bad_priority");
    // Data-only delivery needs the native renderer, which only a v2 installation has.
    if ((payload.fcm.dataOnly === true || payload.fcm.priority !== undefined) && version !== 2) {
      throw new Error("push_payload_data_only_requires_v2");
    }
  }
}

function assertConversationPayloadIsSafe(payload) {
  const keys = Object.keys(payload.data || {});
  const unexpected = keys.filter((key) => !ALLOWED_DATA_KEYS_V2.has(key));
  if (unexpected.length) throw new Error(`push_payload_unexpected_keys:${unexpected.join(",")}`);
  const d = payload.data;
  if (!d.e || !d.a || !d.g || !d.n || !d.s) throw new Error("push_payload_incomplete");
  if (!/^\d+$/.test(d.e)) throw new Error("push_payload_bad_event_ref");
  if (!/^[a-f0-9]{16,64}$/.test(d.a)) throw new Error("push_payload_bad_tag");
  if (d.c !== CONVERSATION_CATEGORY) throw new Error("push_payload_bad_category");
  if (!/^[a-f0-9]{32}$/.test(d.g)) throw new Error("push_payload_bad_group");
  if (!/^[1-9]\d{0,3}$/.test(d.n)) throw new Error("push_payload_bad_count");
  if (!/^[01]$/.test(d.s)) throw new Error("push_payload_bad_alert_flag");
  if (d.b !== undefined && !/^\d{1,5}$/.test(d.b)) throw new Error("push_payload_bad_badge");
  assertAccountLabel(d);
  if (payload.apns?.badge !== undefined && String(payload.apns.badge) !== d.b) throw new Error("push_payload_badge_mismatch");
  // The category says the same count as `n`, in the bounded vocabulary only.
  if (payload.apns?.category !== undefined && payload.apns.category !== conversationCountCategory(Number(d.n))) {
    throw new Error("push_payload_bad_apns_category");
  }
  // The visible copy is exactly the fixed grammar over the count, nothing else.
  const expected = genericConversationText(Number(d.n));
  if (payload.visible?.title !== expected.title || payload.visible?.body !== expected.body) {
    throw new Error("push_payload_visible_not_declared");
  }
  const visible = `${payload.visible.title} ${payload.visible.body}`.toLowerCase();
  for (const needle of FORBIDDEN_SUBSTRINGS) {
    if (visible.includes(needle)) throw new Error(`push_payload_visible_leak:${needle}`);
  }
  assertProviderOptionsAreSafe(payload, 2);
  return true;
}

export function assertPayloadIsPrivacySafe(payload) {
  if (!payload || typeof payload !== "object") throw new Error("push_payload_missing");
  if (payload.data?.v === String(PUSH_PAYLOAD_VERSION_V2)) return assertConversationPayloadIsSafe(payload);

  const keys = Object.keys(payload.data || {});
  const unexpected = keys.filter((key) => !ALLOWED_DATA_KEYS.has(key));
  if (unexpected.length) {
    throw new Error(`push_payload_unexpected_keys:${unexpected.join(",")}`);
  }
  if (!payload.data?.v || !payload.data?.e || !payload.data?.a) {
    throw new Error("push_payload_incomplete");
  }

  // The event reference is a number, the tag is opaque hex, the category is a
  // known key. Nothing here is free text, so nothing here can carry content.
  if (!/^\d+$/.test(payload.data.e)) throw new Error("push_payload_bad_event_ref");
  if (!/^[a-f0-9]{16,64}$/.test(payload.data.a)) throw new Error("push_payload_bad_tag");
  if (payload.data.c && !/^[A-Za-z]+$/.test(payload.data.c)) throw new Error("push_payload_bad_category");
  assertAccountLabel(payload.data);

  const visible = `${payload.visible?.title || ""} ${payload.visible?.body || ""}`.toLowerCase();
  for (const needle of FORBIDDEN_SUBSTRINGS) {
    if (visible.includes(needle)) throw new Error(`push_payload_visible_leak:${needle}`);
  }
  // Copy comes from this file's fixed table, so a body that is not one of them
  // means something interpolated a value into it.
  const known = Object.values(PUSH_EVENT_POLICY).some(
    (policy) => policy.push && policy.title === payload.visible?.title && policy.body === payload.visible?.body,
  );
  if (!known) throw new Error("push_payload_visible_not_declared");
  assertProviderOptionsAreSafe(payload, 1);

  return true;
}

/**
 * Where a tap goes.
 *
 * Runs on the SERVER, after the tap has been authenticated and the event has
 * been confirmed to belong to the account asking. The device never computes
 * this from the payload, because the payload deliberately does not contain it.
 *
 * Conservative by construction: a Verse the recipient can enter resolves to
 * that Verse; everything else resolves to `/app`, where the inbox is. A wrong
 * `/app` costs one extra tap. A wrong anything-else is a route into someone's
 * private surface, so the mapper only emits what it can build from a slug it
 * has already been handed by an authorised read.
 */
const SLUG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;

export function resolveTapDestination(navTarget) {
  const route = String(navTarget?.route || "").trim();
  const slug = navTarget?.slug || navTarget?.verseSlug || null;

  if ((route === "verse_enter" || route === "verse_preview") && typeof slug === "string" && SLUG_PATTERN.test(slug)) {
    return `/verse/${slug}`;
  }
  if (route === "messages" && /^(?:[1-9][0-9]{0,18}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(String(navTarget?.threadId || ""))) {
    return `/main/messages?threadId=${encodeURIComponent(navTarget.threadId)}`;
  }
  return "/app";
}

/**
 * Provider answers, sorted into the five things a caller can actually do about
 * them.
 *
 * `invalid_token` is the ONLY class that retires a registration, and even then
 * the caller must check the binding revision first: a provider answering about
 * a token this device replaced ten minutes ago must not delete the one it is
 * using now.
 *
 * A configuration failure explicitly does NOT retire anything. A wrong key, an
 * expired certificate or a mismatched sender id says something about Rora's
 * setup and nothing at all about the device, and deleting healthy
 * registrations over it would turn one operator mistake into a re-registration
 * storm across every phone.
 */
export const FAILURE_CLASS = Object.freeze({
  INVALID_TOKEN: "invalid_token",
  BAD_PAYLOAD: "bad_payload",
  CONFIGURATION: "configuration",
  THROTTLED: "throttled",
  TRANSIENT: "transient",
  UNCERTAIN: "uncertain",
});

export const RETRYABLE_CLASSES = Object.freeze(new Set([
  FAILURE_CLASS.THROTTLED,
  FAILURE_CLASS.TRANSIENT,
  FAILURE_CLASS.UNCERTAIN,
  // A configuration failure is retried because it is usually an operator fix
  // away, and the attempt budget stops it from retrying forever. It never
  // touches the registration.
  FAILURE_CLASS.CONFIGURATION,
]));

export function isRetryableFailure(failureClass) {
  return RETRYABLE_CLASSES.has(failureClass);
}

export function retiresRegistration(failureClass) {
  return failureClass === FAILURE_CLASS.INVALID_TOKEN;
}

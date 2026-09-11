/**
 * The email digest — the second delivery channel.
 *
 * Rora Main had exactly one: in-app. If you were not looking at the tab, a
 * Verse invite or a join request simply waited. There was no email, no push,
 * and no way to ask for either.
 *
 * ─── Why a digest and not per-event email ──────────────────────────────────
 *
 * Per-event email is the obvious build and the wrong one. A Verse with any
 * activity would send a mail per like; the predictable result is that people
 * filter Rora to spam, and then the digest AND the account-security mail that
 * shares the sender reputation both stop arriving. One periodic summary is
 * both kinder and safer.
 *
 * ─── What it does NOT re-decide ────────────────────────────────────────────
 *
 * The digest is a CHANNEL, not a second set of preferences. An event that the
 * account-level category or the per-Verse mute already suppressed never
 * reached the inbox, so it cannot appear here — the gate ran once, at emission,
 * and this reads what survived. The only new choice is "also email me, and how
 * often".
 *
 * That is deliberate. Sixteen toggles (eight categories x two channels) is the
 * kind of matrix that looks thorough and is unusable; the audit that led to
 * this work found four categories nobody had ever touched.
 */
import {
  INBOX_EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  settingForEvent,
} from "./inboxEventVocabulary.js";

export const DIGEST_FREQUENCIES = Object.freeze(["daily", "weekly"]);
export const DEFAULT_DIGEST_FREQUENCY = "daily";

/** How long a window each frequency covers, and the floor between sends. */
export const DIGEST_WINDOW_MS = Object.freeze({
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
});

/**
 * Human headings, one per category. The digest groups by category rather than
 * listing events, because "3 join requests" is the unit a person acts on.
 */
export const CATEGORY_HEADINGS = Object.freeze({
  friendRequests:      { one: "friend request",  many: "friend requests" },
  verseInvites:        { one: "Verse invite",    many: "Verse invites" },
  mentions:            { one: "mention",         many: "mentions" },
  versePostEngagement: { one: "reaction",        many: "reactions and replies" },
  verseMembership:     { one: "new member",      many: "new members" },
  verseJoinRequests:   { one: "join request",    many: "join requests" },
  directMessages:      { one: "message",         many: "messages" },
  contentShared:       { one: "share",           many: "shares" },
});

export function normalizeDigestFrequency(value, fallback = DEFAULT_DIGEST_FREQUENCY) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return DIGEST_FREQUENCIES.includes(normalized) ? normalized : fallback;
}

/**
 * Is this user due a digest?
 *
 * `lastSentAt` is stored on the settings document. A missing value means never
 * sent, which is due. The window is the floor, not a schedule — the runner can
 * fire more often than the window without sending twice.
 */
export function isDigestDue({ frequency, lastSentAt, now = Date.now() }) {
  const window = DIGEST_WINDOW_MS[normalizeDigestFrequency(frequency)];
  if (!lastSentAt) return true;
  const last = new Date(lastSentAt).getTime();
  if (!Number.isFinite(last)) return true;
  return now - last >= window;
}

/**
 * Group surviving inbox rows into the digest's shape.
 *
 * Rows whose event type is not in the vocabulary, or which are ungated
 * (platform and moderation notices), are excluded: the first is unknown and
 * the second is already delivered by other means and must never be batched
 * behind a daily timer.
 *
 * @returns {{ total: number, groups: Array<{category, count, label}> }}
 */
export function buildDigestGroups(events) {
  const counts = new Map();

  for (const event of Array.isArray(events) ? events : []) {
    const type = String(event?.event_type || "").trim().toLowerCase();
    if (!INBOX_EVENT_TYPES[type]) continue;

    const category = settingForEvent(type);
    if (!category) continue; // platform / moderation notices are never batched

    counts.set(category, (counts.get(category) || 0) + 1);
  }

  // Stable order: the declared category order, so two digests for the same
  // person never shuffle their sections around.
  const groups = [];
  for (const category of NOTIFICATION_CATEGORIES) {
    const count = counts.get(category);
    if (!count) continue;
    const heading = CATEGORY_HEADINGS[category] || { one: category, many: category };
    groups.push({
      category,
      count,
      label: `${count} ${count === 1 ? heading.one : heading.many}`,
    });
  }

  return {
    total: groups.reduce((sum, group) => sum + group.count, 0),
    groups,
  };
}

/**
 * Render the digest.
 *
 * Deliberately carries NO content — no message text, no commenter names, no
 * Verse names. A digest is a doorbell, exactly like the realtime signal: it
 * says something is waiting, and the person opens Rora to see what. Putting
 * content in an email means a mailbox breach becomes a Rora breach, and it
 * means the email must respect every privacy rule the app enforces, forever.
 */
export function renderDigest({ groups, total, frequency, inboxUrl, settingsUrl }) {
  const period = normalizeDigestFrequency(frequency) === "weekly" ? "this week" : "today";
  const subject = total === 1
    ? "You have 1 new notification on Rora"
    : `You have ${total} new notifications on Rora`;

  const lines = groups.map((group) => `• ${group.label}`);

  const text = [
    `Here's what came in ${period}:`,
    "",
    ...lines,
    "",
    `Open your inbox: ${inboxUrl}`,
    "",
    `Change how often you get this, or turn it off: ${settingsUrl}`,
  ].join("\n");

  const html = [
    `<p>Here's what came in ${period}:</p>`,
    "<ul>",
    ...groups.map((group) => `<li>${group.label}</li>`),
    "</ul>",
    `<p><a href="${inboxUrl}">Open your inbox</a></p>`,
    `<p style="color:#666;font-size:12px">`,
    `<a href="${settingsUrl}">Change how often you get this, or turn it off</a>.`,
    `</p>`,
  ].join("");

  return { subject, text, html };
}

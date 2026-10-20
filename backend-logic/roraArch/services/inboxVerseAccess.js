/**
 * MAIN-B5 round 2 (C5-2.08.3, C5-2.09; iMac review #417 R1, R2): what a
 * Verse-post notification may show its reader NOW.
 *
 * The emitters already refuse to notify someone who may not read a Verse's
 * comments and already write the anonymous author for a hidden owner. Reads
 * check again, because access changes after an event is written: the reader
 * leaves the audience of the owner's profile post, the owner turns on
 * "Comments: members only", a block appears. Every inbox read path (v2 and
 * v1) passes its events through here, once per page.
 *
 * For each event targeting a Verse post (`target_type: "verse_post"`):
 *   - the reader cannot see the Verse's card (gone, a draft, contained, a
 *     block with its owner): the event is withheld;
 *   - it carries comment text (a reply, a mention, a new comment) and the
 *     reader may only see counts: withheld;
 *   - the Verse is anonymous to the reader: its navigation never names the
 *     owner, and when the owner is the actor (or the event was written for
 *     an anonymous actor) the actor is the anonymous author, with no actor id.
 *
 * MAIN-B5 round 3 (C5-3.01 / C5-3.04, U11): every event about a Verse
 * (`target_type` "verse" or "verse_post") that the reader can see as a card
 * also carries `verse_identity` { verseId, name, fontClass, nativeFontFamily },
 * so "<Verse> invitation request accepted" and the rest render the name in the
 * Verse's own font. Additive, from the same one card read per page. A
 * "verse" event whose card the reader cannot see is passed through unchanged
 * (no identity), exactly as before.
 */
import { COMMENT_ACCESS, loadVerseCards } from "./verseEngagementService.js";

const COMMENT_BEARING = new Set(["verse_post_reply", "verse_post_commented", "mention"]);
const field = (event, snake, camel) => (event?.[snake] !== undefined ? event[snake] : event?.[camel]);
const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

function verseIdOf(event) {
  return field(event, "target_type", "targetType") === "verse_post" ? positiveId(field(event, "target_id", "targetId")) : null;
}

function verseTargetIdOf(event) {
  return field(event, "target_type", "targetType") === "verse" ? positiveId(field(event, "target_id", "targetId")) : null;
}

/** The name and native title font a reader may see; never the description or the owner. */
export function notificationVerseIdentity(card) {
  const identity = card?.identity;
  if (!identity) return null;
  return { verseId: card.verseId, name: identity.name, fontClass: identity.fontClass || null, nativeFontFamily: identity.nativeFontFamily || null };
}

function withIdentity(event, card) {
  const identity = notificationVerseIdentity(card);
  if (!identity) return event;
  return { ...event, ["target_type" in event ? "verse_identity" : "verseIdentity"]: identity };
}

function withoutOwner(target, route) {
  if (!target || typeof target !== "object") return target;
  const { userId, profileUserId, ...rest } = target;
  return { ...rest, ...(route in rest ? { [route]: "verse_card" } : {}) };
}

function anonymize(event, card, actorIsOwner) {
  const navKey = "nav_target" in event ? "nav_target" : "navTarget";
  const focusKey = "focus_target" in event ? "focus_target" : "focusTarget";
  const out = {
    ...event,
    [navKey]: withoutOwner(event[navKey], "route"),
    [focusKey]: withoutOwner(event[focusKey], "surface"),
  };
  if (!actorIsOwner) return out;
  const author = card.author || {};
  const name = author.username || "username";
  const message = String(field(event, "message", "message") || "");
  const realHandle = field(event, "actor_username", "actorUsername");
  const rewritten = realHandle && message.startsWith(`@${realHandle}`)
    ? `${name}${message.slice(realHandle.length + 1)}`
    : message.replace(/^@\S+/, name);
  return {
    ...out,
    ...("actor_id" in event ? { actor_id: null } : { actorId: null }),
    ...("actor_username" in event ? { actor_username: name } : { actorUsername: name }),
    ...("actor_display_name" in event ? { actor_display_name: author.displayName || name } : { actorDisplayName: author.displayName || name }),
    ...("actor_pfp" in event ? { actor_pfp: author.profilePicture || null } : { actorPfp: author.profilePicture || null }),
    message: rewritten,
    _anonymousActor: { username: name, displayName: author.displayName || name, profilePicture: author.profilePicture || null },
  };
}

/**
 * @param {object[]} events  inbox rows (snake_case from the database, or camelCase)
 * @param {number} viewerId  the reader
 * @returns {Promise<object[]>} the events this reader may see, projected
 */
export async function projectVerseNotifications(events, viewerId, { load = loadVerseCards } = {}) {
  const list = Array.isArray(events) ? events : [];
  const ids = [...new Set(list.flatMap((event) => [verseIdOf(event), verseTargetIdOf(event)]).filter(Boolean))];
  if (!ids.length) return list;
  const cards = await load(ids, viewerId);
  return list.flatMap((event) => {
    const verseTargetId = verseTargetIdOf(event);
    if (verseTargetId) return [withIdentity(event, cards.get(verseTargetId))];
    const verseId = verseIdOf(event);
    if (!verseId) return [event];
    const card = cards.get(verseId);
    if (!card) return [];
    if (COMMENT_BEARING.has(field(event, "event_type", "eventType")) && card.commentAccess === COMMENT_ACCESS.COUNTS_ONLY) return [];
    if (!card.anonymous || card.isRora) return [withIdentity(event, card)];
    const actorId = positiveId(field(event, "actor_id", "actorId"));
    const nav = field(event, "nav_target", "navTarget");
    const actorIsOwner = (actorId !== null && actorId === Number(card.ownerUserId)) || (actorId === null && nav?.anonymousActor === true);
    return [withIdentity(anonymize(event, card, actorIsOwner), card)];
  });
}

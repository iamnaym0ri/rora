// Release 2.2.19k (owner brief S7, E5–E11; contract S7 "Preview images"): what a link-preview render page draws.
//
//   GET /api/share/preview-model/<type>/<id>?v=<version>   public, no cookies → { ok, type, model } | { ok, refused }
//
// The model holds exactly what a signed-out stranger may see, in the shape the real component reads:
//   post    — a Verse post's Joined-feed packet (the feed's own builder, run for nobody), for SharePacketPreview, or
//             its picture filling the frame; a built-in (name-keyed) Verse's post is only its picture (2.2.19k.1);
//   verse   — the share-overlay Verse widget's card (verseShareCards for nobody), for SharedVerseCard;
//   invite  — the card of the Verse an invite opens (invite-only Verses included), keyed by an opaque preview key,
//             never by the token itself;
//   profile — username, display name, picture and banner, for ProfilePreviewCard.
//
// Refused (the render page then draws nothing and the server answers the black image):
//   - posts: anything resolveShare's anonymous authority refuses (post not public, Verse invite-only, not released,
//     contained or a draft, held or removed post), and a post with any picture a stranger cannot be served (held,
//     removed or restricted media);
//   - profiles: not public, deleted, banned or suspended (strict), and EVERY account that is not a known adult
//     (minor mode, unknown or restricted age: fails closed);
//   - invites: an unknown, revoked, expired or used-up invite, and its Verse when not active, contained or a draft;
//   - anything that fails.
// Pictures a stranger may not open through the media gateway are drawn through the preview picture route below,
// which re-proves the same authority on every request, or are dropped.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { MEMBER_WORK_IMAGE_PATH_RE } from "../verseArch/recipes/showcaseWorkImagePath.js";
import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";
import { resolveShare } from "./shareService.js";
import { SHARE_TYPES } from "./shareTypes.js";
import { POST_ID, USERNAME, VERSE_ADDRESS } from "./shortLinks.js";
import { accessiblePostReference, outreachHiddenVerseIds } from "../roraArch/services/mainPostAccess.js";
import { buildPublicPreviewPacket } from "../roraArch/services/contentDeliveryService.js";
import { verseShareCards } from "../roraArch/services/verseShareCard.js";
import { readEffectiveAgeStatus } from "../roraArch/services/accountAgeSignalService.js";
import { containmentFor } from "../verseSupportArch/verseContainmentGate.js";
import * as verseModel from "../verseArch/verseModel.js";
import { roraApiUrl, resolveOwnMediaUrl } from "../mediaArch/mediaReference.js";
import { authorizeOwnedMedia } from "../mediaArch/ownedMedia.js";
import { restrictionForObject } from "../mediaArch/mediaRestrictions.js";
import { projectMediaDeep } from "../mediaArch/mediaProjection.js";
import { providerPictureUrl } from "./providerPicture.js";

export const PREVIEW_TYPES = Object.freeze(["post", "verse", "profile", "invite"]);
/** Bump to re-render every preview (a change in how images are drawn). */
export const PREVIEW_RENDER_REVISION = "2219n";
export const REFUSED = Object.freeze({ refused: true });
/** Not refused for safety: a kind the render pages do not draw (a built-in Verse's post without a picture keeps its
 *  old card). */
export const UNSUPPORTED = Object.freeze({ refused: true, reason: "unsupported" });
export const VERSE_PICTURE_SLOTS = Object.freeze({ heroImageUrl: "hero", backgroundImageUrl: "background" });

// List 03 part 2: the path may carry its cover version (?v=<resourceId>).
const SHOWCASE_WORK_IMAGE = MEMBER_WORK_IMAGE_PATH_RE;
const refused = () => REFUSED;

// ── Opaque invite preview keys ─────────────────────────────────────────────────────────────────────────────────
// A preview URL (crawled, logged, cached by platforms) must never carry the token that joins the Verse. The key is
// the invite row's id with a keyed signature; it opens a preview, nothing else.
function previewKeySecret() {
  const secret = process.env.RORA_MEDIA_REFERENCE_SECRET || process.env.SESSION_SECRET || "";
  return secret.length >= 16 ? secret : null;
}
function signInvite(inviteId, secret) {
  return createHmac("sha256", secret).update(`rora-invite-preview:v1:${inviteId}`).digest("base64url").slice(0, 22);
}
export function invitePreviewKey(inviteId) {
  const secret = previewKeySecret();
  const id = String(inviteId ?? "").trim();
  if (!secret || !/^[A-Za-z0-9-]{1,64}$/.test(id)) return null;
  return `${id}_${signInvite(id, secret)}`;
}
export function readInvitePreviewKey(key) {
  const secret = previewKeySecret();
  const match = /^([A-Za-z0-9-]{1,64})_([A-Za-z0-9_-]{22})$/.exec(String(key || ""));
  if (!secret || !match) return null;
  const expected = Buffer.from(signInvite(match[1], secret));
  const supplied = Buffer.from(match[2]);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied) ? match[1] : null;
}

// ── Pictures a stranger may be served ──────────────────────────────────────────────────────────────────────────
/** True when the media gateway would serve this URL to an anonymous visitor (the gateway's own first rule). */
export async function anonymouslyServable(url, deps = {}) {
  const decoded = resolveOwnMediaUrl(String(url || ""));
  if (!decoded) return false;
  try {
    const object = await (deps.authorize || authorizeOwnedMedia)({ bucket: decoded.bucket, objectKey: decoded.objectKey, viewerId: null });
    if (!object) return false;
    return !(await (deps.restriction || restrictionForObject)({ bucket: object.bucket, objectKey: object.object_key }));
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, where: "previewModel.anonymouslyServable" }, "Media authority unavailable");
    return false;
  }
}

export function previewPictureUrl(type, id, slot, version = "") {
  return roraApiUrl(`/api/share/preview-media/${type}/${encodeURIComponent(String(id))}/${slot}`, version ? { query: { v: version } } : {});
}

function packetMediaUrls(packet) {
  const urls = [];
  const take = (item) => {
    if (!item || typeof item !== "object") return;
    for (const field of ["url", "src", "poster", "posterUrl", "thumbnailUrl"]) if (item[field]) urls.push(String(item[field]));
  };
  for (const item of packet?.payload?.media || []) take(item);
  for (const item of packet?.payload?.mediaPresentation?.mediaItems || []) take(item);
  return [...new Set(urls)];
}

const VIDEO_KIND = /^video/i;
const VIDEO_URL = /\.(?:mp4|webm|ogg|mov|m4v)(?:[?#]|$)/i;
const mediaRows = (media) => (Array.isArray(media) ? media : [])
  .map((item) => (typeof item === "string" ? { url: item } : item))
  .filter((item) => item && typeof item === "object" && String(item.url || item.src || "").trim());

/**
 * The picture a post's preview fills its frame with, read as the render page reads it (linkPreviewModel's
 * packetPreviewMediaItem): the first item that is not a video, else a video's poster. Null for a post with neither.
 */
export function firstPicture(media) {
  const rows = mediaRows(media);
  const isVideo = (item) => VIDEO_KIND.test(String(item.kind || item.type || item.mediaType || "")) || VIDEO_URL.test(String(item.url || item.src || ""));
  const picture = rows.find((item) => !isVideo(item));
  if (picture) return String(picture.url || picture.src).trim();
  return rows.map((item) => String(item.poster || item.posterUrl || item.thumbnailUrl || "").trim()).find(Boolean) || null;
}

function swapUrls(value, swap) {
  if (typeof value === "string") return swap(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => swapUrls(item, swap));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapUrls(v, swap)]));
  return value;
}

// ── post ───────────────────────────────────────────────────────────────────────────────────────────────────────
async function postModel(id, deps) {
  if (!POST_ID.test(id)) return REFUSED;
  const share = await (deps.resolveShare || resolveShare)({ type: SHARE_TYPES.VERSE_POST, id, publicPreview: true });
  const row = await (deps.readPost || accessiblePostReference)(id, null);
  if (!row || row.verse_type == null || String(row.id) !== id) return REFUSED;
  // A built-in (name-keyed) Verse's post has no Joined-feed packet: drawn by its picture, or its generated card.
  if (!/^[1-9][0-9]{0,9}$/.test(String(row.verse_id ?? ""))) return namedVersePostModel(id, share, deps);
  let packet = await (deps.buildPacket || buildPublicPreviewPacket)(row);
  if (!packet) return REFUSED;
  packet = projectMediaDeep(packet);

  // A Showcase work's picture is members-only; the preview reads it through its own route, re-proved per request.
  const cover = previewPictureUrl("post", id, "cover");
  packet = swapUrls(packet, (value) => (SHOWCASE_WORK_IMAGE.test(value) ? cover : null));
  // Every other picture must be one a stranger can open; one that is held, removed or restricted refuses the preview.
  for (const url of packetMediaUrls(packet)) {
    if (url === cover) continue;
    if (!(await anonymouslyServable(url, deps))) return REFUSED;
  }
  // Nobody's packet: no reader state, no actions, and the author as the anonymous share shows them (a persona
  // stays a persona; the account behind it is never named).
  const creator = share?.creator || null;
  const pfp = creator?.profilePicture && (await anonymouslyServable(creator.profilePicture, deps)) ? creator.profilePicture : null;
  return {
    type: "post",
    model: {
      ...packet,
      content: { ...packet.content, subaccountId: null, authorUsername: creator?.username || null, authorPfp: pfp },
      payload: { ...packet.payload, actions: [] },
      nav: null,
      meta: { ...packet.meta, authorUserId: null, isSaved: false, fromFriend: false },
    },
  };
}

/**
 * Release 2.2.19k.1 (laptop notes 6): a post in a built-in Verse (the Aesthetic Verse holds most posts) is drawn by
 * its picture, on the same anonymous authority as every other post: the share resolved for a stranger (resolveShare,
 * publicPreview), any Rora picture in it one a stranger can open (else the black image). A picture on a licensed
 * provider's image host (the Pexels feed) is drawn through the preview picture route, which fetches and re-encodes
 * it (providerPicture.js); its URL carries the source's digest, so the version follows the picture. A post without a
 * picture, or with one on any other host, keeps its generated card.
 */
async function namedVersePostModel(id, share, deps) {
  const media = Array.isArray(share?.media) ? share.media : [];
  for (const item of mediaRows(media)) {
    for (const field of ["url", "src", "poster", "posterUrl", "thumbnailUrl"]) {
      const url = item[field] ? String(item[field]) : "";
      if (url && resolveOwnMediaUrl(url) && !(await anonymouslyServable(url, deps))) return REFUSED;
    }
  }
  const source = firstPicture(media);
  if (!source) return UNSUPPORTED;
  let url = null;
  let pictureSource = null;
  if (resolveOwnMediaUrl(source)) {
    url = source;
  } else if (providerPictureUrl(source)) {
    pictureSource = providerPictureUrl(source);
    url = previewPictureUrl("post", id, "picture", createHash("sha256").update(pictureSource).digest("base64url").slice(0, 12));
  } else {
    return UNSUPPORTED;
  }
  return { type: "post", model: { payload: { media: [{ url, kind: "image" }] } }, pictureSource };
}

// ── verse and invite ───────────────────────────────────────────────────────────────────────────────────────────
async function verseIdForAddress(address, deps) {
  const db = deps.supabase || supabase;
  const { data, error } = await db.from("verses").select("verse_id").eq("slug", address.toLowerCase()).eq("status", "active").maybeSingle();
  if (error) throw error;
  return data?.verse_id ? Number(data.verse_id) : null;
}

/** The card a stranger sees, its pictures through the preview picture route. */
async function verseCardModel(verseId, { type, routeId, listingPictures }, deps) {
  const card = (await (deps.verseShareCards || verseShareCards)([verseId], null, { listingPictures })).get(verseId);
  if (!card) return REFUSED;
  const model = projectMediaDeep({ ...card, viewer: null });
  for (const [field, slot] of Object.entries(VERSE_PICTURE_SLOTS)) {
    if (model[field]) model[field] = previewPictureUrl(type, routeId, slot);
  }
  if (model.author && typeof model.author === "object") {
    // A public read: the owner's account id is not part of what a stranger sees.
    const { userId: _userId, ...author } = model.author;
    model.author = author;
    if (author.profilePicture && !(await anonymouslyServable(author.profilePicture, deps))) model.author.profilePicture = null;
  }
  // The widget asks the server for nothing when its identity is complete (useVerseIdentity: a name and a
  // descriptionState of present, none or withheld), the same projection verseEngagementService.cardIdentity makes.
  const identity = model.identity || {};
  if (!identity.name || !["present", "none", "withheld"].includes(identity.descriptionState)) {
    const description = identity.description ?? model.description ?? null;
    model.identity = {
      name: identity.name || model.name || model.slug || "",
      description,
      descriptionState: description ? "present" : "none",
      fontClass: identity.fontClass ?? null,
      nativeFontFamily: identity.nativeFontFamily ?? null,
    };
  }
  return { type, model };
}

/** The Verse a public preview may show, by id or address. Throws/null when it may not. */
export async function publicPreviewVerseId(id, deps = {}) {
  const value = String(id || "");
  const verseId = /^[1-9][0-9]{0,9}$/.test(value) ? Number(value)
    : VERSE_ADDRESS.test(value) ? await verseIdForAddress(value, deps) : null;
  if (!verseId) return null;
  // The anonymous share authority: public, active, released, not contained, not a draft, not invite-only.
  await (deps.resolveShare || resolveShare)({ type: SHARE_TYPES.VERSE, id: String(verseId), publicPreview: true });
  return verseId;
}

async function verseModelFor(id, deps) {
  const verseId = await publicPreviewVerseId(id, deps);
  if (!verseId) return REFUSED;
  return verseCardModel(verseId, { type: "verse", routeId: String(verseId), listingPictures: false }, deps);
}

/** The Verse an invite preview key opens, when the invite is live and its Verse may be seen. Null otherwise. */
export async function inviteVerseId(key, deps = {}) {
  const inviteId = readInvitePreviewKey(key);
  if (!inviteId) return null;
  const invite = await (deps.fetchInviteById || verseModel.fetchInviteById)(inviteId);
  if (!invite || invite.revoked_at) return null;
  if (invite.expires_at && Date.parse(invite.expires_at) <= Date.now()) return null;
  if (invite.max_uses != null && Number(invite.use_count || 0) >= Number(invite.max_uses)) return null;
  const verseId = Number(invite.verse_id);
  if (!Number.isSafeInteger(verseId) || verseId <= 0) return null;
  const verse = await (deps.fetchVerseById || verseModel.fetchVerseById)(verseId);
  if (!verse || verse.status !== "active" || verse.is_predefined === true) return null;
  const containment = await (deps.containmentFor || containmentFor)(verseId, { useCache: false });
  if (containment.unknown || containment.contained) return null;
  if ((await (deps.outreachHiddenVerseIds || outreachHiddenVerseIds)([verseId])).size) return null;
  return verseId;
}

async function inviteModelFor(key, deps) {
  const verseId = await inviteVerseId(key, deps);
  if (!verseId) return REFUSED;
  return verseCardModel(verseId, { type: "invite", routeId: key, listingPictures: true }, deps);
}

// ── profile ────────────────────────────────────────────────────────────────────────────────────────────────────
async function profileModelFor(username, deps) {
  if (!USERNAME.test(username)) return REFUSED;
  const share = await (deps.resolveShare || resolveShare)({ type: SHARE_TYPES.PROFILE, id: username, publicPreview: true });
  const userId = Number(share?.user?.userId ?? share?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return REFUSED;
  // Every profile of an account that is not a known adult draws the black image (owner, S7: "minors").
  const age = await (deps.readAge || readEffectiveAgeStatus)(userId);
  if (!age || age.minorMode !== false || age.restricted === true) return REFUSED;
  const pic = async (url) => (url && (await anonymouslyServable(url, deps)) ? url : null);
  const user = share.user || {};
  return {
    type: "profile",
    model: {
      username: user.username || username,
      displayName: user.displayName || user.username || username,
      pfp: await pic(user.profilePicture),
      banner: await pic(user.bannerPicture),
    },
  };
}

const BUILDERS = { post: postModel, verse: verseModelFor, invite: inviteModelFor, profile: profileModelFor };

/** The version a preview image URL carries: changes whenever what it draws changes. */
export function modelVersion(type, model) {
  return createHash("sha256").update(`${PREVIEW_RENDER_REVISION}|${type}|${JSON.stringify(model)}`).digest("base64url").slice(0, 16);
}

/**
 * { type, model, version } or REFUSED (or UNSUPPORTED). Never throws: a failure refuses. A built-in Verse's post drawn
 * from a provider's picture also carries `pictureSource` (that picture's URL, for the preview picture route only).
 */
export async function previewModelFor(type, id, deps = {}) {
  const build = BUILDERS[String(type || "")];
  if (!build) return REFUSED;
  try {
    const out = await build(String(id || "").trim(), deps);
    if (out === UNSUPPORTED) return UNSUPPORTED;
    if (!out || out.refused) return REFUSED;
    return { ...out, version: modelVersion(out.type, out.model) };
  } catch (err) {
    if (err?.status >= 500 || !err?.status) {
      logger.warn({ err: { code: err?.code, message: err?.message }, type, where: "previewModel" }, "Link preview model withheld");
    }
    return refused();
  }
}

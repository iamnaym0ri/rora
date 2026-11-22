/**
 * Profile visual defaults shared across backend contracts/services.
 *
 * Keep this independent to avoid circular imports between profile/privacy
 * and new-account bootstrap modules.
 */

import { projectMediaUrl } from "../../mediaArch/mediaProjection.js";

/**
 * The fallback avatar, served from Rora's own origin.
 *
 * It used to be a hotlink to `i.pinimg.com`. Every profile rendered without a
 * picture was a request to Pinterest's CDN carrying the viewer's IP and
 * User-Agent, and the asset was not rights-cleared for the use. A root-relative
 * path resolves against the site on the web and against the packaged bundle in
 * the native app, and `projectMediaUrl` passes it through untouched because it
 * is not a Rora Storage reference.
 */
const ENFORCED_DEFAULT_PFP_URL = "/brand/default-avatar.png";

/**
 * The old hotlink, still sitting in rows.
 *
 * This value was copied BY VALUE into `notifications.pfp`,
 * `inbox_events.actor_pfp`, `saved_content.author_pfp` and
 * `friend_activity_events.payload`, none of which keeps an object key to
 * re-derive it from. Changing the constant alone would leave every one of those
 * historical rows still pointing at Pinterest.
 *
 * Translating it here instead of rewriting the rows means no production data is
 * relabelled and no migration is needed: the single place a profile picture
 * becomes a browser value simply stops handing out the old URL. A row that
 * still holds it is a record of what was stored, which is true, and what the
 * browser is told is the local asset, which is also true.
 */
const RETIRED_DEFAULT_PFP_URL = "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

function normalizeUrl(value) {
  const next = String(value || "").trim();
  if (!next) return "";
  const lowered = next.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  return next;
}

export const DEFAULT_PROFILE_PICTURE_URL = ENFORCED_DEFAULT_PFP_URL;

/**
 * REFINEMENT List 03 part 2: a STORED placeholder is not a picture.
 *
 * Some Verse personas were saved with a placeholder as their picture (live, 22 Nov: 20 active seats hold the retired
 * Pinterest default and 2 the local default path), so reads handed the placeholder out as if it were the person's
 * picture (owner: "the ethereal verse look into doesn't show pfp image"). The persona projections answer `null` for
 * one instead, which every client already draws as its own default. No row is rewritten: what is stored stays a
 * record of what was saved. Main profile pictures keep their documented default (`resolveProfilePicture`).
 */
export function isPlaceholderPicture(value) {
  const text = normalizeUrl(value);
  if (!text) return false;
  if (text === RETIRED_DEFAULT_PFP_URL || text.split(/[?#]/)[0] === ENFORCED_DEFAULT_PFP_URL) return true;
  try {
    const url = new URL(text);
    return /^https?:$/.test(url.protocol) && url.pathname === ENFORCED_DEFAULT_PFP_URL;
  } catch {
    return false;
  }
}

/** A Verse persona's picture as a response value: null for a stored placeholder, the value otherwise. */
export function personaPicture(value) {
  return isPlaceholderPicture(value) ? null : value;
}

/**
 * The one place a profile picture becomes a browser value.
 *
 * Every caller shapes an API response, so the projection belongs here rather
 * than at fifteen call sites. It also puts the Media Gateway in front of the
 * single highest-fanout URL in Rora: `user_profiles.profile_picture` is copied
 * by value into notifications.pfp, inbox_events.actor_pfp, saved_content
 * .author_pfp and friend_activity_events.payload, and none of those rows keeps
 * an object key to re-derive it from.
 *
 * The enforced default is a provider URL and is classified as one, so it passes
 * through untouched — as does any other provider or user link that ever lands
 * in this column.
 */
export function resolveProfilePicture(value) {
  const normalized = normalizeUrl(value);
  if (normalized === RETIRED_DEFAULT_PFP_URL) return DEFAULT_PROFILE_PICTURE_URL;
  return projectMediaUrl(normalized) || DEFAULT_PROFILE_PICTURE_URL;
}

/**
 * Banner and background live in the same URL-only contract and reach browsers
 * through the same kind of projection. Separate function because they have no
 * enforced default: absent means absent.
 */
export function resolveProfileVisual(value) {
  return projectMediaUrl(normalizeUrl(value)) || null;
}

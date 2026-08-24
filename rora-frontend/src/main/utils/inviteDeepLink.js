// Verse invites — the ONE deep-link contract.
//
// THE DEFECT THIS CLOSES. `/join/:token` used to send a logged-out visitor to
// `/login` after stashing the token under `rora:invite-return-token` in
// sessionStorage. Nothing has ever read that key. So the invite worked exactly
// once — for someone already signed in — and every logged-out recipient landed
// on `/main/feed` with the Verse they were invited to nowhere in sight.
//
// Rora Main already has a working deep-link contract and it is `?next=`:
// `ShareLandingPage` builds it, `Login.jsx` resolves it, `Register.jsx` carries
// it through `/register/complete`, and both OAuth round trips preserve it. This
// module puts invites on that same rail instead of a second, broken one — which
// is the whole reason it is three functions and no state.
//
// THE RESOLUTION POINT. All three arrivals converge on the Verse preview page:
//
//   no account      → /register?next=/join/<token>  → … → /join/<token> → preview
//   has an account  → /login?next=/join/<token>     → … → /join/<token> → preview
//   already signed in                               →     /join/<token> → preview
//
// `/join/:token` therefore stops being a destination and becomes a resolver:
// it validates the token, and either shows the public card (logged out) or
// forwards to the preview carrying the token. The one exception is a `private`
// Verse, whose preview route deliberately 404s for everyone — there the invite
// card IS the preview, and forwarding would replace a working page with a dead
// one.

import { normalizeNextPath, withNextQuery } from "./authNext.js";

/** Where a token round-trips back to after authentication. */
export function invitePath(token) {
  const clean = String(token || "").trim();
  return clean ? `/join/${encodeURIComponent(clean)}` : "";
}

/** `/login?next=/join/<token>` — the sign-in arm of the deep link. */
export function inviteLoginHref(token) {
  const path = invitePath(token);
  return path ? withNextQuery("/login", path) : "/login";
}

/** `/register?next=/join/<token>` — the create-an-account arm. */
export function inviteRegisterHref(token) {
  const path = invitePath(token);
  return path ? withNextQuery("/register", path) : "/register";
}

/**
 * The preview route for a Verse, carrying the invite that authorises entry.
 *
 * `?invite=` is what lets the preview page turn its `invite_required` dead end
 * into a real join: an invite-only Verse renders a preview to anyone, but its
 * primary action has no way to admit them without a token.
 */
export function versePreviewInvitePath(slug, token) {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug) return "";
  const base = `/main/${encodeURIComponent(cleanSlug)}/preview`;
  const cleanToken = String(token || "").trim();
  return cleanToken ? `${base}?invite=${encodeURIComponent(cleanToken)}` : base;
}

/**
 * May an authenticated arrival be forwarded to the preview page?
 *
 * A `private` Verse is excluded because `GET /verses/preview/:slug` answers 404
 * for it by design — forwarding would trade a working invite card for a "Verse
 * not found". Everything else (public, unlisted, invite_only) previews fine.
 */
export function inviteResolvesToPreview(verse) {
  if (!verse?.slug) return false;
  return String(verse?.visibility || "").trim().toLowerCase() !== "private";
}

/**
 * The post-auth destination a page should send someone to, given a `next` it
 * was handed. Re-exported so callers do not have to reach past this module for
 * the normalizer that decides whether a `next` is safe to follow.
 */
export function safeNext(rawValue, fallback = "") {
  return normalizeNextPath(rawValue, fallback);
}

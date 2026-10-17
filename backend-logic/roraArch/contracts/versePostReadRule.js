import { catalogGeneration } from '../../verseArch/shared/legacyVerseCatalog.js';
// THE VERSE-POST RULE ON MAIN — what a Main interaction route applies to a
// post that lives in a Verse before it reads it, and what a write adds.
//
// Main's interaction routes (comments and their list, likes and their list,
// saves, DM shares and card refresh, the inbox, friend activity, reliable
// actions, share tracking) all decide through `mainPostAccess.js`. Until R2 a
// Verse post passed there on a Verse availability/membership check alone, added
// BEFORE the moderation read filter ran: quarantined and held posts, private
// Reader works, blocked authors, private accounts and mature material all
// answered 200 and accepted writes. A seat proves membership; it does not prove
// that a held, prohibited or sensitive post is eligible.
//
// Everything here is PURE. `mainPostAccess.js` batches the reads for a page and
// hands the facts in, so every branch of the rule is testable without a
// database. Steps 7 (the shared moderation filter) and 8 (age and
// classification) need IO and run there, over Main and Verse rows together.
//
// Spec: R2 Verse read rule (2026-10-03), section (a). The step numbers below
// are the spec's.

import {
  evaluateSelfVersePostVisibility,
  normalizeSelfVersePostVisibility,
  selfVersePostArchivedAt,
} from "../../verseArch/shared/selfVerseVisibilityPolicy.js";

/** `media_resolve_verse_v1`'s test for a Verse id label, exactly. */
export const NUMERIC_VERSE_LABEL = /^[0-9]+$/;

const NO_SEAT = Object.freeze({ participant: false, subaccountId: null });

const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/**
 * `media_canonical_verse_type_v1`: `lower(btrim(value))`, with the one legacy
 * spelling `aesthetic` folded into `aesthetics`. `null` stays `null`, which, as
 * in SQL, equals nothing.
 */
export function canonicalVerseType(value) {
  if (value == null) return null;
  const type = String(value).replace(/^ +| +$/g, "").toLowerCase();
  return type === "aesthetic" ? "aesthetics" : type;
}

function jsonObject(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
  }
  return {};
}

/** A persona's `acc_settings.following`, as the set of persona ids it follows. */
export function followingIds(persona) {
  const following = jsonObject(persona?.acc_settings).following;
  return new Set((Array.isArray(following) ? following : []).map((id) => String(id ?? "").trim()).filter(Boolean));
}

/**
 * A persona's legacy settings blob — `verseModel.extractVerseSettingsFromSubAccRow`
 * for a `verse_sub_accounts` row: the first of `settings`, `verse_settings`,
 * `verseSettings` under `acc_settings` that is present wins, unmerged.
 */
export function personaSettings(persona) {
  const acc = jsonObject(persona?.acc_settings);
  return jsonObject(acc.settings ?? acc.verse_settings ?? acc.verseSettings ?? null);
}

/** `privacy.accountPrivate`, read the way the Verse product reads it (truthy at that path). */
export function isAccountPrivate(settings) {
  const privacy = settings && typeof settings === "object" ? settings.privacy : undefined;
  return Boolean(privacy && typeof privacy === "object" && privacy.accountPrivate);
}

/** Each persona lists the other in `acc_settings.following` (`buildPrivateAccessState`). */
export function mutuallyFollow(viewerPersona, authorPersona) {
  if (!viewerPersona || !authorPersona) return false;
  return followingIds(viewerPersona).has(String(authorPersona.id))
    && followingIds(authorPersona).has(String(viewerPersona.id));
}

/**
 * Step 1 — R, the Verse a post belongs to: `media_resolve_verse_v1(P.verse_id,
 * P.verse_subaccount_id, P.user_id)`, the function the bytes authority uses,
 * evaluated over facts read once per page.
 *
 * The post's persona must exist, belong to its author and not be deactivated.
 * A numeric label names that `verses` row, and the persona must be scoped to it
 * (or be an unscoped persona of a predefined Verse's template). A name label
 * (`aesthetics`, `grunge`) maps through `media_legacy_context_aliases` to a
 * canonical type, which must be the persona's type and name exactly one
 * predefined Verse. Anything else resolves to nothing, and the post is
 * unreadable for everyone, its author included.
 *
 * `facts`: `personaById` (Map of String(id) → persona), `verseById` (Map of
 * String(verse_id) → verse), `predefinedVerses` (every predefined Verse, needed
 * only for name labels) and `aliases` (alias rows for the page's name labels).
 */
export function resolvePostVerse(post, { personaById, verseById, predefinedVerses = [], aliases = [] }) {
  if (post?.verse_id == null) return null;
  const label = String(post.verse_id);
  const persona = personaById?.get(String(post.verse_subaccount_id));
  if (!persona || Number(persona.user_id) !== Number(post.user_id) || persona.deactivated_at != null) return null;
  const personaType = canonicalVerseType(persona.versetype);
  const personaVerse = persona.verse_id == null ? null : String(persona.verse_id);

  let candidates;
  if (NUMERIC_VERSE_LABEL.test(label)) {
    const verse = verseById?.get(label);
    candidates = verse && (personaVerse === label
      || (personaVerse === null && verse.is_predefined === true && personaType !== null
        && canonicalVerseType(verse.template_key) === personaType)) ? [verse] : [];
  } else {
    const alias = aliases.find((row) => row.context_label === label && row.verse_type === personaType);
    const contextType = alias ? alias.verse_type : canonicalVerseType(label);
    candidates = contextType !== null && personaType === contextType
      ? predefinedVerses.filter((verse) => verse.is_predefined === true
        && canonicalVerseType(verse.template_key) === contextType
        && (personaVerse === null || personaVerse === String(verse.verse_id)))
      : [];
  }
  return candidates.length === 1 ? candidates[0] : null;
}

/**
 * Step 2 — `media_verse_is_available_v1(R)`, for every viewer including the
 * author and the owner: active, an owner who is not hidden (predefined Verses
 * have none), and no `verse` moderation state other than visible.
 * `hiddenOwnerIds` and `moderatedVerseIds` are sets of String ids.
 */
export function verseIsAvailable(verse, { hiddenOwnerIds = new Set(), moderatedVerseIds = new Set() } = {}) {
  return verse?.status === "active"
    && (verse.is_predefined === true || verse.owner_user_id == null || !hiddenOwnerIds.has(String(verse.owner_user_id)))
    && !moderatedVerseIds.has(String(verse.verse_id));
}

/** member(V,R): the Verse's owner, or an active membership. Never anonymous. */
export function isVerseMember(verse, viewerId, membership) {
  const viewer = positiveId(viewerId);
  return viewer !== null && (Number(verse?.owner_user_id) === viewer || membership?.status === "active");
}

/**
 * V's own persona in R, or null. Self-Verse: the persona the viewer's active
 * membership names, else their persona scoped to R. Predefined: an active
 * persona of R's template that is unscoped or scoped to R (the newest, as the
 * old `resolveSubaccount` chose). `viewerPersonas` are the viewer's ACTIVE
 * personas.
 */
export function viewerSeatPersona(verse, viewerId, membership, viewerPersonas = []) {
  const viewer = positiveId(viewerId);
  if (viewer === null || !verse) return null;
  // Purged personas leave before selection, so an older active seat still wins.
  const own = viewerPersonas.filter((persona) => Number(persona.user_id) === viewer
    && persona.deactivated_at == null && persona.purged_at == null);
  const verseKey = String(verse.verse_id);
  if (verse.is_predefined === true) {
    const type = canonicalVerseType(verse.template_key);
    return own
      .filter((persona) => canonicalVerseType(persona.versetype) === type
        && (persona.verse_id == null || String(persona.verse_id) === verseKey))
      .sort((a, b) => (String(b.verse_id) === verseKey) - (String(a.verse_id) === verseKey) || Number(b.id) - Number(a.id))[0] || null;
  }
  if (membership?.status === "active" && membership.subaccount_id != null) {
    const named = own.find((persona) => String(persona.id) === String(membership.subaccount_id)
      && String(persona.verse_id) === verseKey);
    if (named) return named;
  }
  return own.find((persona) => String(persona.verse_id) === verseKey) || null;
}

/**
 * participant(V,R) — what a comment or a like needs on top of reading the post.
 * Self-Verse: an active membership whose persona is active, or the Verse's
 * owner. Predefined: an active persona of R's template. `subaccountId` is the
 * persona the write is recorded under.
 */
export function verseParticipation(verse, viewerId, membership, seat) {
  const viewer = positiveId(viewerId);
  if (viewer === null || !verse) return NO_SEAT;
  if (verse.is_predefined === true) return seat ? { participant: true, subaccountId: Number(seat.id) } : NO_SEAT;
  if (membership?.status === "active" && membership.subaccount_id != null && seat
    && String(seat.id) === String(membership.subaccount_id)) {
    return { participant: true, subaccountId: Number(seat.id) };
  }
  if (Number(verse.owner_user_id) === viewer) return { participant: true, subaccountId: seat ? Number(seat.id) : null };
  return NO_SEAT;
}

/**
 * Step 5 — the post's own tier. A Reader soft-archive refuses everyone; then
 * the author passes. A non-author of a predefined Verse's post sees only
 * `public` (the template path's SQL). In a self-Verse `public` passes,
 * `followers`/`members`/`verse_only` need membership and `private`/`owner_only`
 * need the Verse's owner — `evaluateSelfVersePostVisibility`, as Showcase uses
 * it, with `verse_only` mapped to members (that policy otherwise denies it as
 * unknown). Anything else is refused.
 */
export function versePostTierAllows(post, verse, viewerId, isMember) {
  if (selfVersePostArchivedAt(post)) return false;
  const viewer = positiveId(viewerId);
  if (viewer !== null && Number(post?.user_id) === viewer) return true;
  if (verse?.is_predefined === true) {
    return post?.visibility == null || normalizeSelfVersePostVisibility(post.visibility) === "public";
  }
  const visibility = String(post?.visibility ?? "").trim().toLowerCase() === "verse_only" ? "members" : post?.visibility;
  // NaN, not null: the policy compares Number(ids), and Number(null) is 0 —
  // an anonymous viewer would otherwise "own" a Verse whose owner is null.
  return evaluateSelfVersePostVisibility({ ...post, visibility }, {
    userId: viewer ?? Number.NaN,
    ownerUserId: verse?.owner_user_id ?? Number.NaN,
    isActiveMember: isMember === true,
  }).canView === true;
}

/**
 * Step 6 — a private author's posts reach their author and the viewers whose
 * persona in R and the author's persona follow each other; an anonymous viewer
 * or one with no persona in R does not pass. Predefined: the setting is
 * `verse_user_settings(author, template)`. Self-Verse: the author persona's
 * legacy settings (that table is keyed per user and template and cannot tell
 * two self-Verses apart). `predefinedSettings` is a Map of
 * `${userId}:${canonical type}` → settings object.
 */
export function authorPrivacyAllows(post, verse, viewerId, seat, { personaById, predefinedSettings = new Map() }) {
  const viewer = positiveId(viewerId);
  if (viewer !== null && Number(post?.user_id) === viewer) return true;
  const author = personaById?.get(String(post?.verse_subaccount_id)) || null;
  const settings = verse?.is_predefined === true
    ? predefinedSettings.get(`${Number(post?.user_id)}:${canonicalVerseType(verse.template_key)}`)
    : personaSettings(author);
  if (!isAccountPrivate(settings)) return true;
  return mutuallyFollow(seat, author);
}

const refused = (reason) => ({ readable: false, reason, verseId: null, participation: NO_SEAT });

/**
 * Steps 1–6 of VerseReadable(P,V) for one post, plus participant(V,R) for the
 * writes. Every step must pass; the first that fails names the refusal (for
 * tests and logs — a route answers its own not-found whichever it is).
 *
 * `facts` also carries `viewerId`, `containedVerseIds` (Verses whose
 * containment the DIRECT_ENTRY class blocks), `membershipByVerse` (String
 * verse id → the viewer's active membership) and `viewerPersonas`.
 */
export function decideVersePost(post, facts) {
  const viewerId = positiveId(facts.viewerId);
  const verse = resolvePostVerse(post, facts);
  if (!verse) return refused("unresolved");
  if (!verseIsAvailable(verse, facts)) return refused("verse_unavailable");
  const verseKey = String(verse.verse_id);
  if (facts.containedVerseIds?.has(verseKey)) return refused("verse_contained");
  const membership = viewerId === null ? null : facts.membershipByVerse?.get(verseKey) || null;
  const seat = viewerSeatPersona(verse, viewerId, membership, facts.viewerPersonas);
  const legacyPredefinedMember = verse.is_predefined === true && Number(verse.verse_id) <= 4
    && catalogGeneration(verse, verse.compiled_payload?.manifest?.recipe?.key) === 'first_generation'
    // Explicitly non-purged: a projection that omits the column never admits.
    && seat != null && seat.purged_at === null;
  const member = isVerseMember(verse, viewerId, membership) || legacyPredefinedMember;
  // Step 4 precedes the author exception: an author who has left a non-public
  // Verse is refused, as the bytes refuse them. Unlisted is not public.
  if (verse.visibility !== "public" && !member) return refused("verse_audience");
  if (!versePostTierAllows(post, verse, viewerId, member)) return refused("post_tier");
  if (!authorPrivacyAllows(post, verse, viewerId, seat, facts)) return refused("author_private");
  return { readable: true, reason: null, verseId: verse.verse_id, participation: verseParticipation(verse, viewerId, membership, seat) };
}

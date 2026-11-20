import { accessiblePostReference, outreachHiddenVerseIds, sharedVersePostAccess } from "../roraArch/services/mainPostAccess.js";
import { verseShareCards } from "../roraArch/services/verseShareCard.js";
import { loadVerseCard } from "../roraArch/services/verseEngagementService.js";
/**
 * Share Service — Phase S1 + S2 + S3 + S6
 *
 *  S1  Shareability rules per object type, with explicit clean failure.
 *  S2  Canonical /s/:type/:id/:slug route resolver.
 *  S3  Public landing payload contracts (one builder per object type).
 *  S6  Optional lightweight attribution on share-link open.
 *
 * The service has zero dependence on session state or auth context. Every
 * function here is safe to call for a logged-out visitor or a crawler.
 */

import { ApiError } from "../shared/apiError.js";
import { resolveProfilePicture, resolveProfileVisual } from "../roraArch/contracts/profileDefaults.js";
import * as shareModel from "./shareModel.js";
import { SHARE_TYPES, isValidShareType, buildSlug } from "./shareTypes.js";
import { publicSiteOrigin } from "./publicOrigin.js";
import { buildReaderShareFields } from "../verseArch/recipes/readerMetadata.js";
import { buildShowcaseShareFields } from "../verseArch/recipes/showcaseMetadata.js";
import { buildCollectionAtlasShareFields } from "../verseArch/recipes/collectionAtlasMetadata.js";
import { buildDiscoveryLoopShareFields } from "../verseArch/recipes/discoveryLoopMetadata.js";
import { containmentFor } from "../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../verseSupportArch/verseAccessRegistry.js";
import {
  projectMediaDeep,
  projectMediaItem,
  projectMediaUrl,
  projectStorageObject,
} from "../mediaArch/mediaProjection.js";

// ──────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────

function parseMediaField(media) {
  if (!media) return [];
  let parsed;
  if (Array.isArray(media)) parsed = media;
  if (typeof media === "string") {
    try {
      const decoded = JSON.parse(media);
      parsed = Array.isArray(decoded) ? decoded : [decoded];
    } catch {
      parsed = [media];
    }
  }
  if (!parsed && typeof media === "object") parsed = [media];
  return (parsed || []).map((item) => {
    if (!item || typeof item !== "object") return projectMediaUrl(item);
    const provider = String(item.storageProvider || item.storage_provider || "").toLowerCase();
    return projectMediaDeep(
      provider && provider !== "supabase" ? item : projectMediaItem(item),
    );
  });
}

// MAIN-B5 C5-9.15: a video item is never a card image itself; only its poster
// or thumbnail is. A video with neither leaves the card to its fallback.
const VIDEO_KIND = /^video/i;
export function pickPreviewImage(mediaArray) {
  for (const item of mediaArray || []) {
    if (!item) continue;
    if (typeof item === "string") {
      if (/^https?:\/\//i.test(item) && !/\.(mp4|mov|m4v|webm)(\?|$)/i.test(item)) return item;
      continue;
    }
    if (typeof item === "object") {
      const isVideo = VIDEO_KIND.test(String(item.kind || item.type || item.mediaType || ""));
      const candidate = isVideo
        ? item.posterUrl || item.poster || item.thumbnailUrl || item.thumbnail || item.preview || null
        : item.url || item.src || item.preview || item.thumbnailUrl || item.thumbnail || null;
      if (candidate && /^https?:\/\//i.test(String(candidate))) return String(candidate);
    }
  }
  return null;
}

function truncate(text, max = 200) {
  const clean = String(text || "").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

// ──────────────────────────────────────────────────────────────────────
// Aesthetic Tracker public model
// ──────────────────────────────────────────────────────────────────────

function clamp01(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return null;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

// Tracker meters can arrive as 0..1 floats (confidence/distinctiveness) — the
// public payload normalises them to 0..100 ints so a logged-out landing page
// never has to know the internal scale. Returns null when "still forming".
function toPercent(n) {
  const v = clamp01(n);
  return v == null ? null : Math.round(v * 100);
}

function prettyAestheticLabel(value, fallback = "") {
  const raw = String(value || "").trim();
  if (!raw) return fallback;
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function resolveIdentityLabel(identity) {
  if (!identity || typeof identity !== "object") return null;
  const explicit = identity.label || identity.primaryAestheticLabel;
  if (explicit) return prettyAestheticLabel(explicit);
  const fromId = identity.primaryAestheticId || identity.id;
  return fromId ? prettyAestheticLabel(fromId) : null;
}

/**
 * Reduce a cached tracker snapshot to the public-safe model. Mirrors the
 * in-app tracker reading (core + lately labels, the five meters, taste chips)
 * but intentionally excludes the "similar aesthetic users" and recommended
 * boards sections — those only exist in the auth-context detail builder, never
 * in the stored snapshot, so the public link can't leak them.
 */
function buildTrackerPublicModel(snapshot) {
  const core = snapshot?.layers?.core || null;
  const lately = snapshot?.layers?.lately || null;
  const relationship = snapshot?.layers?.relationship || null;
  const coreIdentity = core?.identity || snapshot?.identity || null;
  const latelyIdentity = lately?.identity || null;
  const coreSignals = core?.signals || {};
  const latelySignals = lately?.signals || {};

  const evolutionStatus = String(
    coreSignals.evolutionStatus || snapshot?.signals?.evolutionStatus || "forming"
  ).trim().toLowerCase();

  const chips = [];
  const pushChip = (entry) => {
    const label = typeof entry === "string"
      ? prettyAestheticLabel(entry)
      : prettyAestheticLabel(entry?.label || entry?.id || entry?.aestheticId || "");
    if (label && !chips.includes(label)) chips.push(label);
  };
  pushChip(coreIdentity?.primaryAestheticId || coreIdentity?.label);
  pushChip(latelyIdentity?.primaryAestheticId || latelyIdentity?.label);
  for (const entry of Array.isArray(coreIdentity?.topAesthetics) ? coreIdentity.topAesthetics : []) {
    pushChip(entry);
  }
  for (const entry of Array.isArray(coreIdentity?.blend) ? coreIdentity.blend : []) {
    pushChip(entry);
  }

  return {
    status: String(core?.status || snapshot?.status || "forming").trim().toLowerCase(),
    evolutionStatus,
    coreLabel: resolveIdentityLabel(coreIdentity),
    latelyLabel: resolveIdentityLabel(latelyIdentity),
    meters: {
      // 0..100 ints (null === still forming) — see toPercent.
      trust:       toPercent(coreIdentity?.confidence),
      uniqueness:  toPercent(coreSignals.distinctiveness ?? snapshot?.signals?.distinctiveness),
      pulse:       toPercent(latelyIdentity?.confidence ?? latelySignals.pulse),
      drift:       toPercent(relationship?.drift ?? relationship?.alignment),
      stability:   toPercent(coreSignals.stability ?? snapshot?.signals?.stability),
    },
    relationshipState: relationship?.state || null,
    chips: chips.slice(0, 8),
    theme: snapshot?.theme && typeof snapshot.theme === "object"
      ? {
          bg: snapshot.theme.bg || null,
          border: snapshot.theme.border || null,
          accent: snapshot.theme.accent || null,
        }
      : null,
    updatedAt: snapshot?.computedAt || snapshot?.updatedAt || snapshot?.asOf || null,
  };
}


/**
 * Build the absolute canonical URL for a shareable object. The slug is
 * always present in the URL but only for SEO/cosmetics — resolution is by
 * id.
 */
export function buildCanonicalUrl({ type, id, slug }) {
  const origin = publicSiteOrigin();
  const safeSlug = buildSlug(slug || "");
  const path = `/s/${encodeURIComponent(type)}/${encodeURIComponent(String(id))}/${safeSlug}`;
  return origin ? `${origin}${path}` : path;
}

/**
 * Map a share descriptor to its canonical in-app destination. The frontend
 * uses both the structured `destination` object and the `inAppPath` string.
 *
 * Per-type destination logic (Phase S4 / Phase 11A Task 3):
 *   - post        → /main/feed?post=<id>      (Main feed surfaces single posts)
 *   - verse-post  → /verse/<verseSlug>/<defaultSurface>?focusPostId=<id>
 *                   (legacy fallback /verse/<verseType>?post=<id> when the
 *                   share descriptor has no verseSlug — predefined-only)
 *   - board       → /verse/<verseSlug>?board=<id>
 *                   (legacy fallback /verse/<verseType>?board=<id>)
 *   - profile     → /profile/<username>
 *
 * Phase 11A hardening: self-verse shares MUST carry a numeric verseId and
 * routing slug so they identify the correct verse INSTANCE. The slug-based
 * path matches `verseEntryPath.resolveVerseEntryPath` on the frontend, so
 * the navigation lands on the correct compiled default surface for the
 * actual self-verse — not the template's predefined sibling.
 *
 * Legacy share rows (created before the verse_id backfill) still resolve
 * via the verseType template key. Those shares predate self-verses so the
 * template-keyed route is unambiguous. New self-verse shares always carry
 * verseSlug — the fallback only fires for genuinely legacy descriptors.
 */
function pickVerseRoutingPath({ descriptor, queryKey, idValue, fallbackSurface }) {
  const verseSlug = String(descriptor.verseSlug || "").trim().toLowerCase();
  const idEnc = encodeURIComponent(idValue);
  if (verseSlug) {
    const surface = String(descriptor.defaultSurface || fallbackSurface || "").trim().toLowerCase();
    if (surface) {
      return `/verse/${encodeURIComponent(verseSlug)}/${encodeURIComponent(surface)}?${queryKey}=${idEnc}`;
    }
    return `/verse/${encodeURIComponent(verseSlug)}?${queryKey}=${idEnc}`;
  }
  // Legacy fallback: descriptor predates the verse_id backfill. Use
  // verseType as the routing key — only safe for predefined verses, where
  // verseType == slug. Self-verses always populate verseSlug above.
  const verseType = String(descriptor.verseType || "aesthetics").toLowerCase();
  return `/verse/${encodeURIComponent(verseType)}?${queryKey}=${idEnc}`;
}

export function buildInAppDestination({ type, descriptor }) {
  switch (type) {
    case SHARE_TYPES.POST:
      return {
        type,
        id: descriptor.id,
        inAppPath: `/main/feed?post=${encodeURIComponent(descriptor.id)}`,
      };
    case SHARE_TYPES.VERSE_POST: {
      const verseType = String(descriptor.verseType || "aesthetics").toLowerCase();
      const verseSlug = descriptor.verseSlug ? String(descriptor.verseSlug).toLowerCase() : null;
      const verseId   = Number.isFinite(Number(descriptor.verseId)) ? Number(descriptor.verseId) : null;
      const defaultSurface = descriptor.defaultSurface || null;
      return {
        type,
        id: descriptor.id,
        verseType,
        verseSlug,
        verseId,
        verseKind:    descriptor.verseKind || null,
        defaultSurface,
        inAppPath: pickVerseRoutingPath({
          descriptor,
          queryKey: "focusPostId",
          idValue: descriptor.id,
          fallbackSurface: "feed",
        }),
      };
    }
    case SHARE_TYPES.BOARD: {
      const verseType = String(descriptor.verseType || "aesthetics").toLowerCase();
      const verseSlug = descriptor.verseSlug ? String(descriptor.verseSlug).toLowerCase() : null;
      const verseId   = Number.isFinite(Number(descriptor.verseId)) ? Number(descriptor.verseId) : null;
      return {
        type,
        id: descriptor.id,
        verseType,
        verseSlug,
        verseId,
        verseKind:    descriptor.verseKind || null,
        defaultSurface: descriptor.defaultSurface || null,
        inAppPath: pickVerseRoutingPath({
          descriptor,
          queryKey: "board",
          idValue: descriptor.id,
          fallbackSurface: null,
        }),
      };
    }
    case SHARE_TYPES.VERSE: {
      const slug = String(descriptor.slug || "").trim();
      return {
        type,
        id: descriptor.id,
        verseId: descriptor.id,
        slug: slug || null,
        // The Verse's preview, where a viewer joins (C5-2.04).
        inAppPath: slug ? `/main/${encodeURIComponent(slug)}/preview` : "/main/verses",
      };
    }
    case SHARE_TYPES.PROFILE: {
      const username = String(descriptor.username || "").trim();
      return {
        type,
        username,
        userId: descriptor.userId || null,
        inAppPath: username ? `/profile/${encodeURIComponent(username)}` : "/main/feed",
      };
    }
    case SHARE_TYPES.TRACKER: {
      const verseType = String(descriptor.verseType || "aesthetics").toLowerCase();
      const verseSlug = descriptor.verseSlug ? String(descriptor.verseSlug).toLowerCase() : null;
      const verseId   = Number.isFinite(Number(descriptor.verseId)) ? Number(descriptor.verseId) : null;
      return {
        type,
        id: descriptor.id,
        verseType,
        verseSlug,
        verseId,
        verseKind:      descriptor.verseKind || null,
        defaultSurface: descriptor.defaultSurface || null,
        // `tracker=<subaccountId>` is the open-the-tracker query the verse
        // runtime reads to deep-link straight into the Aesthetic Tracker for
        // this seat (falls back to the verse's default surface).
        inAppPath: pickVerseRoutingPath({
          descriptor,
          queryKey: "tracker",
          idValue: descriptor.id,
          fallbackSurface: descriptor.defaultSurface || null,
        }),
      };
    }
    default:
      return { type, inAppPath: "/main/feed" };
  }
}

// ──────────────────────────────────────────────────────────────────────
// Phase S1 — Shareability rules
// ──────────────────────────────────────────────────────────────────────

/**
 * Each rule returns { shareable: true } on success or
 * { shareable: false, code, message } on a clean explicit failure.
 *
 * The codes are stable and machine-readable so the future share sheet UI
 * can display the right "this can't be shared because…" copy.
 */

export function isMainPostShareable(row) {
  if (!row) return { shareable: false, code: "post_not_found", message: "Post not found." };
  const visibility = String(row.visibility || "public").toLowerCase();
  if (visibility !== "public") {
    return {
      shareable: false,
      code: "post_not_public",
      message: "This post isn't public, so it can't be shared outside Rora.",
    };
  }
  return { shareable: true };
}

export function isVersePostShareable(row) {
  if (!row) return { shareable: false, code: "verse_post_not_found", message: "Post not found." };
  const reader = row?.metadata && typeof row.metadata === "object" ? row.metadata.reader : null;
  if (reader && typeof reader === "object" && reader.archivedAt) {
    return { shareable: false, code: "verse_post_not_found", message: "Post not found." };
  }
  const visibility = String(row.visibility || "public").toLowerCase();
  if (visibility !== "public") {
    if (reader && typeof reader === "object" && reader.kind === "work") {
      return { shareable: false, code: "verse_post_not_found", message: "Post not found." };
    }
    return {
      shareable: false,
      code: "verse_post_not_public",
      message: "This post isn't public, so it can't be shared outside Rora.",
    };
  }
  return { shareable: true };
}

export function isBoardShareable(row) {
  if (!row) return { shareable: false, code: "board_not_found", message: "Board not found." };
  if (row.is_private === true) {
    return {
      shareable: false,
      code: "board_private",
      message: "Private boards can't be shared outside Rora.",
    };
  }
  return { shareable: true };
}

export function isProfileShareable({ user, profile }) {
  if (!user) return { shareable: false, code: "profile_not_found", message: "Profile not found." };
  // Profile visibility lives inside the privacy_settings JSONB on user_profiles
  // (key: profileVisibility), not as its own column. Only strictly public
  // profiles are shareable outside Rora — friends/private are blocked at the
  // public landing layer to prevent inflow leaks.
  const visibility = String(profile?.privacy_settings?.profileVisibility || "public").toLowerCase();
  if (visibility !== "public") {
    return {
      shareable: false,
      code: "profile_not_public",
      message: "This profile isn't public, so it can't be shared outside Rora.",
    };
  }
  return { shareable: true };
}

export function isTrackerShareable({ subAcc, user, profile, snapshot }) {
  if (!subAcc || !user) {
    return { shareable: false, code: "tracker_not_found", message: "Tracker not found." };
  }
  if (subAcc.deactivated_at) {
    return { shareable: false, code: "tracker_not_found", message: "Tracker not found." };
  }
  // A seat with no cached snapshot has nothing public to render. The owner
  // needs to open/refresh the tracker once before it can be shared out.
  if (!snapshot || typeof snapshot !== "object") {
    return {
      shareable: false,
      code: "tracker_forming",
      message: "This aesthetic tracker is still forming, so there's nothing to show yet.",
    };
  }
  // Tracker visibility piggybacks on the owner's profile visibility — a
  // private/friends profile must not leak its aesthetic identity to a
  // logged-out visitor via a public link.
  const visibility = String(profile?.privacy_settings?.profileVisibility || "public").toLowerCase();
  if (visibility !== "public") {
    return {
      shareable: false,
      code: "tracker_not_public",
      message: "This profile isn't public, so its aesthetic tracker can't be shared outside Rora.",
    };
  }
  return { shareable: true };
}

// ──────────────────────────────────────────────────────────────────────
// Phase S3 — Public landing payload builders
// ──────────────────────────────────────────────────────────────────────

async function buildMainPostPayload(row) {
  const media = parseMediaField(row.media);
  const previewImage = pickPreviewImage(media);
  const author = await shareModel.getProfileForShare(row.user_id);
  const username = author?.user?.username || null;
  const displayName = author?.user?.name || username || "Rora user";
  const slug = buildSlug(row.text_content || username || `post-${row.id}`);
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.POST, id: row.id, slug });
  const destination = buildInAppDestination({
    type: SHARE_TYPES.POST,
    descriptor: { id: row.id },
  });

  const text = String(row.text_content || "").trim() || null;
  const title = displayName ? `${displayName} on Rora` : "Rora";
  const description = truncate(text, 200) || (previewImage ? "Shared from Rora" : "Open this post on Rora");

  return {
    type: SHARE_TYPES.POST,
    id: row.id,
    canonicalUrl,
    slug,
    creator: {
      userId: row.user_id,
      username,
      displayName,
      profilePicture: resolveProfilePicture(author?.profile?.profile_picture),
    },
    title,
    description,
    text,
    previewImage,
    media,
    postType: row.post_type || "post",
    counts: {
      likeCount: Number(row.like_count || 0),
      commentCount: Number(row.comment_count || 0),
      shareCount: Number(row.share_count || 0),
      viewCount: Number(row.view_count || 0),
    },
    createdAt: row.created_at || null,
    destination,
  };
}

async function buildVersePostPayload(row) {
  const media = parseMediaField(row.media);
  const previewImage = pickPreviewImage(media);
  const creator = await shareModel.getCreatorForSubaccount(row.verse_subaccount_id);
  const routing = creator?.verseRouting || null;

  // PHASE 11A Task 3 — verseType is kept for back-compat metadata, but
  // routing prefers the verse SLUG so self-verse shares land on the right
  // instance. verseType from the post row is the legacy template key.
  const verseType = String(row.verse_type || routing?.templateKey || "aesthetics").toLowerCase();
  const verseSlug = routing?.verseSlug || null;
  const verseId   = Number.isFinite(routing?.verseId) ? routing.verseId : null;

  // Recipe-aware share enrichment. A Reader work prefers its own title/excerpt;
  // a Showcase work prefers its own title/statement; a Collection Atlas entry
  // prefers its own title, then note, then source label; a Discovery Loop post
  // prefers its own title, then caption, then prompt/drop label. These recipes
  // are mutually-exclusive, so at most one is non-null. Non-recipe posts return
  // null and keep the existing creator/text-derived fallback. Only public posts
  // reach this builder (isVersePostShareable gates upstream), so private/member
  // works are never publicly enriched, and never any resource/signed-URL/storage
  // data. Destination + visibility gate are unchanged.
  const readerShare = buildReaderShareFields(row.metadata);
  const showcaseShare = buildShowcaseShareFields(row.metadata);
  const atlasShare = buildCollectionAtlasShareFields(row.metadata);
  const discoveryLoopShare = buildDiscoveryLoopShareFields(row.metadata);
  const recipeShare = readerShare
    ? { title: readerShare.title, summary: readerShare.excerpt, fallback: "Reader work on Rora" }
    : showcaseShare
      ? { title: showcaseShare.title, summary: showcaseShare.statement, fallback: "Showcase work on Rora" }
      : atlasShare
        ? { title: atlasShare.title, summary: atlasShare.note || atlasShare.sourceLabel, fallback: "Collection Atlas entry on Rora" }
        : discoveryLoopShare
          ? { title: discoveryLoopShare.title, summary: discoveryLoopShare.summary || discoveryLoopShare.promptLabel || discoveryLoopShare.dropLabel, fallback: "Discovery Loop post on Rora" }
          : null;

  // MAIN-B5 C5-2.09 (G2): when the post's Verse is anonymous to a visitor and
  // its owner wrote the post, the visitor sees the anonymous author. Applied
  // BEFORE anything is derived from the creator (slug, canonical URL, title):
  // iMac review #423 R4.
  const anonymousOwner = await anonymousOwnerFor(row);
  if (anonymousOwner && creator && Number(creator.userId) === Number(anonymousOwner.ownerUserId)) {
    creator.userId = null;
    creator.username = anonymousOwner.author.username;
    creator.displayName = anonymousOwner.author.displayName;
    creator.profilePicture = anonymousOwner.author.profilePicture;
  }
  // The slug never comes from the creator: a link copied by someone inside the
  // owner's audience must not carry the owner's name to anyone it is
  // anonymous to (#423 R4). It is cosmetic; every resolver ignores it.
  const slug = buildSlug(
    (recipeShare && recipeShare.title) || row.text_content || `${verseSlug || verseType}-post-${row.id}`
  );
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.VERSE_POST, id: row.id, slug });
  const destination = buildInAppDestination({
    type: SHARE_TYPES.VERSE_POST,
    descriptor: {
      id: row.id,
      verseType,
      verseSlug,
      verseId,
      verseKind:      routing?.verseKind || (verseId ? "self_verse" : "predefined"),
      defaultSurface: routing?.defaultSurface || null,
    },
  });

  const displayName = creator?.displayName || creator?.username || "A Rora aesthetic";
  const text = String(row.text_content || "").trim() || null;
  const titleVerse = verseSlug || verseType;
  const title = recipeShare && recipeShare.title
    ? recipeShare.title
    : `${displayName} · Rora ${titleVerse}`;
  const description = recipeShare
    ? (truncate(recipeShare.summary, 200) || truncate(text, 200) || recipeShare.fallback)
    : (truncate(text, 200) || `Aesthetic post on Rora`);

  return {
    type: SHARE_TYPES.VERSE_POST,
    id: row.id,
    canonicalUrl,
    slug,
    verseType,
    verseSlug,
    verseId,
    verseKind:      routing?.verseKind || (verseId ? "self_verse" : "predefined"),
    defaultSurface: routing?.defaultSurface || null,
    creator: creator
      ? {
          userId: creator.userId,
          username: creator.username,
          displayName,
          profilePicture: creator.userId == null ? creator.profilePicture || null : resolveProfilePicture(creator.profilePicture),
          ...(creator.userId == null ? { anonymous: true } : {}),
        }
      : null,
    title,
    description,
    text,
    previewImage,
    media,
    contentFamily: row.content_family || null,
    layoutFamily: row.layout_family || null,
    counts: {
      likeCount: Number(row.like_count || 0),
      commentCount: Number(row.comment_count || 0),
      saveCount: Number(row.save_count || 0),
      shareCount: Number(row.share_count || 0),
    },
    createdAt: row.created_at || null,
    destination,
  };
}

/** The anonymous visitor's view of a post's Verse owner, or null. */
async function anonymousOwnerFor(row) {
  const verseId = Number(row?.verse_id);
  if (!Number.isSafeInteger(verseId) || verseId <= 0) return null;
  const card = await loadVerseCard(verseId, null);
  return card?.anonymous && !card.isRora && card.ownerUserId ? { author: card.author, ownerUserId: card.ownerUserId } : null;
}

/**
 * MAIN-B5 C5-2.04 (B5-2.05.4): a Verse as its card, for an anonymous visitor:
 * the same projection the Verse share overlay uses, so an anonymous Verse
 * shows its anonymous author (G2) and Rora's own Verses show Rora.
 */
async function buildVersePayload(card) {
  const slug = buildSlug(card.name || card.slug || `verse-${card.verseId}`);
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.VERSE, id: card.verseId, slug });
  const members = `${Number(card.memberCount || 0).toLocaleString("en-US")} ${Number(card.memberCount) === 1 ? "member" : "members"}`;
  return {
    type: SHARE_TYPES.VERSE,
    id: card.verseId,
    canonicalUrl,
    slug,
    title: `${card.name} on Rora`,
    description: truncate(card.description, 200) || members,
    verse: {
      verseId: card.verseId,
      slug: card.slug,
      name: card.name,
      tagline: card.tagline,
      description: card.description,
      recipeKey: card.recipeKey,
      visibility: card.visibility,
      isRoraVerse: card.isRoraVerse,
      anonymous: card.anonymous,
      author: card.author,
      heroImageUrl: card.heroImageUrl,
      accentColor: card.accentColor,
      memberCount: card.memberCount,
      stats: card.stats,
      previewPath: card.previewPath,
    },
    previewImage: card.heroImageUrl || null,
    destination: buildInAppDestination({ type: SHARE_TYPES.VERSE, descriptor: { id: card.verseId, slug: card.slug } }),
  };
}

async function buildBoardPayload(row) {
  const creator = await shareModel.getCreatorForSubaccount(row.subaccount_id);
  const routing = creator?.verseRouting || null;

  // PHASE 11A Task 3 — same verseId/verseSlug carry-through as verse-post.
  const verseType = String(row.verse_type || routing?.templateKey || "aesthetics").toLowerCase();
  const verseSlug = routing?.verseSlug || null;
  const verseId   = Number.isFinite(routing?.verseId) ? routing.verseId : null;

  const [previewItems, itemCount] = await Promise.all([
    shareModel.getBoardPreviewItems(row.id, 6),
    shareModel.getBoardItemCount(row.id),
  ]);

  const previewPosts = previewItems.length
    ? await shareModel.getPostsByIds(previewItems.map((p) => p.post_id))
    : [];
  const previewById = new Map(previewPosts.map((p) => [String(p.id), p]));

  const previewImages = previewItems
    .map((item) => {
      const post = previewById.get(String(item.post_id));
      if (!post) return null;
      // Skip non-public posts inside the public preview window — even on a
      // public board we don't want to leak a non-public post's media.
      if (String(post.visibility || "public").toLowerCase() !== "public") return null;
      return pickPreviewImage(parseMediaField(post.media));
    })
    .filter(Boolean);

  const displayImage = (
    row.cover_image_object_key
      ? projectStorageObject({
          bucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
          objectKey: row.cover_image_object_key,
        })
      : null
  ) || projectMediaUrl(row.cover_image_url) || previewImages[0] || null;
  const slug = buildSlug(row.name || `board-${row.id}`);
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.BOARD, id: row.id, slug });
  const destination = buildInAppDestination({
    type: SHARE_TYPES.BOARD,
    descriptor: {
      id: row.id,
      verseType,
      verseSlug,
      verseId,
      verseKind:      routing?.verseKind || (verseId ? "self_verse" : "predefined"),
      defaultSurface: routing?.defaultSurface || null,
    },
  });

  const ownerName = creator?.displayName || creator?.username || "A Rora collector";
  const title = row.name ? `${row.name} · Board on Rora` : "A Rora board";
  const description =
    truncate(row.description, 200) || `${itemCount} item${itemCount === 1 ? "" : "s"} curated by ${ownerName}`;

  return {
    type: SHARE_TYPES.BOARD,
    id: row.id,
    canonicalUrl,
    slug,
    verseType,
    verseSlug,
    verseId,
    verseKind:      routing?.verseKind || (verseId ? "self_verse" : "predefined"),
    defaultSurface: routing?.defaultSurface || null,
    name: row.name || "Untitled board",
    boardDescription: row.description || null,
    title,
    description,
    previewImage: displayImage,
    previewImages,
    itemCount,
    owner: creator
      ? {
          userId: creator.userId,
          username: creator.username,
          displayName: ownerName,
          profilePicture: resolveProfilePicture(creator.profilePicture),
        }
      : null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    destination,
  };
}

async function buildProfilePayload({ user, profile }) {
  const [counts, publicContentRows] = await Promise.all([
    shareModel.getProfilePublicCounts(user.id),
    shareModel.getProfilePublicContent(user.id, 18),
  ]);
  const slug = buildSlug(user.username || `user-${user.id}`);
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.PROFILE, id: user.username || user.id, slug });
  const destination = buildInAppDestination({
    type: SHARE_TYPES.PROFILE,
    descriptor: { username: user.username, userId: user.id },
  });

  const displayName = user.name || user.username || "A Rora profile";
  const bio = truncate(profile?.bio, 200);
  const title = user.username ? `@${user.username} · Rora` : `${displayName} · Rora`;
  const description = bio || `${displayName} on Rora`;
  const publicContent = (publicContentRows || []).map((row) => {
    const media = parseMediaField(row?.media);
    const previewImage = pickPreviewImage(media);
    const postType = String(row?.post_type || "post").trim().toLowerCase();

    return {
      id: row?.id ?? null,
      postType,
      text: String(row?.text_content || "").trim() || null,
      media,
      previewImage,
      createdAt: row?.created_at || null,
      likeCount: Number(row?.like_count || 0),
      commentCount: Number(row?.comment_count || 0),
      shareCount: Number(row?.share_count || 0),
    };
  });

  return {
    type: SHARE_TYPES.PROFILE,
    id: user.id,
    canonicalUrl,
    slug,
    title,
    description,
    user: {
      userId: user.id,
      username: user.username,
      displayName,
      bio: profile?.bio || null,
      profilePicture: resolveProfilePicture(profile?.profile_picture),
      // 2.2.19n S9: the banner and background are resolved the way the picture is (resolveProfileVisual: the same
      // media projection, no default), so a stored banner reaches the preview instead of being dropped as unservable.
      bannerPicture: resolveProfileVisual(profile?.banner_picture),
      backgroundImage: resolveProfileVisual(profile?.background_image),
    },
    previewImage:
      resolveProfileVisual(profile?.background_image)
      || resolveProfileVisual(profile?.banner_picture)
      || resolveProfilePicture(profile?.profile_picture),
    counts: {
      contentCount: counts.contentCount,
      friendCount: counts.friendCount,
      joinedVerseCount: counts.joinedVerseCount,
      subaccountCount: counts.subaccountCount,
    },
    publicContent: {
      items: publicContent,
    },
    createdAt: user.created_at || null,
    destination,
  };
}

function buildTrackerPayload({ subAcc, user, profile, verseRouting, snapshot }) {
  const model = buildTrackerPublicModel(snapshot);

  const verseType = String(subAcc.versetype || verseRouting?.templateKey || "aesthetics").toLowerCase();
  const verseSlug = verseRouting?.verseSlug || null;
  const verseId   = Number.isFinite(verseRouting?.verseId) ? verseRouting.verseId : null;

  const displayName = user.name || user.username || "A Rora aesthetic";
  const headline = model.coreLabel || prettyAestheticLabel(model.status, "Forming");
  const slug = buildSlug(`${user.username || displayName}-${headline}`);
  const canonicalUrl = buildCanonicalUrl({ type: SHARE_TYPES.TRACKER, id: subAcc.id, slug });
  const destination = buildInAppDestination({
    type: SHARE_TYPES.TRACKER,
    descriptor: {
      id: subAcc.id,
      verseType,
      verseSlug,
      verseId,
      verseKind:      verseRouting?.verseKind || (verseId ? "self_verse" : "predefined"),
      defaultSurface: verseRouting?.defaultSurface || null,
    },
  });

  const title = model.coreLabel
    ? `${displayName}'s aesthetic is ${model.coreLabel} · Rora`
    : `${displayName}'s aesthetic tracker · Rora`;
  const description = model.coreLabel
    ? `${model.coreLabel}${model.chips.length > 1 ? ` · ${model.chips.slice(1, 4).join(", ")}` : ""} — tracked on Rora.`
    : "An evolving aesthetic identity, tracked on Rora.";

  return {
    type: SHARE_TYPES.TRACKER,
    id: subAcc.id,
    canonicalUrl,
    slug,
    verseType,
    verseSlug,
    verseId,
    verseKind:      verseRouting?.verseKind || (verseId ? "self_verse" : "predefined"),
    defaultSurface: verseRouting?.defaultSurface || null,
    owner: {
      userId: user.id,
      username: user.username,
      displayName,
      profilePicture: resolveProfilePicture(profile?.profile_picture || subAcc.profiledata?.pfp),
    },
    title,
    description,
    // The public-safe tracker model — core/lately labels, the five meters,
    // taste chips and theme. No similar-users / recommended-boards.
    tracker: model,
    previewImage:
      resolveProfileVisual(profile?.background_image)
      || resolveProfileVisual(profile?.banner_picture)
      || resolveProfilePicture(profile?.profile_picture || subAcc.profiledata?.pfp),
    createdAt: model.updatedAt || null,
    destination,
  };
}

// ──────────────────────────────────────────────────────────────────────
// Phase S2 — Canonical resolver
// ──────────────────────────────────────────────────────────────────────

/**
 * Resolve a /s/:type/:id share descriptor into the public payload.
 * Throws ApiError on:
 *   - 400 invalid_share_type — type isn't one of the four known kinds
 *   - 400 invalid_share_id   — id isn't a usable identifier
 *   - 404 share_not_found    — object doesn't exist
 *   - 403 share_blocked      — object exists but isn't shareable (with detail code)
 *
 * Returns the public payload object (Phase S3 contract).
 */
/**
 * CLOSURE PHASE — VERSE PLATFORM CONTAINMENT ON THE SHARE SURFACE.
 *
 * A share link is a DIRECT ENTRY path: `/s/verse_post/123` resolves to a
 * payload carrying `verseRouting`, which is the address a visitor follows into
 * a Verse. Until the closure pass, a quarantined Verse's share links kept
 * resolving and kept handing out that address.
 *
 * The gate is INSIDE `resolveShare` rather than on the two routers, and that is
 * not a shortcut — it is the only correct place. A share URL carries a
 * subaccount, post or board id, never a Verse id; the Verse is only known once
 * the payload is built. A router-level path gate would have nothing to read.
 * Enforcing at the resolver means both current routes and any future share
 * route inherit it, and the refusal travels as the `ApiError` both callers
 * already render.
 */
async function assertShareTargetNotContained(payload) {
  const verseId = payload?.verseRouting?.verseId ?? payload?.verseRouting?.verse_id ?? payload?.verse?.verseId ?? null;
  if (!verseId) return payload;
  const containment = await containmentFor(verseId);
  if (!containment.contained || !blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY).includes(containment.state)) {
    return payload;
  }
  throw new ApiError(
    "verse_contained",
    "Rora has suspended platform access to this Verse. Its contents are unchanged.",
    451,
  );
}

/**
 * MAIN-B5 R4 follow-up (iMac review of c27eca4c): an outreach-draft Verse is
 * hidden from anonymous share resolution exactly as from the packet and DM
 * cards. Checked here, on the built payload, for every share type (the Verse
 * is only known once the payload exists, as with containment). A Verse post's
 * own row is also checked before its payload is built (resolveShareTarget).
 * The refusal is the same 404 a missing item gets, so the crawler route falls
 * back to the generic card and nothing confirms the draft exists.
 */
async function assertShareTargetNotOutreachDraft(payload) {
  const verseId = payload?.verseRouting?.verseId ?? payload?.verseRouting?.verse_id ?? payload?.verse?.verseId ?? null;
  if (verseId == null) return payload;
  if ((await outreachHiddenVerseIds([verseId])).size) throw new ApiError("share_not_found", "Not found.", 404);
  return payload;
}

export async function resolveShare({ type, id, publicPreview = false }) {
  return projectMediaDeep(
    await assertShareTargetNotContained(await assertShareTargetNotOutreachDraft(await resolveShareTarget({ type, id, publicPreview })))
  );
}

// Catalog metadata and anonymous public previews have different authority.
// W-05 requires public/live/released, with fresh, fail-closed containment.
export async function requirePublicPreviewVerse(verseId) {
  const card = await loadVerseCard(verseId, null);
  if (!card || card.inviteOnly || card.verse?.visibility !== "public" || card.verse?.status !== "active") {
    throw new ApiError("verse_not_found", "Verse not found.", 404);
  }
  const containment = await containmentFor(card.verseId, { useCache: false });
  if (containment.unknown || containment.contained
    || !(await shareModel.isVerseReleasedForPreview(card.verseId, card.ownerUserId))) {
    throw new ApiError("verse_not_found", "Verse not found.", 404);
  }
}

async function resolveShareTarget({ type, id, publicPreview }) {
  const normalizedType = String(type || "").trim().toLowerCase();
  if (!isValidShareType(normalizedType)) {
    throw new ApiError("invalid_share_type", "Unknown share type.", 400);
  }

  const rawId = String(id || "").trim();
  if (!rawId) {
    throw new ApiError("invalid_share_id", "Missing share id.", 400);
  }

  switch (normalizedType) {
    case SHARE_TYPES.POST: {
      const row = await shareModel.getMainPostForShare(rawId);
      const rule = isMainPostShareable(row);
      if (!rule.shareable) {
        const status = rule.code === "post_not_found" ? 404 : 403;
        throw new ApiError(rule.code, rule.message, status);
      }
      const permitted = await accessiblePostReference(rawId, null);
      if (!permitted || permitted.verse_type != null || !isMainPostShareable(permitted).shareable
        || (publicPreview && permitted.visibility !== "public")) {
        throw new ApiError("post_not_found", "Post not found.", 404);
      }
      // The moderation read may return an approved revision, or a newer row.
      // Never build from the earlier, unauthoritative snapshot.
      return await buildMainPostPayload(permitted);
    }
    case SHARE_TYPES.VERSE_POST: {
      const row = await shareModel.getVersePostForShare(rawId);
      const rule = isVersePostShareable(row);
      if (!rule.shareable) {
        const status = rule.code === "verse_post_not_found" ? 404 : 403;
        throw new ApiError(rule.code, rule.message, status);
      }
      // Recipe titles/excerpts are public preview content too. Reuse the same
      // anonymous post authority as Main (moderation, lifecycle, audience and
      // classification), and build from its freshly read row, not an earlier
      // share-model snapshot that may contain a superseded held edit.
      const permitted = await accessiblePostReference(rawId, null);
      if (!permitted || permitted.verse_type == null) {
        throw new ApiError("verse_post_not_found", "Post not found.", 404);
      }
      // R4 follow-up: an outreach-draft Verse's post is not built at all.
      if ((await outreachHiddenVerseIds([permitted.verse_id])).size) {
        throw new ApiError("verse_post_not_found", "Post not found.", 404);
      }
      if (publicPreview) {
        if (permitted.visibility !== "public" || !isVersePostShareable(permitted).shareable) {
          throw new ApiError("verse_post_not_found", "Post not found.", 404);
        }
        // Legacy name-keyed posts use the existing canonical Verse resolver;
        // never guess a Verse id from a template name or a persona id.
        const numericVerse = /^[1-9]\d*$/.test(String(permitted.verse_id || ""));
        const verseId = numericVerse ? permitted.verse_id
          : (await sharedVersePostAccess([rawId], null)).get(rawId)?.verseId;
        await requirePublicPreviewVerse(verseId);
      }
      return await buildVersePostPayload(permitted);
    }
    case SHARE_TYPES.BOARD: {
      const row = await shareModel.getBoardForShare(rawId);
      const rule = isBoardShareable(row);
      if (!rule.shareable) {
        const status = rule.code === "board_not_found" ? 404 : 403;
        throw new ApiError(rule.code, rule.message, status);
      }
      return await buildBoardPayload(row);
    }
    case SHARE_TYPES.PROFILE: {
      const found = await shareModel.getProfileForShare(rawId);
      // MAIN-B5 C5-9.15: a deleted, banned or suspended account's profile does
      // not unfurl or resolve, the same lifecycle rule its content follows.
      if (found?.user?.id && await shareModel.isAccountHiddenForShare(found.user.id, { strict: publicPreview })) {
        throw new ApiError("profile_not_found", "Profile not found.", 404);
      }
      const rule = isProfileShareable(found || {});
      if (!rule.shareable) {
        const status = rule.code === "profile_not_found" ? 404 : 403;
        throw new ApiError(rule.code, rule.message, status);
      }
      return await buildProfilePayload(found);
    }
    case SHARE_TYPES.VERSE: {
      if (!/^[1-9][0-9]{0,9}$/.test(rawId)) throw new ApiError("verse_not_found", "Verse not found.", 404);
      // Anyone may see a Verse's card (catalog metadata); drafts, containment
      // and terminal states are refused by the card rule itself.
      const card = (await verseShareCards([Number(rawId)], null)).get(Number(rawId));
      if (!card) throw new ApiError("verse_not_found", "Verse not found.", 404);
      if (publicPreview) await requirePublicPreviewVerse(card.verseId);
      // 2.2.19k S1.4: an invite-only Verse has no share link, so an old /s/verse link to one resolves to nothing
      // (its token invite is the way in).
      if (card.shareable === false) throw new ApiError("verse_not_found", "Verse not found.", 404);
      return await buildVersePayload(card);
    }
    case SHARE_TYPES.TRACKER: {
      const found = await shareModel.getTrackerForShare(rawId);
      const rule = isTrackerShareable(found || {});
      if (!rule.shareable) {
        const status = rule.code === "tracker_not_found" ? 404 : 403;
        throw new ApiError(rule.code, rule.message, status);
      }
      return buildTrackerPayload(found);
    }
    default:
      throw new ApiError("invalid_share_type", "Unknown share type.", 400);
  }
}

/**
 * Convenience: produce a canonical URL for a known shareable object without
 * also enforcing shareability. Useful for places that already have the row
 * (e.g. when generating "Copy link" affordances on items the user owns).
 *
 * Callers must guarantee the object is actually shareable — this is just a
 * URL helper, not a permission check.
 */
export function buildCanonicalUrlFor({ type, id, slugSource }) {
  return buildCanonicalUrl({ type, id, slug: slugSource });
}

// ──────────────────────────────────────────────────────────────────────
// Phase S6 — Lightweight attribution
// ──────────────────────────────────────────────────────────────────────

/**
 * Best-effort: bump the share-open counter for posts. Non-load-bearing —
 * if it fails, the share contract still succeeds.
 */
export async function recordShareOpen({ type, id }) {
  if (type === SHARE_TYPES.POST || type === SHARE_TYPES.VERSE_POST) {
    await shareModel.incrementPostShareOpen(id);
  }
  // Boards and profiles intentionally have no attribution counter — adding
  // one here would mean a new column / table, which the brief explicitly
  // calls out as out of scope unless cheap.
}

// ──────────────────────────────────────────────────────────────────────
// MAIN-B5 C5-2.04 (B5-2.04.3, 2.04.4, 2.05.4, 2.06.4): what a link previews
// ──────────────────────────────────────────────────────────────────────

export const JOIN_TO_SEE_POST = "Join to see this post";

function previewAuthor(author) {
  if (!author) return null;
  return {
    kind: author.kind || (author.anonymous ? "anonymous" : "owner"),
    username: author.username || author.displayName || null,
    displayName: author.displayName || author.username || null,
    profilePicture: author.profilePicture || null,
  };
}

function verseCardModel(card, notice = null) {
  return {
    name: card.name,
    description: notice ? null : card.description,
    heroImageUrl: card.heroImageUrl || null,
    author: previewAuthor(card.author),
    memberCount: card.memberCount ?? card.verse?.memberCount ?? 0,
    stats: notice ? null : card.stats || null,
    notice,
  };
}

/** W-05: refusals and authority failures have the same anonymous brand card.
 * Never reveal a locked post's parent Verse. JSON resolution keeps its errors.
 */
export async function previewFromResolution({ payload = null, error = null }) {
  if (payload && !error) {
    switch (payload.type) {
      case SHARE_TYPES.VERSE:
        if (payload.verse?.visibility !== "public") return { kind: "generic", model: {} };
        return { kind: "verse", payload, model: verseCardModel(payload.verse) };
      case SHARE_TYPES.PROFILE:
        return { kind: "profile", payload, model: {
          displayName: payload.user?.displayName || null,
          username: payload.user?.username || null,
          profilePicture: payload.user?.profilePicture || null,
          bannerPicture: payload.user?.bannerPicture || null,
        } };
      case SHARE_TYPES.POST:
      case SHARE_TYPES.VERSE_POST:
        return { kind: "post", payload, model: {
          imageUrl: payload.previewImage || null,
          text: payload.text || payload.description || null,
          author: previewAuthor(payload.creator),
        } };
      default:
        // Boards/trackers have legacy JSON projections, not a proven
        // public/released preview model. Never advertise their raw media.
        return { kind: "generic", model: {} };
    }
  }
  return { kind: "generic", model: {} };
}

/** previewFromResolution over this module's own resolution. */
export async function previewForLink({ type, id }) {
  try {
    return await previewFromResolution({ type, id, payload: await resolveShare({ type, id, publicPreview: true }) });
  } catch (error) {
    return previewFromResolution({ type, id, error });
  }
}

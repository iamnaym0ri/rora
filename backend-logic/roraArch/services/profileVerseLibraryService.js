import { supabase } from "../../shared/db.js";
import { foundingAtFor } from "../../verseArch/founding/foundingProjection.js";
import { logger } from "../../shared/logger.js";
import { requestOperation, readOperationResult, operationError, insertOperationRow } from "../reliability/operationIdentity.js";
import * as blockModel from "../models/blockModel.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import {
  resolveHeroFromParts,
  resolvePaletteFromParts,
} from "../../verseArch/shared/verseHeroImage.js";
import {
  defaultProfileVerseAudience,
  profileVerseAudiencesForRelation,
} from "../contracts/profileVerseLibrary.js";
import { canViewUserProfile } from "../contracts/profileVisibility.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import {
  emitVersePostLiked,
  emitVersePostUnliked,
  emitVersePostCommented,
  emitMentionsFromText,
} from "./inboxService.js";
import { recordEventSafe } from "./verseEventService.js";
import { invalidateSnapshotCache } from "./recommendationService.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { outreachDraftGuard, verseIdInList } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { COMMENT_ACCESS, loadVerseCard, loadVerseCards } from "./verseEngagementService.js";
import { togglePredefinedVerseLike } from "./verseLikeService.js";
import { readVerseLikeCount } from "./verseLikeCount.js";
import { makeProfileVersePins } from "./profileVersePins.js";

const PROFILE_VERSE_SELECT = `
  verse_id, slug, template_key, visibility, status, builder_config, is_predefined, created_at, founding_at,
  publication:profile_verse_publications!inner(audience, follows_verse_visibility, status, created_at),
  compiledName:compiled_payload->>name,
  recipeKey:compiled_payload->manifest->recipe->>key,
  defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
  heroUi:compiled_payload->routes->feed->features->0->props->ui
`;

function positiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Commenters this viewer must not see: anyone the viewer blocked or who
 * blocked the viewer. `getBidirectionalBlockedIds` reads `kind = 'block'`
 * only, so a restriction never hides a comment. An anonymous viewer has no
 * block relation. Returns a PostgREST in-list, or null when nothing is hidden.
 */
async function hiddenCommenterList(viewerUserId) {
  const viewerId = positiveInt(viewerUserId);
  if (!viewerId) return null;
  const ids = [...new Set((await blockModel.getBidirectionalBlockedIds(viewerId)).map(positiveInt).filter(Boolean))];
  return ids.length > 0 ? `(${ids.join(",")})` : null;
}

function cleanBuilderConfig(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function displayName(row) {
  return String(row?.compiledName || effectiveBuilderSurface(row).name || row?.slug || "Untitled Verse").trim();
}

function descriptionOf(row) {
  const config = cleanBuilderConfig(effectiveBuilderSurface(row));
  return String(config.description || config.showcase?.description || "").trim() || null;
}

function publicationOf(row) {
  const publication = Array.isArray(row?.publication) ? row.publication[0] : row?.publication;
  return publication && typeof publication === "object" ? publication : null;
}

function mapCounts(rows = []) {
  return new Map(rows.map((row) => [Number(row.verse_id), {
    likeCount: Number(row.like_count || 0),
    commentCount: Number(row.comment_count || 0),
    shareCount: Number(row.share_count || 0),
    memberCount: Number(row.member_count || 0),
    viewerLiked: row.viewer_liked === true,
  }]));
}

// MAIN-B5 C5-15.8: `isAuthor` marks a comment written by the Profile Verse
// post's author (the Verse's owner, who published it), so the client never
// infers authorship from names. `authorByVerse`: verse id → owner user id.
async function loadCommentPreviews(verseIds, viewerUserId = null, authorByVerse = new Map()) {
  if (verseIds.length === 0) return new Map();

  let hidden;
  try {
    hidden = await hiddenCommenterList(viewerUserId);
  } catch (err) {
    // Fail closed: a preview is decoration, but a block we cannot read is not.
    logger.warn({ err, context: "profileVerseLibrary.commentPreviews.blocks" }, "Profile Verse comment previews withheld");
    return new Map();
  }

  let query = supabase
    .from("profile_verse_comments")
    .select("id, verse_id, user_id, parent_comment_id, body, created_at, edited_at")
    .in("verse_id", verseIds)
    .is("parent_comment_id", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(Math.min(verseIds.length * 4, 160));
  // In the query, so the window still yields up to three visible previews.
  if (hidden) query = query.not("user_id", "in", hidden);
  const { data: comments, error } = await query;

  if (error) {
    logger.warn({ err: error, context: "profileVerseLibrary.commentPreviews" }, "Profile Verse comment previews unavailable");
    return new Map();
  }

  const userIds = [...new Set((comments || []).map((row) => Number(row.user_id)).filter(Boolean))];
  const [usersResult, profilesResult] = userIds.length > 0
    ? await Promise.all([
        supabase.from("rora").select("id, username, name").in("id", userIds),
        supabase.from("user_profiles").select("user_id, profile_picture").in("user_id", userIds),
      ])
    : [{ data: [] }, { data: [] }];
  const users = new Map((usersResult.data || []).map((row) => [Number(row.id), row]));
  const pictures = new Map((profilesResult.data || []).map((row) => [Number(row.user_id), row.profile_picture]));
  const previews = new Map();

  for (const row of comments || []) {
    const verseId = Number(row.verse_id);
    const current = previews.get(verseId) || [];
    if (current.length >= 3) continue;
    const actor = users.get(Number(row.user_id)) || {};
    current.push({
      id: Number(row.id),
      verseId,
      userId: Number(row.user_id),
      parentCommentId: row.parent_comment_id == null ? null : Number(row.parent_comment_id),
      body: row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at || null,
      username: actor.username || "member",
      displayName: actor.name || actor.username || "Member",
      profilePicture: resolveProfilePicture(pictures.get(Number(row.user_id))),
      isAuthor: authorByVerse.get(verseId) === Number(row.user_id),
    });
    previews.set(verseId, current);
  }
  return previews;
}

async function engagementFor(verseIds, viewerUserId) {
  if (verseIds.length === 0) return new Map();
  const { data, error } = await supabase.rpc("get_profile_verse_engagement_counts", {
    p_verse_ids: verseIds,
    p_viewer_user_id: positiveInt(viewerUserId),
  });
  if (error) throw error;
  return mapCounts(data || []);
}

/**
 * The hero parts with the owner's own uploaded images removed.
 *
 * A profile card may be published to people who cannot read the Verse's
 * design images: the media authority serves them only for a public Verse or
 * to its owner and active members (`authorize_owned_media_v4`). Handing such a
 * viewer the URL produced a 404 on every profile open (8B, 2026-10-02: an
 * invite-only Verse's hero on a friend's profile, fetched once per open). The
 * card falls back to the template's stock art instead, and keeps its colour.
 */
export function withoutOwnerImages({ builderConfig, heroUi }) {
  const config = { ...builderConfig };
  if (config.showcase && typeof config.showcase === "object" && !Array.isArray(config.showcase)) {
    const { heroImageUrl, backgroundImageUrl, browseAnimationUrl, ...showcase } = config.showcase;
    config.showcase = showcase;
  }
  if (String(config.hero?.type || "").toLowerCase() === "image") {
    const { value, ...hero } = config.hero;
    config.hero = hero;
  }
  let ui = null;
  if (heroUi && typeof heroUi === "object") {
    const { heroImageUrl, backgroundImageUrl, browseAnimationUrl, ...rest } = heroUi;
    ui = rest;
    if (String(rest.heroType || "").toLowerCase() === "image") delete ui.heroValue;
  }
  return { builderConfig: config, heroUi: ui };
}

/** The non-public Verses on this page whose design images the viewer may read. */
export async function designReadableVerseIds(page, viewerUserId, ownerId) {
  const viewerId = positiveInt(viewerUserId);
  if (viewerId === ownerId) return null; // the owner reads everything
  const membersOnly = page.filter((row) => row.visibility !== "public").map((row) => Number(row.verse_id));
  if (!membersOnly.length || !viewerId) return new Set();
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("verse_id")
    .eq("user_id", viewerId)
    .eq("status", "active")
    .in("verse_id", membersOnly);
  if (error) throw error;
  return new Set((data || []).map((row) => Number(row.verse_id)));
}

// 2.2.19k S2: pinned profile Verse posts (roraArch/services/profileVersePins.js;
// the database authority is migration 61).
const profileVersePins = makeProfileVersePins({
  client: supabase,
  hidesDraft: (input) => outreachDraftGuard.hidesVerse(input),
  logger,
});

/** The owner's pins, newest Verse first; fails soft to none. */
export function readProfileVersePins(ownerUserId) {
  return profileVersePins.readPins(ownerUserId);
}

/**
 * Profile publication is independently controllable, while the database guard
 * guarantees it can only narrow the Verse's canonical visibility.
 *
 * 2.2.19k S2 (pins): the first page (no `before`) leads with the pinned items
 * this viewer may see, newest Verse first, then the page as before. Pinned
 * items are excluded from every page's own query, so they never appear twice
 * and the cursor (the last unpinned item) is unchanged. The first page may
 * therefore carry up to `limit + PROFILE_VERSE_PIN_LIMIT` items.
 */
export async function fetchProfileVerseLibrary({
  ownerUserId,
  viewerUserId = null,
  viewerRelation = "outsider",
  limit = 24,
  before = null,
} = {}) {
  const ownerId = positiveInt(ownerUserId);
  if (!ownerId) return { items: [], hasMore: false, nextCursor: null, totalCount: 0 };

  // Defense in depth: callers normally gate the whole profile before reaching
  // this service, but the library must not become public merely because a new
  // caller supplied an "outsider" relation without enforcing profile privacy.
  if (Number(viewerUserId) !== ownerId) {
    const profileAccess = await canViewUserProfile(viewerUserId, ownerId);
    if (!profileAccess.allowed) {
      return { items: [], hasMore: false, nextCursor: null, totalCount: 0 };
    }
  }

  const cap = Math.max(1, Math.min(Number(limit) || 24, 80));
  const allowedAudiences = profileVerseAudiencesForRelation(viewerRelation);
  const beforeId = positiveInt(before);
  // One set of filters for the page, its count and (first page) the pinned
  // rows, so a pin is shown exactly to the viewers who may see that item.
  const visibleTo = (builder) => {
    let scoped = builder
      .eq("owner_user_id", ownerId)
      .eq("status", "active")
      .eq("is_predefined", false)
      .eq("publication.status", "published");
    if (allowedAudiences) scoped = scoped.in("publication.audience", allowedAudiences);
    return scoped;
  };
  let query = visibleTo(supabase.from("verses").select(PROFILE_VERSE_SELECT))
    .order("verse_id", { ascending: false })
    .limit(cap + 1);
  let countQuery = visibleTo(supabase
    .from("verses")
    .select("verse_id, publication:profile_verse_publications!inner(audience,status)", { count: "exact", head: true }));

  // Track A / A2a (R3) — outreach drafts never appear in a profile library,
  // not even the operator's own. LOAD-BEARING: an invite_only Verse publishes
  // to the owner's friends by default, so privacy alone does not keep a draft
  // off this list. Applied to the count too, so the public total stays true.
  const [draftExclusion, pins] = await Promise.all([
    outreachDraftGuard.exclusionForOwner(ownerId),
    readProfileVersePins(ownerId),
  ]);
  if (draftExclusion.all && Number(viewerUserId) !== ownerId) {
    return { items: [], hasMore: false, nextCursor: null, totalCount: 0 };
  }
  const pinnedAtById = new Map(pins.map((pin) => [pin.verseId, pin.pinnedAt]));
  // Pinned items never come from the page query, on any page: the first page
  // leads with them, and later pages must not repeat them.
  const pageExclusion = [...draftExclusion.ids, ...pinnedAtById.keys()];
  if (pageExclusion.length) query = query.not("verse_id", "in", verseIdInList(pageExclusion));
  if (draftExclusion.ids.length) {
    countQuery = countQuery.not("verse_id", "in", verseIdInList(draftExclusion.ids));
  }
  if (beforeId) query = query.lt("verse_id", beforeId);

  let pinnedQuery = null;
  if (!beforeId && pinnedAtById.size > 0) {
    pinnedQuery = visibleTo(supabase.from("verses").select(PROFILE_VERSE_SELECT))
      .in("verse_id", [...pinnedAtById.keys()])
      .order("verse_id", { ascending: false });
    if (draftExclusion.ids.length) pinnedQuery = pinnedQuery.not("verse_id", "in", verseIdInList(draftExclusion.ids));
  }

  const [{ data, error }, { count, error: countError }, pinned] = await Promise.all([
    query,
    countQuery,
    pinnedQuery || Promise.resolve({ data: [], error: null }),
  ]);
  if (error) throw error;
  if (countError) throw countError;
  if (pinned.error) throw pinned.error;

  const rows = data || [];
  const hasMore = rows.length > cap;
  const pageRows = rows.slice(0, cap);
  const pinnedRows = (pinned.data || [])
    .filter((row) => pinnedAtById.has(Number(row.verse_id)))
    .sort((a, b) => Number(b.verse_id) - Number(a.verse_id));
  const page = [...pinnedRows, ...pageRows.filter((row) => !pinnedAtById.has(Number(row.verse_id)))];
  if (page.length === 0) {
    return { items: [], hasMore: false, nextCursor: null, totalCount: Number(count || 0) };
  }
  const verseIds = page.map((row) => Number(row.verse_id));
  // MAIN-B5 C5-2.08: what this viewer may do with each post's comments. A
  // counts-only viewer (never joined an invite-only or first-generation Verse,
  // or a members-only Verse) is sent no comment previews at all (U10).
  const cards = await loadVerseCards(verseIds, viewerUserId);
  const commentAccessOf = (verseId) => cards.get(verseId)?.commentAccess || COMMENT_ACCESS.COUNTS_ONLY;
  const readableIds = verseIds.filter((verseId) => commentAccessOf(verseId) !== COMMENT_ACCESS.COUNTS_ONLY);
  const [counts, commentPreviews, metadataByKey, designReadable] = await Promise.all([
    engagementFor(verseIds, viewerUserId),
    loadCommentPreviews(readableIds, viewerUserId,
      new Map(page.map((row) => [Number(row.verse_id), Number(row.owner_user_id ?? ownerId)]))),
    getAllVerseMetadata(),
    designReadableVerseIds(page, viewerUserId, ownerId),
  ]);

  const items = page.map((row) => {
    const config = cleanBuilderConfig(effectiveBuilderSurface(row));
    const meta = metadataByKey.get(row.template_key) || null;
    // 2.2.19k S4: a signed-in viewer sees a listed Verse's own pictures (the media authority serves them); a guest keeps
    // the public rule.
    const ownImagesReadable = designReadable === null || row.visibility === "public" || designReadable.has(Number(row.verse_id))
      || Boolean(viewerUserId);
    const heroParts = ownImagesReadable ? { builderConfig: config, heroUi: row.heroUi } : withoutOwnerImages({ builderConfig: config, heroUi: row.heroUi });
    const hero = resolveHeroFromParts({ ...heroParts, verseMeta: meta });
    const verseId = Number(row.verse_id);
    const publication = publicationOf(row);
    return {
      id: verseId,
      verseId,
      slug: row.slug,
      name: displayName(row),
      // Track A / A2c — display only; null unless RORA_FOUNDING_ENABLED.
      foundingAt: foundingAtFor(row),
      tagline: String(config.tagline || config.showcase?.tagline || "").trim() || null,
      description: descriptionOf(row),
      templateKey: row.template_key,
      recipeKey: row.recipeKey || null,
      defaultSurface: row.defaultSurface || null,
      visibility: row.visibility,
      createdAt: row.created_at || null,
      publishedAt: publication?.created_at || null,
      publication: {
        audience: publication?.audience || defaultProfileVerseAudience(row.visibility),
        followsVerseVisibility: publication?.follows_verse_visibility !== false,
        status: publication?.status || "published",
      },
      heroImageUrl: hero.heroImageUrl,
      backgroundImageUrl: hero.backgroundImageUrl,
      // A position belongs to the owner's image; template art keeps its own.
      heroImagePosition: (ownImagesReadable && config.showcase?.heroImagePosition) || null,
      backgroundImagePosition: (ownImagesReadable && config.showcase?.backgroundImagePosition) || null,
      accentColor: hero.accentColor || meta?.accentColor || null,
      heroPalette: resolvePaletteFromParts({ builderConfig: config, heroUi: row.heroUi }),
      stats: counts.get(verseId) || {
        likeCount: 0,
        commentCount: 0,
        shareCount: 0,
        memberCount: 0,
        viewerLiked: false,
      },
      commentPreview: commentPreviews.get(verseId) || [],
      // C5-2.08: the same rule the Verse's card applies (one set of comments).
      viewer: {
        commentAccess: commentAccessOf(verseId),
        canReadComments: commentAccessOf(verseId) !== COMMENT_ACCESS.COUNTS_ONLY,
        canWriteComments: commentAccessOf(verseId) === COMMENT_ACCESS.READ_WRITE,
      },
      commentsMembersOnly: cards.get(verseId)?.membersOnly === true,
      // 2.2.19k S2: pinned items lead the first page and appear nowhere else.
      pinned: pinnedAtById.has(verseId),
      pinnedAt: pinnedAtById.get(verseId) || null,
    };
  });

  return {
    items,
    hasMore,
    // The last item of the page query, never a pin: pins are outside the cursor's order.
    nextCursor: hasMore ? positiveInt(pageRows[pageRows.length - 1]?.verse_id) : null,
    totalCount: Number(count || 0),
  };
}

export async function loadPublishedProfileVerse(verseId, viewerUserId, { strict = false } = {}) {
  const numericVerseId = positiveInt(verseId);
  const numericViewerId = positiveInt(viewerUserId);
  if (!numericVerseId || !numericViewerId) return null;

  const { data: verse, error } = await supabase
    .from("verses")
    .select(`
      verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined, builder_config,
      compiledName:compiled_payload->>name,
      publication:profile_verse_publications!inner(audience, follows_verse_visibility, status)
    `)
    .eq("verse_id", numericVerseId)
    .eq("publication.status", "published")
    .maybeSingle();
  if (error) throw error;
  if (!verse || verse.status !== "active" || verse.is_predefined === true) return null;
  // Track A / A2a (R3) — a draft's profile post cannot be opened, liked or
  // commented on by anyone.
  if (await outreachDraftGuard.hidesVerse({ verseId: verse.verse_id, slug: verse.slug, ownerId: verse.owner_user_id })) return null;

  const ownerId = Number(verse.owner_user_id);
  const publication = publicationOf(verse);
  if (!publication || ownerId <= 0) return null;
  if (ownerId === numericViewerId) return verse;
  if (await blockModel.isBlocked(ownerId, numericViewerId)) return null;
  const profileAccess = await canViewUserProfile(numericViewerId, ownerId, {}, { strict });
  if (!profileAccess.allowed) return null;
  if (publication.audience === "public") return verse;
  if (publication.audience !== "friends") return null;

  const { data: friendship, error: friendError } = await supabase
    .from("friends")
    .select("id")
    .eq("user_id", ownerId)
    .eq("friend_id", numericViewerId)
    .maybeSingle();
  if (friendError) throw friendError;
  return friendship ? verse : null;
}

async function loadRecommendablePublicVerse(verseId, viewerUserId) {
  const numericVerseId = positiveInt(verseId);
  const numericViewerId = positiveInt(viewerUserId);
  if (!numericVerseId || !numericViewerId) return null;
  const { data: verse, error } = await supabase
    .from("verses")
    .select("verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined, builder_config, governance, compiledName:compiled_payload->>name")
    .eq("verse_id", numericVerseId)
    .eq("is_predefined", false)
    .eq("status", "active")
    .eq("visibility", "public")
    .contains("governance", { roraCanRecommend: true })
    .maybeSingle();
  if (error) throw error;
  if (!verse) return null;
  if (await blockModel.isBlocked(Number(verse.owner_user_id), numericViewerId)) return null;
  return verse;
}

async function loadAccessibleVerse(verseId, viewerUserId) {
  const numericVerseId = positiveInt(verseId);
  const numericViewerId = positiveInt(viewerUserId);
  if (!numericVerseId || !numericViewerId) return null;

  const { data: verse, error } = await supabase
    .from("verses")
    .select("verse_id, owner_user_id, slug, visibility, status, is_predefined, builder_config, compiledName:compiled_payload->>name")
    .eq("verse_id", numericVerseId)
    .maybeSingle();
  if (error) throw error;
  if (!verse || verse.status !== "active" || verse.is_predefined === true) return null;
  // Track A / A2a (R3) — a draft cannot be shared into a DM.
  if (await outreachDraftGuard.hidesVerse({ verseId: verse.verse_id, slug: verse.slug, ownerId: verse.owner_user_id })) return null;

  const ownerId = Number(verse.owner_user_id);
  if (ownerId !== numericViewerId && await blockModel.isBlocked(ownerId, numericViewerId)) return null;
  if (ownerId === numericViewerId || verse.visibility === "public") return verse;

  const [{ data: friendship }, { data: membership }] = await Promise.all([
    supabase.from("friends").select("id").eq("user_id", ownerId).eq("friend_id", numericViewerId).maybeSingle(),
    supabase.from("verse_memberships").select("id").eq("verse_id", numericVerseId).eq("user_id", numericViewerId).eq("status", "active").maybeSingle(),
  ]);
  return friendship || membership ? verse : null;
}

/**
 * `maskAuthor` (C5-2.09): for a viewer the Verse is anonymous to, the owner's
 * own comments carry the anonymous author, never the owner's account.
 */
export async function hydrateComments(rows = [], { authorUserId = null, maskAuthor = null } = {}) {
  const userIds = [...new Set(rows.map((row) => Number(row.user_id)).filter(Boolean))];
  const [usersResult, profilesResult] = userIds.length > 0
    ? await Promise.all([
        supabase.from("rora").select("id, username, name").in("id", userIds),
        supabase.from("user_profiles").select("user_id, profile_picture").in("user_id", userIds),
      ])
    : [{ data: [] }, { data: [] }];
  const users = new Map((usersResult.data || []).map((row) => [Number(row.id), row]));
  const pictures = new Map((profilesResult.data || []).map((row) => [Number(row.user_id), row.profile_picture]));
  return rows.map((row) => {
    const actor = users.get(Number(row.user_id)) || {};
    const isAuthor = authorUserId != null && Number(row.user_id) === Number(authorUserId);
    if (isAuthor && maskAuthor) {
      return {
        id: Number(row.id), verseId: Number(row.verse_id), userId: null,
        parentCommentId: row.parent_comment_id == null ? null : Number(row.parent_comment_id),
        body: row.body, createdAt: row.created_at, editedAt: row.edited_at || null,
        username: maskAuthor.username, displayName: maskAuthor.displayName,
        profilePicture: maskAuthor.profilePicture || null, isAuthor: true, anonymousAuthor: true,
      };
    }
    return {
      id: Number(row.id),
      verseId: Number(row.verse_id),
      userId: Number(row.user_id),
      parentCommentId: row.parent_comment_id == null ? null : Number(row.parent_comment_id),
      body: row.body,
      createdAt: row.created_at,
      editedAt: row.edited_at || null,
      username: actor.username || "member",
      displayName: actor.name || actor.username || "Member",
      profilePicture: resolveProfilePicture(pictures.get(Number(row.user_id))),
      isAuthor,
    };
  });
}

/**
 * MAIN-B5 C5-2.08: the Verse a comment or like route acts on, and the card
 * facts that decide it. `profile` is the owner's profile Verse post, gated by
 * its audience as before; `card` is the Verse's card, open to anyone who can
 * see it. Both act on the same rows. Null: not found for this viewer.
 */
async function engagementTarget(verseId, viewerUserId, surface) {
  const card = await loadVerseCard(verseId, viewerUserId);
  if (surface === "card") return card ? { verse: card.verse, card } : null;
  const verse = await loadPublishedProfileVerse(verseId, viewerUserId);
  return verse ? { verse, card } : null;
}
const accessOf = (target) => target?.card?.commentAccess || COMMENT_ACCESS.COUNTS_ONLY;
const hydrateFor = (target) => ({
  authorUserId: target.verse.owner_user_id ?? null,
  maskAuthor: target.card?.anonymous ? target.card.author : null,
});
const commentWriteRefusal = (target) => (target?.card?.banned
  ? { code: "verse_comment_not_allowed", error: "You can't comment on this Verse." }
  : { code: "verse_comment_join_required", error: "Join this Verse to comment." });

/**
 * Inbox fan-out for one Verse-post comment.
 *
 * Three audiences, deduped so one sentence never posts two cards:
 *   1. the Verse owner            → verse_post_commented
 *   2. the parent comment's author → verse_post_reply (a reply only)
 *   3. anyone @mentioned in the body → mention
 *
 * Whoever already received (1) or (2) is passed to the mention pass as
 * `skipUserIds`. Mentioning the Verse owner in a comment on their own Verse
 * therefore notifies them once, as a comment.
 */
async function notifyVerseComment({ verse, actor, comment, parentComment, body }) {
  const verseId = Number(verse.verse_id);
  // Rora's own Verses have no owner to notify (C5-2.08.2).
  const ownerUserId = positiveInt(verse.owner_user_id);
  const context = {
    verseId,
    verseSlug: verse.slug,
    verseName: displayName(verse),
    ownerUserId,
  };
  // C5-2.08.3 / C5-2.09 (iMac review #417 R1, R2): each recipient's own view of
  // this Verse. Someone who may not read its comments (counts only, blocked by
  // its owner, a draft, contained) gets no comment text and no event; the
  // owner is never named or linked to someone the Verse is anonymous to, and
  // when the owner is the actor they appear as the anonymous author.
  const recipientView = async (recipientId) => {
    const card = await loadVerseCard(verseId, recipientId);
    return {
      canRead: Boolean(card) && card.commentAccess !== COMMENT_ACCESS.COUNTS_ONLY,
      ownerHidden: !card || card.isRora || card.anonymous,
      anonymousActor: card && card.anonymous && !card.isRora && Number(actor?.id) === Number(card.ownerUserId)
        ? card.author : null,
    };
  };

  const notified = await emitVersePostCommented({
    commenterId: Number(actor?.id),
    commenterUsername: actor?.username,
    commenterPfp: actor?.pfp,
    commenterDisplayName: actor?.name || actor?.username,
    commentId: Number(comment.id),
    parentCommentId: parentComment ? Number(parentComment.id) : null,
    parentCommentAuthorId: parentComment ? Number(parentComment.user_id) : null,
    commentBody: body,
    recipientView,
    ...context,
  });

  await emitMentionsFromText({
    text: body,
    mentionerId: Number(actor?.id),
    mentionerUsername: actor?.username,
    mentionerPfp: actor?.pfp,
    skipUserIds: notified,
    verseId,
    verseSlug: verse.slug,
    verseName: context.verseName,
    verseOwnerUserId: ownerUserId,
    verseRecipientView: recipientView,
    commentId: Number(comment.id),
    parentCommentId: parentComment ? Number(parentComment.id) : null,
  });
}

async function listCommentsOn(req, res, surface) {
  try {
    const viewerUserId = req.session.user.id;
    const verseId = positiveInt(req.params.verseId);
    const target = await engagementTarget(verseId, viewerUserId, surface);
    if (!target) return res.status(404).json({ error: "Verse not found" });
    const commentAccess = accessOf(target);
    // C5-2.08.3: counts only, never the comments (U10).
    if (commentAccess === COMMENT_ACCESS.COUNTS_ONLY) {
      const { count, error: countError } = await supabase.from("profile_verse_comments")
        .select("id", { count: "exact", head: true }).eq("verse_id", verseId);
      if (countError) throw countError;
      return res.json({ comments: [], commentAccess, commentCount: Number(count || 0) });
    }

    const hidden = await hiddenCommenterList(viewerUserId);
    let query = supabase
      .from("profile_verse_comments")
      .select("id, verse_id, user_id, parent_comment_id, body, created_at, edited_at")
      .eq("verse_id", verseId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(160);
    if (hidden) query = query.not("user_id", "in", hidden);
    const { data, error } = await query;
    if (error) throw error;
    let rows = data || [];
    if (hidden) {
      // A reply lives under its root (the client threads by parent, and a
      // root's delete cascades to its replies), so a reply whose root was
      // withheld is withheld with it. Roots sort first, so a kept root is here.
      const rootIds = new Set(rows.filter((row) => row.parent_comment_id == null).map((row) => Number(row.id)));
      rows = rows.filter((row) => row.parent_comment_id == null || rootIds.has(Number(row.parent_comment_id)));
    }
    return res.json({ comments: await hydrateComments(rows, hydrateFor(target)), commentAccess });
  } catch (err) {
    logger.error({ err, context: "profileVerseLibrary.listComments", surface }, "Failed to load Profile Verse comments");
    return res.status(500).json({ error: "Failed to load comments" });
  }
}

export const listComments = (req, res) => listCommentsOn(req, res, "profile");
/** MAIN-B5 C5-2.08: the same comments, from the Verse's card. */
export const listCardComments = (req, res) => listCommentsOn(req, res, "card");

// MAIN-B5 C5-1.4: what the receipt layer says when it cannot answer.
function receiptFailure(res, err, context) {
  const known = operationError(err);
  if (known) return res.status(known.status).json(known.body);
  logger.warn({ code: err?.code, context }, "Profile Verse comment receipt unavailable");
  res.set?.("Retry-After", "3");
  return res.status(503).json({ code: "operation_status_unavailable" });
}
const MISSING_COLUMN = new Set(["42703", "PGRST204"]);
const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);
const SELECT_COMMENT = "id, verse_id, user_id, parent_comment_id, body, created_at, edited_at";

async function createCommentOn(req, res, surface) {
  // MAIN-B5 C5-1.4: a create sent with an Idempotency-Key is receipted. A
  // retry of one that committed answers with that comment (200, replayed) and
  // never inserts or notifies again. Without a key, nothing here changes.
  let receipt = null;
  let replayed = null;
  try {
    receipt = await requestOperation(req, Number(req.session.user.id), "profile_verse_comment");
    replayed = receipt ? await readOperationResult(receipt) : null;
  } catch (err) {
    return receiptFailure(res, err, "profileVerseLibrary.createComment.receipt");
  }
  try {
    const viewerUserId = req.session.user.id;
    const verseId = positiveInt(req.params.verseId);
    const target = await engagementTarget(verseId, viewerUserId, surface);
    const verse = target?.verse || null;
    if (!verse) {
      return replayed ? res.status(410).json({ code: "operation_committed_unavailable", committed: true })
        : res.status(404).json({ error: "Verse not found" });
    }
    if (replayed) {
      if (Number(replayed.verse_id) !== verseId) {
        return res.status(409).json({ code: "idempotency_conflict",
          message: "This retry differs from the original submission. Recover the original before sending again." });
      }
      const [comment] = await hydrateComments([replayed], hydrateFor(target));
      return res.status(200).json({ comment, committed: true, replayed: true, operationId: receipt.id });
    }
    // C5-2.08.3: only someone who has ever joined this Verse writes.
    if (accessOf(target) !== COMMENT_ACCESS.READ_WRITE) return res.status(403).json(commentWriteRefusal(target));

    const body = String(req.body?.body || "").trim();
    const parentCommentId = positiveInt(req.body?.parentCommentId);
    // `user_id` is selected so a reply can notify the comment's author. It was
    // absent before, which is why a reply had no one to address.
    let parentComment = null;
    if (parentCommentId) {
      const { data: parent, error: parentError } = await supabase
        .from("profile_verse_comments")
        .select("id, verse_id, user_id, parent_comment_id")
        .eq("id", parentCommentId)
        .maybeSingle();
      if (parentError) throw parentError;
      if (!parent || Number(parent.verse_id) !== verseId || parent.parent_comment_id != null) {
        return res.status(400).json({ error: "Invalid reply target" });
      }
      // Same rule the rora_comments guard enforces: no reply across a block.
      // Answered as an invalid target so the reply cannot probe block state.
      if (Number(parent.user_id) !== Number(viewerUserId)
        && await blockModel.isBlocked(Number(viewerUserId), Number(parent.user_id))) {
        return res.status(400).json({ error: "Invalid reply target" });
      }
      parentComment = parent;
    }

    let data;
    if (receipt) {
      try {
        data = await insertOperationRow("profile_verse_comments",
          { verse_id: verseId, user_id: viewerUserId, parent_comment_id: parentCommentId, body }, receipt, { select: SELECT_COMMENT });
      } catch (insertError) {
        // Never downgrade a keyed create to an unreceipted insert.
        if (MISSING_COLUMN.has(String(insertError?.code || "").toUpperCase())) {
          throw Object.assign(new Error("reliable_operation_unavailable"), { status: 503, code: "reliable_operation_unavailable" });
        }
        throw insertError;
      }
      if (data?.operationReplayed) {
        const [comment] = await hydrateComments([data], hydrateFor(target));
        return res.status(200).json({ comment, committed: true, replayed: true, operationId: receipt.id });
      }
    } else {
      const inserted = await supabase
        .from("profile_verse_comments")
        .insert({ verse_id: verseId, user_id: viewerUserId, parent_comment_id: parentCommentId, body })
        .select(SELECT_COMMENT)
        .single();
      if (inserted.error) throw inserted.error;
      data = inserted.data;
    }
    const [comment] = await hydrateComments([data], hydrateFor(target));

    // Inbox fan-out. Fire-and-forget: a failed notification must never fail
    // the comment that is already written.
    notifyVerseComment({
      verse,
      actor: req.session.user,
      comment: data,
      parentComment,
      body,
    }).catch((notifyErr) => logger.error(
      { err: notifyErr, context: "profileVerseLibrary.createComment.inbox", verseId, commentId: data?.id },
      "Profile Verse comment inbox fan-out failed"
    ));

    return res.status(201).json({ comment, ...(receipt ? { committed: true, operationId: receipt.id } : {}) });
  } catch (err) {
    if (operationError(err)) return receiptFailure(res, err, "profileVerseLibrary.createComment");
    logger.error({ err, context: "profileVerseLibrary.createComment", surface }, "Failed to create Profile Verse comment");
    return res.status(500).json({ error: "Failed to add comment" });
  }
}

export const createComment = (req, res) => createCommentOn(req, res, "profile");
export const createCardComment = (req, res) => createCommentOn(req, res, "card");

async function mutateComment(req, res, operation, surface = "profile") {
  const viewerUserId = Number(req.session.user.id);
  const verseId = positiveInt(req.params.verseId);
  const commentId = positiveInt(req.params.commentId);
  if (!verseId || !commentId) return res.status(400).json({ error: "Invalid comment target" });
  // MAIN-B5 C5-1.4: a keyed edit is receipted and replay-safe (see createComment).
  let receipt = null;
  let replayed = null;
  if (operation === "edit") {
    try {
      receipt = await requestOperation(req, viewerUserId, "profile_verse_comment_edit");
      replayed = receipt ? await readOperationResult(receipt) : null;
    } catch (err) {
      return receiptFailure(res, err, "profileVerseLibrary.editComment.receipt");
    }
  }
  try {
    const target = await engagementTarget(verseId, viewerUserId, surface);
    const verse = target?.verse || null;
    if (!verse) {
      return replayed ? res.status(410).json({ code: "operation_committed_unavailable", committed: true })
        : res.status(404).json({ error: "Comment not found" });
    }
    // C5-2.08.3: an edit is a write. Removing your own comment stays open.
    if (operation === "edit" && !replayed && accessOf(target) !== COMMENT_ACCESS.READ_WRITE) {
      return res.status(403).json(commentWriteRefusal(target));
    }
    let semantic;
    if (replayed) {
      if (Number(replayed.id) !== commentId || Number(replayed.verse_id) !== verseId) {
        return res.status(409).json({ code: "idempotency_conflict",
          message: "This retry differs from the original submission. Recover the original before sending again." });
      }
      semantic = { outcome: "replayed", result: replayed };
    } else {
      const args = {
        p_comment_id: commentId,
        p_verse_id: verseId,
        p_user_id: viewerUserId,
        p_operation: operation,
        p_body: operation === "edit" ? String(req.body.body || "").trim() : null,
      };
      const { data, error } = receipt
        ? await supabase.rpc("mutate_owned_profile_verse_comment_v2", { ...args, p_operation_id: receipt.id, p_request_hash: receipt.requestHash })
        : await supabase.rpc("mutate_owned_profile_verse_comment_v1", args);
      if (error && receipt && MISSING_FUNCTION.has(String(error.code || "").toUpperCase())) {
        throw Object.assign(new Error("reliable_operation_unavailable"), { status: 503, code: "reliable_operation_unavailable" });
      }
      if (error) throw error;
      semantic = Array.isArray(data) ? data[0] : data;
      if (semantic?.outcome === "receipt_exists") {
        const committed = await readOperationResult(receipt);
        if (!committed) throw Object.assign(new Error("operation_status_unavailable"), { code: "operation_status_unavailable" });
        semantic = { outcome: "replayed", result: committed };
      }
    }
    if (!semantic || semantic.outcome === "not_found") {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (semantic.outcome === "invalid_body") {
      return res.status(400).json({ error: "Comment text required" });
    }
    if (operation === "delete") return res.json({ deleted: true, commentId });
    const [comment] = await hydrateComments([semantic.result], hydrateFor(target));
    return res.json({ comment, ...(receipt ? { committed: true, operationId: receipt.id,
      ...(semantic.outcome === "replayed" ? { replayed: true } : {}) } : {}) });
  } catch (err) {
    if (operationError(err)) return receiptFailure(res, err, `profileVerseLibrary.${operation}Comment`);
    if (receipt && err?.code === "operation_status_unavailable") return receiptFailure(res, err, "profileVerseLibrary.editComment");
    logger.error(
      { err, context: `profileVerseLibrary.${operation}Comment`, verseId, commentId },
      `Failed to ${operation} Profile Verse comment`
    );
    return res.status(500).json({ error: `Failed to ${operation} comment` });
  }
}

/**
 * MAIN-B5 C5-1.4: a receipted Profile Verse comment as its author sees it now,
 * for the operation status route, or null when the Verse is no longer readable.
 */
export async function ownerProfileVerseComment(row, viewerUserId) {
  // C5-2.08: a receipted comment may have been written from the card.
  const target = await engagementTarget(row?.verse_id, viewerUserId, "profile")
    || await engagementTarget(row?.verse_id, viewerUserId, "card");
  if (!target) return null;
  const [comment] = await hydrateComments([row], hydrateFor(target));
  return comment ? { comment } : null;
}

export function editComment(req, res) {
  return mutateComment(req, res, "edit");
}

export function deleteComment(req, res) {
  return mutateComment(req, res, "delete");
}

export const editCardComment = (req, res) => mutateComment(req, res, "edit", "card");
export const deleteCardComment = (req, res) => mutateComment(req, res, "delete", "card");

export async function toggleLike(req, res) {
  try {
    const viewerUserId = req.session.user.id;
    const verseId = positiveInt(req.params.verseId);
    const verse = await loadPublishedProfileVerse(verseId, viewerUserId)
      || await loadRecommendablePublicVerse(verseId, viewerUserId);
    if (verse) return await applyVerseLike(req, res, verse, verseId);
    // C5-2.08.3: anyone who can see the Verse's card likes it, from either view.
    return await toggleCardLike(req, res);
  } catch (err) {
    logger.error({ err, context: "profileVerseLibrary.toggleLike" }, "Failed to toggle Profile Verse like");
    return res.status(500).json({ error: "Failed to update like" });
  }
}

/**
 * MAIN-B5 C5-2.08: the like on a Verse's card. The same likes as its profile
 * post; Rora's own Verses keep their template-keyed store (B5-2.08.2).
 */
export async function toggleCardLike(req, res) {
  try {
    const viewerUserId = req.session.user.id;
    const verseId = positiveInt(req.params.verseId);
    const card = await loadVerseCard(verseId, viewerUserId);
    if (!card) return res.status(404).json({ error: "Verse not found" });
    if (card.isRora) {
      return res.json(await togglePredefinedVerseLike(viewerUserId, String(card.verse.template_key || "").toLowerCase()));
    }
    return await applyVerseLike(req, res, card.verse, verseId);
  } catch (err) {
    logger.error({ err, context: "profileVerseLibrary.toggleCardLike" }, "Failed to toggle Verse card like");
    return res.status(500).json({ error: "Failed to update like" });
  }
}

async function applyVerseLike(req, res, verse, verseId) {
  const viewerUserId = req.session.user.id;
  const { data: existing, error: lookupError } = await supabase
    .from("profile_verse_likes")
    .select("verse_id")
    .eq("verse_id", verseId)
    .eq("user_id", viewerUserId)
    .maybeSingle();
  if (lookupError) throw lookupError;

  let liked;
  if (existing) {
    const { error } = await supabase.from("profile_verse_likes").delete().eq("verse_id", verseId).eq("user_id", viewerUserId);
    if (error) throw error;
    liked = false;
  } else {
    const { error } = await supabase.from("profile_verse_likes").insert({ verse_id: verseId, user_id: viewerUserId });
    if (error) throw error;
    liked = true;
  }

  const likeCount = await readVerseLikeCount(() => supabase
    .from("profile_verse_likes")
    .select("verse_id", { count: "exact", head: true })
    .eq("verse_id", verseId), "profileVerseLibrary.likeCount");

  await recordEventSafe(viewerUserId, {
    verseKey: String(verse.template_key || "aesthetic_club").trim().toLowerCase(),
    verseId,
    slug: verse.slug,
    isPredefined: verse.is_predefined === true,
    eventType: liked ? "like" : "unlike",
    surface: "verseRecommendationLike",
  });
  invalidateSnapshotCache(viewerUserId);

  // A like notifies the owner; an unlike retracts that same row, so a
  // like/unlike/like cycle leaves exactly one card rather than three.
  const actor = req.session.user;
  const likeEvent = liked
    ? emitVersePostLiked({
        likerId: viewerUserId,
        likerUsername: actor?.username,
        likerPfp: actor?.pfp,
        likerDisplayName: actor?.name || actor?.username,
        verseId,
        verseSlug: verse.slug,
        verseName: displayName(verse),
        ownerUserId: Number(verse.owner_user_id),
      })
    : emitVersePostUnliked({ likerId: viewerUserId, verseId });

  likeEvent.catch((notifyErr) => logger.error(
    { err: notifyErr, context: "profileVerseLibrary.toggleLike.inbox", verseId, liked },
    "Profile Verse like inbox event failed"
  ));

  return res.json({ liked, likeCount, ...(likeCount === null ? { countsUnavailable: true } : {}) });
}

export async function updatePublication(req, res) {
  try {
    const viewerUserId = positiveInt(req.session.user.id);
    const verseId = positiveInt(req.params.verseId);
    if (!viewerUserId || !verseId) return res.status(404).json({ error: "Verse not found" });

    const { data: verse, error: verseError } = await supabase
      .from("verses")
      .select("verse_id, owner_user_id, visibility, is_predefined")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (verseError) throw verseError;
    if (!verse || verse.is_predefined === true || Number(verse.owner_user_id) !== viewerUserId) {
      return res.status(404).json({ error: "Verse not found" });
    }

    const updates = {};
    if (req.body.audience !== undefined) {
      if (req.body.audience === "inherit") {
        updates.audience = defaultProfileVerseAudience(verse.visibility);
        updates.follows_verse_visibility = true;
      } else {
        updates.audience = req.body.audience;
        updates.follows_verse_visibility = false;
      }
    }
    if (req.body.status !== undefined) updates.status = req.body.status;

    const { data: publication, error } = await supabase
      .from("profile_verse_publications")
      .update(updates)
      .eq("verse_id", verseId)
      .eq("owner_user_id", viewerUserId)
      .select("verse_id, audience, follows_verse_visibility, status, updated_at")
      .maybeSingle();
    if (error) {
      if (String(error.message || "").includes("cannot exceed Verse access")) {
        return res.status(400).json({ error: "Profile visibility cannot be broader than this Verse's access." });
      }
      throw error;
    }
    if (!publication) return res.status(404).json({ error: "Profile Verse post not found" });

    logger.info({
      context: "profileVerseLibrary.updatePublication",
      verseId,
      ownerUserId: viewerUserId,
      audience: publication.audience,
      status: publication.status,
    }, "Profile Verse publication updated");

    return res.json({
      publication: {
        verseId: Number(publication.verse_id),
        audience: publication.audience,
        followsVerseVisibility: publication.follows_verse_visibility === true,
        status: publication.status,
        updatedAt: publication.updated_at,
      },
    });
  } catch (err) {
    logger.error({ err, context: "profileVerseLibrary.updatePublication" }, "Failed to update Profile Verse publication");
    return res.status(500).json({ error: "Failed to update this Profile Verse post" });
  }
}

// ─── 2.2.19k S2: pin and unpin (owner only; at most three) ──────────────────
/** PUT /rora/main/profile/verses/:verseId/pin */
export const pinProfileVerse = profileVersePins.routeHandler(true);
/** DELETE /rora/main/profile/verses/:verseId/pin */
export const unpinProfileVerse = profileVersePins.routeHandler(false);

export async function recordShare({ verseId, userId, channel = "internal", recipientUserId = null } = {}) {
  const numericVerseId = positiveInt(verseId);
  const numericUserId = positiveInt(userId);
  if (!numericVerseId || !numericUserId) return false;
  const { error } = await supabase.from("profile_verse_shares").insert({
    verse_id: numericVerseId,
    user_id: numericUserId,
    channel: String(channel || "internal").trim().slice(0, 40) || "internal",
    recipient_user_id: positiveInt(recipientUserId),
  });
  if (error) throw error;
  return true;
}

export async function getAccessibleVerseForShare(verseId, viewerUserId) {
  return loadAccessibleVerse(verseId, viewerUserId);
}

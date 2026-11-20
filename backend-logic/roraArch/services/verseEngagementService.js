/**
 * MAIN-B5 round 2: a Verse's card engagement (C5-2.08) and who its card says
 * made it (C5-2.09).
 *
 * ONE STORE (B5-2.08.1). A Verse's card and its owner's profile Verse post are
 * two views of the same engagement, keyed by `verses.verse_id`:
 *   - likes:    `profile_verse_likes`; Rora's own Verses (no owner) keep their
 *               existing `verse_likes` store, keyed by template (B5-2.08.2);
 *   - comments: `profile_verse_comments`, for every Verse, Rora's included;
 *   - shares:   `profile_verse_shares`, one row per DM recipient and per
 *               external tap (B5-2.08.5).
 * The profile routes (`/profile/verses/:verseId/…`) and the card routes
 * (`/verses/:verseId/…`) read and write those same rows.
 *
 * WHO MAY COMMENT (B5-2.08.3/08.4, owner answers C5, C7, C9, C13, C14):
 *   - only someone who has EVER joined the Verse writes (current members,
 *     people who left, dormant personas); a ban ends it;
 *   - Invite-only and First-generation Verses: only they read, too; everyone
 *     else sees the counts;
 *   - Public Verses: anyone who can see the card reads, unless the owner turned
 *     on "Comments: members only" (then counts only).
 * Anyone who can see the card likes and shares it.
 *
 * ANONYMOUS VERSES (B5-2.09.1/09.2, owner answers C6, C10, C11, C15): a Verse
 * is anonymous to a viewer whenever that viewer is outside the audience of the
 * owner's profile Verse post, whether the audience is the default or one the
 * owner chose, or the post is off. Such a viewer is never sent the owner's
 * identity: the author is the anonymous one ("username" and the black default
 * avatar, or the name the owner set). Rora's own Verses show "Rora".
 *
 * Everything that decides is PURE and exported for tests; the loader batches
 * the reads for a page (a fixed number of queries for any number of Verses).
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { canonicalizeMediaUrl, projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { mediaClassForMime } from "../../shared/mediaClasses.js";
import { classifyPrecommitError, mediaError, sendMediaError, toTypedMediaError } from "../../shared/mediaErrors.js";
import { admissionObjectFromUpload, assertMediaAdmissionReady, buildMediaAdmission, initialOwnerAdmissionView,
  logAdmission, ownerAdmissionView } from "../../shared/mediaAdmission.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import { admitSlotMedia, latestAdmissions } from "../models/mediaAdmissionModel.js";
import { noteMediaAdmissionPending } from "./mediaReleaseDrainer.js";
import { getBidirectionalBlockedIds } from "../models/blockModel.js";
import { canViewAtVisibility, getEffectiveProfileVisibilityMany } from "../contracts/profileVisibility.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { containedVerseIds } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { catalogGeneration, catalogOnlyListing } from "../../verseArch/shared/legacyVerseCatalog.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { nativeFontFamilyOf } from "../contracts/verseNativeFont.js";
import { verseOwnDescription } from "../contracts/verseOwnDescription.js";

export const COMMENT_ACCESS = Object.freeze({
  READ_WRITE: "read_write",
  READ_ONLY: "read_only",
  COUNTS_ONLY: "counts_only",
});

/** C10: the anonymous author until the owner edits it. */
export const ANONYMOUS_AUTHOR_NAME = "username";
export const ANONYMOUS_NAME_MAX = 30;
export const MAX_ENGAGEMENT_BATCH = 50;

const MISSING_RELATION = new Set(["42P01", "PGRST205"]);
const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const unique = (values) => [...new Set(values)];

export const CARD_VERSE_SELECT = `verse_id, slug, owner_user_id, template_key, visibility, status, is_predefined, builder_config, founding_at,
  compiledName:compiled_payload->>name, recipeKey:compiled_payload->manifest->recipe->>key,
  surfaceAuthority:compiled_payload->manifest->>configAuthority,
  builderSurface:compiled_payload->manifest->builderSurface,
  heroUi:compiled_payload->routes->feed->features->0->props->ui,
  designFontDisplay:compiled_payload->manifest->runtime->designTokens->>fontDisplay,
  themeFontDisplay:compiled_payload->manifest->runtime->themeTokens->>fontDisplay`;

/** Rora's own Verses (Aesthetic, Tech, Anime, Car): predefined, no owner. */
export function isRoraVerse(verse) {
  return verse?.is_predefined === true && verse?.owner_user_id == null;
}

/**
 * Shelf class, the same rule the Library catalog applies: a first-generation
 * Verse is invite-only whatever its stored visibility (owner answer C14).
 */
export function verseAccessClass(verse, recipeKey = null) {
  const firstGeneration = catalogGeneration(verse, recipeKey) === "first_generation";
  const inviteOnly = firstGeneration || !["public", "unlisted"].includes(verse?.visibility);
  return {
    firstGeneration,
    inviteOnly,
    joinMode: inviteOnly ? "invite_only" : verse?.visibility === "unlisted" ? "link" : "public",
  };
}

/** B5-2.08.3/08.4: what this viewer may do with the card's comments. */
export function commentAccessFor({ everJoined = false, banned = false, inviteOnly = false, membersOnly = false } = {}) {
  if (everJoined && !banned) return COMMENT_ACCESS.READ_WRITE;
  return inviteOnly || membersOnly ? COMMENT_ACCESS.COUNTS_ONLY : COMMENT_ACCESS.READ_ONLY;
}

/**
 * Is the owner's profile Verse post visible to this viewer? The same rule as
 * `loadPublishedProfileVerse`: published, no block, the profile is openable,
 * and the audience admits the viewer (public, or friends for a friend).
 */
export function postVisibleTo({ isOwner = false, publication = null, blocked = false, profileVisibility = "private", isFriend = false } = {}) {
  if (isOwner) return true;
  if (!publication || publication.status !== "published" || blocked) return false;
  if (!canViewAtVisibility({ visibility: profileVisibility, isFriend })) return false;
  if (publication.audience === "public") return true;
  return publication.audience === "friends" && isFriend === true;
}

/**
 * B5-2.09.3: the pencil shows to the owner only while the post is hidden from
 * someone: not published, narrower than public, or on a profile that is not
 * public.
 */
export function anonymousAuthorEditable({ publication = null, profileVisibility = "private" } = {}) {
  return !(publication?.status === "published" && publication.audience === "public" && profileVisibility === "public");
}

export function cleanAnonymousName(value) {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  return name && name.length <= ANONYMOUS_NAME_MAX ? name : null;
}

/** The author row this viewer may see. Never the owner's identity when anonymous. */
export function projectVerseAuthor({ rora = false, anonymous = false, owner = null, settings = null } = {}) {
  if (rora) {
    return { kind: "rora", userId: null, username: "Rora", displayName: "Rora", profilePicture: null, profilePath: null, tappable: false };
  }
  if (anonymous || !owner) {
    const name = cleanAnonymousName(settings?.anonymous_name) || ANONYMOUS_AUTHOR_NAME;
    return {
      kind: "anonymous",
      userId: null,
      username: name,
      displayName: name,
      profilePicture: typeof settings?.anonymous_picture === "string" && settings.anonymous_picture ? settings.anonymous_picture : null,
      profilePath: null,
      tappable: false,
    };
  }
  const username = String(owner.username || "").trim() || null;
  return {
    kind: "owner",
    userId: Number(owner.id),
    username,
    displayName: String(owner.name || username || "Rora user").trim(),
    profilePicture: resolveProfilePicture(owner.profile_picture),
    profilePath: username ? `/profile/${encodeURIComponent(username)}` : null,
    tappable: Boolean(username),
  };
}

async function rows(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/** Settings rows by verse id. Before D8 is applied the table is missing: defaults. */
export async function readEngagementSettings(verseIds, { database = supabase } = {}) {
  const ids = unique(verseIds.map(positiveId).filter(Boolean));
  if (!ids.length) return new Map();
  const { data, error } = await database.from("verse_engagement_settings")
    .select("verse_id, comments_members_only, anonymous_name, anonymous_picture, updated_at")
    .in("verse_id", ids);
  if (error) {
    if (MISSING_RELATION.has(String(error.code || "").toUpperCase())) return new Map();
    throw error;
  }
  return new Map((data || []).map((row) => [Number(row.verse_id), row]));
}

function rebuildCompiled(row) {
  return {
    ...row,
    compiled_payload: row.compiled_payload || {
      name: row.compiledName,
      manifest: { recipe: { key: row.recipeKey }, configAuthority: row.surfaceAuthority, builderSurface: row.builderSurface },
      routes: { feed: { features: [{ props: { ui: row.heroUi } }] } },
    },
  };
}

const clean = (value) => String(value ?? "").trim();

/**
 * MAIN-B5 C5-3.01 (B5-3.01.5, B5-3.03.1, U11): what a card shows of the Verse
 * itself, from one place for every card source.
 *   - name: the display name, never the slug (Rora's own Verses: their
 *     registry display name);
 *   - description: the Verse's OWN description (the preview info's rule:
 *     showcase, then surface), with nothing put in front of it. Rora's own Verses (no other) carry their built-in one. `null` with
 *     descriptionState "none" when there is none, so the client shows its quiet
 *     "No description yet", never a server placeholder; "withheld" for a
 *     catalog-only listing seen by a non-member (owner decision 2026-10-17:
 *     identification metadata only);
 *   - the native title font: `fontClass` (Rora's own Verses) or
 *     `nativeFontFamily` (the Verse's compiled display font), else null.
 */
export function cardIdentity(card, metadataByKey = new Map()) {
  const verse = card.verse;
  if (card.isRora) {
    const key = clean(verse.template_key || verse.slug).toLowerCase();
    const meta = metadataByKey.get(key === "aesthetic" ? "aesthetics" : key) || null;
    const description = clean(meta?.description) || null;
    return {
      name: clean(meta?.displayName) || clean(verse.compiled_payload?.name) || verse.slug,
      description,
      descriptionState: description ? "present" : "none",
      fontClass: meta?.fontClass && meta.fontClass !== "default" ? meta.fontClass : null,
      nativeFontFamily: null,
    };
  }
  const surface = effectiveBuilderSurface(verse);
  const withheld = catalogOnlyListing(verse) && !card.isOwner && !card.activeMember;
  const description = withheld ? null : verseOwnDescription(surface) || null;
  return {
    name: clean(verse.compiled_payload?.name) || clean(surface.name) || verse.slug,
    description,
    descriptionState: withheld ? "withheld" : description ? "present" : "none",
    fontClass: null,
    nativeFontFamily: nativeFontFamilyOf(verse),
  };
}

/**
 * Every fact the card rules need for these Verses and this viewer, read once
 * for the page. Returns Map(verseId → card). A Verse the viewer cannot see as
 * a card (gone, not active, an outreach draft, contained and not theirs, or a
 * block between the viewer and its owner) is absent: callers answer it as not
 * found, so nothing confirms it exists.
 *
 * Reads: verses, recipe instances, the draft guard, containment, the viewer's
 * personas and memberships, publications, settings, blocks, and, for owners,
 * friendships, profile visibility and the identities shown: a fixed set of
 * queries, never one per Verse.
 */
export async function loadVerseCards(verseIds, viewerId, {
  database = supabase,
  guard = outreachDraftGuard,
  blocked = getBidirectionalBlockedIds,
  visibilityOf = getEffectiveProfileVisibilityMany,
  contained = containedVerseIds,
  metadata = null,
} = {}) {
  const ids = unique((Array.isArray(verseIds) ? verseIds : [verseIds]).map(positiveId).filter(Boolean)).slice(0, 200);
  const cards = new Map();
  if (!ids.length) return cards;
  const viewer = positiveId(viewerId);

  const verseRows = (await rows(database.from("verses").select(CARD_VERSE_SELECT).in("verse_id", ids)))
    .filter((row) => row.status === "active").map(rebuildCompiled);
  if (!verseRows.length) return cards;
  const kept = new Set((await guard.filterRows(verseRows)).map((row) => Number(row.verse_id)));
  const listed = verseRows.filter((row) => kept.has(Number(row.verse_id)));
  if (!listed.length) return cards;
  const listedIds = listed.map((row) => Number(row.verse_id));
  const predefinedTypes = unique(listed.filter((row) => row.is_predefined === true)
    .map((row) => String(row.template_key || "").toLowerCase()).filter(Boolean));
  const owners = unique(listed.map((row) => positiveId(row.owner_user_id)).filter(Boolean));
  const otherOwners = owners.filter((id) => id !== viewer);

  const seatFilter = predefinedTypes.length
    ? `verse_id.in.(${listedIds.join(",")}),and(verse_id.is.null,versetype.in.(${predefinedTypes.join(",")}))`
    : `verse_id.in.(${listedIds.join(",")})`;
  const [recipes, withheld, seats, memberships, publications, settings, blockedIds, friendships, visibility] = await Promise.all([
    rows(database.from("verse_recipe_instances").select("verse_id, recipe_key").in("verse_id", listedIds).eq("status", "active")),
    contained({ db: database, states: blockStatesFor(ACCESS_CLASS.DISCOVERY) }),
    viewer ? rows(database.from("verse_sub_accounts").select("id, verse_id, versetype, deactivated_at, purged_at")
      .eq("user_id", viewer).or(seatFilter)) : [],
    viewer ? rows(database.from("verse_memberships").select("verse_id, status, role")
      .eq("user_id", viewer).in("verse_id", listedIds)) : [],
    owners.length ? rows(database.from("profile_verse_publications").select("verse_id, owner_user_id, audience, status, follows_verse_visibility")
      .in("verse_id", listedIds)) : [],
    readEngagementSettings(listedIds, { database }),
    viewer ? blocked(viewer) : [],
    viewer && otherOwners.length ? rows(database.from("friends").select("user_id")
      .eq("friend_id", viewer).in("user_id", otherOwners)) : [],
    owners.length ? visibilityOf(owners) : new Map(),
  ]);
  const recipeByVerse = new Map(recipes.map((row) => [Number(row.verse_id), row.recipe_key]));
  const blockedSet = new Set((blockedIds || []).map(Number));
  const friendOwners = new Set(friendships.map((row) => Number(row.user_id)));
  const publicationByVerse = new Map(publications.map((row) => [Number(row.verse_id), row]));
  const membershipByVerse = new Map(memberships.map((row) => [Number(row.verse_id), row]));

  const shownOwners = new Set();
  for (const verse of listed) {
    const verseId = Number(verse.verse_id);
    const ownerId = positiveId(verse.owner_user_id);
    const isOwner = viewer !== null && ownerId === viewer;
    if (ownerId && !isOwner && blockedSet.has(ownerId)) continue;
    const membership = membershipByVerse.get(verseId) || null;
    const activeMember = isOwner || membership?.status === "active";
    if (withheld.has(String(verseId)) && !activeMember) continue;
    const recipeKey = recipeByVerse.get(verseId) || verse.recipeKey || verse.compiled_payload?.manifest?.recipe?.key || null;
    const accessClass = verseAccessClass(verse, recipeKey);
    const type = String(verse.template_key || "").toLowerCase();
    const seat = seats.some((row) => Number(row.verse_id) === verseId
      || (row.verse_id == null && verse.is_predefined === true && String(row.versetype || "").toLowerCase() === type));
    const banned = membership?.status === "banned";
    const everJoined = isOwner || Boolean(membership) || seat;
    const rora = isRoraVerse(verse);
    const publication = publicationByVerse.get(verseId) || null;
    const profileVisibility = ownerId ? visibility.get(ownerId) || "private" : "private";
    const anonymous = !rora && !postVisibleTo({
      isOwner, publication, blocked: false, profileVisibility, isFriend: friendOwners.has(ownerId),
    });
    if (!rora && !anonymous && ownerId) shownOwners.add(ownerId);
    const setting = settings.get(verseId) || null;
    const membersOnly = setting?.comments_members_only === true;
    cards.set(verseId, {
      verse, verseId, recipeKey, ...accessClass,
      ownerUserId: ownerId, isOwner, isRora: rora,
      // 2.2.19k S4: a signed-in viewer may see a listed Verse's own pictures (mediaArch/verseListingVisuals.js).
      signedInViewer: viewer !== null,
      everJoined, activeMember, banned,
      publication, profileVisibility, anonymous,
      settings: setting, membersOnly,
      commentAccess: commentAccessFor({ everJoined, banned, inviteOnly: accessClass.inviteOnly, membersOnly }),
    });
  }

  const ownerIds = [...shownOwners];
  const [ownerRows, pictures] = ownerIds.length ? await Promise.all([
    rows(database.from("rora").select("id, username, name").in("id", ownerIds)),
    rows(database.from("user_profiles").select("user_id, profile_picture").in("user_id", ownerIds)),
  ]) : [[], []];
  const pictureByUser = new Map(pictures.map((row) => [Number(row.user_id), row.profile_picture]));
  const ownerById = new Map(ownerRows.map((row) => [Number(row.id), { ...row, profile_picture: pictureByUser.get(Number(row.id)) }]));
  // Rora's own Verses read the (cached) registry once; no per-card query. The
  // card's words are presentation: a registry failure never fails the card.
  let metadataByKey = new Map();
  if ([...cards.values()].some((card) => card.isRora)) {
    try {
      metadataByKey = await (metadata || (() => getAllVerseMetadata()))();
    } catch (err) {
      logger.warn({ err, context: "verseEngagement.cardIdentity" }, "Verse metadata unavailable; card identity falls back");
    }
  }
  for (const card of cards.values()) {
    card.identity = cardIdentity(card, metadataByKey);
    const owner = card.anonymous || card.isRora ? null : ownerById.get(card.ownerUserId) || null;
    card.author = projectVerseAuthor({ rora: card.isRora, anonymous: card.anonymous || !owner, owner, settings: card.settings });
    // An owner whose account row is missing is shown as anonymous, never guessed.
    if (!card.isRora && !owner) card.anonymous = true;
  }
  return cards;
}

export async function loadVerseCard(verseId, viewerId, options = {}) {
  const id = positiveId(verseId);
  return id ? (await loadVerseCards([id], viewerId, options)).get(id) || null : null;
}

/**
 * Like, comment, share and member counts, one read for the page plus the
 * template-keyed likes of Rora's own Verses (at most four counts).
 */
function requiredCardCount(value) {
  const validType = typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value));
  const count = Number(value);
  if (!validType || !Number.isSafeInteger(count) || count < 0) throw new Error("Verse engagement count unavailable");
  return count;
}

export async function verseCardCounts(cards, viewerId, { database = supabase } = {}) {
  const list = [...cards.values()];
  const out = new Map();
  if (!list.length) return out;
  const viewer = positiveId(viewerId);
  const { data, error } = await database.rpc("get_profile_verse_engagement_counts", {
    p_verse_ids: list.map((card) => card.verseId),
    p_viewer_user_id: viewer,
  });
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error("Verse engagement snapshot unavailable");
  const expected = new Set(list.map(card => Number(card.verseId)));
  for (const row of data) {
    const id = Number(row?.verse_id);
    if (!expected.has(id) || out.has(id) || typeof row.viewer_liked !== "boolean") {
      throw new Error("Verse engagement snapshot unavailable");
    }
    out.set(id, {
      likeCount: requiredCardCount(row.like_count),
      commentCount: requiredCardCount(row.comment_count),
      shareCount: requiredCardCount(row.share_count),
      memberCount: requiredCardCount(row.member_count),
      viewerLiked: row.viewer_liked,
    });
  }
  if (out.size !== expected.size) throw new Error("Verse engagement snapshot incomplete");
  const roraCards = list.filter((card) => card.isRora);
  if (roraCards.length) {
    const keys = unique(roraCards.map((card) => String(card.verse.template_key || "").toLowerCase()).filter(Boolean));
    const [counts, liked] = await Promise.all([
      Promise.all(keys.map(async (key) => {
        const { count, error: countError } = await database.from("verse_likes")
          .select("verse_key", { count: "exact", head: true }).eq("verse_key", key);
        if (countError) throw countError;
        return [key, requiredCardCount(count)];
      })),
      viewer ? rows(database.from("verse_likes").select("verse_key").eq("user_id", viewer).in("verse_key", keys)) : [],
    ]);
    const countByKey = new Map(counts);
    const likedKeys = new Set(liked.map((row) => String(row.verse_key)));
    for (const card of roraCards) {
      const key = String(card.verse.template_key || "").toLowerCase();
      const current = out.get(card.verseId);
      out.set(card.verseId, { ...current, likeCount: requiredCardCount(countByKey.get(key)), viewerLiked: likedKeys.has(key) });
    }
  }
  return out;
}

/**
 * 2.2.19n S10: one Verse's OWN like count (its card engagement: profile_verse_likes, or Rora's template-keyed
 * verse_likes), not the sum of its posts' likes. Null when it cannot be read.
 */
export async function verseOwnLikeCount(verse, viewerId, deps = {}) {
  const id = positiveId(verse?.verse_id);
  if (!id) return null;
  try {
    const card = { verseId: id, isRora: isRoraVerse(verse), verse };
    const counts = await verseCardCounts(new Map([[id, card]]), viewerId, deps);
    const n = counts.get(id)?.likeCount;
    return Number.isSafeInteger(n) ? n : null;
  } catch (err) {
    logger.warn({ err: { code: err?.code, message: err?.message }, where: "verseOwnLikeCount" }, "Verse likes unavailable");
    return null;
  }
}

const EMPTY_STATS = Object.freeze({ likeCount: 0, commentCount: 0, shareCount: 0, memberCount: 0, viewerLiked: false });

/** The engagement row a client gets for one card. */
export function projectCardEngagement(card, stats = EMPTY_STATS) {
  const access = card.commentAccess;
  return {
    verseId: card.verseId,
    slug: card.verse.slug,
    isRoraVerse: card.isRora,
    stats: { ...EMPTY_STATS, ...stats },
    viewer: {
      isOwner: card.isOwner,
      everJoined: card.everJoined,
      activeMember: card.activeMember,
      commentAccess: access,
      canReadComments: access !== COMMENT_ACCESS.COUNTS_ONLY,
      canWriteComments: access === COMMENT_ACCESS.READ_WRITE,
      canLike: true,
      // 2.2.19k (owner: "share button ( ONLY if its a public verse)"; laptop notes 5): the same rule every share path
      // enforces (postEngagement.shareRefusal, verseShareCard): not invite-only, and public.
      canShare: card.inviteOnly !== true && (card.verse?.visibility == null || card.verse.visibility === "public"),
    },
    commentsMembersOnly: card.membersOnly,
    anonymous: card.anonymous,
    author: card.author,
    // MAIN-B5 C5-3.01: name, own description and native font (additive).
    ...(card.identity ? { identity: card.identity } : {}),
    ...(card.isOwner ? { ownerTools: ownerTools(card) } : {}),
  };
}

function ownerTools(card) {
  return {
    commentsMembersOnly: card.membersOnly,
    anonymousAuthor: {
      name: cleanAnonymousName(card.settings?.anonymous_name),
      picture: card.settings?.anonymous_picture || null,
      displayedName: cleanAnonymousName(card.settings?.anonymous_name) || ANONYMOUS_AUTHOR_NAME,
      editable: anonymousAuthorEditable({ publication: card.publication, profileVisibility: card.profileVisibility }),
    },
  };
}

function parseIds(raw) {
  const text = Array.isArray(raw) ? raw.join(",") : String(raw ?? "");
  if (!text.trim()) return null;
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length > MAX_ENGAGEMENT_BATCH || parts.some((part) => !/^[1-9]\d{0,9}$/.test(part))) return null;
  return unique(parts.map(Number));
}

/** GET /rora/main/verses/engagement?ids=1,2,3 — one row per card the viewer can see. */
export async function getVerseEngagement(req, res) {
  const ids = parseIds(req.query?.ids);
  if (!ids) return res.status(400).json({ code: "invalid_verse_ids", error: `Send 1 to ${MAX_ENGAGEMENT_BATCH} Verse ids.` });
  try {
    res.set?.("Cache-Control", "private, no-store");
    const viewer = req.session.user.id;
    const cards = await loadVerseCards(ids, viewer);
    const counts = await verseCardCounts(cards, viewer);
    // Ids the viewer cannot see are simply absent: no per-id 404 to probe.
    return res.json(projectMediaDeep({ items: ids.filter((id) => cards.has(id)).map((id) => projectCardEngagement(cards.get(id), counts.get(id))) }));
  } catch (err) {
    logger.error({ err, context: "verseEngagement.get" }, "Verse card engagement unavailable");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "verse_engagement_unavailable", error: "Verse stats could not be loaded right now." });
  }
}

async function ownedSettingsCard(req, res) {
  const verseId = positiveId(req.params?.verseId);
  const viewer = positiveId(req.session?.user?.id);
  const card = verseId && viewer ? await loadVerseCard(verseId, viewer) : null;
  if (!card || !card.isOwner) {
    res.status(404).json({ code: "verse_not_found", error: "Verse not found" });
    return null;
  }
  return card;
}

// ─── C5-2.09.3 (D10): the anonymous author's picture, through media safety ───
//
// The upload is staged privately and admitted as a `verse_visual` slot whose
// target is verse_engagement_settings.anonymous_picture. Image moderation runs
// first; the database's release path installs the picture only when it clears
// (owner answer C16: light checks, length plus image moderation). Until then
// the anonymous author keeps its current picture.
export const ANONYMOUS_PICTURE_SLOT = "anonymous_picture";
export const anonymousPictureSubjectId = (verseId) => `${Number(verseId)}:${ANONYMOUS_PICTURE_SLOT}`;
export function anonymousPictureTarget(verseId, url) {
  return { surface: "verse_anonymous_author", table: "verse_engagement_settings", key: { verse_id: Number(verseId) },
    column: ANONYMOUS_PICTURE_SLOT, value: url };
}

async function pendingAnonymousPicture(verseId) {
  try {
    const latest = await latestAdmissions("verse_visual", [anonymousPictureSubjectId(verseId)]);
    const row = latest.get(anonymousPictureSubjectId(verseId));
    return row && (row.state === "checking" || row.state === "awaiting_review") ? ownerAdmissionView(row) : null;
  } catch (err) {
    logger.warn({ err, context: "verseEngagement.pendingPicture", verseId }, "Pending anonymous picture unreadable");
    return null;
  }
}

/**
 * POST /rora/main/verses/:verseId/anonymous-author/picture (multipart `picture`,
 * one image, the profile-image limits). The Verse's owner only. 202 with the
 * pending admission; the picture shows once moderation releases it.
 */
export async function uploadAnonymousAuthorPicture(req, res) {
  try {
    const card = await ownedSettingsCard(req, res);
    if (!card) return undefined;
    const file = req.file;
    if (!file) return res.status(400).json({ code: "picture_required", error: "Choose a picture." });
    if (mediaClassForMime(file.mimetype) !== "image") throw mediaError("unsupported_media_type");
    const mode = await assertMediaAdmissionReady({ surface: "slot" });
    const owner = Number(card.ownerUserId);
    const uploaded = await uploadToBucket({ file, folder: `users/${owner}/verse-anonymous/${card.verseId}`, ownerId: owner });
    const object = admissionObjectFromUpload(uploaded);
    const admission = buildMediaAdmission({ objects: [object], mode });
    const row = await admitSlotMedia({
      subjectType: "verse_visual",
      subjectId: anonymousPictureSubjectId(card.verseId),
      ownerUserId: owner,
      admission,
      pendingTarget: anonymousPictureTarget(card.verseId, canonicalizeMediaUrl(uploaded.publicUrl) || uploaded.publicUrl),
    });
    logAdmission({ surface: "verse_anonymous_author", objects: [object], outcome: "admitted", held: true });
    requestMediaWorkerDispatch();
    noteMediaAdmissionPending();
    return res.status(202).json(projectMediaDeep({ verseId: card.verseId, ...ownerTools(card),
      pendingPicture: ownerAdmissionView(row) || initialOwnerAdmissionView(admission, row?.admitted_at || null) }));
  } catch (err) {
    const typed = toTypedMediaError(err) || classifyPrecommitError(err);
    if (typed && sendMediaError(res, typed)) return undefined;
    logger.error({ err, context: "verseEngagement.uploadAnonymousPicture" }, "Anonymous author picture not admitted");
    return res.status(500).json({ code: "anonymous_picture_failed", error: "This picture could not be uploaded." });
  }
}

/** GET /rora/main/verses/:verseId/engagement-settings — the owner's own. */
export async function getEngagementSettings(req, res) {
  try {
    const card = await ownedSettingsCard(req, res);
    if (!card) return undefined;
    return res.json(projectMediaDeep({ verseId: card.verseId, ...ownerTools(card), pendingPicture: await pendingAnonymousPicture(card.verseId) }));
  } catch (err) {
    logger.error({ err, context: "verseEngagement.getSettings" }, "Verse engagement settings unavailable");
    return res.status(503).json({ code: "verse_settings_unavailable", error: "These settings could not be loaded right now." });
  }
}

/**
 * PATCH /rora/main/verses/:verseId/engagement-settings
 * { commentsMembersOnly?: boolean, anonymousName?: string | null }
 *
 * ONE setting per Verse (B5-2.08.4, C12): the profile post's settings sheet and
 * the Verse's own owner settings call this same route, so a change in one place
 * is the change in the other. `anonymousName` (B5-2.09.3): 1–30 characters,
 * or null to go back to "username".
 */
export async function updateEngagementSettings(req, res) {
  const body = req.body || {};
  const patch = {};
  if (body.commentsMembersOnly !== undefined) {
    if (typeof body.commentsMembersOnly !== "boolean") return res.status(400).json({ code: "invalid_setting", error: "commentsMembersOnly must be true or false" });
    patch.comments_members_only = body.commentsMembersOnly;
  }
  if (body.anonymousName !== undefined) {
    if (body.anonymousName === null || String(body.anonymousName).trim() === "") patch.anonymous_name = null;
    else {
      const name = cleanAnonymousName(body.anonymousName);
      if (!name) return res.status(400).json({ code: "invalid_anonymous_name", error: `Use 1 to ${ANONYMOUS_NAME_MAX} characters.` });
      patch.anonymous_name = name;
    }
  }
  if (body.removeAnonymousPicture === true) patch.anonymous_picture = null;
  if (!Object.keys(patch).length) return res.status(400).json({ code: "nothing_to_update", error: "Nothing to update" });
  try {
    const card = await ownedSettingsCard(req, res);
    if (!card) return undefined;
    const { data, error } = await supabase.from("verse_engagement_settings")
      .upsert({ verse_id: card.verseId, ...patch, updated_by: card.ownerUserId, updated_at: new Date().toISOString() }, { onConflict: "verse_id" })
      .select("verse_id, comments_members_only, anonymous_name, anonymous_picture, updated_at");
    if (error) {
      if (MISSING_RELATION.has(String(error.code || "").toUpperCase())) {
        res.set?.("Retry-After", "60");
        return res.status(503).json({ code: "verse_settings_unavailable", error: "These settings are not available yet." });
      }
      throw error;
    }
    const saved = (Array.isArray(data) ? data[0] : data) || { ...card.settings, ...patch };
    logger.info({ context: "verseEngagement.updateSettings", verseId: card.verseId, fields: Object.keys(patch) }, "Verse engagement settings updated");
    return res.json({ verseId: card.verseId, ...ownerTools({ ...card, settings: saved, membersOnly: saved.comments_members_only === true }) });
  } catch (err) {
    logger.error({ err, context: "verseEngagement.updateSettings" }, "Verse engagement settings not saved");
    return res.status(500).json({ code: "verse_settings_failed", error: "These settings could not be saved." });
  }
}

/**
 * Content Delivery Service
 *
 * The Main ↔ Verse content boundary. Transforms verse-origin content
 * into content packets that Main can render without importing Verse components.
 *
 * This service queries verse posts for joined verses and packages them
 * using the content packet contract.
 */

import { supabase } from "../../shared/db.js";
import { MEMBER_WORK_IMAGE_PATH_RE, memberWorkImagePath } from "../../verseArch/recipes/showcaseWorkImagePath.js";
import { DEEP_WINDOW_PAGES, MAX_SHOWN_AHEAD, isAfterInRawOrder, parseFeedSeed, parseSeededCursor, seededCursor, seededDraw, seededFeedOrder, topOfFeedCursor } from "../contracts/joinedFeedShuffle.js";
import { buildContentPacket, PACKET_TYPES, RENDER_VARIANTS } from "../contracts/contentPacket.js";
import { nativeFontFamilyOf } from "../contracts/verseNativeFont.js";
import { serializeUtcPostTimestamp } from "../../shared/postTimestamp.js";
import { getVerseMetadataBatch } from "../contracts/verseMetadataRegistry.js";
import { resolveRenderer } from "../contracts/rendererRegistry.js";
import { checkSavedBatch } from "./savedContentService.js";
import { engagementForPosts, isReaderWork, legacyStats } from "./postEngagement.js";
import { verseColoursFor } from "./verseColour.js";
import { feedSavedIdentity } from "../contracts/feedSavedIdentity.js";
import { annotatePacketsForFeed, filterMainMessages } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { planJoinedVerseFeedQuery } from "./feedInstancePlan.js";
import { admittedVerseIdOf, visiblePostReferences, versePostParticipation, sharedVersePostAccess, sharedPostId, SHARED_POST_ACCESS } from "./mainPostAccess.js";
import { findMessageForOpenParticipant } from "../models/messagingModel.js";
import { resolveDelegatedImageTarget, SHOWCASE_WORK_IMAGE_AUTHORITY } from "../../verseArch/resources/verseResourceService.js";
import { streamStorageObject, sendMediaFailure } from "../../mediaArch/storageObjectStream.js";
import { CORP } from "../../mediaArch/mediaContract.js";
import { buildVerseRouteTarget, buildVerseInstanceRefFromVerseRow } from "../../verseArch/shared/verseInstanceRef.js";
import { TERMINAL_STATUS_IN_LIST } from "../../verseArch/lifecycle/verseLifecycleStatus.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import {
  projectFeedV2Semantics,
  projectJoinedVerseRecipeContent,
  resolveJoinedVerseFeedProfile,
} from "../contracts/joinedVerseFeed.js";

// Self-verse content is scoped by instance (`rora_posts.verse_id`), not by the
// shared `aesthetic_club` template key. A predefined verse-type key is only ever
// safe to interpolate into a PostgREST `.in.()` list when it matches this
// charset (no `,`/`(`/`)` that would break out of the value position).
const SAFE_VERSE_KEY_RE = /^[a-z0-9][a-z0-9_-]*$/;

// Strict cursor validation. The cursor is `${created_at}|${id}` and gets
// embedded into a PostgREST `.or()` filter string, so the parts must not
// contain `,`, `(`, or `)` (which would break out of the value position).
// Both regexes are anchored and reject anything with those chars, which
// makes the values safe to interpolate raw — no character stripping
// needed (the previous `sanitizePostgrestValue` call mangled the `:`
// and `.` out of ISO timestamps and broke the query entirely).
const FEED_CURSOR_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?$/;
const FEED_CURSOR_ID_RE = /^\d+$/;
const REPRESENTATIVE_BUNDLE_SIZE = 4;

function parseFeedCursor(raw) {
  if (typeof raw !== "string" || !raw) return null;
  const sep = raw.indexOf("|");
  if (sep <= 0) return null;
  const ts = raw.slice(0, sep);
  const id = raw.slice(sep + 1);
  if (!FEED_CURSOR_TS_RE.test(ts) || !FEED_CURSOR_ID_RE.test(id)) return null;
  return { ts, id };
}

async function fetchRepresentativeJoinedVersePosts({ selfVerseIds = [], predefinedVerseKeys = [] } = {}) {
  const sourceQueries = [
    ...selfVerseIds.map((verseId) => ({ kind: "verse_id", value: String(verseId) })),
    ...predefinedVerseKeys.map((verseKey) => ({ kind: "verse_type", value: verseKey })),
  ];
  if (sourceQueries.length === 0) return [];

  const results = await Promise.all(sourceQueries.map(async (source) => {
    let query = supabase
      .from("rora_posts")
      .select("*")
      .not("verse_subaccount_id", "is", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(REPRESENTATIVE_BUNDLE_SIZE);
    query = source.kind === "verse_id"
      ? query.eq("verse_id", source.value)
      : query.eq("verse_type", source.value);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }));

  return results.flat();
}

/**
 * GET /rora/main/feed/joined-verses
 * Returns content packets from all joined verses for the joined-verse feed.
 */
export async function getJoinedVerseFeed(req, res) {
  try {
    const userId = req.session.user.id;
    const limit = parseInt(req.query.limit) || 30;
    const before = req.query.before || null;
    // Release 2.2.18 (owner item 22, contracts/joinedFeedShuffle.js): an optional seed reshuffles the feed. The app
    // sends it on every page; a seeded cursor carries it too. Without one, everything below is today's order exactly.
    const seededBefore = before ? parseSeededCursor(before) : null;
    const seed = parseFeedSeed(req.query.seed) ?? seededBefore?.seed ?? null;
    const shownAhead = new Set(seed ? (seededBefore?.shownAhead || []) : []);
    // 2.2.19 (owner item 11): with a seed, page 1 reads a deeper window and draws two pages' worth from it (older posts
    // can come up); later pages are the usual raw segments from the top, leaving out what was already shown.
    const deepFirstPage = Boolean(seed) && !before;
    const pageTarget = deepFirstPage ? limit * DEEP_WINDOW_PAGES : limit;

    // 1. Get user's active subaccounts (include verse_id for instance identity
    //    and acc_settings for follow lists)
    const { data: subaccounts, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype, verse_id, profiledata, acc_settings")
      .eq("user_id", userId)
      .is("deactivated_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ packets: [], hasMore: false, nextCursor: null, feedModel: "recipe_bundles_v1" });
    }

    const verseKeys = [...new Set(subaccounts.map((sa) => sa.versetype))];

    // 1b. Resolve the verse rows the self-verse subaccounts point at so the feed
    //     can be planned by instance identity rather than collapsing every
    //     self-verse onto `verse_type = aesthetic_club`.
    const joinedVerseIds = [...new Set(
      subaccounts.map((sa) => Number(sa.verse_id)).filter((n) => Number.isFinite(n) && n > 0)
    )];
    const verseRowsById = new Map();
    if (joinedVerseIds.length > 0) {
      const { data: verseRows, error: verseErr } = await supabase
        .from("verses")
        // NOTE: `verses` has no `name` column — the instance display name lives
        // in compiled_payload.name / builder_config.name (see verseModel.js).
        // Selecting a non-existent `name` here makes PostgREST 500 the whole feed.
        .select("verse_id, slug, template_key, visibility, is_predefined, compiled_payload, builder_config")
        .in("verse_id", joinedVerseIds)
        // A3 (Translation Layer V2): an archived or discarded Verse must not
        // feed content anywhere. The viewer's seat in it survives archiving —
        // that is what makes archiving reversible — so the seat, not the Verse,
        // is what has to be dropped here.
        .not("status", "in", TERMINAL_STATUS_IN_LIST);
      if (verseErr) throw verseErr;
      // Track A / A2a (R3) — an outreach draft feeds nobody's joined feed,
      // including its operator's: its row is dropped here, so the seat below
      // is dropped with it and none of its posts are queried.
      for (const v of await outreachDraftGuard.filterRows(verseRows || [])) verseRowsById.set(Number(v.verse_id), v);
    }

    // Drop every seat whose Verse did not come back. `isSelfVerseSubaccount`
    // falls back to `versetype === 'aesthetic_club'` when the row is missing, so
    // filtering the verse READ alone would still have queried the archived
    // Verse's posts — the seat itself is what must go.
    const servableSubaccounts = subaccounts.filter((sa) => {
      const vid = Number(sa?.verse_id);
      if (!Number.isFinite(vid) || vid <= 0) return true; // legacy seat with no verse row
      return verseRowsById.has(vid);
    });

    // 1c. Plan the feed query: self-verse posts scope by the verse instance id
    //     (`rora_posts.verse_id`); predefined verses keep legacy key scoping.
    const feedPlan = planJoinedVerseFeedQuery(servableSubaccounts, verseRowsById);
    // Self-verse posts scope by the verse INSTANCE id (`rora_posts.verse_id`, a
    // text column holding String(verseId)) — every member of a self-verse posts
    // into that shared instance, so scoping by the viewer's own seat id would
    // return only the viewer's own posts. Verse ids come from `verses` primary
    // keys (numeric), so they are safe to interpolate into a `.or()` value list.
    const selfVerseIdStrings = feedPlan.selfVerseIds
      .filter((id) => {
        const verseRow = verseRowsById.get(Number(id)) || null;
        const ref = verseRow
          ? buildVerseInstanceRefFromVerseRow(verseRow, { source: "verse_row" })
          : null;
        return resolveJoinedVerseFeedProfile({
          recipeKey: ref?.recipeKey || null,
          verseKey: verseRow?.template_key || null,
          isPredefined: verseRow?.is_predefined === true,
        }).feedEligible !== false;
      })
      .map((id) => String(id));
    const predefinedVerseKeys = feedPlan.predefinedVerseKeys.filter((k) => SAFE_VERSE_KEY_RE.test(k));

    if (selfVerseIdStrings.length === 0 && predefinedVerseKeys.length === 0) {
      return res.json({ packets: [], hasMore: false, nextCursor: null, feedModel: "recipe_bundles_v1" });
    }

    // 2. Get verse metadata for template-level rendering (font/accent/icon).
    const metadataEntries = await getVerseMetadataBatch(verseKeys);
    const metaMap = {};
    for (const m of metadataEntries) metaMap[m.verseKey] = m;

    // 3. Iterative fetch-filter loop: fetch batches, apply current read authority,
    //    collect until we have `limit` visible items or exhaust the result set.
    const batchSize = deepFirstPage ? limit * 4 : limit * 2; // over-fetch to compensate for filtered-out posts
    const maxIterations = 5;     // cap iterations to prevent runaway loops
    let currentCursor = before;
    let trimmed = [];
    let hasMore = false;
    let paginationLastItem = null;
    // 2.2.19: the newest raw row scanned (a seeded page 1's cursor starts there) and every raw row scanned (a seeded
    // later page drops from its cursor the shown ids its cursor has moved past, and only those).
    let newestRaw = null;
    const scannedRows = new Map();

    for (let iteration = 0; iteration < maxIterations; iteration++) {
      let query = supabase
        .from("rora_posts")
        .select("*")
        .not("verse_subaccount_id", "is", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(batchSize + 1);

      // Instance-native scope. Self-verse posts are scoped by the verse instance
      // id (`verse_id`) so every member's post in a joined verse shows — never
      // `verse_type = aesthetic_club` (collapses every self-verse together) and
      // never the viewer's own seat id (would hide every other member's posts).
      // Predefined posts keep their safe legacy key scope. When both groups are
      // present they are OR-combined (PostgREST AND-combines separate `.or()`
      // groups, so the cursor `.or()` below still narrows this set).
      if (selfVerseIdStrings.length > 0 && predefinedVerseKeys.length > 0) {
        query = query.or(
          `verse_id.in.(${selfVerseIdStrings.join(",")}),verse_type.in.(${predefinedVerseKeys.join(",")})`
        );
      } else if (selfVerseIdStrings.length > 0) {
        query = query.in("verse_id", selfVerseIdStrings);
      } else {
        query = query.in("verse_type", predefinedVerseKeys);
      }

      if (currentCursor) {
        const parsed = parseFeedCursor(currentCursor) || (seed ? parseSeededCursor(currentCursor) : null);
        if (parsed) {
          query = query.or(
            `created_at.lt.${parsed.ts},and(created_at.eq.${parsed.ts},id.lt.${parsed.id})`
          );
        } else if (FEED_CURSOR_TS_RE.test(currentCursor)) {
          // Legacy timestamp-only cursor (no `|id` component).
          query = query.lt("created_at", currentCursor);
        }
        // If neither matches, the cursor is malformed — silently ignore it
        // and start from the newest items rather than 500ing the request.
      }

      const { data: posts, error: postErr } = await query;
      if (postErr) throw postErr;

      const batchRaw = (posts || []).slice(0, batchSize);
      const batchHasMore = (posts || []).length > batchSize;
      if (!newestRaw && batchRaw.length) newestRaw = batchRaw[0];
      for (const row of batchRaw) scannedRows.set(String(row.id), row);
      // A seeded later page leaves out what an earlier page already showed, while it collects (so it stays full).
      const filtered = (await filterReadableJoinedPosts(batchRaw, userId, req.viewerEligibility))
        .filter((post) => !shownAhead.has(String(post.id)));
      const remaining = pageTarget - trimmed.length;
      const selected = filtered.slice(0, remaining);
      trimmed.push(...selected);

      if (filtered.length > remaining) {
        // There are admitted rows left in this batch. Resume immediately after
        // the last returned candidate so the next page cannot skip them.
        paginationLastItem = batchRaw.find((row) => String(row.id) === String(selected.at(-1).id));
        hasMore = true;
        break;
      }

      // All admitted rows in this batch fit. Advance past the scanned raw
      // candidates, even when none was readable. At the iteration cap this
      // keeps an empty filtered page from falsely ending the collection.
      paginationLastItem = batchRaw.at(-1) || paginationLastItem;
      hasMore = batchHasMore;
      if (trimmed.length >= pageTarget || !batchHasMore || batchRaw.length === 0) break;
      currentCursor = `${paginationLastItem.created_at}|${paginationLastItem.id}`;
    }

    // On the first page, sample candidates from every eligible joined source
    // and admit only readable ones. A globally recent page can be filled by a
    // high-volume Aesthetic Verse before Reader/Showcase rows are ever seen,
    // leaving the client-side round-robin bundler with nothing to alternate.
    // Pagination still advances from the global page below; representative rows
    // are additive and deduped so they cannot move or corrupt the cursor.
    const pulledForward = new Set();
    const representativeAdded = new Set();
    // 2.2.19: a seeded page 1 draws its posts from the deeper window it read.
    const deepWindowSize = trimmed.length;
    if (deepFirstPage) trimmed = seededDraw(trimmed, seed, { take: Math.min(limit * 2, Math.floor(MAX_SHOWN_AHEAD * 0.6)), tau: limit * 2 });
    if (!before) {
      const representativeRaw = await fetchRepresentativeJoinedVersePosts({
        selfVerseIds: selfVerseIdStrings,
        predefinedVerseKeys,
      });
      const representativeVisible = await filterReadableJoinedPosts(
        representativeRaw,
        userId,
        req.viewerEligibility
      );
      const seenPostIds = new Set(trimmed.map((post) => String(post.id)));
      // 2.2.19: on a seeded page 1 a Verse the draw already shows needs no representative rows (they would pull its
      // newest posts back to the top); a Verse it doesn't show still gets them.
      const sourceOf = (post) => (post?.verse_id != null ? `v:${post.verse_id}` : `t:${post?.verse_type ?? ""}`);
      const drawnSources = deepFirstPage ? new Set(trimmed.map(sourceOf)) : new Set();
      trimmed = [
        ...trimmed,
        ...representativeVisible.filter((post) => {
          const id = String(post.id);
          if (seenPostIds.has(id)) return false;
          if (drawnSources.has(sourceOf(post))) return false;
          seenPostIds.add(id);
          representativeAdded.add(id);
          // 2.2.18 item 22: a representative row from below the scanned window would come again on a later page;
          // with a seed the cursor names it so that page leaves it out.
          if (seed && hasMore && paginationLastItem && isAfterInRawOrder(post, paginationLastItem)) pulledForward.add(id);
          return true;
        }),
      ];
    }

    if (deepFirstPage && trimmed.length > MAX_SHOWN_AHEAD) {
      // Its cursor names everything it shows, so it shows no more than a cursor holds (the drawn posts come first).
      trimmed = trimmed.slice(0, MAX_SHOWN_AHEAD);
      const kept = new Set(trimmed.map((post) => String(post.id)));
      for (const id of [...representativeAdded]) if (!kept.has(id)) representativeAdded.delete(id);
    }
    if (seed) {
      // 2.2.18 item 22: a later page leaves out what page 1 pulled forward, then the page is mixed by the seed.
      if (shownAhead.size) trimmed = trimmed.filter((post) => !shownAhead.has(String(post.id)));
      trimmed = seededFeedOrder(trimmed, seed, { limit, pulledForward: representativeAdded });
    }
    // 2.2.19: a seeded page 1 that left posts of its window unshown (or has older ones below it) continues from the top.
    if (deepFirstPage && deepWindowSize > trimmed.length - representativeAdded.size) hasMore = true;

    const packets = await buildJoinedVersePackets({ posts: trimmed, userId, verseRowsById, metaMap });

    // ── Read-time moderation filter + annotation ──
    const filteredPackets = await annotatePacketsForFeed(packets, userId);

    // Composite cursor for next page (2.2.18 item 22: a seeded one also carries the seed and the pulled-forward rows;
    // always from the raw scan, never the mixed order).
    const nextCursor = deepFirstPage
      // 2.2.19: page 1 continues from the top of the feed, naming everything it showed.
      ? (hasMore && newestRaw ? topOfFeedCursor(newestRaw, seed, trimmed.map((post) => String(post.id))) : null)
      : hasMore && paginationLastItem
      ? (seed
          // A later seeded page keeps the shown ids still ahead of its scan (it drops those it passed).
          ? seededCursor(paginationLastItem, seed, [...[...shownAhead].filter((id) => {
              // A shown id below where this page stopped comes again on the next page's scan: keep it named.
              const row = scannedRows.get(id);
              return !row || isAfterInRawOrder(row, paginationLastItem);
            }), ...pulledForward])
          : `${paginationLastItem.created_at}|${paginationLastItem.id}`)
      : null;

    return res.json(projectMediaDeep({
      packets: filteredPackets,
      hasMore,
      nextCursor,
      feedModel: "recipe_bundles_v1",
    }));
  } catch (err) {
    logger.error({ err, context: "getJoinedVerseFeed" }, "Failed to fetch joined-verse feed");
    return res.status(500).json({ error: "Failed to fetch joined-verse feed" });
  }
}

// ─── Single Verse Post (MAIN-B5 C5-9.3) ─────────────────────

/**
 * GET /rora/main/feed/posts/:postId/packet
 *
 * One Verse post as the same packet the Joined Verse feed shows, for this
 * viewer's position (C5-9.2): a DM post card opened by a member, the share
 * sheet's native preview, and a post deep link all read it.
 *
 *   200 { access: "member", packet }                       — interact as in the feed
 *   200 { access: "joinable", readable, packet|null, verse, join, previewPath }
 *                                                          — public Verse, no seat
 *   200 { access: "locked", lockReason: "invite_only" }    — nothing else
 *   404 { code: "post_unavailable", access: "unavailable" } — gone, held, not a
 *                                                          Verse post, or unreadable
 *   400 invalid_post_id · 503 post_packet_unavailable (Retry-After: 3)
 */
export async function getVersePostPacket(req, res) {
  const userId = req.session.user.id;
  const postId = String(req.params.postId || "");
  if (!/^[1-9]\d{0,18}$/.test(postId) || !Number.isSafeInteger(Number(postId))) {
    return res.status(400).json({ code: "invalid_post_id", error: "Invalid post id" });
  }
  try {
    res.set?.("Cache-Control", "private, no-store");
    const position = (await sharedVersePostAccess([postId], userId)).get(postId);
    return await sendPacketPosition(res, position, userId);
  } catch (err) {
    logger.error({ err, context: "getVersePostPacket" }, "Failed to read a Verse post packet");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "post_packet_unavailable", error: "This post could not be loaded right now." });
  }
}

/**
 * MAIN-B5 C5-2.11.3: the packet of a Verse post shared in a DM, for a
 * participant of that thread. A reader who never joined the Verse gets the
 * post in full — it was shared to them — read-only (its interaction routes
 * still need a seat), with the Verse's Join · Preview · Cancel facts. The post
 * is bound to the message: an id alone never reaches this read.
 *
 * GET /rora/main/messages/threads/:threadId/messages/:messageId/shared-post
 */
/**
 * The Verse post a DM message shares, for a participant who fully sees that
 * message, as this reader's position (C5-2.11.3). Null: not found for them.
 * The seat must be open on every request (iMac review #428 R6, D9's rule).
 */
async function sharedMessagePosition(userId, threadId, messageId) {
  const message = await findMessageForOpenParticipant({ userId, threadId: Number(threadId), messageId: Number(messageId) });
  const postId = message ? sharedPostId(message) : null;
  if (!postId || postId < 0 || message?.meta?.sharedContent?.contentType === "post") return null;
  // The forward rule: only a message this reader fully sees, and only once it
  // is visible, carries its post.
  const [moderated] = await filterMainMessages([message], userId);
  if (!moderated || message.visibleAt === null || moderated._moderation?.viewerVisibility !== "full") return null;
  const key = String(postId);
  return (await sharedVersePostAccess([key], userId, { dmShared: true })).get(key) || null;
}

const canonicalId = (value) => /^[1-9]\d{0,18}$/.test(String(value || "")) && Number.isSafeInteger(Number(value));
export const sharedPostCoverPath = (threadId, messageId) =>
  `/rora/main/messages/threads/${threadId}/messages/${messageId}/shared-post/cover`;

export async function getSharedMessagePostPacket(req, res) {
  const userId = req.session.user.id;
  const threadId = String(req.params.threadId || "");
  const messageId = String(req.params.messageId || "");
  if (!canonicalId(threadId) || !canonicalId(messageId)) {
    return res.status(400).json({ code: "invalid_message_id", error: "Invalid message" });
  }
  try {
    res.set?.("Cache-Control", "private, no-store");
    const position = await sharedMessagePosition(userId, threadId, messageId);
    // A non-member reads a Showcase work's cover through this message (below),
    // not through the Verse's members-only work-image route.
    return await sendPacketPosition(res, position, userId,
      position?.access === SHARED_POST_ACCESS.JOINABLE ? { coverPath: sharedPostCoverPath(threadId, messageId) } : {});
  } catch (err) {
    logger.error({ err, context: "getSharedMessagePostPacket" }, "Failed to read a shared Verse post packet");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "post_packet_unavailable", error: "This post could not be loaded right now." });
  }
}

/**
 * MAIN-B5 C5-2.11.3: the cover image of a Showcase work shared in a DM, for a
 * participant who never joined its Verse. The Work is re-proved on every byte
 * request (the message, the post's read rule through the DM, moderation and
 * age), then the Verse's own resolver checks the image resource (this Verse,
 * the Showcase work authority, active, moderation-clean) and the bytes stream
 * with the Work route's own policy.
 *
 * GET|HEAD /rora/main/messages/threads/:threadId/messages/:messageId/shared-post/cover
 */
export async function getSharedMessagePostCover(req, res) {
  const userId = req.session.user.id;
  const { threadId, messageId } = req.params;
  const notFound = () => res.status(404).json({ code: "media_unavailable", error: "This image is unavailable." });
  if (!canonicalId(threadId) || !canonicalId(messageId)) return notFound();
  try {
    const position = await sharedMessagePosition(userId, threadId, messageId);
    const row = position && position.access !== SHARED_POST_ACCESS.UNAVAILABLE ? position.row : null;
    const verseId = Number(row?.verse_id);
    const recipe = row ? projectJoinedVerseRecipeContent("showcase_wall", row.metadata) : null;
    const resourceId = String(row?.metadata?.showcase?.coverResourceId || recipe?.coverResourceId || "").trim().toLowerCase();
    if (!row || !Number.isSafeInteger(verseId) || verseId <= 0 || recipe?.archivedAt || !/^[0-9a-f-]{36}$/.test(resourceId)) return notFound();
    const resolved = await resolveDelegatedImageTarget({ verseId, resourceId, authority: SHOWCASE_WORK_IMAGE_AUTHORITY });
    if (!resolved?.ok) return notFound();
    res.set("Cache-Control", "private, no-store");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    try {
      await streamStorageObject({ req, res, bucket: resolved.target.bucket, objectKey: resolved.target.objectKey,
        cacheControl: "private, no-store", corp: CORP.PUBLIC, contentType: resolved.target.mimeType || undefined, disposition: null });
    } catch (error) {
      sendMediaFailure(res, error);
    }
    return undefined;
  } catch (err) {
    logger.error({ err, context: "getSharedMessagePostCover" }, "Failed to read a shared Showcase cover");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "media_temporarily_unavailable", error: "This image could not be loaded right now." });
  }
}

// The Showcase work-image path a packet carries, swapped for the message-bound cover.
// List 03 part 2: the path may carry its cover version (?v=<resourceId>).
const SHOWCASE_WORK_IMAGE = MEMBER_WORK_IMAGE_PATH_RE;
function withCoverPath(value, coverPath) {
  if (typeof value === "string") return SHOWCASE_WORK_IMAGE.test(value) ? coverPath : value;
  if (Array.isArray(value)) return value.map((item) => withCoverPath(item, coverPath));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withCoverPath(v, coverPath)]));
  return value;
}

function unavailablePacket(res) {
  return res.status(404).json({ code: "post_unavailable", access: SHARED_POST_ACCESS.UNAVAILABLE,
    error: "This post is unavailable." });
}

async function sendPacketPosition(res, position, userId, { coverPath = null } = {}) {
  const unavailable = () => unavailablePacket(res);
  if (!position || position.access === SHARED_POST_ACCESS.UNAVAILABLE) return unavailable();
  if (position.access === SHARED_POST_ACCESS.LOCKED) {
    return res.json({ access: SHARED_POST_ACCESS.LOCKED, lockReason: position.lockReason || "invite_only" });
  }

  let packet = null;
  if (position.row) {
    const row = position.row;
    const verseRowsById = new Map();
    const numericVerseId = Number(row.verse_id);
    if (Number.isSafeInteger(numericVerseId) && numericVerseId > 0) {
      const { data, error } = await supabase
        .from("verses")
        .select("verse_id, slug, owner_user_id, template_key, visibility, is_predefined, compiled_payload, builder_config")
        .eq("verse_id", numericVerseId)
        .not("status", "in", TERMINAL_STATUS_IN_LIST)
        .maybeSingle();
      if (error) throw error;
      // An outreach draft's posts reach nobody, its operator included, as in
      // the Joined feed; the guard's owner fallback reads owner_user_id. The
      // whole packet is refused, never built without its Verse (R4).
      const kept = await outreachDraftGuard.filterRows(data ? [data] : []);
      if (data && kept.length === 0) return unavailable();
      for (const v of kept) verseRowsById.set(Number(v.verse_id), v);
    }
    const metaMap = {};
    for (const m of await getVerseMetadataBatch([row.verse_type])) metaMap[m.verseKey] = m;
    const [built] = await buildJoinedVersePackets({ posts: [row], userId, verseRowsById, metaMap });
    const [annotated] = built ? await annotatePacketsForFeed([built], userId) : [];
    packet = annotated || null;
  }
  if (position.access === SHARED_POST_ACCESS.MEMBER) {
    return packet ? res.json(projectMediaDeep({ access: SHARED_POST_ACCESS.MEMBER, packet })) : unavailable();
  }
  if (packet && coverPath) packet = withCoverPath(packet, coverPath);
  return res.json(projectMediaDeep({
    access: SHARED_POST_ACCESS.JOINABLE,
    readable: Boolean(packet),
    // C5-2.11.3: a non-member reads it; liking, commenting and sharing need a seat.
    readOnly: true,
    packet,
    verse: position.verse,
    join: position.join,
    canSelfJoin: position.canSelfJoin === true,
    previewPath: position.previewPath,
  }));
}

/**
 * 2.2.19k S7: the Joined-feed packet of one Verse post for a link preview, built for nobody. The caller has already
 * proved the post anonymously previewable (shareService.resolveShare with publicPreview) and passes the row it read
 * as an anonymous viewer (accessiblePostReference(id, null)). Null for a post without a numeric, live, non-draft Verse.
 */
export async function buildPublicPreviewPacket(row) {
  const verseId = Number(row?.verse_id);
  if (!row || row.verse_type == null || !Number.isSafeInteger(verseId) || verseId <= 0) return null;
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, owner_user_id, template_key, visibility, is_predefined, compiled_payload, builder_config")
    .eq("verse_id", verseId)
    .not("status", "in", TERMINAL_STATUS_IN_LIST)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.is_predefined === true) return null;
  if ((await outreachDraftGuard.filterRows([data])).length === 0) return null;
  const metaMap = {};
  for (const m of await getVerseMetadataBatch([row.verse_type])) metaMap[m.verseKey] = m;
  const [built] = await buildJoinedVersePackets({ posts: [row], userId: null, verseRowsById: new Map([[verseId, data]]), metaMap });
  return built || null;
}

// ─── Joined Feed Packets ────────────────────────────────────

/**
 * Steps 4–7 of the Joined Verse feed: friend tags, authors, saved and liked
 * state, and the content packet for each ALREADY ADMITTED post. Shared by the
 * feed and by the single-post read (MAIN-B5 C5-9.3), so a post opened from a
 * DM, a share sheet or a deep link is the same packet the feed shows.
 */
async function buildJoinedVersePackets({ posts: trimmed, userId, verseRowsById, metaMap }) {
  // 2.2.19k S7: a link preview builds its packet for nobody (userId null); every viewer read below is skipped.
  const viewer = userId != null;
  // 4. Get user's friends for friend tagging
  const { data: friends } = viewer ? await supabase
    .from("friends")
    .select("friend_id")
    .eq("user_id", userId) : { data: [] };
  const friendIds = new Set((friends || []).map((f) => f.friend_id));

  // 5. Get post author info
  const authorUserIds = [...new Set(trimmed.map((p) => p.user_id).filter((value) => value != null))];
  let users = [];
  if (authorUserIds.length > 0) {
    const { data } = await supabase
      .from("rora")
      .select("id, username")
      .in("id", authorUserIds);
    users = data || [];
  }
  const userMap = {};
  for (const u of users || []) userMap[u.id] = u;

  let profiles = [];
  if (authorUserIds.length > 0) {
    const { data } = await supabase
      .from("user_profiles")
      .select("user_id, profile_picture")
      .in("user_id", authorUserIds);
    profiles = data || [];
  }
  const pfpMap = {};
  for (const p of profiles || []) pfpMap[p.user_id] = p.profile_picture;

  // 6. Check saved status for all posts in batch
  const saveIdentity = (post) => feedSavedIdentity(post, verseRowsById.get(Number(post.verse_id)));
  const saveCheckItems = trimmed.map(saveIdentity);
  const savedSet = viewer && saveCheckItems.length > 0
    ? await checkSavedBatch(userId, saveCheckItems)
    : new Set();

  // 6b. Check viewer's like status for all posts in batch
  const postIds = trimmed.map((p) => p.id).filter((value) => value != null);
  let likedRows = [];
  if (viewer && postIds.length > 0) {
    const { data } = await supabase
      .from("rora_post_likes")
      .select("post_id")
      .eq("user_id", userId)
      .in("post_id", postIds);
    likedRows = data || [];
  }
  const likedSet = new Set((likedRows || []).map((r) => r.post_id));

  // 6c. Release 2.2.19k (S1): one engagement read for every surface, and each Verse's own colour (S1.5).
  const recipeKeyOfVerse = (verse) => verse?.compiled_payload?.manifest?.recipe?.key || null;
  const verseOfPost = (post) => (post.verse_id != null ? verseRowsById.get(Number(post.verse_id)) || null : null);
  const [engagementById, colourByVerse] = await Promise.all([
    engagementForPosts({
      viewerId: userId,
      posts: trimmed,
      verseFor: verseOfPost,
      recipeKeyFor: (post) => recipeKeyOfVerse(verseOfPost(post)),
    }),
    verseColoursFor([...new Map(trimmed.map(verseOfPost).filter(Boolean).map((v) => [Number(v.verse_id), v])).values()]),
  ]);

  // 7. Transform into content packets
  return trimmed.map((post) => {
    const verseKey = post.verse_type;
    const meta = metaMap[verseKey] || {};
    const author = userMap[post.user_id];
    const contentType = post.post_type === "verse_post" ? `${verseKey}_post` : post.post_type;
    const isSaved = savedSet.has(`${post.id}:${saveIdentity(post).contentType}`);
    const engagement = engagementById.get(String(post.id)) || null;
    const isLiked = engagement ? Boolean((engagement.stars || engagement.likes)?.byMe) : likedSet.has(post.id);
    const readerWork = isReaderWork(post);
    const shareable = engagement ? engagement.shareable !== false : true;
    let mediaParsed = parseMedia(post.media);
    let mediaPresentation = buildMediaPresentation(mediaParsed);

    // Instance-native re-entry. For a self-verse post, route through the
    // verse's own slug + manifest surface (never `/verse/aesthetic_club`) and
    // carry the full instance identity into the nav target so saved / inbox
    // re-entry resolves the exact instance. The post may be authored by any
    // member, so resolve its instance by the post's own `verse_id` — NOT the
    // viewer's seat. Predefined posts (whose Number(verse_id) misses the
    // joined-verse map, e.g. the literal 'aesthetics') keep the legacy
    // `/verse/:key` route and template-level display name.
    const postVerseRow = post.verse_id != null
      ? verseRowsById.get(Number(post.verse_id)) || null
      : null;
    const selfRef = postVerseRow && postVerseRow.is_predefined !== true
      ? buildVerseInstanceRefFromVerseRow(postVerseRow, { source: "verse_row" })
      : null;
    const selfRoute = selfRef ? buildVerseRouteTarget(selfRef) : null;
    const isSelfInstanceRoute = !!(selfRoute && selfRoute.safe && selfRoute.pathname);
    const feedProfile = resolveJoinedVerseFeedProfile({
      recipeKey: selfRef?.recipeKey || null,
      verseKey,
      isPredefined: !selfRef,
    });
    const recipeContent = projectJoinedVerseRecipeContent(selfRef?.recipeKey, post.metadata);

    // Showcase work media is Resource-owned and intentionally absent from
    // rora_posts.media. Expose the authenticated work-image gate as the feed
    // media descriptor instead of treating a valid work as media-less.
    if (
      selfRef?.recipeKey === "showcase_wall"
      && selfRef?.verseId
      && recipeContent?.coverResourceId
      && mediaParsed.length === 0
    ) {
      mediaParsed = [{
        url: memberWorkImagePath(selfRef.verseId, post.id, recipeContent.coverResourceId),
        type: "image",
      }];
      mediaPresentation = buildMediaPresentation(mediaParsed);
    }
    const pType = mediaParsed.length > 0 ? PACKET_TYPES.MEDIA : PACKET_TYPES.POST;

    let verseName = meta.displayName || verseKey;
    let enterVerseUrl;
    let navTarget;
    if (isSelfInstanceRoute) {
      const ref = selfRef;
      verseName = postVerseRow?.compiled_payload?.name
        || postVerseRow?.builder_config?.name
        || ref.slug
        || verseName;
      const nativeWork = ["reader", "showcase_wall"].includes(String(ref.recipeKey || ""));
      enterVerseUrl = `${selfRoute.pathname}?${nativeWork ? "work" : "focusPostId"}=${post.id}`;
      navTarget = {
        verseKey: ref.slug, // route by the instance slug, not the template key
        surface: selfRoute.surface || "post_detail",
        params: {
          postId: post.id,
          verseId: ref.verseId ?? post.verse_id ?? null,
          slug: ref.slug,
          subaccountId: post.verse_subaccount_id ?? null,
          templateKey: ref.templateKey || null,
          recipeKey: ref.recipeKey || null,
          defaultSurface: ref.defaultSurface || null,
        },
      };
    } else {
      enterVerseUrl = `/verse/${verseKey}?focusPostId=${post.id}`;
      navTarget = {
        verseKey,
        surface: "post_detail",
        params: { postId: post.id, verseId: post.verse_id },
      };
    }

    // Resolve renderer from registry
    const renderer = resolveRenderer(
      selfRef?.recipeKey || verseKey,
      pType,
      RENDER_VARIANTS.STANDARD
    );

    return buildContentPacket({
      verseKey,
      verseName,
      verseId: selfRef?.verseId ?? null,
      slug: selfRef?.slug || null,
      templateKey: selfRef?.templateKey || postVerseRow?.template_key || null,
      recipeKey: selfRef?.recipeKey || feedProfile.recipeKey || null,
      isSelfVerse: !!selfRef,
      // 2.2.19y: the topic this post's counts come on. A user Verse's is its verseId; a built-in Verse's post names
      // its Verse by key, and the read rule that admitted the row resolved it to the predefined row's id.
      statsVerseId: selfRef?.verseId ?? admittedVerseIdOf(post),
      fontClass: meta.fontClass,
      nativeFontFamily: nativeFontFamilyOf(postVerseRow),
      accentColor: meta.accentColor,
      iconUrl: meta.iconUrl,
      contentId: post.id,
      contentType,
      contentKind: feedProfile.contentKind,
      subaccountId: post.verse_subaccount_id,
      authorUsername: author?.username,
      authorPfp: pfpMap[post.user_id],
      authorUserId: post.user_id,
      packetType: pType,
      renderVariant: RENDER_VARIANTS.STANDARD,
      text: post.text_content,
      media: mediaParsed,
      mediaPresentation,
      enterVerseUrl,
      stats: engagement ? legacyStats(engagement, post) : {
        likeCount: post.like_count || 0,
        commentCount: post.comment_count || 0,
        viewCount: post.view_count || 0,
        shareCount: post.share_count || 0,
        saveCount: post.save_count || 0,
      },
      // 2.2.19k: a Reader work offers no like (S1.2); an invite-only Verse's post offers no share (S1.4).
      actions: [
        ...(readerWork ? [] : [{ key: "like", label: engagement?.kind === "showcase" ? "Star" : "Like", icon: engagement?.kind === "showcase" ? "Star" : "Heart", active: isLiked, endpoint: `/rora/main/feed/posts/${post.id}/like` }]),
        { key: "comment", label: "Comment", icon: "MessageCircle", endpoint: `/rora/main/feed/posts/${post.id}/interaction` },
        { key: "save", label: isSaved ? "Unsave" : "Save", icon: "Bookmark", active: isSaved, endpoint: "/rora/main/saved/toggle" },
        ...(shareable ? [{ key: "share", label: "Share", icon: "Share2", endpoint: "/rora/main/feed/share" }] : []),
        { key: "enter_verse", label: "View in Verse", icon: "ExternalLink", endpoint: enterVerseUrl },
      ],
      engagement,
      verseColour: postVerseRow ? (colourByVerse.get(Number(postVerseRow.verse_id)) ?? null) : null,
      extra: {
        hashtags: post.hashtags || [],
        metadata: post.metadata || {},
        verseId: post.verse_id || null,
        recipeContent,
        feedV2: projectFeedV2Semantics(post),
        feedPresentation: {
          recipeKey: selfRef?.recipeKey || feedProfile.recipeKey || null,
          contentKind: feedProfile.contentKind,
          rendererId: feedProfile.rendererId,
          bundleLabel: feedProfile.bundleLabel,
          itemLabel: feedProfile.itemLabel,
          layout: feedProfile.layout,
        },
      },
      nav: navTarget,
      createdAt: serializeUtcPostTimestamp(post.created_at),
      cursor: `${post.created_at}|${post.id}`,
      fromFriend: friendIds.has(post.user_id),
      feedCategory: friendIds.has(post.user_id) ? "friend" : "recent",
      isSaved,
      renderHints: renderer
        ? {
            rendererId: feedProfile.rendererId || renderer.rendererId,
            useVerseFontClass: renderer.style?.useVerseFontClass ?? true,
            useVerseAccent: renderer.style?.useVerseAccent ?? true,
            showVerseAttribution: renderer.style?.showVerseAttribution ?? true,
          }
        : null,
    });
  });
}

// ─── Joined Feed Admission ──────────────────────────────────

async function filterReadableJoinedPosts(posts, viewerId, eligibility) {
  if (!posts.length) return [];
  // Use the same current authority as Main detail/like/share, including native
  // work visibility, lifecycle, persona privacy, moderation and viewer age.
  const visible = await visiblePostReferences(posts.map((post) => post.id), viewerId, { eligibility });
  const admitted = [];
  for (const candidate of posts) {
    const current = visible.get(String(candidate.id));
    if (!current || current.verse_type == null) continue;
    // Do not rebind a candidate to another Verse/persona during a concurrent
    // change. Projection below uses this request's exact source metadata.
    if (String(current.verse_id) !== String(candidate.verse_id)
      || current.verse_type !== candidate.verse_type
      || String(current.verse_subaccount_id) !== String(candidate.verse_subaccount_id)) continue;
    // Joined Feed requires a current seat, even for otherwise public works.
    // The authority already computed it on this row; this is not a new read.
    if (!(await versePostParticipation(current, viewerId)).participant) continue;
    admitted.push(current);
  }
  return admitted;
}

// ─── Media Helpers ───────────────────────────────────────────

function parseMedia(media) {
  if (!media) return [];
  if (Array.isArray(media)) return media;
  if (typeof media === "string") {
    try {
      return JSON.parse(media);
    } catch {
      return [{ url: media, type: "image" }];
    }
  }
  return [];
}

/**
 * Build the media presentation contract from a parsed media array.
 *
 * Rules (from spec):
 *   1 item  → mediaMode="single",  carouselPages=[[0]]
 *   2 items → mediaMode="duo",     carouselPages=[[0,1]]
 *   3+ items→ mediaMode="carousel_pairs", carouselPages built as pairs
 *             e.g. 5 items → [[0,1],[2,3],[4]]
 *
 * contentKind: "image" if single image, "slideshow" if mediaCount > 1,
 *              "video_short" / "video_long" stubbed for future use.
 */
function buildMediaPresentation(rawMedia) {
  const items = (rawMedia || []).map((item) => {
    if (typeof item === "string") {
      return { kind: "image", url: item };
    }
    const itemType = String(item.type || "image").toLowerCase();
    return {
      kind: itemType === "video" ? "video" : "image",
      url: item.url || item.src || "",
      w: item.width || item.w || null,
      h: item.height || item.h || null,
      aspectRatio: item.aspectRatio || null,
      durationSec: item.durationSec || item.duration || null,
    };
  });

  const count = items.length;

  if (count === 0) {
    return {
      mediaItems: [],
      mediaCount: 0,
      mediaMode: null,
      carouselPages: [],
      contentKind: null,
    };
  }

  // Determine mediaMode and carouselPages per spec
  let mediaMode;
  const carouselPages = [];

  if (count === 1) {
    mediaMode = "single";
    carouselPages.push([0]);
  } else if (count === 2) {
    mediaMode = "duo";
    carouselPages.push([0, 1]);
  } else {
    mediaMode = "carousel_pairs";
    for (let i = 0; i < count; i += 2) {
      if (i + 1 < count) {
        carouselPages.push([i, i + 1]);
      } else {
        carouselPages.push([i]);
      }
    }
  }

  // Determine contentKind
  const hasVideo = items.some((i) => i.kind === "video");
  let contentKind;
  if (count === 1) {
    contentKind = hasVideo ? "video_short" : "image";
  } else {
    contentKind = "slideshow";
  }

  return { mediaItems: items, mediaCount: count, mediaMode, carouselPages, contentKind };
}

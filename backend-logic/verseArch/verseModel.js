import { readVersePostMetrics, metricCount } from "./services/verseContentMetrics.js";
export { readVersePostMetrics } from "./services/verseContentMetrics.js";
import { listExcludedDraftCoordinates } from "./outreach/outreachDraftModel.js";
import { compareVerseNames } from "../roraArch/contracts/verseCollectionOrder.js";
import { catalogGeneration, catalogOnlyListing } from "./shared/legacyVerseCatalog.js";
import { LIBRARY_SECTIONS, LIBRARY_SHELVES, LIBRARY_SHELF_KEYS, librarySection, libraryShelves } from "../roraArch/contracts/librarySections.js";
import { containedVerseIds } from "../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../verseSupportArch/verseAccessRegistry.js";
import { withoutCachedDmReadPositions } from "./contracts/dmThreadCachePrivacy.js";
import {getBlockedUserIds,getBlockedByUserIds,isBlocked} from "../roraArch/models/blockModel.js";
import { areFriends } from "../roraArch/models/mainContentModel.js";
import { canViewAtVisibility, getEffectiveProfileVisibilityMany } from "../roraArch/contracts/profileVisibility.js";
import { DEFAULT_PROFILE_PICTURE_URL, personaPicture, resolveProfilePicture } from "../roraArch/contracts/profileDefaults.js";
import { projectMediaUrl } from "../mediaArch/mediaProjection.js";
import { PROFILE_MEDIA_RENDITIONS, projectStoredProfileMediaForCompatibility } from "./channelHub/profile/profileMedia.js";
import { foundingAtFor } from "./founding/foundingProjection.js";
import { inviteTokenHash } from "../roraArch/contracts/inviteToken.js";
import {filterContactContent} from "../roraArch/services/contactBoundary.js";
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared core (with mixed helpers)
// Policy: 3,460-line data layer. Most helpers are honest shared core; some post helpers are Phase-3-owned because they read/write the contaminated post-creation default. No Phase 1 extraction.
// Future-phase repair: Phase 3 (feed/post isolation) — post helpers and the post-creation contract; Phase 7 (main-system) — any instance-aware data shape evolutions.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { createRequire } from "module";
import { supabase } from "../shared/db.js";
import { signalVersePostStats } from "../realtimeArch/verseStatsSignal.js";
import * as sharedModels from "../shared/sharedModels.js";
import { moderateVerseProfile } from "../moderationArch/moderationHooks.js";
import { logger } from "../shared/logger.js";
import { selectVerseBoundSubaccountIds } from "./services/channelHubChatAuthority.js";
import { TERMINAL_STATUS_IN_LIST } from "./lifecycle/verseLifecycleStatus.js";
import { emitLookIntoThreadChanged } from "../realtimeArch/realtimeEmit.js";
import { effectiveBuilderSurface } from "./shared/verseOwnerSurface.js";
import { outreachDraftGuard } from "./outreach/outreachDraftGuardInstance.js";
import { randomUUID } from "node:crypto";
import { withDeliveryOrder } from "./shared/messageDeliveryOrder.js";
import {
  activityPreviewFields,
  messageColumns,
  mutationArguments,
  openActivityRow,
  openActivityRows,
  openMessageRow,
  openMessageRows,
  openThreadRow,
  previewOf,
  protectedConversationsMode,
  threadPreviewColumns,
} from "../roraArch/contracts/protectedConversations.js";

const requireCjs = createRequire(import.meta.url);
const recipeCreationPolicy = requireCjs("./templateCompiler/recipeCreationPolicy.cjs");

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SETTINGS_TABLE = "verse_user_settings";

function isUuid(x) {
  return typeof x === "string" && UUID_RE.test(x);
}

function isValidUserId(x) {
  return typeof x === "number" && Number.isInteger(x) && x > 0;
}

function assertOk(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Simple deep merge:
// - objects merge recursively
// - arrays are replaced (not merged)
// - primitives overwrite
function deepMerge(base, patch) {
  if (patch === null || patch === undefined) return base;

  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

  if (!isObj(base) || !isObj(patch)) {
    // arrays/primitives: replace
    return patch;
  }

  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    out[k] = deepMerge(base[k], v);
  }
  return out;
}

function getAtPath(obj, pathArr) {
  let cur = obj;
  for (const key of pathArr) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[key];
  }
  return cur;
}

function setAtPath(obj, pathArr, value) {
  const out = Array.isArray(obj) ? obj.slice() : { ...(obj || {}) };
  let cur = out;

  for (let i = 0; i < pathArr.length; i++) {
    const key = pathArr[i];
    const isLast = i === pathArr.length - 1;

    if (isLast) {
      cur[key] = value;
    } else {
      const next = cur[key];
      cur[key] = typeof next === "object" && next !== null ? (Array.isArray(next) ? next.slice() : { ...next }) : {};
      cur = cur[key];
    }
  }
  return out;
}

function deleteAtPath(obj, pathArr) {
  if (!obj || typeof obj !== "object") return obj;
  if (pathArr.length === 0) return obj;

  const out = Array.isArray(obj) ? obj.slice() : { ...obj };
  let cur = out;

  for (let i = 0; i < pathArr.length - 1; i++) {
    const key = pathArr[i];
    const next = cur[key];
    if (!next || typeof next !== "object") return out; // nothing to delete
    cur[key] = Array.isArray(next) ? next.slice() : { ...next };
    cur = cur[key];
  }

  delete cur[pathArr[pathArr.length - 1]];
  return out;
}

function _isObj(x) {
  return x && typeof x === "object" && !Array.isArray(x);
}

function _safeJson(x) {
  if (_isObj(x)) return x;
  if (typeof x === "string") {
    try { return JSON.parse(x); } catch { return {}; }
  }
  return {};
}


function _boardPickFirstMediaUrl(media) {
  if (!media) return null;

  let m = media;

  // Sometimes media is stored as JSON string
  if (typeof m === "string") {
    const s = m.trim();
    if (!s) return null;

    // plain URL string
    if (/^(https?:)?\/\//i.test(s) || s.startsWith("/")) return s;

    try {
      m = JSON.parse(s);
    } catch {
      return s; // fallback if it is some relative path-ish string
    }
  }

  if (Array.isArray(m)) {
    const first = m[0];
    if (!first) return null;
    if (typeof first === "string") return first;
    if (typeof first === "object") {
      return (
        first.publicUrl ||
        first.url ||
        first.src ||
        first.path ||
        first.mediaUrl ||
        null
      );
    }
    return null;
  }

  if (typeof m === "object") {
    return m.publicUrl || m.url || m.src || m.path || m.mediaUrl || null;
  }

  return null;
}

function _boardGetDisplayImageUrl(boardRow) {
  if (!boardRow || typeof boardRow !== "object") return null;
  return (
    boardRow.displayImageUrl ||
    boardRow.display_image_url ||
    boardRow.coverImageUrl ||
    boardRow.cover_image_url ||
    boardRow.coverUrl ||
    boardRow.cover_url ||
    null
  );
}

function _normalizeMediaArray(media) {
  if (!media) return [];
  let m = media;
  if (typeof m === "string") {
    const s = m.trim();
    if (!s) return [];
    if (/^(https?:)?\/\//i.test(s) || s.startsWith("/")) return [{ url: s, type: "image" }];
    try { m = JSON.parse(s); } catch { return [{ url: s, type: "image" }]; }
  }
  if (!Array.isArray(m)) {
    if (typeof m === "object") {
      const url = m.publicUrl || m.url || m.src || m.path || m.mediaUrl || null;
      return url ? [{ url, type: m.kind || m.type || "image" }] : [];
    }
    return [];
  }
  return m.map((entry) => {
    if (typeof entry === "string") return { url: entry, type: "image" };
    if (!entry || typeof entry !== "object") return null;
    const url = entry.publicUrl || entry.url || entry.src || entry.path || entry.mediaUrl || null;
    return url ? { url, type: entry.kind || entry.type || "image", alt: entry.alt || "" } : null;
  }).filter(Boolean);
}

function _boardPostToItem(postRow) {
  if (!postRow) return null;
  return {
    id: postRow.id,
    kind: "post",
    caption: postRow.text_content ?? postRow.caption ?? "",
    mediaUrl: _boardPickFirstMediaUrl(postRow.media),
    media: _normalizeMediaArray(postRow.media),
    likeCount: postRow.like_count ?? 0,
    commentCount: postRow.comment_count ?? 0,
    viewCount: postRow.view_count ?? 0,
    saveCount: postRow.save_count ?? 0,
    createdAt: postRow.created_at ?? null,
    subAccId: postRow.verse_subaccount_id ?? null,
  };
}

async function _boardGetOwnedBoardOrThrow({ boardId, ownerSubAccId, verseType }) {
  const q = await supabase
    .from("verse_boards")
    .select("*")
    .eq("id", boardId)
    .maybeSingle();

  assertOk(!q.error, `verse_boards.select.one: ${q.error?.message}`);

  const board = q.data || null;
  if (!board) {
    const e = new Error("Board not found");
    e.status = 404;
    throw e;
  }
  if (board.subaccount_id !== ownerSubAccId) {
    const e = new Error("You do not own this board");
    e.status = 403;
    throw e;
  }
  if (String(board.verse_type) !== String(verseType)) {
    const e = new Error("Board verse mismatch");
    e.status = 400;
    throw e;
  }
  return board;
}

async function _boardFetchPostsByIds(postIds = []) {
  const ids = Array.from(new Set((postIds || []).filter(Boolean)));
  if (!ids.length) return new Map();

  const map = new Map();
  // Stay below PostgREST's row limit; a large board must not silently lose posts.
  for (let start = 0; start < ids.length; start += 400) {
    const q = await supabase.from("rora_posts")
      .select("id, verse_type, verse_subaccount_id, text_content, media, like_count, comment_count, view_count, save_count, created_at")
      .in("id", ids.slice(start, start + 400));
    assertOk(!q.error, `rora_posts.select.by_ids: ${q.error?.message}`);
    for (const row of q.data || []) map.set(row.id, row);
  }
  return map;
}

async function _syncPostSaveCount(postId) {
  const cq = await supabase
    .from("verse_board_items")
    .select("id", { count: "exact", head: true })
    .eq("post_id", postId);

  assertOk(!cq.error, `verse_board_items.count.post_saves: ${cq.error?.message}`);

  const nextCount = Math.max(0, Number(cq.count || 0));

  const uq = await supabase
    .from("rora_posts")
    .update({ save_count: nextCount })
    .eq("id", postId)
    .select("save_count")
    .maybeSingle();

  assertOk(!uq.error, `rora_posts.update.save_count: ${uq.error?.message}`);
  signalVersePostStats(postId);

  return Math.max(0, Number(uq.data?.save_count ?? nextCount));
}

export function extractVerseSettingsFromSubAccRow(subAccRow) {
  const row = subAccRow || {};
  const direct =
    row.settings ??
    row.verse_settings ??
    row.verseSettings ??
    null;

  if (direct != null) return _safeJson(direct);

  const acc = _safeJson(row.acc_settings);
  const nested =
    acc.settings ??
    acc.verse_settings ??
    acc.verseSettings ??
    null;

  return _safeJson(nested);
}

/**
 * Subaccount ids in this Verse whose owner has turned `discovery.discoverable`
 * off.
 *
 * Returned as an opt-OUT set rather than an allow-list on purpose: the setting
 * post-dates almost every stored row, so an allow-list built from present values
 * would read every untouched member as having declined, and the recommendation
 * pool would collapse to the handful who have opened settings since.
 *
 * One query for the whole Verse — the alternative is a settings read per
 * candidate inside the population scan.
 */
export async function listNonDiscoverableSubAccIds({ verseType }) {
  const vt = String(verseType || "aesthetics");
  const { data: settingRows, error } = await supabase
    .from("verse_user_settings")
    .select("user_id, settings")
    .eq("verse_type", vt);
  if (error || !Array.isArray(settingRows)) return new Set();

  const optedOutUserIds = settingRows
    .filter((r) => r?.settings?.discovery?.discoverable === false)
    .map((r) => r.user_id);
  if (!optedOutUserIds.length) return new Set();

  const { data: accounts } = await supabase
    .from("subaccounts")
    .select("id")
    .eq("versetype", vt)
    .in("user_id", optedOutUserIds);

  return new Set((accounts || []).map((a) => String(a.id)));
}

export async function getVerseSettingsForSubAccId({ subAccId, verseType }) {
  const row = await fetchSubAccountById({ subAccId });
  if (!row) return null;
  if (verseType && String(row.versetype) !== String(verseType)) return null;

  const vt = String(verseType || row.versetype || "aesthetics");
  const defaults = DEFAULTS_BY_VERSE_TYPE[vt] || {};
  const legacy = extractVerseSettingsFromSubAccRow(row);

  // Self-verse settings remain subaccount-scoped until the dedicated
  // control-plane/schema work lands. The shared settings table is keyed only
  // by (user_id, verse_type), so it cannot disambiguate multiple self-verse
  // memberships safely.
  if (vt === "self-verse") {
    return deepMerge(defaults, legacy || {});
  }

  // Prefer the canonical settings table when user_id is available.
  if (isValidUserId(row.user_id)) {
    try {
      return await getVerseSettings({
        userId: row.user_id,
        verseType: vt,
        defaults,
      });
    } catch (_) {
      // Fall back to legacy nested settings below.
    }
  }

  return deepMerge(defaults, legacy || {});
}


//MAIN MODEL FUNCTONS
export async function fetchVersePayload(verseId) {
  const { data, error } = await supabase
    .from("verses")
    .select("compiled_payload")
    .eq("verse_id", verseId)
    .single();

  if (error) throw error;
  return data.compiled_payload;
}

/**
 * Fetch a user's sub-account for a given verse type.
 *
 * Mode 1 (legacy — verseId absent): Query verse_sub_accounts by (user_id, versetype).
 *   Returns the full row or null.
 *
 * Mode 2 (verseId present): Query verse_memberships first.
 *   If active membership found with subaccount_id → load subaccount by id → return { ...subaccount, membership }.
 *   If active membership found without subaccount_id → fallback to Mode 1 → return { ...subaccount, membership }.
 *   If no active membership → return null.
 *
 * @param {number} userId - The user's ID
 * @param {string} verseType - The verse type key (e.g. "aesthetics")
 * @param {number} [verseId] - Optional verse instance ID for membership-aware lookup
 * @returns {object|null} The full verse_sub_accounts row (optionally with .membership), or null
 */
export async function fetchSubAccountUser(userId, verseType, verseId) {
  const rawVerseType = String(verseType || "").trim().toLowerCase();
  const normalizedVerseType = rawVerseType === "aesthetic"
    ? "aesthetics"
    : rawVerseType;

  // Mode 1: legacy — no verseId.
  //
  // This path is only safe for predefined verseTypes (aesthetics/anime/tech/
  // car), where a user holds exactly one subaccount per type. Self-verses all
  // share the base template versetype (e.g. "aesthetic_club"), so a single
  // user accumulates one subaccount PER self-verse instance under the same
  // versetype. A versetype-only lookup then matches many rows and the former
  // `.maybeSingle()` threw PGRST116 ("multiple rows"), 500-ing every legacy
  // caller. Worse, even if it picked one, it could resolve a *different*
  // verse instance's subaccount (a strict-instance truth violation, same
  // concern as the Phase 10B fence in Mode 2).
  //
  // So: return the row only when the lookup is unambiguous (one match, the
  // predefined case). On multiple matches, refuse — the caller must pass a
  // verseId and go through Mode 2. Never throw; never guess an instance.
  if (verseId == null) {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("*")
      .eq("user_id", userId)
      .eq("versetype", normalizedVerseType);

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 1) return withoutCachedDmReadPositions(rows[0]);
    if (rows.length === 0) return null;

    logger.warn(
      { userId, versetype: normalizedVerseType, matches: rows.length },
      "fetchSubAccountUser Mode-1: ambiguous versetype-only lookup (multiple self-verse subaccounts); refusing to guess an instance — caller must pass verseId (Mode 2)"
    );
    return null;
  }

  // Mode 2: membership-aware lookup
  const { data: membership, error: memErr } = await supabase
    .from("verse_memberships")
    .select("*")
    .eq("user_id", userId)
    .eq("verse_id", verseId)
    .eq("status", "active")
    .maybeSingle();

  if (memErr) throw memErr;
  if (!membership) return null;

  // Load subaccount — prefer membership.subaccount_id.
  //
  // PHASE-10B: the legacy versetype-keyed fallback that ran when
  // `membership.subaccount_id` was null has been removed for
  // self-verse paths. For two self-verses sharing a template, that
  // fallback was a strict-instance truth violation: it could resolve
  // a subaccount belonging to a *different* verse instance. The
  // membership row is the canonical link; if it is missing the
  // subaccount id, the only honest answer is "no subaccount yet".
  let subAcc = null;
  if (membership.subaccount_id) {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("*")
      .eq("id", membership.subaccount_id)
      .maybeSingle();
    if (error) throw error;
    subAcc = data;
  } else {
    logger.warn(
      { userId, verseType, verseId, membershipId: membership.id },
      "fetchSubAccountUser Mode-2: membership has no subaccount_id; refusing versetype-keyed fallback (Phase 10B fence)"
    );
  }

  if (!subAcc) return null;

  return withoutCachedDmReadPositions({ ...subAcc, membership });
}

export async function resolveVerseIdByName(verseName) {
  const rawName = String(verseName || "").trim();
  const lookupName = rawName.toLowerCase() === "aesthetic" ? "aesthetics" : rawName;
  // A3: slug resolution is a ROUTING path — an archived or discarded Verse must
  // not resolve to an id. This is distinct from `fetchVerseBySlug`, which answers
  // "is this slug taken" for uniqueness and must therefore still see terminal
  // rows (their slugs remain reserved).
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id")
    .eq("slug", lookupName)
    .not("status", "in", TERMINAL_STATUS_IN_LIST)
    .single();

  if (error) {
    logger.error({ err: error, context: "resolveVerseIdByName" }, "Failed to resolve verse ID by name");
    throw error;
  }

  return data.verse_id;
}

export async function upload(media, hashtags, tweet, type, userId) {
  return await sharedModels.upload(media, hashtags, tweet, type, userId);
}

export async function getVersePostsForSubaccount(userId, verseSubaccountId) {
  const { data, error } = await supabase.rpc(
    "all_verse_posts_with_users_and_likes",
    {
      p_user_id: userId,
      p_verse_subaccount_id: verseSubaccountId
    }
  );

  if (error) throw error;
  return data;
}

export async function toggleLike({ postId, userId }) {
  return await sharedModels.toggleLike({
    postId: String(postId),
    userId: String(userId),
  });
}

// PLATFORM-SWEEP 2.2.8: an idempotent like that can never become an unlike (migration 48), for the seed-event route.
export async function ensurePostLike({ postId, userId }) {
  const { data, error } = await supabase.rpc("ensure_post_like_v1", {
    p_post_id: Number(postId),
    p_user_id: Number(userId),
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { liked: row?.liked === true, inserted: row?.inserted === true };
}

export async function hasUserLikedPost(postId, userId) {
  const { data, error } = await supabase
    .from("rora_post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", userId)
    .limit(1);

  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

export async function getInteractionsForPost({ postId, scope = "verse", verseType = null, verseId = null }) {
  return sharedModels.getInteractionsForPost({ postId: String(postId), scope, verseType, verseId });
}

export async function createInteraction({ postId, userId, text, parent_comment_id, scope = "verse", verseType = null, verseId = null }) {
  return sharedModels.createInteraction({
    postId: String(postId),
    userId: String(userId),
    text,
    parent_comment_id: parent_comment_id == null ? null : String(parent_comment_id),
    scope,
    verseType,
    verseId,
  });
}

export async function updateAccSettingsForUserVerse(userId, verseType, nextAccSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: nextAccSettings })
    .eq("user_id", userId)
    .eq("versetype", verseType)
    .select("*")
    .single();

  if (error) throw error;
  return withoutCachedDmReadPositions(data);
}

export async function updateAccSettingsForSubAccId(subAccId, accSettings) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: accSettings })
    .eq("id", subAccId)
    .select("*")
    .single(); // <- important

  if (error) throw error;
  return withoutCachedDmReadPositions(data);
}

export async function updateProfileDataForSubAccId(
  subAccId,
  profileDataPatch = {},
  { verseId = null, userId = null } = {},
) {
  const existing = await fetchSubAccountById({ subAccId });
  assertOk(!!existing, "updateProfileDataForSubAccId: subaccount not found");

  const hasAuthorityScope = verseId != null || userId != null;
  if (verseId != null && Number(existing.verse_id) !== Number(verseId)) return null;
  if (userId != null && Number(existing.user_id) !== Number(userId)) return null;

  const currentProfileData = _safeJson(existing.profiledata) || {};
  const nextProfileData = deepMerge(currentProfileData, _safeJson(profileDataPatch) || {});

  let query = supabase
    .from("verse_sub_accounts")
    .update({ profiledata: nextProfileData })
    .eq("id", subAccId);
  if (verseId != null) query = query.eq("verse_id", verseId);
  if (userId != null) query = query.eq("user_id", userId);
  query = query.select("*");
  const { data, error } = hasAuthorityScope
    ? await query.maybeSingle()
    : await query.single();

  if (error) throw error;
  if (!data) return null;

  // Fire-and-forget: moderation check on verse profile content. blueprint
  // §7 + §13.1 — text moderation covers displayName + bio + link labels +
  // link URLs; media moderation covers pfp + banner. The hook itself
  // logs its own failures via logger.error and never throws to the caller,
  // so a moderation outage cannot block a profile save.
  const pd = data.profiledata || {};
  const linksList = Array.isArray(pd.links) ? pd.links : [];
  const linkLabels = linksList.map((l) => (l && typeof l.label === "string") ? l.label : "").filter(Boolean);
  const linkUrls   = linksList.map((l) => (l && typeof l.url   === "string") ? l.url   : "").filter(Boolean);
  const textParts = [pd.displayName, pd.bio, ...linkLabels, ...linkUrls].filter(Boolean);
  const mediaPayload = [pd.pfp, pd.banner, pd.avatarUrl]
    .filter((v) => typeof v === "string" && v.trim().length);
  moderateVerseProfile({
    userId: data.user_id,
    subaccountId: data.id,
    verseType: data.versetype,
    verseId: data.verse_id ?? null,
    textPayload: textParts.length ? textParts.join(" ") : "",
    mediaPayload: mediaPayload.length ? mediaPayload : null,
    metadataSnapshot: pd,
  }).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

  return withoutCachedDmReadPositions(data);
}

export async function isUsernameTakenInVerseSubaccounts({
  verseType,
  username,
  excludeSubAccId = null,
}) {
  let query = supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("versetype", verseType)
    .filter("profiledata->>username", "ilike", username)
    .limit(1);

  if (excludeSubAccId != null) {
    query = query.neq("id", excludeSubAccId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return !!data;
}


export async function createDmThreadRow({ verseType, isGroup, title, createdBySubAccId }) {
  const { data, error } = await supabase
    .from("dm_threads")
    .insert({
      verse_type: verseType,
      is_group: !!isGroup,
      title: title || null,
      created_by_subaccount_id: createdBySubAccId,
    })
    .select("*")
    .single();

  if (error) throw error;
  return openThreadRow({ row: data });
}

export async function addDmMembers({ threadId, subAccIds }) {
  const rows = (subAccIds || []).map((id) => ({
    thread_id: threadId,
    subaccount_id: id,
  }));

  const { error } = await supabase.from("dm_members").insert(rows);
  if (error) throw error;
  return true;
}

export async function removeDmMembers({ threadId, subAccIds }) {
  const ids = Array.from(new Set((subAccIds || []).filter((id) => id != null)));
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("dm_members")
    .delete()
    .eq("thread_id", threadId)
    .in("subaccount_id", ids)
    .select("subaccount_id");

  if (error) throw error;
  return (data || []).map((row) => row.subaccount_id);
}

export async function getDmMemberThreadIds({ subAccId }) {
  const { data, error } = await supabase
    .from("dm_members")
    .select("thread_id")
    .eq("subaccount_id", subAccId);

  if (error) throw error;
  return (data || []).map((r) => r.thread_id);
}

export async function getDmMembershipsByThreadIds({ threadIds }) {
  const ids = Array.from(new Set((threadIds || []).filter((id) => id != null)));
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("dm_members")
    .select("thread_id, subaccount_id, last_read_at")
    .in("thread_id", ids);

  if (error) throw error;
  return data || [];
}

async function getUnreadDmCountsByThread({ threadIds, memberships, selfSubAccId }) {
  const ids = Array.from(new Set((threadIds || []).filter((id) => id != null)));
  if (!ids.length) return new Map();

  const selfId = String(selfSubAccId || "");
  const lastReadByThread = new Map(
    (memberships || [])
      .filter((row) => String(row?.subaccount_id || "") === selfId)
      .map((row) => [String(row.thread_id), row.last_read_at || null])
  );

  const minLastRead = Array.from(lastReadByThread.values()).filter(Boolean).sort()[0] || null;

  // Unread is counted in DELIVERY order (contract §3.2): a held message has no
  // `visible_at` and is not counted; a released one is compared by when it
  // became visible, so it is counted once even though it was submitted before
  // the recipient's last read.
  const { data, error } = await withDeliveryOrder((delivery) => {
    let q = supabase
      .from("dm_messages")
      .select(delivery ? "id, thread_id, created_at, visible_at" : "id, thread_id, created_at")
      .in("thread_id", ids)
      .neq("sender_subaccount_id", selfSubAccId);
    if (delivery) q = q.not("visible_at", "is", null);
    if (minLastRead) q = q.gt(delivery ? "visible_at" : "created_at", minLastRead);
    return q;
  });
  if (error) throw error;

  const self = await fetchSubAccountById({subAccId:selfSubAccId});
  if (!self?.user_id) throw Object.assign(new Error("Contact authority unavailable"), {code:"contact_authority_unavailable"});
  const visible = await filterContactContent(data || [], self.user_id, "verse_dm_message");
  const unreadByThread = new Map();
  for (const row of visible) {
    const tid = String(row.thread_id);
    const lastReadAt = lastReadByThread.get(tid);
    const deliveredAt = row.visible_at || row.created_at || "";
    // String comparison keeps PostgREST's microseconds (a Date would drop them).
    if (lastReadAt && String(deliveredAt) <= String(lastReadAt)) continue;
    unreadByThread.set(tid, Number(unreadByThread.get(tid) || 0) + 1);
  }

  return unreadByThread;
}

export async function getDmThreadsByIds({ threadIds, verseType, selfSubAccId }) {
  if (!threadIds?.length) return [];

  // 1) threads
  const { data: threads, error: tErr } = await supabase
    .from("dm_threads")
    .select("*")
    .in("id", threadIds)
    .eq("verse_type", verseType)
    .order("updated_at", { ascending: false });

  if (tErr) throw tErr;
  if (!threads?.length) return [];

  const memberships = await getDmMembershipsByThreadIds({ threadIds });
  const memberIds = Array.from(
    new Set((memberships || []).map((row) => row?.subaccount_id).filter((id) => id != null))
  );
  const memberSubs = await fetchSubAccountsByIds({ subAccIds: memberIds, verseType });
  const subById = new Map((memberSubs || []).map((sub) => [String(sub.id), sub]));
  const unreadByThread = await getUnreadDmCountsByThread({
    threadIds,
    memberships,
    selfSubAccId,
  });

  const selfUserId = subById.get(String(selfSubAccId))?.user_id;
  if (!selfUserId) throw Object.assign(new Error("Contact authority unavailable"), {code:"contact_authority_unavailable"});
  const blocked = new Set(selfUserId ? [...(await getBlockedUserIds(selfUserId)), ...(await getBlockedByUserIds(selfUserId))].map(Number) : []);
  return (threads || []).map((row) => {
    // Opened before the masking below, so a blocked sender's preview is
    // nulled as readable text and no envelope survives on the thread.
    const t = openThreadRow({ row });
    const members = (memberships || [])
      .filter((row) => String(row.thread_id) === String(t.id))
      .map((row) => {
        const sub = subById.get(String(row.subaccount_id));
        return {
          id: row.subaccount_id,
          userId: sub?.user_id ?? null,
          versetype: sub?.versetype || verseType,
          profiledata: sub?.profiledata || {},
          // `other` and `others` reuse these entries; never disclose a peer's
          // raw position through any of the three thread representations.
          ...(String(row.subaccount_id) === String(selfSubAccId)
            ? { lastReadAt: row.last_read_at || null }
            : {}),
        };
      });

    const others = members.filter((member) => String(member.id) !== String(selfSubAccId));

    return {
      ...t,
      ...(blocked.has(Number(subById.get(String(t.last_sender_subaccount_id))?.user_id)) ? {last_message_text:null,last_message_at:null} : {}),
      createdBySubaccountId: t.created_by_subaccount_id ?? null,
      unreadCount: Number(unreadByThread.get(String(t.id)) || 0),
      other: others[0] || null,
      others,
      members,
    };
  });
}

export async function getDmThreadById({ threadId, verseType, selfSubAccId }) {
  const rows = await getDmThreadsByIds({
    threadIds: [threadId],
    verseType,
    selfSubAccId,
  });
  return rows?.[0] || null;
}


export async function isSubAccMemberOfThread({ threadId, subAccId }) {
  const { data, error } = await supabase
    .from("dm_members")
    .select("thread_id")
    .eq("thread_id", threadId)
    .eq("subaccount_id", subAccId)
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

export async function getDmMessages({ threadId, limit = 50, before }) {
  let q = supabase
    .from("dm_messages")
    .select(`
      id,
      thread_id,
      sender_subaccount_id,
      content,
      content_enc,
      media_url,
      media_type,
      media_storage_provider,
      media_storage_bucket,
      media_storage_object_key,
      attachments,
      provider_gif,
      reply_to_message_id,
      created_at,
      edited_at,
      sender:verse_sub_accounts!dm_messages_sender_subaccount_id_fkey (
        id,
        profiledata
      )
    `)
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) throw error;
  return openMessageRows({ table: "dm_messages", rows: data || [] });
}

export async function insertDmMessage({
  threadId,
  senderSubAccId,
  content,
  mediaUrl,
  mediaType,
  mediaStorageProvider = null,
  mediaStorageBucket = null,
  mediaStorageObjectKey = null,
  replyToMessageId,
  // Every file of the message, in one insert, so the admission trigger sees
  // the whole subject (Look Into used to write these in a second UPDATE after
  // the moderation hook had already run on the primary file alone).
  attachments = null,
  // Contract §3.3: the insert-hold admission. When present the DB trigger
  // materialises the hold in this insert's transaction and no recipient
  // effect may follow until release.
  mediaAdmission = null,
  // REFINEMENT List 01 S4 (L1): a server-resolved GIPHY reference (lookIntoService). Not admitted media.
  providerGif = null,
}) {
  // The envelope is bound to the row id, so the id is chosen here rather
  // than by the database default.
  const id = randomUUID();
  const { data, error } = await supabase
    .from("dm_messages")
    .insert({
      id,
      thread_id: threadId,
      sender_subaccount_id: senderSubAccId,
      ...messageColumns({ table: "dm_messages", id, text: content }),
      media_url: mediaUrl ?? null,
      media_type: mediaType ?? null,
      media_storage_provider: mediaStorageProvider,
      media_storage_bucket: mediaStorageBucket,
      media_storage_object_key: mediaStorageObjectKey,
      reply_to_message_id: replyToMessageId ?? null,
      // Keys only when set: a text-only message writes exactly the columns it
      // always did.
      ...(Array.isArray(attachments) && attachments.length ? { attachments } : {}),
      ...(mediaAdmission ? { media_admission: mediaAdmission } : {}),
      ...(providerGif ? { provider_gif: providerGif } : {}),
    })
    .select("*")
    .single();

  if (error) throw error;
  // A doorbell, not the row: the client refetches incrementally from its cursor
  // and that path applies the Verse-bound sender projection a raw row would not.
  // A held submission rings nothing: the release outbox rings it exactly once
  // (verseArch/services/mediaReleaseEffects.js).
  if (!mediaAdmission || mediaAdmission.state === "released") emitLookIntoThreadChanged({ threadId });
  return openMessageRow({ table: "dm_messages", row: data });
}

export async function getDmMessageForMutation({ messageId, threadId }) {
  const { data, error } = await supabase
    .from("dm_messages")
    .select("id, thread_id, sender_subaccount_id, content, content_enc, media_url, media_type, media_storage_provider, media_storage_bucket, media_storage_object_key, attachments, provider_gif, reply_to_message_id, created_at, edited_at")
    .eq("id", String(messageId))
    .eq("thread_id", String(threadId))
    .maybeSingle();
  if (error) throw error;
  return data ? openMessageRow({ table: "dm_messages", row: data }) : null;
}

export async function mutateOwnedDmMessage({ messageId, senderSubAccId, operation, content = null }) {
  const op = String(operation);
  // The function trims the readable text before it validates and stores it;
  // the envelope has to carry that same text, so the trim happens here too.
  const text = content == null ? "" : String(content).trim();
  const { data, error } = await supabase.rpc("mutate_owned_dm_message_v1", {
    p_message_id: String(messageId),
    p_sender_subaccount_id: Number(senderSubAccId),
    p_operation: op,
    ...(op === "edit"
      ? mutationArguments({ table: "dm_messages", id: messageId, text })
      : { p_content: null, p_content_enc: null }),
  });
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] || null : data || null;
  if (!semantic?.result) return semantic;

  // The function derives the thread preview only while the latest body is
  // readable in the database. Once bodies are sealed it clears the preview
  // and hands back `latest` so the application — the only holder of a key —
  // writes the preview itself. `latest` is a hint for that step, not part of
  // the message the caller gets back.
  const { latest, ...message } = semantic.result;
  const result = openMessageRow({ table: "dm_messages", row: message });
  if (latest && protectedConversationsMode() !== "off") {
    const opened = openMessageRow({ table: "dm_messages", row: latest });
    await touchDmThreadPreview({
      threadId: result.thread_id,
      // The same rule the function applies while bodies are readable: a media
      // URL or a marker previews as "[media]", anything else as its text.
      lastMessageText: previewOf({ text: opened.content, hasMedia: !!opened.media_url }),
      lastSenderSubAccId: opened.sender_subaccount_id,
      lastMessageAt: opened.created_at,
    });
  }
  return { ...semantic, result };
}

export async function touchDmThread({ threadId, lastMessageText, lastSenderSubAccId }) {
  const { data, error } = await supabase
    .from("dm_threads")
    .update({
      updated_at: new Date().toISOString(),
      ...threadPreviewColumns({ threadId, text: lastMessageText }),
      last_message_at: new Date().toISOString(),
      last_sender_subaccount_id: lastSenderSubAccId ?? null,
    })
    .eq("id", threadId)
    .select("*")
    .single();

  if (error) throw error;
  return openThreadRow({ row: data });
}

// The preview after an owned mutation: the function that ran it cannot read
// a sealed body, so the application supplies the text it opened.
// `last_message_at` belongs to the message the preview describes, not to
// the moment of writing, which is why it is taken from the caller.
export async function touchDmThreadPreview({ threadId, lastMessageText, lastSenderSubAccId, lastMessageAt = null }) {
  const patch = {
    updated_at: new Date().toISOString(),
    ...threadPreviewColumns({ threadId, text: lastMessageText }),
    last_sender_subaccount_id: lastSenderSubAccId ?? null,
  };
  if (lastMessageAt) patch.last_message_at = lastMessageAt;
  const { data, error } = await supabase
    .from("dm_threads")
    .update(patch)
    .eq("id", threadId)
    .select("*")
    .single();

  if (error) throw error;
  return openThreadRow({ row: data });
}

export async function searchSubAccounts({ verseType, query, limit = 8, excludeUserId }) {
  const qRaw = String(query || "").trim();
  const q = qRaw.replace(/[%_,]/g, ""); 

  if (!q) return [];

  let qb = supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, acc_settings")
    .eq("versetype", verseType);

  if (excludeUserId) qb = qb.neq("user_id", excludeUserId);

  const { data, error } = await qb
    .or(
      [
        `profiledata->>username.ilike.${q}%`,
        `profiledata->>name.ilike.${q}%`,
      ].join(",")
    )
    .limit(limit);

  if (error) throw error;
  return (data || []).map(withoutCachedDmReadPositions);
}


export async function fetchSubAccountById({ subAccId }) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("id", subAccId)
    .maybeSingle();

  if (error) throw error;
  return withoutCachedDmReadPositions(data);
}

export async function findDirectDmThreadIdBetweenRpc({ verseType, meSubAccId, targetSubAccId }) {
  if (!verseType || !meSubAccId || !targetSubAccId) return null;

  const { data, error } = await supabase.rpc("find_direct_dm_thread_id", {
    p_verse_type: verseType,
    p_me_subaccount_id: Number(meSubAccId),     // or BigInt -> Number if safe in your range
    p_target_subaccount_id: Number(targetSubAccId),
  });

  if (error) throw error;

  return data || null; // `data` is a text thread id or null
}

export async function deleteDmMessagesByThreadId({ threadId }) {
  const { error } = await supabase
    .from("dm_messages")
    .delete()
    .eq("thread_id", threadId);

  if (error) throw error;
  return true;
}

export async function deleteDmThreadRow({ threadId }) {
  const { error } = await supabase
    .from("dm_threads")
    .delete()
    .eq("id", threadId);

  if (error) throw error;
  return true;
}

export async function hardDeleteDmThread({ threadId }) {
  await deleteDmMessagesByThreadId({ threadId });
  const { error } = await supabase.from("dm_members").delete().eq("thread_id", threadId);
  if (error) throw error;
  await deleteDmThreadRow({ threadId });
  return true;
}

export async function getChatPresenceRow({ verseType, channelKey, subAccId }) {
  const { data, error } = await supabase
    .from("verse_chat_presence")
    .select("verse_type, channel_key, subaccount_id, last_seen_at")
    .eq("verse_type", verseType)
    .eq("channel_key", channelKey)
    .eq("subaccount_id", subAccId)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function getLatestRoomMessage({
  verseType,
  channelKey,
  roomId = null,
  channelId = null,
  roomOnly = false,
  senderSubaccountIds = null,
}) {
  if (Array.isArray(senderSubaccountIds) && senderSubaccountIds.length === 0) return null;
  // The room preview is the newest DELIVERED message: a held submission is
  // never previewed (contract §3.3), and a released one previews from when it
  // became visible.
  const { data, error } = await withDeliveryOrder((delivery) => {
    let query = supabase
      .from("verse_chat_messages")
      .select(`
        id,
        verse_type,
        channel_key,
        sender_subaccount_id,
        content,
        content_enc,
        reply_to_message_id,
        media_url,
        media_type,
        media_storage_provider,
        media_storage_bucket,
        media_storage_object_key,
        created_at,
        edited_at,
        sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
          id,
          profiledata
        )
      `)
      .eq("verse_type", verseType)
      .eq("channel_key", channelKey);

    if (roomId != null) query = query.eq("room_id", roomId);
    if (channelId != null) query = query.eq("channel_id", channelId);
    else if (roomOnly) query = query.is("channel_id", null);
    if (Array.isArray(senderSubaccountIds)) query = query.in("sender_subaccount_id", senderSubaccountIds);
    if (delivery) query = query.not("visible_at", "is", null);

    return query
      .order(delivery ? "visible_at" : "created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
  });

  if (error) throw error;
  return data ? openMessageRow({ table: "verse_chat_messages", row: data }) : null;
}

export async function countUnreadRoomMessages({
  verseType,
  channelKey,
  selfSubAccId,
  after = null,
  roomId = null,
  channelId = null,
  roomOnly = false,
  senderSubaccountIds = null,
}) {
  if (Array.isArray(senderSubaccountIds) && senderSubaccountIds.length === 0) return 0;
  // Delivery order (contract §3.2): held rows are not unread, released rows
  // count from when they became visible.
  const { count, error } = await withDeliveryOrder((delivery) => {
    let q = supabase
      .from("verse_chat_messages")
      .select("id", { count: "exact", head: true })
      .eq("verse_type", verseType)
      .eq("channel_key", channelKey)
      .neq("sender_subaccount_id", selfSubAccId);

    if (roomId != null) q = q.eq("room_id", roomId);
    if (channelId != null) q = q.eq("channel_id", channelId);
    else if (roomOnly) q = q.is("channel_id", null);
    if (Array.isArray(senderSubaccountIds)) q = q.in("sender_subaccount_id", senderSubaccountIds);
    if (delivery) q = q.not("visible_at", "is", null);
    if (after) q = q.gt(delivery ? "visible_at" : "created_at", after);
    return q;
  });
  if (error) throw error;
  return Number(count || 0);
}

export async function getRoomMessages({ verseType, channelKey, limit = 50, before }) {
  let q = supabase
    .from("verse_chat_messages")
    .select(`
      id,
      verse_type,
      channel_key,
      sender_subaccount_id,
      content,
      content_enc,
      reply_to_message_id,
      media_url,
      media_type,
      media_storage_provider,
      media_storage_bucket,
      media_storage_object_key,
      created_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
        id,
        profiledata
      )
    `)
    .eq("verse_type", verseType)
    .eq("channel_key", channelKey)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) throw error;
  return openMessageRows({ table: "verse_chat_messages", rows: data || [] });
}

export async function sendRoomMessage({
  verseType,
  channelKey,
  senderSubAccId,
  content,
  replyToId = null,
  mediaUrl = null,
  mediaType = null,
  mediaStorageProvider = null,
  mediaStorageBucket = null,
  mediaStorageObjectKey = null,
  // Contract §3.3 insert-hold admission (see insertDmMessage).
  mediaAdmission = null,
  // CS6-ROOM-RETRY (migration 22): a keyed send's client_operation_id, client_request_hash and
  // replaces_message_id; empty for an ordinary send, which then writes exactly today's columns.
  operationColumns = {},
}) {
  // The envelope is bound to the row id, so the id is chosen here rather
  // than by the database default.
  const id = randomUUID();
  const { data, error } = await supabase
    .from("verse_chat_messages")
    .insert([{
      ...(operationColumns || {}),
      id,
      verse_type: verseType,
      channel_key: channelKey,
      sender_subaccount_id: senderSubAccId,
      ...messageColumns({ table: "verse_chat_messages", id, text: content }),
      reply_to_message_id: replyToId,
      media_url: mediaUrl,
      media_type: mediaType,
      media_storage_provider: mediaStorageProvider,
      media_storage_bucket: mediaStorageBucket,
      media_storage_object_key: mediaStorageObjectKey,
      ...(mediaAdmission ? { media_admission: mediaAdmission } : {}),
    }])
    .select(`
      id, verse_type, channel_key, sender_subaccount_id, content, content_enc, reply_to_message_id, media_url, media_type, media_storage_provider, media_storage_bucket, media_storage_object_key, created_at, edited_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (id, profiledata)
    `)
    .single();

  if (error) throw error;
  return openMessageRow({ table: "verse_chat_messages", row: data });
}

export async function upsertChatPresence({ verseType, channelKey, subAccId }) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("verse_chat_presence")
    .upsert(
      [
        {
          verse_type: verseType,
          channel_key: channelKey,
          subaccount_id: subAccId,
          last_seen_at: now,
        },
      ],
      { onConflict: "verse_type,channel_key,subaccount_id" }
    )
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getActiveChatMembers({ verseType, channelKey, windowSec = 60, limit = 50 }) {
  const cutoff = new Date(Date.now() - windowSec * 1000).toISOString();

  const { data: pres, error } = await supabase
    .from("verse_chat_presence")
    .select("subaccount_id,last_seen_at")
    .eq("verse_type", verseType)
    .eq("channel_key", channelKey)
    .gte("last_seen_at", cutoff)
    .order("last_seen_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  const ids = (pres || []).map((p) => p.subaccount_id);
  if (!ids.length) return [];

  const { data: subs, error: err2 } = await supabase
    .from("verse_sub_accounts")
    .select("id, versetype, profiledata, acc_settings")
    .in("id", ids);

  if (err2) throw err2;

  const byId = new Map((subs || []).map((s) => [s.id, s]));
  return (pres || [])
    .map((p) => {
      const s = byId.get(p.subaccount_id);
      return s ? { ...withoutCachedDmReadPositions(s), last_seen_at: p.last_seen_at } : null;
    })
    .filter(Boolean);
}

export async function getFeedUserProfile(subAccId, verseType) {
  const { data, error } = await supabase
    .from("verse_feed_user_profiles")
    .select("*")
    .eq("subaccount_id", subAccId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  if (data) {
    const { data: persona, error: personaError } = await supabase.from("verse_sub_accounts").select("user_id").eq("id", subAccId).maybeSingle();
    if (personaError) throw personaError;
    if (!persona) return null;
    const { data: allowed, error: gateError } = await supabase.rpc("account_learning_allowed", { p_user_id: persona.user_id, p_verse_type: verseType });
    if (gateError) throw gateError;
    if (!allowed) return null;
  }
  return data;
}

export async function upsertFeedUserProfile({ subAccId, verseType, tasteVec, lastTasteUpdateAt = null }) {
  const row = {
    subaccount_id: subAccId,
    verse_type: verseType,
    taste_vec: tasteVec,
    updated_at: new Date().toISOString(),
  };
  if (lastTasteUpdateAt) row.last_taste_update_at = lastTasteUpdateAt;

  const { data, error } = await supabase
    .from("verse_feed_user_profiles")
    .upsert(row, { onConflict: "subaccount_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function fetchSubAccountsByIds({ subAccIds = [], verseType = null }) {
  const ids = Array.from(new Set((subAccIds || []).filter((x) => x != null)));
  if (!ids.length) return [];

  let q = supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, acc_settings")
    .in("id", ids);

  if (verseType) q = q.eq("versetype", verseType);

  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(withoutCachedDmReadPositions);
}

export async function countFeedEventsForSubAcc({ subAccId, verseType, windowDays = null }) {
  let q = supabase
    .from("verse_feed_events")
    .select("id", { count: "exact", head: true })
    .eq("subaccount_id", subAccId)
    .eq("verse_type", verseType);

  if (windowDays != null && Number(windowDays) > 0) {
    const cutoff = new Date(Date.now() - (Number(windowDays) * 86400 * 1000)).toISOString();
    q = q.gte("created_at", cutoff);
  }

  const { count, error } = await q;
  if (error) throw error;
  return Number(count || 0);
}

export async function listRecentFeedEventsForSubAcc({
  subAccId,
  verseType,
  windowDays = 10,
  limit = 240,
  // 2.2.18a: page older events (strictly before this created_at), for the tracker's long-term core bootstrap.
  before = null,
}) {
  let q = supabase
    .from("verse_feed_events")
    .select("id, subaccount_id, verse_type, post_id, event_type, weight, meta, created_at")
    .eq("subaccount_id", subAccId)
    .eq("verse_type", verseType)
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(Number(limit) || 240, 1000)));
  if (before) q = q.lt("created_at", before);

  if (windowDays != null && Number(windowDays) > 0) {
    const cutoff = new Date(Date.now() - (Number(windowDays) * 86400 * 1000)).toISOString();
    q = q.gte("created_at", cutoff);
  }

  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function listSubAccountsByVerseType({ verseType, pageSize = 1000, maxRows = 5000 }) {
  const safeVerseType = String(verseType || "").trim();
  if (!safeVerseType) return [];

  const safePage = Math.max(50, Math.min(Number(pageSize) || 1000, 1000));
  const safeMax = Math.max(1, Math.min(Number(maxRows) || 5000, 20000));

  const rows = [];
  let from = 0;

  while (rows.length < safeMax) {
    const to = from + safePage - 1;
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, versetype, profiledata, acc_settings")
      .eq("versetype", safeVerseType)
      .order("id", { ascending: true })
      .range(from, to);

    if (error) throw error;
    const batch = Array.isArray(data) ? data : [];
    if (!batch.length) break;

    rows.push(...batch);
    if (batch.length < safePage) break;

    from += safePage;
    if (from >= safeMax) break;
  }

  return rows.slice(0, safeMax).map(withoutCachedDmReadPositions);
}

export async function listFeedUserProfilesByVerse({
  verseType,
  excludeSubAccId = null,
  limit = 220,
}) {
  let q = supabase
    .from("verse_feed_user_profiles")
    .select("subaccount_id, verse_type, taste_vec, updated_at")
    .eq("verse_type", verseType)
    .order("updated_at", { ascending: false })
    .limit(Math.max(1, Math.min(Number(limit) || 220, 500)));

  if (excludeSubAccId != null) q = q.neq("subaccount_id", excludeSubAccId);

  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

/**
 * Bounded candidate selection through `verse_feed_candidates_v1`.
 *
 * This is the replacement for the pool-plus-features shape: instead of pulling
 * every post and every 512-float embedding into Node and ranking there, the
 * database selects, filters, ranks and returns only the page. It never returns
 * an embedding column — those were the ~9.45 MB.
 *
 * The caller is still the visibility AUTHORITY. Everything this function
 * applies (moderation, and the predefined-path visibility predicate) is
 * deliberately no stricter than the Node pass, so the Node pass can only ever
 * remove rows, never need to add them back.
 *
 * @returns {Promise<Array<object>>} at most `limit` ranked, hydrated rows
 */
/**
 * Measure whether there is enough activity to claim a trend.
 *
 * Trending's floors are a product contract, not a query detail, so the numbers
 * are read here and judged by verseArch/shared/trendingContract.js. The actor
 * count matters as much as the post count: at the time of writing the entire
 * aesthetics corpus produced 206 events across 151 posts in 24 hours from ONE
 * actor, which is a person browsing rather than a trend, and no per-post
 * threshold can detect that.
 */
// ── Tracker snapshots ──────────────────────────────────────────────────────
//
// These replace read-modify-write of acc_settings as the tracker's persistence.
// The snapshot used to be written by spreading the WHOLE acc_settings document
// and putting it back, so two overlapping refreshes could drop each other's
// unrelated settings. Production telemetry showed clustered duplicate
// recomputations, so that race was live, not theoretical.

/**
 * Read a snapshot. Returns null when absent — the caller may then bootstrap
 * from the legacy acc_settings copy, which stays readable through the
 * migration.
 */
export async function readTrackerSnapshot({ subaccountId, verseType }) {
  const { data, error } = await supabase
    .from("verse_tracker_snapshots")
    .select("subaccount_id, verse_type, schema_version, engine_revision, revision, source_event_watermark, computed_at, status, payload")
    .eq("subaccount_id", subaccountId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

/**
 * Release 2.2.19 (U1): whether the account may learn at all (the database's own answer, account_learning_allowed, the
 * function its learning-write guard applies to verse_tracker_snapshots). When it may not, the guard drops a tracker
 * write without an error, so the tracker must know before it writes. Throws on a read error.
 */
export async function accountLearningAllowed({ userId, verseType = null }) {
  const { data, error } = await supabase.rpc("account_learning_allowed", { p_user_id: Number(userId), p_verse_type: verseType });
  if (error) throw error;
  return data === true;
}

/**
 * Write a snapshot under compare-and-swap.
 *
 * `expectedRevision` is the revision the caller READ. Pass null for a first
 * write. Returns null when the write was refused because someone else got there
 * first — a refused write is a normal outcome under coalescing, not an error,
 * and the caller should keep the snapshot it has rather than retrying blindly.
 */
export async function writeTrackerSnapshot({
  subaccountId,
  verseType,
  schemaVersion,
  engineRevision,
  status,
  payload,
  sourceEventWatermark = null,
  expectedRevision = null,
}) {
  const { data, error } = await supabase.rpc("verse_tracker_snapshot_put", {
    p_subaccount_id: subaccountId,
    p_verse_type: verseType,
    p_schema_version: schemaVersion,
    p_engine_revision: engineRevision,
    p_status: status,
    p_payload: payload,
    p_source_event_watermark: sourceEventWatermark,
    p_expected_revision: expectedRevision,
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row || null;
}

/**
 * Which snapshots need rebuilding. Returns ids and reasons only, never
 * payloads, so the sweep does not transfer the snapshots it is about to
 * replace.
 */
export async function listStaleTrackerSnapshots({
  verseType,
  engineRevision,
  staleBefore,
  limit = 25,
}) {
  const { data, error } = await supabase.rpc("verse_tracker_stale_snapshots", {
    p_verse_type: verseType,
    p_engine_revision: engineRevision,
    p_stale_before: staleBefore,
    p_limit: limit,
  });
  if (error) throw error;
  return data || [];
}

export async function getTrendingSupply({ verseType, windowHours = 168 }) {
  const since = new Date(Date.now() - windowHours * 3600 * 1000).toISOString();

  const [events, impressions] = await Promise.all([
    supabase
      .from("verse_feed_events")
      .select("post_id, subaccount_id")
      .eq("verse_type", verseType)
      .gte("created_at", since)
      .limit(5000),
    supabase
      .from("verse_feed_impressions")
      .select("id", { count: "exact", head: true })
      .gte("shown_at", since),
  ]);

  if (events.error) throw events.error;

  const rows = events.data || [];
  return {
    eligiblePosts: new Set(rows.map((r) => String(r.post_id)).filter(Boolean)).size,
    distinctActors: new Set(rows.map((r) => String(r.subaccount_id)).filter(Boolean)).size,
    impressionsInWindow: Number(impressions.count || 0),
    events: rows.length,
    windowHours,
  };
}

export async function fetchFeedCandidates({
  userId,
  subaccountId,
  verseType,
  mode = "for_you",
  verseId = null,
  limit = 30,
  candidateBudget = 200,
  queryEmbedding = null,
  seedKey = null,
  seedPostId = null,
  excludeIds = null,
  cursorScore = null,
  cursorId = null,
  minScore = null,
  windowHours = 168,
  halfLifeHours = 48,
  followedSubaccountIds = null,
  contentFamily = null,
}) {
  const { data, error } = await supabase.rpc("verse_feed_candidates_v1", {
    p_user_id: userId,
    p_subaccount_id: subaccountId,
    p_verse_type: verseType,
    p_mode: mode,
    p_verse_id: verseId == null ? null : String(verseId),
    p_limit: limit,
    p_candidate_budget: candidateBudget,
    // pgvector accepts its text literal form over PostgREST.
    p_query_emb: Array.isArray(queryEmbedding) ? `[${queryEmbedding.join(",")}]` : null,
    p_seed_key: seedKey,
    p_seed_post_id: seedPostId == null ? null : Number(seedPostId),
    p_exclude_ids: Array.isArray(excludeIds) && excludeIds.length ? excludeIds.map(Number) : null,
    p_cursor_score: cursorScore,
    p_cursor_id: cursorId == null ? null : Number(cursorId),
    p_min_score: minScore,
    p_window_hours: windowHours,
    p_half_life_hours: halfLifeHours,
    p_followed_subaccount_ids:
      Array.isArray(followedSubaccountIds) && followedSubaccountIds.length
        ? followedSubaccountIds.map(Number).filter(Number.isFinite)
        : null,
    p_content_family: contentFamily || null,
  });

  if (error) throw error;
  return data || [];
}

/**
 * One post by canonical identity, for Post Focus.
 *
 * Replaces "fetch the entire pool, then Array.find" — same authority caveat as
 * above: this is a fast lookup, not the visibility authority.
 */
export async function fetchPostDetail({ postId, userId, verseType, verseId = null }) {
  const { data, error } = await supabase.rpc("verse_post_detail_v1", {
    p_post_id: Number(postId),
    p_user_id: userId,
    p_verse_type: verseType,
    p_verse_id: verseId == null ? null : String(verseId),
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : data || null;
}

/**
 * PS-SEC-API-071 / #286 (release 2.2.3): the parts of a verse_post_detail_v1 row that are not on rora_posts, for
 * the AUTHOR's Post Focus read of their own held post (verseService fetchAuthorHeldPostDetail). The same values
 * the RPC builds: the author's account card, the like count and the viewer's like, the top-level comment count and
 * the post's feature row (label and embedding presence).
 */
export async function fetchOwnPostDetailParts({ postId, userId, verseType }) {
  const id = Number(postId);
  const [account, picture, likes, mine, comments, feature] = await Promise.all([
    supabase.from("rora").select("id, username, name").eq("id", userId).maybeSingle(),
    supabase.from("user_profiles").select("profile_picture").eq("user_id", userId).limit(1),
    supabase.from("rora_post_likes").select("user_id", { count: "exact", head: true }).eq("post_id", id),
    supabase.from("rora_post_likes").select("user_id", { count: "exact", head: true }).eq("post_id", id).eq("user_id", userId),
    supabase.from("rora_comments").select("id", { count: "exact", head: true }).eq("post_id", id).is("parent_comment_id", null),
    supabase.from("verse_feed_post_features").select("top_aesthetic, top_aesthetic_sim, img_emb, txt_emb")
      .eq("post_id", id).eq("verse_type", verseType).maybeSingle(),
  ]);
  for (const result of [account, picture, likes, mine, comments, feature]) if (result.error) throw result.error;
  const user = account.data || null;
  return {
    user_profile: { id: user?.id ?? Number(userId), username: user?.username ?? null,
      pfp: picture.data?.[0]?.profile_picture ?? null, name: user?.name ?? null },
    like_count: Number(likes.count || 0),
    liked_by_me: Number(mine.count || 0) > 0,
    comment_count: Number(comments.count || 0),
    top_aesthetic: feature.data?.top_aesthetic ?? null,
    top_aesthetic_sim: feature.data?.top_aesthetic_sim ?? null,
    has_embedding: (feature.data?.img_emb ?? feature.data?.txt_emb) != null,
  };
}

export async function getFeedPostFeatures(postIds, verseType) {
  if (!postIds?.length) return [];
  const { data, error } = await supabase
    .from("verse_feed_post_features")
    .select("*")
    .eq("verse_type", verseType)
    .in("post_id", postIds);

  if (error) throw error;
  return data || [];
}

export async function upsertFeedPostFeatures({ postId, verseType, aestheticVec, topAesthetics }) {
  const patch = {
    post_id: postId,
    verse_type: verseType,
    updated_at: new Date().toISOString(),
  };

  if (aestheticVec !== undefined) patch.aesthetic_vec = aestheticVec;
  if (topAesthetics !== undefined) patch.top_aesthetics = topAesthetics;

  const { data, error } = await supabase
    .from("verse_feed_post_features")
    .upsert(patch, { onConflict: "post_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function insertFeedEvent({ subAccId, verseType, postId, sessionId, eventType, weight, meta }) {
  const { data, error } = await supabase
    .from("verse_feed_events")
    .insert({
      subaccount_id: subAccId,
      verse_type: verseType,
      post_id: postId,
      session_id: sessionId || null,
      event_type: eventType,
      weight: weight ?? 1,
      meta: meta || {},
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

// Wave 2 tripwire inserts
export async function insertTasteUpdateTripwire(row) {
  const { error } = await supabase.from("verse_taste_update_tripwire").insert(row);
  if (error) logger.warn({ err: error, context: "insertTasteUpdateTripwire" }, "Tripwire insert failed");
}

export async function insertFeedScoreTripwire(row) {
  const { error } = await supabase.from("verse_feed_score_tripwire").insert(row);
  if (error) logger.warn({ err: error, context: "insertFeedScoreTripwire" }, "Tripwire insert failed");
}

export async function insertTrackerTripwire(row) {
  const { error } = await supabase.from("verse_tracker_tripwire").insert(row);
  if (error) logger.warn({ err: error, context: "insertTrackerTripwire" }, "Tripwire insert failed");
}

// Wave 3: Explore engagement tripwire
export async function insertExploreEngagementTripwire(row) {
  const { error } = await supabase.from("verse_explore_engagement_tripwire").insert(row);
  if (error) logger.warn({ err: error, context: "insertExploreEngagementTripwire" }, "Explore tripwire insert failed");
}

// ── Wave 3: Feed impression tracking ──────────────────────────────────

export async function batchInsertImpressions(rows) {
  if (!rows || rows.length === 0) return;
  const { error } = await supabase.from("verse_feed_impressions").insert(rows);
  if (error) throw error;
}

export async function markImpressionEngaged(userId, postId) {
  // Mark the most recent unengaged impression for this user+post
  const { data, error } = await supabase
    .from("verse_feed_impressions")
    .select("id")
    .eq("user_id", userId)
    .eq("post_id", postId)
    .eq("engaged", false)
    .order("shown_at", { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return;
  const { error: upErr } = await supabase
    .from("verse_feed_impressions")
    .update({ engaged: true })
    .eq("id", data[0].id);
  if (upErr) logger.warn({ err: upErr, context: "markImpressionEngaged" }, "Failed to mark impression engaged");
}

export async function cleanupOldImpressions() {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase
    .from("verse_feed_impressions")
    .delete()
    .lt("shown_at", cutoff);
  if (error) logger.warn({ err: error, context: "cleanupOldImpressions" }, "Impression cleanup failed");
}

export async function cleanupTripwireTables() {
  const RETENTION_DAYS = 60;
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const tables = [
    "verse_classification_tripwire",
    "verse_taste_update_tripwire",
    "verse_feed_score_tripwire",
    "verse_tracker_tripwire",
    "verse_explore_engagement_tripwire",
  ];
  for (const table of tables) {
    try {
      const { error } = await supabase.from(table).delete().lt("timestamp", cutoff);
      if (error) logger.warn({ err: error, table, context: "cleanupTripwireTables" }, "Tripwire cleanup failed for table");
    } catch (_) {}
  }
}

export async function listSearchHistory(subAccId, verseType, limit = 30) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .select("id, query_text, use_count, last_used_at, created_at, meta")
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .order("last_used_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function findSearchHistoryByNorm(subAccId, verseType, queryNorm) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .select("*")
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .eq("query_norm", queryNorm)
    .maybeSingle();

  if (error) throw error;
  return data; // null if not found
}

export async function insertSearchHistoryEntry(row) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .insert(row)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateSearchHistoryEntry(id, patch) {
  const { data, error } = await supabase
    .from("verse_search_history")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteSearchHistoryEntry(id, subAccId, verseType) {
  const { error } = await supabase
    .from("verse_search_history")
    .delete()
    .eq("id", id)
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType);

  if (error) throw error;
  return true;
}

export async function createVersePost(args) {
  return await sharedModels.createVersePost(args); 
}

export async function updateVersePost(args) {
  return await sharedModels.updateVersePost(args); 
}

export async function deleteOwnedVersePost({ postId, userId, verseSubaccountId, verseType, verseId = null }) {
  const { data, error } = await supabase.rpc("delete_owned_verse_post_v1", {
    p_post_id: Number(postId),
    p_user_id: Number(userId),
    p_verse_subaccount_id: Number(verseSubaccountId),
    p_verse_type: String(verseType),
    p_verse_id: verseId == null ? null : String(verseId),
  });
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] : data;
  return { outcome: semantic?.outcome || "not_found", result: semantic?.result || null };
}

// PS-FUNC-API-501 (round 2.2.9): get_verse_post (live, SECURITY DEFINER) answers ONLY the caller's own post; for anyone
// else PostgREST returns an all-NULL row. Viewer actions (like, comments, view, watch, boards, saves) need the post
// by id whoever wrote it: this reads it (scope 'verse', as get_verse_post) and answers null when it does not exist.
// It decides nothing: every caller keeps its gates (lifecycle, contact, privacy, the reader rule).
export async function getVersePostById({ postId }) {
  const id = Number(postId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const { data, error } = await supabase
    .from("rora_posts")
    .select("*")
    .eq("id", id)
    .eq("scope", "verse")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getVersePost({ userId, postId }) {
  return await sharedModels.getVersePost({
    userId: String(userId),
    postId: String(postId),
  });
}

export async function recordPostView({ postId, userId }) {
  return await sharedModels.recordPostView({
    postId: String(postId),
    userId: String(userId),
  });
}

// Embeddings pipeline 
// Queue (or re-queue) an embedding job for a post (worker will compute CLIP embeddings + write to verse_feed_post_features)
export async function upsertEmbeddingJob({ postId, verseType, payload = {}, status = "pending" }) {
  const row = {
    post_id: postId,
    verse_type: verseType,
    status,
    payload,
    updated_at: new Date().toISOString(),
    locked_at: null,
    locked_by: null,
    last_error: null,
  };

  const { data, error } = await supabase
    .from("verse_embedding_jobs")
    .upsert(row, { onConflict: "post_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}



// Update user taste embedding (pass vector literal string: "[0.1,0.2,...]")
export async function upsertFeedUserTasteEmb({ subAccId, verseType, tasteEmbText }) {
  const { error } = await supabase.rpc("upsert_feed_user_taste_emb", {
    p_subaccount_id: subAccId,
    p_verse_type: verseType,
    p_taste_emb: tasteEmbText,
  });
  if (error) throw error;
  return true;
}

//kicker model <3
export async function countPendingEmbeddingJobs({ verseType }) {
  const { count, error } = await supabase
    .from("verse_embedding_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
    .eq("verse_type", verseType);

  if (error) throw error;
  return Number(count || 0);
}

export async function getSearchHistoryById(id, subAccId, verseType) {
  if (!isUuid(id)) return null;

  const { data, error } = await supabase
    .from("verse_search_history")
    .select("*")
    .eq("id", id)
    .eq("sub_acc_id", subAccId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  return data; 
}

/**
 * Existence check for a seed key — deliberately NOT getAestheticSeedById.
 *
 * That one does `select("*")`, which pulls `seed_emb`: a 512-float vector we
 * would fetch only to throw away. This asks the one question the feed needs,
 * and returns the resolved key so a caller can prove the row it matched is the
 * row it asked for.
 */
export async function resolveSeedKeyExists(verseType, seedKey) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")
    .select("seed_key, kind, is_active")
    .eq("verse_type", verseType)
    .eq("seed_key", seedKey)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function getAestheticSeedById(verseType, seedId) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")      
    .select("*")
    .eq("verse_type", verseType)
    .eq("seed_key", seedId)              
    .maybeSingle();

  if (error) throw error;
  return data;
}

// Dynamic aesthetic registry queries

export async function getActiveCanonicalAesthetics(verseType) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")
    .select("seed_key, title, subtitle, seed_tags, seed_text, image_url, seed_emb, meta")
    .eq("verse_type", verseType)
    .eq("kind", "canonical")
    .eq("is_active", true)
    .order("seed_key");

  if (error) {
    logger.error({ err: error, context: "getActiveCanonicalAesthetics" }, "Failed to fetch active canonical aesthetics");
    return null;
  }
  return data;
}

// Fetch all canonical seed embeddings for classification (Wave 2)
export async function getCanonicalSeedEmbeddings(verseType) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")
    .select("seed_key, title, seed_emb")
    .eq("verse_type", verseType)
    .eq("kind", "canonical")
    .eq("is_active", true)
    .not("seed_emb", "is", null)
    .order("seed_key");

  if (error) {
    logger.error({ err: error, context: "getCanonicalSeedEmbeddings" }, "Failed to fetch canonical seed embeddings");
    return [];
  }
  return data || [];
}

export async function getActiveEmergentAesthetics(verseType) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")
    .select("seed_key, title, subtitle, seed_tags, seed_text, image_url, seed_emb, meta, kind, updated_at")
    .eq("verse_type", verseType)
    .eq("kind", "emergent")
    .eq("is_active", true)
    .order("updated_at", { ascending: false });

  if (error) {
    logger.error({ err: error, context: "getActiveEmergentAesthetics" }, "Failed to fetch active emergent aesthetics");
    return null;
  }
  return data;
}

export async function getAllActiveAesthetics(verseType) {
  const { data, error } = await supabase
    .from("verse_aesthetics_seed")
    .select("seed_key, title, subtitle, seed_tags, seed_text, image_url, seed_emb, meta, kind, updated_at")
    .eq("verse_type", verseType)
    .eq("is_active", true)
    .order("kind")
    .order("updated_at", { ascending: false });

  if (error) {
    logger.error({ err: error, context: "getAllActiveAesthetics" }, "Failed to fetch all active aesthetics");
    return null;
  }
  return data;
}

// Activities (Supabase)

/**
 * Release 2.2.18 (owner item 17): a Verse activity row rings its persona's owner's existing `inbox` doorbell, so an
 * open Aesthetic shell re-reads its bell at once (it also looks every 30 s). Content-free and best-effort, like every
 * doorbell: Main's own inbox consumers only re-read their count on it. Never throws, never delays the write.
 */
function ringActivityDoorbell(recipientSubAccId) {
  const id = Number(recipientSubAccId);
  if (!Number.isSafeInteger(id) || id <= 0) return;
  Promise.resolve()
    .then(async () => {
      const { data, error } = await supabase.from("verse_sub_accounts").select("user_id").eq("id", id).maybeSingle();
      if (error || !data?.user_id) return;
      const { emitInboxChanged } = await import("../realtimeArch/realtimeEmit.js");
      emitInboxChanged(Number(data.user_id));
    })
    .catch(() => {});
}

export async function upsertActivity(args) {
  const row = await writeActivity(args);
  ringActivityDoorbell(args?.recipientSubAccId);
  return row;
}

async function writeActivity(args) {
  const {
    verseType, recipientSubAccId, actorSubAccId,
    activityType, objectType, objectId,
    payload = {}, dedupeKey = null,
  } = args;

  const dk = (dedupeKey && String(dedupeKey).trim()) || null;

  if (!dk) {
    const { data, error } = await supabase
      .from("verse_activity_events")
      .insert([{
        verse_type: verseType,
        recipient_sub_acc_id: recipientSubAccId,
        actor_sub_acc_id: actorSubAccId,
        activity_type: activityType,
        object_type: objectType,
        object_id: String(objectId),
        payload,
        dedupe_key: null,
        rollup_count: 1,
        is_read: false,
      }])
      .select("*")
      .single();

    if (error) throw error;
    return openActivityRow({ row: data });
  }

  const { data, error } = await supabase.rpc("upsert_activity_event_rollup", {
    p_verse_type: verseType,
    p_recipient_sub_acc_id: recipientSubAccId,
    p_actor_sub_acc_id: actorSubAccId,
    p_activity_type: activityType,
    p_object_type: objectType,
    p_object_id: String(objectId),
    p_payload: payload,
    p_dedupe_key: dk,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("upsertActivity rpc returned null/empty");
  return openActivityRow({ row });
}

export async function getActivityByDedupeKey({ verseType, recipientSubAccId, dedupeKey }) {
  const { data, error } = await supabase
    .from("verse_activity_events")
    .select("*")
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();

  if (error) throw error;
  return openActivityRow({ row: data });
}

// “Like upsert” style wrappers (what you asked for)
export async function upsertLikePostActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  postId,
  actor = null,
  actors = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "like_post",
    objectType: "post",
    objectId: postId,
    payload: { actor, actors, intent },
    dedupeKey,
  });
}

export async function upsertCommentPostActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  postId,
  commentId = null,
  commentPreview = null,
  actor = null,
  actors = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "comment_post",
    objectType: "post",
    objectId: postId,
    payload: { commentId, commentPreview, actor, actors, intent },
    dedupeKey,
  });
}

export async function upsertFollowActivity({
  verseType,
  recipientSubAccId, // the person being followed
  actorSubAccId, // the follower
  actor = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "follow",
    objectType: "sub_account",
    objectId: actorSubAccId, // object = the follower
    payload: { actor, intent },
    dedupeKey,
  });
}

// The preview copy inside an activity payload. Outside `off` the sealed key
// is always present — an envelope or null — so a rollup that merges the new
// payload over the stored one can never keep a stale envelope beside a fresh
// preview. In `off` the payload keeps its historical shape.
function dmActivityPayload({ recipientSubAccId, threadId, messagePreview, actor, actors, intent }) {
  const preview = activityPreviewFields({ recipientSubAccId, objectType: "dm_thread", objectId: threadId, text: messagePreview });
  const sealedKey = protectedConversationsMode() === "off" ? {} : { messagePreviewEnc: null };
  return { ...sealedKey, ...preview, actor, actors, intent };
}

export async function upsertDmMessageActivity({
  verseType,
  recipientSubAccId,
  actorSubAccId,
  threadId,
  messagePreview,
  actor = null,
  actors = null,
  intent = null,
  dedupeKey = null,
}) {
  return upsertActivity({
    verseType,
    recipientSubAccId,
    actorSubAccId,
    activityType: "dm_message",
    objectType: "dm_thread",
    objectId: threadId,
    payload: dmActivityPayload({ recipientSubAccId, threadId, messagePreview, actor, actors, intent }),
    dedupeKey,
  });
}

export async function getDmThreadMemberSubAccIds({ threadId }) {
  const { data, error } = await supabase
    .from("dm_members")
    .select("subaccount_id")
    .eq("thread_id", threadId);

  if (error) throw error;
  return (data || []).map((r) => r.subaccount_id);
}

// Optional but useful for your notifications UI
export async function listActivities({ verseType, recipientSubAccId, limit = 30, beforeAt = null, beforeId = null, unreadOnly = false }) {
  let q = supabase
    .from("verse_activity_events")
    .select("*")
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId);

  if (unreadOnly) q = q.eq("is_read", false);

  if (beforeAt && beforeId) {
    q = q.or(`created_at.lt.${beforeAt},and(created_at.eq.${beforeAt},id.lt.${beforeId})`);
  } else if (beforeAt) {
    q = q.lt("created_at", beforeAt);
  } else if (beforeId) {
    q = q.lt("id", beforeId);
  }

  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return openActivityRows({ rows: data || [] });
}

/**
 * Release 2.2.18 (owner item 17): the activity types the bell does not count. A Verse DM writes a dm_message row
 * (it opens the thread from the Activity list's history), but a message belongs to Messages, which has its own
 * badge (the threads' unreadCount); counting it here made the bell rise for messages.
 */
export const BELL_EXCLUDED_ACTIVITY_TYPES = Object.freeze(["dm_message"]);

export async function countUnreadActivities({ verseType, recipientSubAccId }) {
  const { count, error } = await supabase
  .from("verse_activity_events")
  .select("id", { count: "exact", head: true })
  .eq("verse_type", verseType)
  .eq("recipient_sub_acc_id", recipientSubAccId)
  .eq("is_read", false)
  .neq("activity_type", BELL_EXCLUDED_ACTIVITY_TYPES[0]);

  if (error) throw error;
  return Number(count || 0);
}

/**
 * Release 2.2.18 (owner item 17): reading a DM thread also reads its dm_message activity rows, so the Activity
 * history doesn't keep them unread after the conversation was read. Returns the number marked.
 */
export async function markDmThreadActivitiesRead({ verseType, recipientSubAccId, threadId }) {
  if (!verseType || recipientSubAccId == null || threadId == null) return 0;
  const { data, error } = await supabase
    .from("verse_activity_events")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("activity_type", "dm_message")
    .eq("object_type", "dm_thread")
    .eq("object_id", String(threadId))
    .eq("is_read", false)
    .select("id");
  if (error) throw error;
  return data?.length || 0;
}

export async function markActivitiesRead({ verseType, recipientSubAccId, activityIds = [] }) {
  if (!Array.isArray(activityIds) || activityIds.length === 0) return 0;

  const { data, error } = await supabase
    .from("verse_activity_events")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .in("id", activityIds)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}

export async function markAllActivitiesRead({ verseType, recipientSubAccId }) {
  const { data, error } = await supabase
    .from("verse_activity_events")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .eq("is_read", false)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}

export async function markActivitiesUnread({ verseType, recipientSubAccId, activityIds = [] }) {
  if (!Array.isArray(activityIds) || activityIds.length === 0) return 0;

  const { data, error } = await supabase
    .from("verse_activity_events")
    .update({ is_read: false, updated_at: new Date().toISOString() })
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .in("id", activityIds)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}

export async function deleteActivities({ verseType, recipientSubAccId, activityIds = [] }) {
  if (!Array.isArray(activityIds) || activityIds.length === 0) return 0;

  const normalizedIds = activityIds
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));
  if (normalizedIds.length === 0) return 0;

  const { data, error } = await supabase
    .from("verse_activity_events")
    .delete()
    .eq("verse_type", verseType)
    .eq("recipient_sub_acc_id", recipientSubAccId)
    .in("id", normalizedIds)
    .select("id");

  if (error) throw error;
  return data?.length || 0;
}


export async function getPostOwnerMeta({ postId }) {
  const { data, error } = await supabase
    .from("rora_posts")
    .select("id,user_id,verse_subaccount_id,verse_type")
    .eq("id", postId)
    .maybeSingle();

  if (error) throw error;

  if (!data) return null;

  return {
    postId: data.id,
    ownerUserId: data.user_id ?? null,
    ownerSubAccId: data.verse_subaccount_id ?? null,
    verseType: data.verse_type ?? null,
  };
}

//settings model functions

// Keep defaults in ONE place so frontend + backend don't drift into chaos.
export const DEFAULTS_BY_VERSE_TYPE = {
  aesthetics: {
    ui: {
      theme: "dark",
      accent: "pink",
      reduceMotion: false,
      compactMode: false,
    },
    feed: {
      defaultLane: "fits",
      autoplay: false,
      showSensitive: false,
      defaultSort: "trending",
    },
    discovery: {
      showEmergentStyles: true,
      showTasteRow: true,
      saveSearchHistory: true,
    },
    tracker: {
      showWidget: true,
      autoRefresh: true,
      refreshIntervalSec: 45,
      showPulse: true,
      showExplanations: true,
      showBadges: true,
    },
    notifications: {
      likes: true,
      comments: true,
      follows: true,
      dms: true,
    },
    privacy: {
      allowDMs: "followers",
      allowFollows: true,
      profileVisibility: "everyone",
      accountPrivate: false,
    },
  },
};

// ---------- Core reads/writes ----------

export async function getVerseSettingsRow({ userId, verseType = "aesthetics" }) {
  assertOk(isValidUserId(userId), "getVerseSettingsRow: userId must be a positive integer");
  assertOk(typeof verseType === "string" && verseType.length, "getVerseSettingsRow: verseType required");

  const { data, error } = await supabase
    .from(SETTINGS_TABLE)
    .select("*")
    .eq("user_id", userId)
    .eq("verse_type", verseType)
    .maybeSingle();

  if (error) throw error;
  return data; // can be null if missing
}

export async function getVerseSettingsRowsForUsers({
  userIds = [],
  verseType = "aesthetics",
}) {
  const ids = Array.from(
    new Set(
      (Array.isArray(userIds) ? userIds : [])
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );

  if (!ids.length) return [];

  const { data, error } = await supabase
    .from(SETTINGS_TABLE)
    .select("user_id, verse_type, settings")
    .eq("verse_type", verseType)
    .in("user_id", ids);

  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function getVerseSettings({
  userId,
  verseType = "aesthetics",
  defaults = DEFAULTS_BY_VERSE_TYPE[verseType] || {},
}) {
  const row = await getVerseSettingsRow({ userId, verseType });
  const settings = row?.settings ?? {};
  return deepMerge(defaults, settings);
}

// Overwrite the whole settings blob (still safe because UNIQUE(user_id, verse_type))
export async function upsertVerseSettings({
  userId,
  verseType = "aesthetics",
  settings, // full settings object
}) {
  assertOk(isValidUserId(userId), "upsertVerseSettings: userId must be a positive integer");
  assertOk(typeof verseType === "string" && verseType.length, "upsertVerseSettings: verseType required");
  assertOk(settings && typeof settings === "object", "upsertVerseSettings: settings must be an object");

  const payload = {
    user_id: userId,
    verse_type: verseType,
    settings,
  };

  const { data, error } = await supabase
    .from(SETTINGS_TABLE)
    .upsert(payload, { onConflict: "user_id,verse_type" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

// Merge a partial patch into existing settings (read -> merge -> write)
export async function patchVerseSettings({
  userId,
  verseType = "aesthetics",
  patch, // partial settings object
  defaults = DEFAULTS_BY_VERSE_TYPE[verseType] || {},
}) {
  assertOk(isValidUserId(userId), "patchVerseSettings: userId must be a positive integer");
  assertOk(typeof verseType === "string" && verseType.length, "patchVerseSettings: verseType required");
  assertOk(patch && typeof patch === "object", "patchVerseSettings: patch must be an object");

  const current = await getVerseSettings({ userId, verseType, defaults });
  const merged = deepMerge(current, patch);

  // If you want to store ONLY user overrides (not defaults), merge against row.settings instead.
  // This version stores the final resolved settings for simplicity.
  return upsertVerseSettings({ userId, verseType, settings: merged });
}

// Set one nested key like: path = "ui.theme"
export async function setVerseSettingPath({
  userId,
  verseType = "aesthetics",
  path, // "a.b.c"
  value,
  defaults = DEFAULTS_BY_VERSE_TYPE[verseType] || {},
}) {
  assertOk(typeof path === "string" && path.length, "setVerseSettingPath: path required");

  const current = await getVerseSettings({ userId, verseType, defaults });
  const pathArr = path.split(".").filter(Boolean);
  const next = setAtPath(current, pathArr, value);

  return upsertVerseSettings({ userId, verseType, settings: next });
}

export async function deleteVerseSettingPath({
  userId,
  verseType = "aesthetics",
  path, // "a.b.c"
  defaults = DEFAULTS_BY_VERSE_TYPE[verseType] || {},
}) {
  assertOk(typeof path === "string" && path.length, "deleteVerseSettingPath: path required");

  const current = await getVerseSettings({ userId, verseType, defaults });
  const pathArr = path.split(".").filter(Boolean);
  const next = deleteAtPath(current, pathArr);

  return upsertVerseSettings({ userId, verseType, settings: next });
}

// Optional: for debugging/admin screens
export async function listVerseSettingsForUser({ userId }) {
  assertOk(isValidUserId(userId), "listVerseSettingsForUser: userId must be a positive integer");

  const { data, error } = await supabase
    .from(SETTINGS_TABLE)
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

// REMOVED 2026-08-26 — `getVerseSettingsForUserVerse`, `setVerseSettingsForUserVerse`
// and `resetVerseSettingsForUserVerse` lived here and had NO callers.
//
// They looked up the subaccount with `fetchSubAccountUser(userId, verseType)` —
// Mode 1, which by design returns null when a user holds more than one
// subaccount of that versetype. Live, two users hold 37 and 30 subaccounts under
// `aesthetic_club`, so for them the read returned `{}` and the WRITE silently
// no-opped (`if (!subAcc?.id) return null`).
//
// The live route uses `verseService.patchVerseSettings`, which resolves the
// subaccount by verseId and is instance-correct. Deleted rather than fixed:
// a second, instance-blind settings writer is a defect waiting to be called.

export async function listPublicBoardsBySubAccIds({
  verseType,
  subAccIds = [],
  limit = 24,
}) {
  const ids = Array.from(new Set((subAccIds || []).filter((x) => x != null)));
  if (!ids.length) return [];

  const lim = Math.max(1, Math.min(Number(limit) || 24, 80));

  const bq = await supabase
    .from("verse_boards")
    .select("id, verse_type, subaccount_id, name, description, is_private, cover_image_url, cover_image_object_key, created_at, updated_at")
    .eq("verse_type", verseType)
    .in("subaccount_id", ids)
    .or("is_private.is.false,is_private.is.null")
    .order("updated_at", { ascending: false })
    .limit(lim);

  assertOk(!bq.error, `verse_boards.select.public_by_subacc: ${bq.error?.message}`);

  return (bq.data || []).map((b) => ({
    id: b.id,
    subAccId: b.subaccount_id,
    verseType: b.verse_type,
    name: b.name || "Untitled board",
    description: b.description || "",
    isPrivate: !!b.is_private,
    displayImageUrl: b.cover_image_url || null,
    coverStoragePath: b.cover_image_object_key || null,
    createdAt: b.created_at || null,
    updatedAt: b.updated_at || null,
  }));
}

export async function listPublicBoardsByVerse({
  verseType,
  limit = 24,
  excludeSubAccId = null,
}) {
  const lim = Math.max(1, Math.min(Number(limit) || 24, 120));
  let query = supabase
    .from("verse_boards")
    .select("id, verse_type, subaccount_id, name, description, is_private, cover_image_url, cover_image_object_key, created_at, updated_at")
    .eq("verse_type", verseType)
    .or("is_private.is.false,is_private.is.null")
    .order("updated_at", { ascending: false })
    .limit(lim);

  if (excludeSubAccId != null) {
    query = query.neq("subaccount_id", excludeSubAccId);
  }

  const bq = await query;
  assertOk(!bq.error, `verse_boards.select.public_by_verse: ${bq.error?.message}`);

  return (bq.data || []).map((b) => ({
    id: b.id,
    subAccId: b.subaccount_id,
    verseType: b.verse_type,
    name: b.name || "Untitled board",
    description: b.description || "",
    isPrivate: !!b.is_private,
    displayImageUrl: b.cover_image_url || null,
    coverStoragePath: b.cover_image_object_key || null,
    createdAt: b.created_at || null,
    updatedAt: b.updated_at || null,
  }));
}

export async function getBoardPostIdsByBoardIds({
  boardIds = [],
  limitPerBoard = 24,
}) {
  const ids = Array.from(new Set((boardIds || []).filter((x) => x != null)));
  if (!ids.length) return [];

  const perBoardLimit = Math.max(1, Math.min(Number(limitPerBoard) || 24, 120));

  const iq = await supabase
    .from("verse_board_items")
    .select("board_id, post_id, sort_index, added_at")
    .in("board_id", ids)
    .order("sort_index", { ascending: true })
    .order("added_at", { ascending: false });

  assertOk(!iq.error, `verse_board_items.select.by_board_ids: ${iq.error?.message}`);

  const rows = iq.data || [];
  const grouped = new Map();
  const seenByBoard = new Map();

  for (const row of rows) {
    const boardId = row?.board_id;
    const postId = row?.post_id;
    if (boardId == null || postId == null) continue;

    const key = String(boardId);
    if (!grouped.has(key)) {
      grouped.set(key, []);
      seenByBoard.set(key, new Set());
    }

    const arr = grouped.get(key);
    if (arr.length >= perBoardLimit) continue;

    const seen = seenByBoard.get(key);
    const pid = String(postId);
    if (seen.has(pid)) continue;
    seen.add(pid);
    arr.push(postId);
  }

  return ids.map((boardId) => ({
    boardId,
    postIds: grouped.get(String(boardId)) || [],
  }));
}

// Match the existing persona reader budget. A capped scan is never an exact total.
const BOARD_ITEM_SCAN_CAP = 5000;
async function readBoardItems(boardIds) {
  const rows = [];
  for (let start = 0; start <= BOARD_ITEM_SCAN_CAP; start += 500) {
    const q = await supabase.from("verse_board_items")
      .select("id, board_id, post_id, sort_index, added_at")
      .in("board_id", boardIds)
      .order("sort_index", { ascending: true })
      .order("added_at", { ascending: false })
      .order("id", { ascending: true })
      .range(start, Math.min(start + 499, BOARD_ITEM_SCAN_CAP));
    assertOk(!q.error, `verse_board_items.select.readable: ${q.error?.message}`);
    rows.push(...(q.data || []));
    if ((q.data || []).length < Math.min(500, BOARD_ITEM_SCAN_CAP + 1 - start)) break;
  }
  return { rows: rows.slice(0, BOARD_ITEM_SCAN_CAP), capped: rows.length > BOARD_ITEM_SCAN_CAP };
}

async function projectBoardItems(rows, filterItems) {
  const postsById = await _boardFetchPostsByIds(rows.map(row => row.post_id));
  const items = rows.flatMap(row => {
    const post = _boardPostToItem(postsById.get(row.post_id));
    return post ? [{ ...post, boardItemId: row.id, boardId: row.board_id,
      sortIndex: row.sort_index ?? 0, addedAt: row.added_at ?? null }] : [];
  });
  if (!filterItems) return items;
  // The existing reader's owner/settings/lifecycle queries must also stay below row limits.
  const readable = [];
  for (let start = 0; start < items.length; start += 400) {
    readable.push(...await filterItems(items.slice(start, start + 400)));
  }
  return readable;
}

export async function listProfileBoards({
  verseType,
  subAccId,
  previewPerBoard = 1,
  limit = 24,
  includePostIds = false,
  filterItems, // HTTP consumers supply their existing reader authority, before totals and preview cuts.
  includePrivateBoards = true,
}) {
  const lim = Math.max(1, Math.min(Number(limit) || 24, 100));
  const previewN = Number.isFinite(Number(previewPerBoard))
    ? Math.max(0, Math.min(Math.trunc(Number(previewPerBoard)), 12)) : 1;

  const bq = await supabase
    .from("verse_boards")
    .select("*")
    .eq("verse_type", verseType)
    .eq("subaccount_id", subAccId)
    .order("sort_index", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(lim);

  assertOk(!bq.error, `verse_boards.select.profile_list: ${bq.error?.message}`);

  const boards = (bq.data || []).filter(board => includePrivateBoards || !board.is_private);
  if (!boards.length) return [];

  const { rows, capped } = await readBoardItems(boards.map(board => board.id));
  const readable = await projectBoardItems(rows, filterItems);
  const byBoard = new Map();
  for (const item of readable) {
    const key = String(item.boardId);
    if (!byBoard.has(key)) byBoard.set(key, []);
    byBoard.get(key).push(item);
  }

  return boards.map((b) => {
    const items = byBoard.get(String(b.id)) || [];
    const previewItems = items.slice(0, previewN).map(({ boardItemId, boardId, sortIndex, addedAt, ...item }) => item);

    return {
      id: b.id,
      name: b.name,
      description: b.description ?? "",
      isPrivate: !!b.is_private,
      displayImageUrl: _boardGetDisplayImageUrl(b),
      coverStoragePath: b.cover_image_object_key || null,
      itemCount: capped ? null : items.length,
      ...(capped ? { countsUnavailable: true } : {}),
      createdAt: b.created_at,
      updatedAt: b.updated_at,
      items: previewItems,
      ...(includePostIds
        ? {
            postIds: [...new Set(items.map(item => item.id))],
          }
        : {}),
    };
  });
}

/**
 * List saved posts for a profile by walking the owner's boards.
 * This is the profile "Saved" tab source; board previews remain separate.
 */
export async function listSubAccountSavedPosts({
  verseType,
  subAccId,
  includePrivateBoards = false,
  limit = 72,
  offset = 0,
}) {
  const lim = Math.max(1, Math.min(Number(limit) || 72, 200));
  const off = Math.max(0, Number(offset) || 0);

  let bq = supabase
    .from("verse_boards")
    .select("id, name, is_private")
    .eq("verse_type", verseType)
    .eq("subaccount_id", subAccId);

  if (!includePrivateBoards) {
    bq = bq.or("is_private.is.false,is_private.is.null");
  }

  const boardsResult = await bq;
  assertOk(!boardsResult.error, `verse_boards.select.saved_profile: ${boardsResult.error?.message}`);

  const boards = boardsResult.data || [];
  if (!boards.length) return [];

  const boardById = new Map(boards.map((board) => [String(board.id), board]));
  const iq = await supabase
    .from("verse_board_items")
    .select("id, board_id, post_id, sort_index, added_at")
    .in("board_id", boards.map((board) => board.id))
    .order("added_at", { ascending: false })
    .order("sort_index", { ascending: true })
    .limit(Math.max(1000, off + lim * 3));

  assertOk(!iq.error, `verse_board_items.select.saved_profile: ${iq.error?.message}`);

  const uniqueRows = [];
  const seenPostIds = new Set();
  for (const row of iq.data || []) {
    const postId = row?.post_id;
    if (postId == null) continue;
    const key = String(postId);
    if (seenPostIds.has(key)) continue;
    seenPostIds.add(key);
    uniqueRows.push(row);
  }

  const pageRows = uniqueRows.slice(off, off + lim);
  if (!pageRows.length) return [];

  const postsById = await _boardFetchPostsByIds(pageRows.map((row) => row.post_id));

  return pageRows
    .map((row) => {
      const post = _boardPostToItem(postsById.get(row.post_id));
      if (!post) return null;
      const board = boardById.get(String(row.board_id)) || {};
      return {
        ...post,
        postId: post.id,
        boardItemId: row.id,
        boardId: row.board_id,
        boardTitle: board.name || "Board",
        savedAt: row.added_at ?? null,
        addedAt: row.added_at ?? null,
      };
    })
    .filter(Boolean);
}

/**
 * Get one board + full items for expanded overlay grid
 */
export async function getBoardDetail({
  boardId,
  verseType,
  viewerSubAccId = null, // optional, for private board access checks later
  limit = 120,
  offset = 0,
  filterItems,
  authorizeBoard,
}) {
  const bq = await supabase
    .from("verse_boards")
    .select("*")
    .eq("id", boardId)
    .maybeSingle();

  assertOk(!bq.error, `verse_boards.select.detail: ${bq.error?.message}`);

  const board = bq.data || null;
  if (!board) return null;

  if (verseType && String(board.verse_type) !== String(verseType)) {
    const e = new Error("Board verse mismatch");
    e.status = 400;
    throw e;
  }

  if (board.is_private) {
    const viewer = viewerSubAccId != null ? String(viewerSubAccId) : null;
    const owner = board.subaccount_id != null ? String(board.subaccount_id) : null;

    if (!viewer || viewer !== owner) {
      const e = new Error("Board is private");
      e.status = 403;
      throw e;
    }
  }

  if (authorizeBoard) await authorizeBoard(board);

  const lim = Math.max(1, Math.min(Number(limit) || 120, 500));
  const off = Math.max(0, Number(offset) || 0);

  const { rows, capped } = await readBoardItems([board.id]);
  const readable = await projectBoardItems(rows, filterItems);
  // An offset beyond a capped scan is unknown, not proof that the board ended.
  if (capped && off >= readable.length) {
    throw Object.assign(new Error("Board page unavailable"), { status: 503, code: "board_page_unavailable" });
  }
  const items = readable.slice(off, off + lim);

  return {
    id: board.id,
    name: board.name,
    description: board.description ?? "",
    isPrivate: !!board.is_private,
    displayImageUrl: _boardGetDisplayImageUrl(board),
    coverStoragePath: board.cover_image_object_key || null,
    ownerSubAccId: board.subaccount_id,
    verseType: board.verse_type,
    createdAt: board.created_at,
    updatedAt: board.updated_at,
    itemCount: capped ? null : readable.length,
    ...(capped ? { countsUnavailable: true } : {}),
    items,
  };
}

/**
 * Create board (owner is the caller's subaccount in that verse)
 */
export async function createBoard({
  verseType,
  ownerSubAccId,
  name,
  description = "",
  isPrivate = false,
  displayImageUrl = null,
  coverStoragePath = null,
}) {
  const cleanName = String(name || "").trim();
  if (!cleanName) {
    const e = new Error("Board name is required");
    e.status = 400;
    throw e;
  }

  const payload = {
    verse_type: verseType,
    subaccount_id: ownerSubAccId,
    name: cleanName,
    description: String(description || "").trim() || null,
    is_private: !!isPrivate,
  };
  if (displayImageUrl) payload.cover_image_url = String(displayImageUrl);
  if (coverStoragePath) payload.cover_image_object_key = String(coverStoragePath);

  let q = await supabase
    .from("verse_boards")
    .insert(payload)
    .select("*")
    .single();
  let coverPersisted = !!displayImageUrl;

  // Backward-compatible fallback if schema doesn't have optional cover columns yet.
  const insertMsg = String(q?.error?.message || "").toLowerCase();
  const coverColumnMissing =
    q?.error &&
    (insertMsg.includes("cover_image_url") || insertMsg.includes("cover_image_object_key"));

  if (coverColumnMissing) {
    coverPersisted = false;
    const fallbackPayload = {
      verse_type: verseType,
      subaccount_id: ownerSubAccId,
      name: cleanName,
      description: String(description || "").trim() || null,
      is_private: !!isPrivate,
    };

    q = await supabase
      .from("verse_boards")
      .insert(fallbackPayload)
      .select("*")
      .single();
  }

  // allow duplicate-name clarity
  if (q.error && (q.error.code === "23505" || /duplicate/i.test(q.error.message || ""))) {
    const e = new Error("You already have a board with that name");
    e.status = 409;
    throw e;
  }

  assertOk(q, "verse_boards.insert");

  return {
    id: q.data.id,
    name: q.data.name,
    description: q.data.description ?? "",
    isPrivate: !!q.data.is_private,
    displayImageUrl: _boardGetDisplayImageUrl(q.data) || (displayImageUrl || null),
    coverStoragePath: q.data.cover_image_object_key || coverStoragePath || null,
    coverPersisted,
    itemCount: 0,
    items: [],
    createdAt: q.data.created_at,
    updatedAt: q.data.updated_at,
  };
}

export async function updateBoard({
  verseType,
  ownerSubAccId,
  boardId,
  patch = {},
}) {
  const previousBoard = await _boardGetOwnedBoardOrThrow({ boardId, ownerSubAccId, verseType });

  const next = {};
  if (patch.name != null) {
    const cleanName = String(patch.name || "").trim();
    if (!cleanName) {
      const e = new Error("Board name cannot be empty");
      e.status = 400;
      throw e;
    }
    next.name = cleanName;
  }
  if (patch.description != null) {
    next.description = String(patch.description || "").trim() || null;
  }
  if (patch.isPrivate != null) {
    next.is_private = !!patch.isPrivate;
  }
  if (patch.displayImageUrl !== undefined) {
    next.cover_image_url = patch.displayImageUrl ? String(patch.displayImageUrl) : null;
  }
  if (patch.coverStoragePath !== undefined) {
    next.cover_image_object_key = patch.coverStoragePath ? String(patch.coverStoragePath) : null;
  }

  if (!Object.keys(next).length) {
    const e = new Error("No board changes provided");
    e.status = 400;
    throw e;
  }

  const q = await supabase
    .from("verse_boards")
    .update(next)
    .eq("id", boardId)
    .select("*")
    .single();

  if (q.error && (q.error.code === "23505" || /duplicate/i.test(q.error.message || ""))) {
    const e = new Error("You already have a board with that name");
    e.status = 409;
    throw e;
  }

  assertOk(q, "verse_boards.update");

  return {
    id: q.data.id,
    name: q.data.name,
    description: q.data.description ?? "",
    isPrivate: !!q.data.is_private,
    displayImageUrl: _boardGetDisplayImageUrl(q.data),
    coverStoragePath: q.data.cover_image_object_key || null,
    createdAt: q.data.created_at,
    updatedAt: q.data.updated_at,
    previousCoverStoragePath: previousBoard.cover_image_object_key || null,
  };
}

export async function deleteBoard({
  verseType,
  ownerSubAccId,
  boardId,
}) {
  const board = await _boardGetOwnedBoardOrThrow({ boardId, ownerSubAccId, verseType });

  const q = await supabase
    .from("verse_boards")
    .delete()
    .eq("id", boardId);

  assertOk(!q.error, `verse_boards.delete: ${q.error?.message}`);

  return { ok: true, coverStoragePath: board.cover_image_object_key || null };
}

/**
 * Add a post to a board (board owner only)
 */
export async function addPostToBoard({
  verseType,
  ownerSubAccId,
  boardId,
  postId,
}) {
  await _boardGetOwnedBoardOrThrow({ boardId, ownerSubAccId, verseType });

  // Validate post exists + verse match
  const pq = await supabase
    .from("rora_posts")
    .select("id, verse_type")
    .eq("id", postId)
    .maybeSingle();

  assertOk(!pq.error, `rora_posts.select.one_for_board_add: ${pq.error?.message}`);

  const post = pq.data || null;
  if (!post) {
    const e = new Error("Post not found");
    e.status = 404;
    throw e;
  }
  if (String(post.verse_type) !== String(verseType)) {
    const e = new Error("Post verse mismatch");
    e.status = 400;
    throw e;
  }

  const eq = await supabase
    .from("verse_board_items")
    .select("id")
    .eq("board_id", boardId)
    .eq("post_id", postId)
    .maybeSingle();

  assertOk(!eq.error, `verse_board_items.select.existing: ${eq.error?.message}`);

  let added = false;

  if (!eq.data) {
    const iq = await supabase
      .from("verse_board_items")
      .insert({
        board_id: boardId,
        post_id: postId,
      })
      .select("id")
      .maybeSingle();

    // Unique constraint race: treat as "already saved" and keep endpoint idempotent.
    if (iq.error && iq.error.code !== "23505") {
      assertOk(false, `verse_board_items.insert: ${iq.error?.message}`);
    }

    added = !iq.error;
  }

  const postSaveCount = await _syncPostSaveCount(postId);

  return { ok: true, added, postSaveCount };
}

export async function removePostFromBoard({
  verseType,
  ownerSubAccId,
  boardId,
  postId,
}) {
  await _boardGetOwnedBoardOrThrow({ boardId, ownerSubAccId, verseType });

  const dq = await supabase
    .from("verse_board_items")
    .delete()
    .eq("board_id", boardId)
    .eq("post_id", postId)
    .select("id");

  assertOk(!dq.error, `verse_board_items.delete: ${dq.error?.message}`);

  const removed = Array.isArray(dq.data) && dq.data.length > 0;
  const postSaveCount = await _syncPostSaveCount(postId);

  return { ok: true, removed, postSaveCount };
}

/**
 * List posts by a specific subaccount (for profile panel display)
 */
export async function listSubAccountPosts({ verseType, subAccId, limit = 50, offset = 0 }) {
  const lim = Math.max(1, Math.min(Number(limit) || 50, 200));
  const off = Math.max(0, Number(offset) || 0);

  const q = await supabase
    .from("rora_posts")
    .select(
      "id, verse_type, verse_subaccount_id, post_type, text_content, media, like_count, comment_count, view_count, save_count, created_at"
    )
    .eq("verse_type", verseType)
    .eq("verse_subaccount_id", subAccId)
    .order("created_at", { ascending: false })
    .range(off, off + lim - 1);

  if (q.error) throw q.error;

  return (q.data || []).map(_boardPostToItem);
}

/**
 * Authoritative total post count for a subaccount (head-only COUNT, no rows).
 * Used to render the "Posts" profile stat accurately instead of relying on the
 * length of whatever page the client has loaded so far.
 */
export async function countSubAccountPosts({ verseType, subAccId }) {
  const q = await supabase
    .from("rora_posts")
    .select("id", { count: "exact", head: true })
    .eq("verse_type", verseType)
    .eq("verse_subaccount_id", subAccId);

  if (q.error) throw q.error;

  return Math.max(0, Number(q.count || 0));
}

/**
 * PS-SEC-API-071 (release 2.2.3): the access keys of EVERY post of a persona, newest first with a stable
 * tie-break, for a reader who is not the persona. Only the columns the reader rule needs (no text, no media), so
 * the rule can run over the whole list before a page is cut: a page and its total then count only what that
 * reader may see. Reads at most `cap` rows.
 */
export async function listSubAccountPostAccessKeys({ verseType, subAccId, cap = 5001 }) {
  const max = Math.max(1, Number(cap) || 1);
  const rows = [];
  for (let off = 0; off < max; off += 1000) {
    const q = await supabase
      .from("rora_posts")
      .select("id, user_id, verse_id, verse_subaccount_id, visibility, created_at")
      .eq("verse_type", verseType)
      .eq("verse_subaccount_id", subAccId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(off, Math.min(off + 1000, max) - 1);
    if (q.error) throw q.error;
    const page = q.data || [];
    rows.push(...page);
    if (page.length < Math.min(1000, max - off)) break;
  }
  return rows;
}

/**
 * PS-SEC-API-071: one page of a persona's posts by id, in the order given, in the same item shape as
 * listSubAccountPosts. `metadataById` carries each row's metadata for the age check only; it is never part of an
 * item.
 */
export async function listSubAccountPostsByIds({ ids = [] }) {
  const order = (ids || []).map(String);
  if (!order.length) return { items: [], metadataById: new Map() };
  const q = await supabase
    .from("rora_posts")
    .select(
      "id, verse_type, verse_subaccount_id, post_type, text_content, media, like_count, comment_count, view_count, save_count, created_at, metadata"
    )
    .in("id", order);
  if (q.error) throw q.error;
  const byId = new Map((q.data || []).map((row) => [String(row.id), row]));
  const rows = order.map((id) => byId.get(id)).filter(Boolean);
  return {
    items: rows.map(_boardPostToItem),
    metadataById: new Map(rows.map((row) => [String(row.id), row.metadata ?? null])),
  };
}

/**
 * Which of the caller's boards already contain a given post.
 * Returns an array of board IDs (numbers).
 */
/**
 * Release 2.2.17 (owner items 3 and 8): the viewer's own like and save for a page of posts, in two or three reads,
 * with the same rules as Post Focus (`liked_by_me`: a like by this account, verse_post_detail_v1; `saved_by_me`: in
 * one of this persona's boards of this Verse type, getMyBoardSavesForPost). Map String(postId) → { liked, saved }.
 */
export async function getViewerEngagementForPosts({ postIds, userId, viewerSubAccId, verseType }) {
  const ids = [...new Set((postIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const out = new Map(ids.map((id) => [String(id), { liked: false, saved: false }]));
  if (!ids.length) return out;
  const [likes, boards] = await Promise.all([
    userId ? supabase.from("rora_post_likes").select("post_id").eq("user_id", Number(userId)).in("post_id", ids) : { data: [], error: null },
    viewerSubAccId && verseType
      ? supabase.from("verse_boards").select("id").eq("subaccount_id", Number(viewerSubAccId)).eq("verse_type", verseType)
      : { data: [], error: null },
  ]);
  if (likes.error) throw likes.error;
  if (boards.error) throw boards.error;
  for (const row of likes.data || []) { const entry = out.get(String(row.post_id)); if (entry) entry.liked = true; }
  const boardIds = (boards.data || []).map((row) => row.id);
  if (boardIds.length) {
    const items = await supabase.from("verse_board_items").select("post_id").in("board_id", boardIds).in("post_id", ids);
    if (items.error) throw items.error;
    for (const row of items.data || []) { const entry = out.get(String(row.post_id)); if (entry) entry.saved = true; }
  }
  return out;
}

export async function getMyBoardSavesForPost({ postId, verseType, ownerSubAccId }) {
  // Step 1: all board_items rows for this post
  const iq = await supabase
    .from("verse_board_items")
    .select("board_id")
    .eq("post_id", postId);

  if (iq.error) throw iq.error;

  const allBoardIds = (iq.data || []).map((r) => r.board_id);
  if (!allBoardIds.length) return [];

  // Step 2: of those boards, which ones belong to the calling user?
  const bq = await supabase
    .from("verse_boards")
    .select("id")
    .in("id", allBoardIds)
    .eq("subaccount_id", ownerSubAccId)
    .eq("verse_type", verseType);

  if (bq.error) throw bq.error;

  return (bq.data || []).map((r) => r.id);
}

/**
 * Who saved a post to their boards (for the Board Saves panel)
 * Returns: { total, boards: [{id, name}], users: [{id, profiledata}] }
 */
export async function getPostSaves({ postId, verseType, limit = 80 }) {
  const lim = Math.max(1, Math.min(Number(limit) || 80, 200));

  // board_items for this post → join boards → join sub_accounts
  const iq = await supabase
    .from("verse_board_items")
    .select(
      "board_id, post_id, verse_boards!inner(id, name, verse_type, subaccount_id)"
    )
    .eq("post_id", postId)
    .limit(lim);

  assertOk(iq, "verse_board_items.select.saves");

  const rows = iq.data || [];

  // filter by verseType if provided
  const filtered = verseType
    ? rows.filter((r) => String(r.verse_boards?.verse_type) === String(verseType))
    : rows;

  if (!filtered.length) return { total: 0, boards: [], users: [] };

  // unique boards
  const boardsMap = new Map();
  const subAccIds = [];
  for (const r of filtered) {
    const b = r.verse_boards;
    if (b && !boardsMap.has(b.id)) {
      boardsMap.set(b.id, { id: b.id, name: b.name });
      if (b.subaccount_id) subAccIds.push(b.subaccount_id);
    }
  }

  // fetch sub_account profiles for the savers
  const uniqueSubAccIds = [...new Set(subAccIds)];
  let users = [];

  if (uniqueSubAccIds.length) {
    const sq = await supabase
      .from("verse_sub_accounts")
      .select("id, profiledata, versetype")
      .in("id", uniqueSubAccIds);

    if (!sq.error && Array.isArray(sq.data)) {
      users = sq.data.map((s) => ({
        id: s.id,
        profiledata: s.profiledata || {},
        versetype: s.versetype,
      }));
    }
  }

  return {
    total: filtered.length,
    boards: [...boardsMap.values()],
    users,
  };
}

/**
 * Get subaccount IDs of users the viewer follows within a verse type.
 * Uses the main friends table (user-level) joined through verse_sub_accounts.
 */
export async function getFollowedSubaccountIds(viewerUserId, verseType) {
  // Get friend user IDs from the main friends table
  const { data: friendRows, error: friendErr } = await supabase
    .from("friends")
    .select("friend_id")
    .eq("user_id", viewerUserId);

  if (friendErr || !friendRows?.length) return [];

  const friendUserIds = friendRows.map((r) => r.friend_id).filter(Boolean);
  if (!friendUserIds.length) return [];

  // Map friend user IDs to their verse subaccount IDs
  const { data: subAccRows, error: subAccErr } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("versetype", verseType)
    .in("user_id", friendUserIds);

  if (subAccErr || !subAccRows) return [];
  return subAccRows.map((r) => r.id);
}

// ── Phase 4 model functions ──────────────────────────────────

export async function insertVerseInstance(row) {
  const { data, error } = await supabase
    .from("verses")
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Suggestion #1 from the recipe-instance architecture review.
// Wraps verses INSERT + verse_recipe_instances INSERT + room/channel
// seeding in a single Postgres transaction via the
// public.create_verse_with_recipe_instance RPC. The caller still does the
// JS-side compile/validate and resolves recipe identity; this call only
// performs the multi-table write atomically.
//
// Returns { verse_id, recipe_instance_id, room_ids[], channel_ids[] }.
// Throws on RPC error or missing function (un-migrated env). Callers can
// catch and fall back to the legacy sequential-insert path.
export async function createVerseWithRecipeInstance({
  ownerUserId,
  slug,
  templateKey,
  visibility,
  status = "active",
  isPredefined = false,
  builderConfig,
  compiledPayload,
  payloadVersion = 1,
  governance = null,
  recipeIdentity = null,
  roomSeeds = [],
}) {
  recipeCreationPolicy.assertRecipeCreationEligible({
    archetypeKey: recipeIdentity?.archetype_key,
    recipeKey: recipeIdentity?.recipe_key,
    recipeVersion: recipeIdentity?.recipe_version || "1",
  });
  const { data, error } = await supabase.rpc("create_verse_with_recipe_instance", {
    p_owner_user_id:    ownerUserId != null ? Number(ownerUserId) : null,
    p_slug:             slug,
    p_template_key:     templateKey,
    p_visibility:       visibility,
    p_status:           status,
    p_is_predefined:    !!isPredefined,
    p_builder_config:   builderConfig || {},
    p_compiled_payload: compiledPayload || {},
    p_payload_version:  Number.isFinite(payloadVersion) ? payloadVersion : 1,
    p_governance:       governance,
    p_recipe_identity:  recipeIdentity,
    p_room_seeds:       Array.isArray(roomSeeds) ? roomSeeds : [],
  });
  if (error) throw error;
  return data || null;
}

// A0/A3 (Translation Layer V2): the single chokepoint that makes an archived or
// discarded Verse non-resolvable. ~25 call sites read a Verse through here —
// including all three recipe runtime authorities (`resolveReaderRuntimeAuthority`,
// `resolveShowcaseRuntimeAuthority`, `resolvePublicShowcaseContext`), the shared
// `_userCanReadVerse` gate behind eight handlers, moderation, and invite preview.
// Filtering HERE covers every one of them without editing a recipe runtime file.
//
// TERMINAL statuses only. The ID-first birth statuses (`provisioning`/`failed`)
// are deliberately NOT filtered: `createVerseInstance` reads back its own
// `provisioning` row immediately after the create RPC, and the entry/list gates
// already exclude them by their own rules.
//
// `includeTerminal: true` is the explicit opt-in for the paths that must see a
// terminal Verse — the lifecycle authority (which has to load an archived Verse
// in order to restore it) and nothing else by default.
// `columns`: a caller that needs a few fields (the realtime topic authority, re-checked every minute per
// subscription) reads only those; everyone else gets the whole row, as before.
export async function fetchVerseById(verseId, { includeTerminal = false, columns = "*" } = {}) {
  let req = supabase
    .from("verses")
    .select(columns)
    .eq("verse_id", verseId);
  if (!includeTerminal) req = req.not("status", "in", TERMINAL_STATUS_IN_LIST);
  const { data, error } = await req.maybeSingle();
  if (error) throw error;
  return data;
}

// Slug UNIQUENESS, not routing. A terminal Verse keeps its slug reserved — the
// row is still there and the unique index still applies — so this read must see
// archived/discarded rows or a generation would happily plan a slug that then
// fails at insert. `resolveVerseIdByName` is the routing counterpart and DOES
// exclude terminal rows.
export async function fetchVerseBySlug(slug) {
  const { data, error } = await supabase
    .from("verses")
    .select("verse_id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function countActiveRooms(verseId) {
  const { count, error } = await supabase
    .from("verse_chat_rooms")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .eq("status", "active");
  if (error) throw error;
  return metricCount(count);
}

async function fetchActiveVerseSubaccountIds(verseId) {
  const { data: rows, count, error } = await supabase
    .from("verse_memberships")
    .select("subaccount_id", { count: "exact" })
    .eq("verse_id", verseId)
    .eq("status", "active")
    .not("subaccount_id", "is", null)
    .limit(400);
  if (error) throw error;
  // This owner-only inventory stays bounded. No partial board total when
  // the membership list is larger than the safe IN query or storage window.
  if (!Array.isArray(rows) || metricCount(count) !== rows.length) {
    throw Object.assign(new Error("Verse metrics unavailable"), { code: "verse_metrics_unavailable" });
  }
  return [...new Set(rows.map((row) => metricCount(row.subaccount_id)))];
}

export async function countVersePosts(verseId, options) {
  return (await readVersePostMetrics(verseId, options)).postCount;
}

export async function countVerseBoards(verseId) {
  const subaccountIds = await fetchActiveVerseSubaccountIds(verseId);
  if (subaccountIds.length === 0) return 0;

  const { count, error } = await supabase
    .from("verse_boards")
    .select("id", { count: "exact", head: true })
    .in("subaccount_id", subaccountIds);
  if (error) throw error;
  return metricCount(count);
}

export async function sumVersePostLikes(verseId, options) {
  return (await readVersePostMetrics(verseId, options)).likeCount;
}

export async function fetchVerseLastActivityAt(verseId) {
  const [roomsRes, membershipsRes] = await Promise.all([
    supabase
      .from("verse_chat_rooms")
      .select("id")
      .eq("verse_id", verseId)
      .eq("status", "active"),
    supabase
      .from("verse_memberships")
      .select("subaccount_id")
      .eq("verse_id", verseId)
      .not("subaccount_id", "is", null),
  ]);
  if (roomsRes.error) throw roomsRes.error;
  if (membershipsRes.error) throw membershipsRes.error;

  const roomIds = (roomsRes.data || []).map((row) => row.id).filter(Boolean);
  const subaccountIds = (membershipsRes.data || []).map((row) => row.subaccount_id).filter(Boolean);

  const [chatRes, postsRes] = await Promise.all([
    roomIds.length
      ? supabase
          .from("verse_chat_messages")
          .select("created_at")
          .in("room_id", roomIds)
          .order("created_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
    subaccountIds.length
      ? supabase
          .from("rora_posts")
          .select("created_at")
          .in("verse_subaccount_id", subaccountIds)
          .order("created_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (chatRes.error) throw chatRes.error;
  if (postsRes.error) throw postsRes.error;

  const timestamps = [
    chatRes.data?.[0]?.created_at || null,
    postsRes.data?.[0]?.created_at || null,
  ]
    .map((value) => (value ? new Date(value).getTime() : Number.NaN))
    .filter((value) => Number.isFinite(value));

  if (timestamps.length === 0) return null;
  return new Date(Math.max(...timestamps)).toISOString();
}

export async function fetchMyVerses(userId) {
  const { data, error } = await supabase.rpc("get_my_verses", { p_user_id: userId });
  if (error) throw error;
  return data || { owned: [], joined: [], invited: [] };
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Phase C6: Browse/Discover search contract
// ──────────────────────────────────────────────────────────────────────────
// Returns browsable library verses. Inclusion rule:
//   - every visibility mode, catalog metadata only (MAIN-B4 owner policy)
//   - exclude terminal statuses when they exist (archived/deleted/removed)
//   - exclude ID-first HIDDEN birth statuses (provisioning/failed) so an eligible
//     Verse being born (Gate G, D-028) never leaks before it is activated, and a
//     failed provisioning record is never discoverable
//   - include predefined verses and user-created verses
// Supports an optional ilike search on name/slug/tagline and an exact
// template_key filter. Ranking is intentionally not implemented here.
export async function fetchDiscoverUserVerses({ query, templateKey, recipeKey = null, section = null, limit = 30, offset = 0, returnPage = false }) {
  const pageSize = 500;
  const rows = [];
  for (let afterId = 0; ; ) {
    let req = supabase
      .from("verses")
      .select(`verse_id, slug, template_key, visibility, status, builder_config, is_predefined, founding_at, owner_user_id,
        compiledName:compiled_payload->>name, recipeKey:compiled_payload->manifest->recipe->>key,
        surfaceAuthority:compiled_payload->manifest->>configAuthority,
        builderSurface:compiled_payload->manifest->builderSurface,
        heroUi:compiled_payload->routes->feed->features->0->props->ui`)
      .eq("status", "active")
      .not("status", "in", `(${TERMINAL_STATUS_IN_LIST.slice(1, -1)},"provisioning","failed")`)
      .gt("verse_id", afterId)
      .order("verse_id", { ascending: true })
      .limit(pageSize);
    if (templateKey && typeof templateKey === "string") req = req.eq("template_key", templateKey);
    const { data, error } = await req;
    if (error) throw error;
    rows.push(...(data || []).map(row => ({ ...row,
      // Reconstruct only the projected fields consumed by the shared surface
      // resolver. Never load entire compiled route trees for each catalog page.
      compiled_payload: row.compiled_payload || {
        name: row.compiledName,
        manifest: { recipe: { key: row.recipeKey }, configAuthority: row.surfaceAuthority, builderSurface: row.builderSurface },
        routes: { feed: { features: [{ props: { ui: row.heroUi } }] } },
      },
    })));
    if ((data || []).length < pageSize) break;
    afterId = Number(data[data.length - 1].verse_id);
  }
  const q = String(query || "").trim().toLowerCase();
  // Draft and containment guards run before filtering/counting/pagination.
  // Owner identity is selected so the draft guard's failure fallback can close.
  const withheld = await containedVerseIds({ states: blockStatesFor(ACCESS_CLASS.DISCOVERY) });
  // Invite-only listing removes the old visibility barrier. Persisted drafts
  // must remain hidden even when draft creation's feature flag is OFF. This
  // uncached complete read also fails closed if exclusion cannot be established.
  const drafts = await listExcludedDraftCoordinates({ complete: true });
  const draftIds = new Set(drafts.map(row => Number(row.verse_id)).filter(Boolean));
  const draftSlugs = new Set(drafts.filter(row => !row.verse_id).map(row => row.verse_slug));
  // containedVerseIds canonicalizes database IDs as strings.
  const listedRows = (await outreachDraftGuard.filterRows(rows))
    .filter(row => !withheld.has(String(row.verse_id)) && !draftIds.has(Number(row.verse_id)) && !draftSlugs.has(row.slug));
  const recipes = new Map();
  for (let at = 0; at < listedRows.length; at += 200) {
    const { data, error } = await supabase.from("verse_recipe_instances")
      .select("verse_id,recipe_key").in("verse_id", listedRows.slice(at, at + 200).map(row => row.verse_id))
      .eq("status", "active");
    if (error) throw error;
    for (const row of data || []) recipes.set(Number(row.verse_id), row.recipe_key);
  }
  const classified = listedRows.map(row => {
    const key = recipes.get(Number(row.verse_id)) || row.compiled_payload?.manifest?.recipe?.key || null;
    const generation = catalogGeneration(row, key);
    const catalogSection = generation === "first_generation" || !["public", "unlisted"].includes(row.visibility) ? "invite_only" : "public";
    return { ...row, recipe_key: key, catalog_generation: generation, catalog_section: catalogSection,
      library_section: librarySection({ ...row, catalog_generation: generation, catalog_section: catalogSection }),
      join_mode: catalogSection === "invite_only" ? "invite_only" : row.visibility === "unlisted" ? "link" : "public",
      name: row.compiled_payload?.name || effectiveBuilderSurface(row).name || row.slug };
  }).filter(row => (!recipeKey || row.recipe_key === recipeKey)
    // MAIN-B5 C5-12: a section filter selects one Library shelf (Main contract).
    // C5-2.10: a recipe shelf (`recipe:<key>`) selects the rows it lists.
    && (!section || (LIBRARY_SECTIONS.includes(section) ? row.library_section === section
      : LIBRARY_SHELF_KEYS.includes(section) ? libraryShelves(row).includes(section) : row.catalog_section === section)));
  const filtered = (q
    ? classified.filter((row) => {
        const rowSurface = effectiveBuilderSurface(row);
        const name    = String(row.compiled_payload?.name || rowSurface.name || "").toLowerCase();
        const slug    = String(row.slug || "").toLowerCase();
        const tagline = catalogOnlyListing(row) ? "" : String(rowSurface.tagline || "").toLowerCase();
        return name.includes(q) || slug.includes(q) || tagline.includes(q);
      })
    : classified).sort(compareVerseNames);
  const pageLimit = Math.max(1, Math.min(Math.trunc(Number(limit) || 30), 500));
  const pageOffset = Math.max(0, Math.trunc(Number(offset) || 0));
  const matches = filtered.slice(pageOffset, pageOffset + pageLimit);

  const verseIds = matches.filter(row => row.visibility === "public" && row.catalog_section === "public").map((row) => Number(row.verse_id)).filter((id) => Number.isFinite(id));
  const [membershipResult, postResult] = await Promise.all([
    verseIds.length
      ? supabase.from("verse_memberships").select("verse_id", { count: "exact" }).in("verse_id", verseIds).eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
    verseIds.length
      ? supabase.from("rora_posts").select("verse_id, view_count", { count: "exact" }).in("verse_id", verseIds.map(String))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (membershipResult.error) throw membershipResult.error;
  if (postResult.error) throw postResult.error;
  const membersComplete = membershipResult.count === (membershipResult.data || []).length;
  const postsComplete = postResult.count === (postResult.data || []).length;
  const memberCounts = new Map();
  for (const row of membershipResult.data || []) {
    const key = Number(row.verse_id);
    memberCounts.set(key, (memberCounts.get(key) || 0) + 1);
  }
  const contentCounts = new Map();
  const viewCounts = new Map();
  for (const row of postResult.data || []) {
    const key = Number(row.verse_id);
    contentCounts.set(key, (contentCounts.get(key) || 0) + 1);
    viewCounts.set(key, (viewCounts.get(key) || 0) + Math.max(0, Number(row.view_count || 0)));
  }

  const verses = matches.map((row) => {
    const heroFeatureUi = row.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui || {};
    // A canonical Verse answers from its compiled surface; a legacy one from
    // its column. See verseArch/shared/verseOwnerSurface.js.
    const surface = effectiveBuilderSurface(row);
    const recipeKey = row.recipe_key;
    const memberCount = memberCounts.get(Number(row.verse_id)) || 0;
    const contentCount = contentCounts.get(Number(row.verse_id)) || 0;
    const viewCount = viewCounts.get(Number(row.verse_id)) || 0;
    return {
      verse_id:    Number(row.verse_id),
      slug:        row.slug,
      name:        row.compiled_payload?.name || surface.name || row.slug,
      template_key: row.template_key,
      recipe_key: recipeKey,
      catalog_generation: row.catalog_generation,
      catalog_section: row.catalog_section,
      library_section: row.library_section,
      // MAIN-B5 C5-2.10: every shelf this Verse is on (placement only).
      library_shelves: libraryShelves(row),
      join_mode: row.join_mode,
      visibility:  row.visibility,
      // Track A / A2c — display only; null unless RORA_FOUNDING_ENABLED.
      founding_at: catalogOnlyListing(row) ? null : foundingAtFor(row),
      tagline:     catalogOnlyListing(row) ? null : surface.tagline || null,
      description: catalogOnlyListing(row) ? null : surface.description || null,
      // The compiled visuals are layered UNDER the stored block, because a
      // canonical Verse's `builder_config` is frozen at cutover (VL018) and an
      // owner's hero/background/search-cover edit only reaches the read model
      // through `compiled_payload`. A legacy Verse keeps winning with its own
      // stored values.
      showcase: catalogOnlyListing(row)
        ? Object.fromEntries(Object.entries(mergeShowcaseVisuals(surface.showcase, heroFeatureUi) || {})
          .filter(([key]) => ["heroImageUrl", "browseAnimationUrl", "heroImagePosition"].includes(key)))
        : mergeShowcaseVisuals(surface.showcase, heroFeatureUi),
      accent_color: heroFeatureUi.accentColor || surface.accent_color || null,
      hero_type:   surface.hero?.type || heroFeatureUi.heroType || null,
      hero_value:  surface.hero?.value || heroFeatureUi.heroValue || null,
      is_predefined: !!row.is_predefined,
      status: row.status || null,
      member_count: row.visibility === "public" && row.catalog_section === "public" && membersComplete ? memberCount : null,
      content_count: row.visibility === "public" && row.catalog_section === "public" && postsComplete ? contentCount : null,
      view_count: row.visibility === "public" && row.catalog_section === "public" && postsComplete ? viewCount : null,
      activity_score: row.visibility === "public" && row.catalog_section === "public" && membersComplete && postsComplete ? viewCount + (contentCount * 4) + (memberCount * 2) : null,
    };
  });
  return returnPage ? { verses, total: filtered.length, offset: pageOffset, limit: pageLimit,
    nextOffset: pageOffset + pageLimit < filtered.length ? pageOffset + pageLimit : null,
    catalogVersion: 1, librarySections: LIBRARY_SECTIONS, libraryShelves: LIBRARY_SHELVES } : verses;
}

/**
 * The showcase block a browse row should present: the stored one, with the
 * compiled copies filling any visual field it does not carry.
 */
const SHOWCASE_VISUAL_FIELDS = [
  "heroImageUrl",
  "backgroundImageUrl",
  "browseAnimationUrl",
  "heroImagePosition",
  "backgroundImagePosition",
];

export function mergeShowcaseVisuals(storedShowcase, heroFeatureUi) {
  const stored = storedShowcase && typeof storedShowcase === "object" && !Array.isArray(storedShowcase)
    ? storedShowcase
    : null;
  const ui = heroFeatureUi && typeof heroFeatureUi === "object" ? heroFeatureUi : {};
  const compiled = {};
  for (const field of SHOWCASE_VISUAL_FIELDS) {
    const value = ui[field];
    if (typeof value === "string" && value.trim()) compiled[field] = value;
  }
  if (!stored) return Object.keys(compiled).length ? compiled : null;
  const merged = { ...stored };
  for (const [field, value] of Object.entries(compiled)) {
    if (!String(merged[field] || "").trim()) merged[field] = value;
  }
  return merged;
}

export async function patchVerseAdminConfig(verseId, patch) {
  const { data, error } = await supabase
    .from("verses")
    .update(patch)
    .eq("verse_id", verseId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Gate G (ID-first W-2): flip a Verse lifecycle status. Used to activate a hidden
// `provisioning` eligible Verse only after canonical authority + a valid runtime
// projection exist, and to mark a failed birth as a hidden, cleanable `failed`
// record. Never touches builder_config, so the VL018 freeze trigger is unaffected.
export async function setVerseStatus(verseId, status) {
  const { data, error } = await supabase
    .from("verses")
    .update({ status })
    .eq("verse_id", verseId)
    .select("verse_id, status")
    .single();
  if (error) throw error;
  return data;
}

// A3: the owner's archived list. `get_my_verses` is a database function that
// hard-filters `status = 'active'` for owned AND joined rows, so the restorable
// list cannot come from the RPC without a migration — and no migration was
// authorised. This is a plain owner-scoped read of the same table instead.
//
// Owner-scoped by `owner_user_id` at the query, never by a caller-supplied
// filter, and it returns ONLY the statuses asked for — `discarded` is never
// passed by the lifecycle authority, so a discarded Verse cannot appear here.
export async function fetchOwnedVersesByStatus(ownerUserId, statuses = []) {
  const list = (Array.isArray(statuses) ? statuses : [])
    .map((s) => String(s || "").trim().toLowerCase())
    .filter(Boolean);
  if (!Number.isFinite(Number(ownerUserId)) || Number(ownerUserId) <= 0) return [];
  if (list.length === 0) return [];

  const { data, error } = await supabase
    .from("verses")
    .select("verse_id, slug, template_key, visibility, status, builder_config, compiled_payload")
    .eq("owner_user_id", Number(ownerUserId))
    .in("status", list)
    .order("verse_id", { ascending: false })
    .limit(200);
  if (error) throw error;

  return (data || []).map((row) => {
    const surface = effectiveBuilderSurface(row);
    return {
      verse_id: Number(row.verse_id),
      slug: row.slug,
      name: row.compiled_payload?.name || surface.name || row.slug,
      template_key: row.template_key,
      visibility: row.visibility,
      status: row.status,
      tagline: surface.tagline || null,
      recipe_key: row.compiled_payload?.manifest?.recipe?.key || null,
      author_description: String(surface.authorDescription || "").trim() || null,
    };
  });
}

// Invite rows are inserted with `token_hash`/`token_tail` from
// `roraArch/contracts/inviteToken.js`; the plaintext token is never a column.
export async function insertVerseInvite(row) {
  const { data, error } = await supabase
    .from("verse_invites")
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function countRecentInvites(verseId) {
  const oneHourAgo = new Date(Date.now() - 3600000).toISOString();
  const { count, error } = await supabase
    .from("verse_invites")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .gte("created_at", oneHourAgo)
    .is("revoked_at", null);
  if (error) throw error;
  return count || 0;
}

/**
 * Invites one PERSON minted for a Verse in the last hour.
 *
 * The per-Verse ceiling alone was sufficient while only the owner could mint.
 * Once a mod or a custom role can, it stops being a limit on anyone: one
 * member can spend the whole Verse's hourly budget and lock every other
 * inviter out, which is a denial of service dressed as a rate limit. The two
 * ceilings answer different questions and both have to hold.
 */
export async function countRecentInvitesByActor(verseId, actorUserId) {
  const oneHourAgo = new Date(Date.now() - 3600000).toISOString();
  const { count, error } = await supabase
    .from("verse_invites")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .eq("created_by", Number(actorUserId))
    .gte("created_at", oneHourAgo)
    .is("revoked_at", null);
  if (error) throw error;
  return count || 0;
}

/**
 * Every invite ever minted for a Verse, newest first.
 *
 * Deliberately returns the raw rows, TOKEN INCLUDED, because the model is not
 * the redaction boundary — the service is. A model that pre-redacted would
 * make the revoke path (which needs to match a row) reach for a second read,
 * and two reads of the same row is how a list and an action disagree about
 * what they are looking at.
 *
 * Capped: a Verse that has minted hundreds of links does not need all of them
 * on screen, and an unbounded read here is the kind that only hurts the
 * busiest Verse.
 */
export async function listVerseInvites(verseId, { limit = 100 } = {}) {
  const { data, error } = await supabase
    .from("verse_invites")
    .select("id, verse_id, created_by, token, token_hash, token_tail, expires_at, max_uses, use_count, revoked_at, created_at")
    .eq("verse_id", verseId)
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(Number(limit) || 100, 200)));
  if (error) throw error;
  return data || [];
}

/**
 * One invite by its primary key.
 *
 * The token-keyed lookup below is the PUBLIC path — it is how a recipient's
 * link resolves. This one is the OPERATOR path: the owner's link list is
 * keyed on id precisely so revoking from that list never has to put a live
 * join token in a URL, a browser history entry, or a server access log.
 */
export async function fetchInviteById(inviteId) {
  const id = Number(inviteId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const { data, error } = await supabase
    .from("verse_invites")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchInviteByToken(token) {
  // Tokens are stored HASHED (`token_hash`, 2026-09-13_protected_tokens.sql).
  // A row minted by code older than that still carries the plaintext in
  // `token`; the fallback below reads it until `protectedInvitesBackfill`
  // has hashed every remaining row, after which the fallback is retired.
  const hash = inviteTokenHash(token);
  if (!hash) return null;
  const byHash = await supabase
    .from("verse_invites")
    .select("*")
    .eq("token_hash", hash)
    .maybeSingle();
  if (byHash.error) throw byHash.error;
  if (byHash.data) return byHash.data;
  if (String(process.env.RORA_INVITE_LEGACY_LOOKUP || "true").toLowerCase() === "false") return null;
  const { data, error } = await supabase
    .from("verse_invites")
    .select("*")
    .eq("token", String(token))
    .maybeSingle();
  if (error) throw error;
  return data;
}

// VERSE-B6S2: `includeMetadata` is opt-in. The metadata column holds the custom
// role id and the owner-facing moderation notes, so only callers that need the
// role (member moderation, the roster's requester) or must rewrite the column
// whole (member moderation) ask for it; nothing else starts carrying the notes.
const MEMBERSHIP_COLUMNS = "id, verse_id, user_id, role, subaccount_id, status, joined_at";
const membershipColumns = (includeMetadata) => (includeMetadata ? `${MEMBERSHIP_COLUMNS}, metadata` : MEMBERSHIP_COLUMNS);

export async function fetchActiveMembership(verseId, userId, { includeMetadata = false } = {}) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select(membershipColumns(includeMetadata))
    .eq("verse_id", verseId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchActiveMembershipBySubAccId({ verseId, subAccId, includeMetadata = false }) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select(membershipColumns(includeMetadata))
    .eq("verse_id", verseId)
    .eq("subaccount_id", subAccId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchMembershipBySubAccId({ verseId, subAccId, includeMetadata = false }) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select(membershipColumns(includeMetadata))
    .eq("verse_id", verseId)
    .eq("subaccount_id", subAccId)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Channel Hub Member Moderation primitive (blueprint §7.4, parking3 §15.1).
// Returns the updated row. Caller is responsible for permission/policy
// enforcement — this function only writes the columns it is given.
export async function updateMembershipById({ membershipId, patch }) {
  const allowed = ["role", "status", "metadata"];
  const safePatch = {};
  for (const key of allowed) {
    if (patch && Object.prototype.hasOwnProperty.call(patch, key)) {
      safePatch[key] = patch[key];
    }
  }
  if (Object.keys(safePatch).length === 0) {
    return null;
  }
  const { data: existing, error: existingError } = await supabase
    .from("verse_memberships")
    .select("id, role, status, metadata")
    .eq("id", membershipId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) return null;
  const { data, error } = await supabase.rpc("mutate_self_verse_membership_v1", {
    p_membership_id: Number(membershipId),
    p_role: safePatch.role ?? existing.role,
    p_status: safePatch.status ?? existing.status,
    p_metadata: safePatch.metadata ?? existing.metadata ?? {},
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : data || null;
}

export async function listActiveMembershipSubAccIds({ verseId }) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("subaccount_id, user_id")
    .eq("verse_id", verseId)
    .eq("status", "active")
    .not("subaccount_id", "is", null);
  if (error) throw error;
  const memberships = data || [];
  const subaccountIds = Array.from(
    new Set(memberships.map((row) => row?.subaccount_id).filter((id) => id != null))
  );
  if (subaccountIds.length === 0) return [];

  const { data: subaccounts, error: subaccountError } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id")
    .in("id", subaccountIds);
  if (subaccountError) throw subaccountError;
  return selectVerseBoundSubaccountIds({ verseId, memberships, subaccounts });
}

// Canonical chat reads may include messages from members who have since left,
// but they must never project a sender profile from another Verse. Return every
// subaccount historically owned by this Verse; callers use the ids as both a
// query fence and a defense-in-depth response filter.
export async function listVerseSubAccountIds({ verseId }) {
  const numericVerseId = Number(verseId);
  if (!Number.isSafeInteger(numericVerseId) || numericVerseId <= 0) return [];
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, verse_id")
    .eq("verse_id", numericVerseId);
  if (error) throw error;
  return selectVerseBoundSubaccountIds({ verseId: numericVerseId, subaccounts: data || [] });
}

export async function countRecentMembershipJoins(userId) {
  const oneHourAgo = new Date(Date.now() - 3600000).toISOString();
  const { count, error } = await supabase
    .from("verse_memberships")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gt("joined_at", oneHourAgo);
  if (error) throw error;
  return count || 0;
}

export async function incrementInviteUseCount(inviteId, maxUses) {
  const maxAttempts = 8;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data: invite, error: fetchError } = await supabase
      .from("verse_invites")
      .select("use_count")
      .eq("id", inviteId)
      .single();
    if (fetchError) throw fetchError;
    if (maxUses != null && invite.use_count >= maxUses) return 0;

    const { data: updated, error: updateError } = await supabase
      .from("verse_invites")
      .update({ use_count: invite.use_count + 1 })
      .eq("id", inviteId)
      .eq("use_count", invite.use_count)
      .select("id");
    if (updateError) throw updateError;
    if ((updated?.length || 0) > 0) return updated.length;
  }

  const { data: finalInvite, error: finalFetchError } = await supabase
    .from("verse_invites")
    .select("use_count")
    .eq("id", inviteId)
    .single();
  if (finalFetchError) throw finalFetchError;
  if (maxUses != null && finalInvite.use_count >= maxUses) return 0;

  const contentionError = new Error("Invite use counter contention exceeded retry budget");
  contentionError.code = "INVITE_USE_COUNT_CONTENTION";
  throw contentionError;
}

// COMMAND PANEL V2 — Phase 7.2 §5.1 (7.1 §F4 L5). `upsertMembership` WAS HERE
// AND IS DELETED.
//
// Zero callers, and it upserted `status: "active"` on conflict — so the first
// caller it ever gained on the join path would have silently REACTIVATED A
// BANNED MEMBERSHIP, while the real join path explicitly raises for exactly
// that case. A latent trap sitting next to a correct implementation, where the
// next person to need "add a member" would plausibly reach for the shorter one.
//
// Deleting it costs nothing measurable — the census before removal was zero
// references anywhere in the repository, tests included — and it is the only
// repair that cannot rot. A comment warning about it would have been one more
// thing to read and not the thing that stops it.

export async function revokeInvite(inviteId) {
  const { data, error } = await supabase
    .from("verse_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function countActiveMembers(verseId) {
  const { count, error } = await supabase
    .from("verse_memberships")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .eq("status", "active");
  if (error) throw error;
  return metricCount(count);
}

export async function fetchOwnerDisplayName(ownerUserId) {
  if (!ownerUserId) return null;
  // Use verse_sub_accounts profiledata for display name
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("profiledata")
    .eq("user_id", ownerUserId)
    .limit(1)
    .maybeSingle();
  if (error || !data) {
    // Fallback to auth.users raw_user_meta_data
    const { data: authUser, error: authErr } = await supabase.auth.admin.getUserById(ownerUserId);
    if (authErr || !authUser?.user) return null;
    const meta = authUser.user.user_metadata || authUser.user.raw_user_meta_data || {};
    return meta.display_name || meta.full_name || meta.name || null;
  }
  const pd = data.profiledata || {};
  return pd.displayName || pd.display_name || pd.username || null;
}

export async function fetchVerseAuthorProfile(ownerUserId, { viewerUserId = null } = {}) {
  const userId = Number(ownerUserId);
  if (!Number.isFinite(userId) || userId <= 0) return null;

  const [accountResult, profileResult] = await Promise.all([
    supabase
      .from("rora")
      .select("id, username, name")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("user_profiles")
      .select("user_id, profile_picture, privacy_settings")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (accountResult.error) throw accountResult.error;
  if (profileResult.error) throw profileResult.error;

  const account = accountResult.data;
  if (!account) return null;
  // The preview's creator card links to this Main account. Native work/comment
  // authors have their own Verse-persona projection and are never a fallback.
  const picture = profileResult.data?.profile_picture;
  let avatarUrl = null;
  if (typeof picture === "string" && picture.trim()) {
    try {
      const viewerId = Number(viewerUserId);
      const authenticated = Number.isSafeInteger(viewerId) && viewerId > 0;
      if (authenticated && viewerId === userId) {
        avatarUrl = resolveProfilePicture(picture);
      } else {
        const [visibilityById, blocked] = await Promise.all([
          getEffectiveProfileVisibilityMany([userId], {
            legacyByUserId: new Map([[userId, profileResult.data?.privacy_settings || {}]]),
          }),
          authenticated ? isBlocked(viewerId, userId) : false,
        ]);
        const visibility = visibilityById.get(userId) || "private";
        const isFriend = !blocked && authenticated && visibility === "friends"
          ? await areFriends(userId, viewerId) : false;
        if (!blocked && canViewAtVisibility({ visibility, isFriend })) {
          avatarUrl = resolveProfilePicture(picture);
        }
      }
    } catch (error) {
      logger.warn({ code: error?.code, where: "fetchVerseAuthorProfile.avatar" }, "Verse creator picture withheld");
    }
  }
  const username = String(account.username || "").trim();
  const displayName = String(account.name || username || "Verse author").trim();
  return {
    userId,
    username: username || null,
    displayName,
    avatarUrl,
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Chat V2 room model
// ──────────────────────────────────────────────────────────────────────────
// All chat room CRUD goes through these helpers. They use the
// service-role supabase client (RLS bypass) because the route handlers do
// their own ownership/membership checks before calling them.

export async function listVerseRooms({ verseId, userId }) {
  // Public rooms: visible to all members of the verse.
  // Private rooms: visible only to room members or the verse owner.

  const [publicRes, ownerRes, memberRoomsRes] = await Promise.all([
    supabase
      .from("verse_chat_rooms")
      .select("id, verse_id, name, topic, is_private, created_by, created_at, status, sort_index")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .eq("is_private", false)
      .order("sort_index", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("verses")
      .select("owner_user_id")
      .eq("verse_id", verseId)
      .maybeSingle(),
    supabase
      .from("verse_chat_room_members")
      .select("room_id")
      .eq("user_id", userId)
      .eq("status", "active"),
  ]);

  if (publicRes.error)      throw publicRes.error;
  if (ownerRes.error)       throw ownerRes.error;
  if (memberRoomsRes.error) throw memberRoomsRes.error;

  const isOwner = ownerRes.data?.owner_user_id != null
    && Number(ownerRes.data.owner_user_id) === Number(userId);

  const memberRoomIds = (memberRoomsRes.data || []).map((r) => r.room_id);

  let privateRows = [];
  if (isOwner) {
    const { data, error } = await supabase
      .from("verse_chat_rooms")
      .select("id, verse_id, name, topic, is_private, created_by, created_at, status, sort_index")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .eq("is_private", true)
      .order("sort_index", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    privateRows = data || [];
  } else if (memberRoomIds.length > 0) {
    const { data, error } = await supabase
      .from("verse_chat_rooms")
      .select("id, verse_id, name, topic, is_private, created_by, created_at, status, sort_index")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .eq("is_private", true)
      .in("id", memberRoomIds)
      .order("sort_index", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    privateRows = data || [];
  }

  const allRooms = [...(publicRes.data || []), ...privateRows];

  // PHASE 11UX — Embed channel rows under each room so the frontend can
  // resolve channel slug → channel_id without a second round trip. Empty
  // for verses that don't use a recipe with channels (no rows in
  // verse_chat_channels for this verse_id).
  if (allRooms.length === 0) return allRooms;
  try {
    const channels = await listVerseChannelsForVerse({ verseId });
    if (channels.length > 0) {
      const byRoom = new Map();
      for (const c of channels) {
        if (!byRoom.has(c.room_id)) byRoom.set(c.room_id, []);
        byRoom.get(c.room_id).push(c);
      }
      for (const room of allRooms) {
        room.channels = byRoom.get(room.id) || [];
      }
    } else {
      for (const room of allRooms) room.channels = [];
    }
  } catch (channelErr) {
    // Channels are best-effort here. A failure must not break the
    // existing rooms-only contract.
    for (const room of allRooms) room.channels = [];
  }
  return allRooms;
}

export async function getVerseRoomById({ roomId }) {
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .select("id, verse_id, name, topic, is_private, created_by, created_at, status, sort_index")
    .eq("id", roomId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getDefaultVerseRoom({ verseId }) {
  // The "fall back to main" target for legacy callers that omit room_id.
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .select("id, verse_id, name, is_private, status")
    .eq("verse_id", verseId)
    .eq("name", "main")
    .eq("is_private", false)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function insertVerseRoom({ verseId, name, topic, isPrivate, createdBy, sortIndex = 0 }) {
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .insert([{
      verse_id:   verseId,
      name,
      topic:      topic || null,
      is_private: !!isPrivate,
      created_by: createdBy,
      sort_index: sortIndex,
    }])
    .select()
    .single();
  if (error) throw error;
  return data;
}

// PHASE 11UX — verse_chat_channels CRUD. Channels live under chatrooms
// and back the Channel Hub recipe (and any future recipe with named
// sub-channels). The legacy (verse_type, channel_key) and room_id
// message-routing paths keep working unchanged; channel_id is an optional
// extra dimension on verse_chat_messages.

const VERSE_CHANNEL_SELECT_COLS =
  "id, room_id, verse_id, slug, name, kind, topic, write_policy, read_policy, posting_mode, sort_index, status, created_by, created_at, updated_at, recipe_instance_id, recipe_origin_key, recipe_origin_kind";

export async function insertVerseChannel({
  roomId, verseId, slug, name, kind, topic, writePolicy, readPolicy, postingMode, sortIndex = 0, createdBy,
}) {
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .insert([{
      room_id:      roomId,
      verse_id:     verseId,
      slug:         String(slug || "").trim().slice(0, 40),
      name:         String(name || slug || "").trim().slice(0, 40),
      kind:         String(kind || "text").slice(0, 24),
      topic:        topic ? String(topic).slice(0, 200) : null,
      write_policy: String(writePolicy || "members"),
      read_policy:  String(readPolicy  || "members"),
      posting_mode: String(postingMode || "free"),
      sort_index:   Number.isFinite(sortIndex) ? sortIndex : 0,
      created_by:   createdBy,
    }])
    .select(VERSE_CHANNEL_SELECT_COLS)
    .single();
  if (error) throw error;
  return data;
}

export async function listVerseChannelsForVerse({ verseId }) {
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .select(VERSE_CHANNEL_SELECT_COLS)
    .eq("verse_id", verseId)
    .eq("status", "active")
    .order("room_id",    { ascending: true })
    .order("sort_index", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function getVerseChannelById({ channelId }) {
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .select(VERSE_CHANNEL_SELECT_COLS)
    .eq("id", channelId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getVerseChannelByRoomAndSlug({ roomId, slug }) {
  if (!roomId || !slug) return null;
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .select(VERSE_CHANNEL_SELECT_COLS)
    .eq("room_id", roomId)
    .eq("slug",    slug)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function patchVerseRoom({ roomId, name, topic, sortIndex }) {
  const patch = {};
  if (typeof name      === "string") patch.name       = name;
  if (typeof topic     === "string") patch.topic      = topic;
  if (Number.isFinite(sortIndex))    patch.sort_index = sortIndex;
  if (Object.keys(patch).length === 0) {
    return await getVerseRoomById({ roomId });
  }
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .update(patch)
    .eq("id", roomId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function archiveVerseRoom({ roomId }) {
  const { data, error } = await supabase
    .from("verse_chat_rooms")
    .update({ status: "archived" })
    .eq("id", roomId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function countActivePublicRooms({ verseId }) {
  const { count, error } = await supabase
    .from("verse_chat_rooms")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .eq("status", "active")
    .eq("is_private", false);
  if (error) throw error;
  return metricCount(count);
}

export async function countVerseRooms({ verseId }) {
  const { count, error } = await supabase
    .from("verse_chat_rooms")
    .select("id", { count: "exact", head: true })
    .eq("verse_id", verseId)
    .eq("status", "active");
  if (error) throw error;
  return metricCount(count);
}

export async function addRoomMember({ roomId, userId, invitedBy }) {
  const { data, error } = await supabase
    .from("verse_chat_room_members")
    .upsert(
      [{ room_id: roomId, user_id: userId, invited_by: invitedBy, status: "active" }],
      { onConflict: "room_id,user_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function isRoomMember({ roomId, userId }) {
  const { data, error } = await supabase
    .from("verse_chat_room_members")
    .select("id")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

// ──────────────────────────────────────────────────────────────────────────
// Verse System V2 — Phase C3: Private room member management
// ──────────────────────────────────────────────────────────────────────────
// These helpers back the three owner-facing endpoints introduced in the
// completion pass:
//   - GET  /verses/:id/rooms/:roomId/members
//   - DELETE /verses/:id/rooms/:roomId/members/:userId
//   - GET  /verses/:id/rooms/:roomId/eligible-members?q=...
//
// Ownership, room existence, and private/public checks are enforced by the
// route handlers before these model functions are called.

export async function listRoomMembersWithProfiles({ roomId }) {
  // Active members of a room with a light profile join so the owner UI can
  // show usernames/display names without another round trip. We join
  // verse_sub_accounts per-user rather than per-row so we match the
  // current subaccount identity of each member.
  const { data: memberRows, error: memberErr } = await supabase
    .from("verse_chat_room_members")
    .select("id, room_id, user_id, invited_by, joined_at, status")
    .eq("room_id", roomId)
    .eq("status", "active")
    .order("joined_at", { ascending: true });
  if (memberErr) throw memberErr;

  const rows = memberRows || [];
  if (rows.length === 0) return [];

  const userIds = [...new Set(rows.map((r) => Number(r.user_id)).filter(Number.isFinite))];
  const { data: subRows, error: subErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, profiledata")
    .in("user_id", userIds);
  if (subErr) throw subErr;

  // Pick the first subaccount row per user as a display proxy.
  const profileByUser = new Map();
  for (const s of subRows || []) {
    if (!profileByUser.has(Number(s.user_id))) {
      profileByUser.set(Number(s.user_id), s.profiledata || {});
    }
  }

  return rows.map((r) => {
    const pd = profileByUser.get(Number(r.user_id)) || {};
    return {
      id:             Number(r.id),
      room_id:        Number(r.room_id),
      user_id:        Number(r.user_id),
      invited_by:     r.invited_by != null ? Number(r.invited_by) : null,
      joined_at:      r.joined_at || null,
      status:         r.status,
      display_name:   pd.displayName || pd.display_name || pd.username || null,
      username:       pd.username || null,
      avatar_url:     personaPicture(pd.pfp || pd.avatar || pd.avatar_url || null),
    };
  });
}

export async function removeRoomMember({ roomId, userId }) {
  // Soft-remove: flip to status='removed' so audit trails survive and any
  // future "left/rejoined" flow can distinguish. Matches the soft-delete
  // pattern used elsewhere in verse_memberships.
  const { data, error } = await supabase
    .from("verse_chat_room_members")
    .update({ status: "removed" })
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .eq("status", "active")
    .select()
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function fetchEligibleRoomMembers({ verseId, roomId, query, limit = 20 }) {
  // Eligible = users who are active members of the verse AND have a
  // subaccount for this verse's template, minus users who are already
  // active members of the room. Search matches username / display name.
  // Kept deliberately small (limit ≤ 20) to stay within "search-before-add".

  const { data: memberRows, error: memErr } = await supabase
    .from("verse_memberships")
    .select("user_id, subaccount_id, role, status")
    .eq("verse_id", verseId)
    .eq("status", "active");
  if (memErr) throw memErr;

  const verseMemberIds = (memberRows || []).map((m) => Number(m.user_id)).filter(Number.isFinite);
  if (verseMemberIds.length === 0) return [];

  const { data: existingRows, error: exErr } = await supabase
    .from("verse_chat_room_members")
    .select("user_id")
    .eq("room_id", roomId)
    .eq("status", "active");
  if (exErr) throw exErr;
  const existingIds = new Set((existingRows || []).map((r) => Number(r.user_id)));

  const candidateIds = verseMemberIds.filter((id) => !existingIds.has(id));
  if (candidateIds.length === 0) return [];

  // Pull subaccount identity for candidate members.
  const { data: subRows, error: subErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, profiledata")
    .in("user_id", candidateIds);
  if (subErr) throw subErr;

  const q = String(query || "").trim().toLowerCase();
  const seen = new Set();
  const out = [];
  for (const s of subRows || []) {
    const uid = Number(s.user_id);
    if (seen.has(uid)) continue;
    seen.add(uid);
    const pd = s.profiledata || {};
    const username    = String(pd.username || "").toLowerCase();
    const displayName = String(pd.displayName || pd.display_name || "").toLowerCase();
    if (q && !username.includes(q) && !displayName.includes(q)) continue;
    out.push({
      user_id:      uid,
      subaccount_id: Number(s.id),
      display_name:  pd.displayName || pd.display_name || pd.username || null,
      username:      pd.username || null,
      avatar_url:    personaPicture(pd.pfp || pd.avatar || pd.avatar_url || null),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function getRoomMessagesByRoomId({
  roomId,
  limit = 50,
  before = null,
  // VERSE-B6 CH-HIST-1: `{ createdAt, id }`, rows strictly older in
  // (created_at, id) order. Wins over `before`.
  keyset = null,
  channelId = null,
  roomOnly = false,
  senderSubaccountIds = null,
}) {
  if (Array.isArray(senderSubaccountIds) && senderSubaccountIds.length === 0) return [];
  let q = supabase
    .from("verse_chat_messages")
    .select(`
      id,
      verse_type,
      channel_key,
      room_id,
      channel_id,
      sender_subaccount_id,
      content,
      content_enc,
      reply_to_message_id,
      media_url,
      media_type,
      created_at,
      edited_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
        id,
        profiledata
      )
    `)
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  // PHASE 11UX — When channel_id is supplied (Channel Hub recipe), restrict
  // results to that specific channel under the room. Legacy callers omit it
  // and continue to see all messages for the room.
  if (channelId != null) q = q.eq("channel_id", channelId);
  else if (roomOnly === true) q = q.is("channel_id", null);
  if (Array.isArray(senderSubaccountIds)) q = q.in("sender_subaccount_id", senderSubaccountIds);
  if (keyset) q = q.or(`created_at.lt.${keyset.createdAt},and(created_at.eq.${keyset.createdAt},id.lt.${keyset.id})`);
  else if (before) q = q.lt("created_at", before);

  const { data, error } = await q;
  if (error) throw error;
  return openMessageRows({ table: "verse_chat_messages", rows: data || [] });
}

// Minimal reply-target lookup for the authoritative chat boundary.  Content
// and sender/profile fields are intentionally excluded: a rejected reply must
// not disclose anything about a foreign message.
export async function getVerseChatMessageById({ messageId }) {
  if (messageId == null || String(messageId).trim() === "") return null;
  const { data, error } = await supabase
    .from("verse_chat_messages")
    .select("id, verse_type, channel_key, room_id, channel_id")
    .eq("id", String(messageId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getVerseChatMessageForMutation({ messageId }) {
  if (messageId == null || String(messageId).trim() === "") return null;
  const { data, error } = await supabase
    .from("verse_chat_messages")
    .select("id, verse_type, channel_key, room_id, channel_id, recipe_instance_id, sender_subaccount_id, content, content_enc, media_url, media_type, media_storage_provider, media_storage_bucket, media_storage_object_key, reply_to_message_id, created_at, edited_at")
    .eq("id", String(messageId))
    .maybeSingle();
  if (error) throw error;
  return data ? openMessageRow({ table: "verse_chat_messages", row: data }) : null;
}

export async function mutateOwnedVerseChatMessage({ messageId, senderSubAccId, operation, content = null }) {
  const op = String(operation);
  // Trimmed here for the same reason as the DM edit: the envelope must carry
  // exactly the text the function stores in the readable column.
  const text = content == null ? "" : String(content).trim();
  const { data, error } = await supabase.rpc("mutate_owned_verse_chat_message_v1", {
    p_message_id: String(messageId),
    p_sender_subaccount_id: Number(senderSubAccId),
    p_operation: op,
    ...(op === "edit"
      ? mutationArguments({ table: "verse_chat_messages", id: messageId, text })
      : { p_content: null, p_content_enc: null }),
  });
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] || null : data || null;
  if (!semantic?.result) return semantic;
  return { ...semantic, result: openMessageRow({ table: "verse_chat_messages", row: semantic.result }) };
}

// PHASE 11UX v2 — Channel Hub recipe completion pass.
// Channel-row patch helper + setup-task + read-marker upserts. All three
// land alongside migration 20260510000064_channel_hub_v2_recipe.sql.

// COMMAND PANEL V2 — Phase 7.2 §5.2 (7.1 §F4 L7). THE CHANNEL POLICY ALLOWLIST.
//
// ─── WHAT THE BRIEF SAID, AND WHAT THE DATABASE ACTUALLY DOES ───────────────
//
// §5.2 says an owner PATCHing `write_policy: "everyone"` "silently makes the
// channel owner-only", because `patchVerseChannel` wrote `String(writePolicy)`
// with no allowlist and `channelPolicyAllows` returns false for anything it
// does not recognise.
//
// MEASURED LIVE, THAT IS NOT WHAT HAPPENS. `verse_chat_channels` already
// carries three CHECK constraints — `write_policy_chk`, `read_policy_chk` and
// `posting_mode_chk` — so `"everyone"` is REFUSED by the database with 23514.
// The row never changes. What the owner gets is
// `patchVerseChannelHandler`'s catch-all: HTTP 500, "Failed to update channel",
// naming no field.
//
// So the defect is real and it is a DIFFERENT defect: a client mistake
// presenting as a server error, with nothing to tell the client which of six
// fields was wrong. The repair is the same allowlist either way, and it is
// worth more now, not less.
//
// ─── WHY IT THROWS RATHER THAN DROPPING THE FIELD ──────────────────────────
//
// Silently ignoring an unrecognised value would be the brief's own complaint in
// a new place: the PATCH would return 200 with the old policy and the owner
// would believe they had changed it. A typed refusal is the only outcome that
// tells the truth, and `patchVerseChannelHandler` maps it to a 400 that names
// the field.
//
// ─── AND THE FAILURE STAYS CLOSED ──────────────────────────────────────────
//
// `channelPolicyAllows` is deliberately UNCHANGED. It still returns false for
// anything it does not recognise, so a value that reaches storage some other
// way — a direct write, a future migration, drift — still denies rather than
// permits. The allowlist is the gate at the door; fail-closed is the floor
// under it, and this repair adds the first without removing the second.
//
// The vocabularies are the exact live CHECK bodies, measured on 2026-08-21.
export const VERSE_CHANNEL_POLICY_VALUES = Object.freeze({
  write_policy: Object.freeze(["members", "mod", "owner"]),
  read_policy: Object.freeze(["members", "mod", "owner"]),
  posting_mode: Object.freeze(["free", "announcements"]),
});

export const VERSE_CHANNEL_POLICY_INVALID = "VERSE_CHANNEL_POLICY_INVALID";

// The channel kinds a Verse creates (the panel's declared form options and the
// recipe starters). Checked on create (SR-CHANNEL-KIND-01): an unknown kind
// stored by a direct request would be a channel no client renders.
export const VERSE_CHANNEL_KINDS = Object.freeze(["text", "announcements", "rules", "media"]);

function assertChannelPolicyValue(column, value) {
  const allowed = VERSE_CHANNEL_POLICY_VALUES[column];
  const normalized = String(value).trim().toLowerCase();
  if (allowed.includes(normalized)) return normalized;
  const error = new Error(
    `Invalid ${column}: expected one of ${allowed.join(", ")}`,
  );
  error.code = VERSE_CHANNEL_POLICY_INVALID;
  error.field = column;
  error.allowed = allowed;
  throw error;
}

export async function patchVerseChannel({ channelId, name, topic, writePolicy, readPolicy, postingMode, sortIndex }) {
  const patch = {};
  if (typeof name === "string")        patch.name         = name.trim().slice(0, 40);
  if (typeof topic === "string")       patch.topic        = topic.slice(0, 200);
  if (writePolicy)                     patch.write_policy = assertChannelPolicyValue("write_policy", writePolicy);
  if (readPolicy)                      patch.read_policy  = assertChannelPolicyValue("read_policy", readPolicy);
  if (postingMode)                     patch.posting_mode = assertChannelPolicyValue("posting_mode", postingMode);
  if (Number.isFinite(sortIndex))      patch.sort_index   = Number(sortIndex);
  if (!Object.keys(patch).length) {
    return await getVerseChannelById({ channelId });
  }
  patch.updated_at = new Date().toISOString();
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .update(patch)
    .eq("id", channelId)
    .select(VERSE_CHANNEL_SELECT_COLS)
    .single();
  if (error) throw error;
  return data;
}

export async function upsertVerseChannelRead({ channelId, userId, verseId, lastReadAt }) {
  const row = {
    channel_id:   channelId,
    user_id:      userId,
    verse_id:     verseId,
    last_read_at: lastReadAt || new Date().toISOString(),
    updated_at:   new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("verse_chat_channel_reads")
    .upsert([row], { onConflict: "channel_id,user_id" })
    .select("channel_id, user_id, verse_id, last_read_at, muted")
    .single();
  if (error) throw error;
  return data;
}

export async function upsertVerseSetupTask({ verseId, userId, taskKey }) {
  const row = {
    verse_id:     verseId,
    user_id:      userId,
    task_key:     taskKey,
    completed_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("verse_setup_tasks")
    .upsert([row], { onConflict: "verse_id,user_id,task_key" })
    .select("verse_id, user_id, task_key, completed_at")
    .single();
  if (error) throw error;
  return data;
}

export async function listVerseSetupTasksForUser({ verseId, userId }) {
  const { data, error } = await supabase
    .from("verse_setup_tasks")
    .select("verse_id, user_id, task_key, completed_at")
    .eq("verse_id", verseId)
    .eq("user_id",  userId);
  if (error) throw error;
  return data || [];
}

// PHASE 11UX Phase 3 — Read marker rollup helpers.
// listVerseChannelReadsForUser returns the user's last_read_at per channel
// in the verse, so the room/channel rails can compute unread badges in a
// single fetch instead of N round-trips.
export async function listVerseChannelReadsForUser({ verseId, userId }) {
  const { data, error } = await supabase
    .from("verse_chat_channel_reads")
    .select("channel_id, user_id, verse_id, last_read_at, muted")
    .eq("verse_id", verseId)
    .eq("user_id",  userId);
  if (error) throw error;
  return data || [];
}

// listLatestChannelMessageAt returns the latest verse_chat_messages.created_at
// per channel in the verse — used together with listVerseChannelReadsForUser
// to compute unread (latest > last_read_at). Best-effort; an empty array
// here just means "no messages anywhere yet."
export async function listLatestChannelMessageAt({ verseId }) {
  const channelIds = (
    await supabase
      .from("verse_chat_channels")
      .select("id")
      .eq("verse_id", verseId)
  ).data?.map((c) => Number(c.id)) || [];
  // The unread badge compares this with `last_read_at`, so it is the latest
  // DELIVERY time; a held message neither lights the badge nor moves it.
  const { data, error } = await withDeliveryOrder((delivery) => {
    let q = supabase
      .from("verse_chat_messages")
      .select(delivery ? "channel_id, created_at, visible_at" : "channel_id, created_at")
      .not("channel_id", "is", null)
      .in("channel_id", channelIds);
    if (delivery) q = q.not("visible_at", "is", null);
    return q.order(delivery ? "visible_at" : "created_at", { ascending: false });
  });
  if (error) throw error;
  const latest = new Map();
  for (const row of data || []) {
    const cid = Number(row.channel_id);
    if (!latest.has(cid)) latest.set(cid, row.visible_at || row.created_at);
  }
  return Array.from(latest.entries()).map(([channelId, lastAt]) => ({
    channel_id:  channelId,
    last_msg_at: lastAt,
  }));
}

// PHASE 11UX Phase 3 — Pinned messages/notes/rules per channel.
export async function listVerseChannelPins({ channelId }) {
  const { data, error } = await supabase
    .from("verse_channel_pins")
    .select("id, channel_id, verse_id, message_id, kind, title, body, pinned_by, pinned_at, sort_index")
    .eq("channel_id", channelId)
    .order("sort_index", { ascending: true })
    .order("pinned_at",  { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function listVerseChannelPinsForVerse({ verseId }) {
  const { data, error } = await supabase
    .from("verse_channel_pins")
    .select("id, channel_id, verse_id, message_id, kind, title, body, pinned_by, pinned_at, sort_index")
    .eq("verse_id", verseId);
  if (error) throw error;
  return data || [];
}

export async function insertVerseChannelPin({ channelId, verseId, messageId, kind, title, body, pinnedBy, sortIndex }) {
  // verse_chat_messages.id is uuid in this database; pass through as string.
  const row = {
    channel_id:  channelId,
    verse_id:    verseId,
    message_id:  messageId != null ? String(messageId) : null,
    kind:        kind || "message",
    title:       title || null,
    body:        body  || null,
    pinned_by:   pinnedBy,
    sort_index:  Number.isFinite(sortIndex) ? Number(sortIndex) : 0,
  };
  const { data, error } = await supabase
    .from("verse_channel_pins")
    .insert([row])
    .select("id, channel_id, verse_id, message_id, kind, title, body, pinned_by, pinned_at, sort_index")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteVerseChannelPin({ pinId, verseId }) {
  const { data, error } = await supabase
    .from("verse_channel_pins")
    .delete()
    .eq("id", pinId)
    .eq("verse_id", verseId)
    .select("id, channel_id, verse_id")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// PHASE 11UX Phase 3 — Dismissed suggestions persistence.
export async function listVerseDismissedSuggestions({ verseId, userId }) {
  const { data, error } = await supabase
    .from("verse_dismissed_suggestions")
    .select("verse_id, user_id, suggestion_slug, dismissed_at")
    .eq("verse_id", verseId)
    .eq("user_id",  userId);
  if (error) throw error;
  return data || [];
}

export async function upsertVerseDismissedSuggestion({ verseId, userId, suggestionSlug }) {
  const row = {
    verse_id:        verseId,
    user_id:         userId,
    suggestion_slug: String(suggestionSlug || "").trim().toLowerCase().slice(0, 40),
    dismissed_at:    new Date().toISOString(),
  };
  if (!row.suggestion_slug) throw new Error("Missing suggestion slug");
  const { data, error } = await supabase
    .from("verse_dismissed_suggestions")
    .upsert([row], { onConflict: "verse_id,user_id,suggestion_slug" })
    .select("verse_id, user_id, suggestion_slug, dismissed_at")
    .single();
  if (error) throw error;
  return data;
}

// PHASE 11UX Phase 3 — Channel access requests.
// VERSE-B6 owner Q6 (C6-CH-GRANT): per-member channel grants. The production
// chat authority (`createChannelHubChatAuthority({ model: verseModel })`) reads
// `hasActiveChannelGrant` when a channel policy alone would refuse.
export {
  approveChannelAccessRequest,
  hasActiveChannelGrant,
  listActiveChannelGrantIds,
  listChannelAccessMembers,
  listVerseChannelGrants,
  listVerseChannelGrantsBounded,
  readChannelGrantStatus,
  revokeChannelGrant,
} from "./channelHub/access/channelGrants.js";

export async function listVerseChannelAccessRequests({ verseId, status = "pending" }) {
  let q = supabase
    .from("verse_channel_access_requests")
    .select("id, verse_id, channel_id, user_id, note, status, requested_at, resolved_at, resolved_by");
  q = q.eq("verse_id", verseId);
  if (status && status !== "all") q = q.eq("status", status);
  q = q.order("requested_at", { ascending: false });
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function insertVerseChannelAccessRequest({ verseId, channelId, userId, note }) {
  const row = {
    verse_id:   verseId,
    channel_id: channelId,
    user_id:    userId,
    note:       note ? String(note).slice(0, 240) : null,
    status:     "pending",
  };
  const { data, error } = await supabase
    .from("verse_channel_access_requests")
    .insert([row])
    .select("id, verse_id, channel_id, user_id, note, status, requested_at")
    .single();
  if (error) throw error;
  return data;
}

export async function getVerseChannelAccessRequest({ requestId, verseId }) {
  const { data, error } = await supabase
    .from("verse_channel_access_requests")
    .select("id, verse_id, channel_id, user_id, note, status, requested_at, resolved_at, resolved_by")
    .eq("id", requestId)
    .eq("verse_id", verseId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function resolveVerseChannelAccessRequest({ requestId, verseId, resolverUserId, status }) {
  if (status !== "denied" && status !== "cancelled") {
    throw new Error("Invalid request resolution status");
  }
  const patch = {
    status,
    resolved_at: new Date().toISOString(),
    resolved_by: resolverUserId,
  };
  const { data, error } = await supabase
    .from("verse_channel_access_requests")
    .update(patch)
    .eq("id", requestId)
    .eq("verse_id", verseId)
    .eq("status", "pending")
    .select("id, verse_id, channel_id, user_id, note, status, requested_at, resolved_at, resolved_by")
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// PHASE 11UX Phase 3 — Channel soft-archive (flips verse_chat_channels.status).
export async function archiveVerseChannel({ channelId }) {
  const { data, error } = await supabase
    .from("verse_chat_channels")
    .update({ status: "archived", updated_at: new Date().toISOString() })
    .eq("id", channelId)
    .select(VERSE_CHANNEL_SELECT_COLS)
    .single();
  if (error) throw error;
  return data;
}

// COMMAND PANEL V2 — Phase 6. How many ACTIVE members hold each custom role.
//
// A dedicated read rather than a widened `listVerseMembershipsForRail`: that
// function joins subaccounts and builds a display projection, and an owner
// asking "who does this role reach" needs a count, not a roster. It selects
// `metadata` because Phase 6 stores the custom role there — `verse_memberships.role`
// keeps a grade the database's chat authority recognises (see
// `CUSTOM_ROLE_METADATA_KEY`).
//
// VERSE-B6S2 (SR-D55-02): counted from the complete paged holder read below,
// not one unpaged read of every active membership, which a response cap
// (1,000 rows) cut short in a large Verse.
export async function countCustomRoleHolders({ verseId, metadataKey }, db = supabase) {
  const counts = {};
  for (const row of await listCustomRoleHolderRows({ verseId, metadataKey }, db)) {
    if (row.status === "active") counts[row.customRoleId] = (counts[row.customRoleId] || 0) + 1;
  }
  return counts;
}

// VERSE-B6S2 (LG-ALL-members-04/05; iMac SR-D55-02): every membership row, in
// any status, that carries a custom role id: read page by page in id order to
// the end, because a response is capped (1,000 rows by default) and a holder
// past the cap must never be missed. A read past HOLDER_ROW_LIMIT refuses
// rather than answering with an incomplete list.
const HOLDER_PAGE = 500;
const HOLDER_ROW_LIMIT = 100000;
export async function listCustomRoleHolderRows({ verseId, metadataKey }, db = supabase) {
  const rows = [];
  for (let from = 0; ; from += HOLDER_PAGE) {
    const { data, error } = await db
      .from("verse_memberships")
      .select("id, user_id, subaccount_id, role, status, metadata")
      .eq("verse_id", verseId)
      .not(`metadata->>${metadataKey}`, "is", null)
      .order("id", { ascending: true })
      .range(from, from + HOLDER_PAGE - 1);
    if (error) throw error;
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < HOLDER_PAGE) break;
    if (rows.length >= HOLDER_ROW_LIMIT) {
      const incomplete = new Error("custom role holder read incomplete");
      incomplete.code = "HOLDER_READ_INCOMPLETE";
      throw incomplete;
    }
  }
  return rows.map((row) => ({
    ...row,
    customRoleId: String(row?.metadata?.[metadataKey] ?? "").trim().toLowerCase() || null,
  })).filter((row) => row.customRoleId);
}

// VERSE-B6S2 (SR-D55-01): role definitions and holder clears in one database
// transaction (migration B6S2_2026-10-26_verse_custom_role_identity).
export async function applyVerseCustomRoles({ verseId, actorUserId, roles, removeRoleIds = [], expectedRoles = null }, db = supabase) {
  const { data, error } = await db.rpc("apply_verse_custom_roles_v1", {
    p_verse_id: Number(verseId),
    p_actor_user_id: Number(actorUserId),
    p_roles: roles,
    p_remove_role_ids: removeRoleIds,
    // SR-ROLES-CAS-01: compared with the stored list under the row lock; only
    // sent when the client asked for a compare-and-set.
    ...(Array.isArray(expectedRoles) ? { p_expected_roles: expectedRoles } : {}),
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] ?? null : data;
}

/** PostgREST "function not found" or Postgres "undefined function". */
export function isMissingDatabaseFunction(error) {
  return ["PGRST202", "42883"].includes(String(error?.code || ""));
}

// A roster picture as the browser value. Resource descriptors become the
// authenticated rendition gate; a URL goes through the Media Gateway like every
// other profile picture (`resolveProfilePicture`). A Verse profile saved before
// Storage went private still holds the direct Storage URL, which no longer
// loads, and the retired default hotlink becomes the local default. Absent stays
// null: the client draws the default itself (owner, 28 Oct: pictures missing in
// the Command Panel's People in older Verses).
function rosterMediaUrl(stored, { verseId, rendition }) {
  const value = projectStoredProfileMediaForCompatibility(stored, { verseId, rendition });
  if (!value) return null;
  if (rendition !== PROFILE_MEDIA_RENDITIONS.AVATAR) return projectMediaUrl(value) || null;
  const picture = resolveProfilePicture(value);
  return picture === DEFAULT_PROFILE_PICTURE_URL ? null : picture;
}

// PHASE 11UX Phase 3 — Verse membership listing (used by the Member rail
// to render truthful owner / mod / member groups instead of a static
// placeholder set). Caller is expected to be a verse member.
export async function listVerseMembershipsForRail({ verseId, includeHistorical = false, includeRestriction = false }, db = supabase) {
  let membershipQuery = db
    .from("verse_memberships")
    // PHASE 6 — `metadata` is selected for ONE field: the custom role id. The
    // projection below picks it out by name and nothing else from the row's
    // metadata is ever emitted, because that column also holds moderation notes
    // (`mute_note`, `ban_note`, `removal_note`) which are owner-facing and must
    // not travel on a roster every active member can read.
    .select("id, verse_id, user_id, subaccount_id, role, status, joined_at, metadata")
    .eq("verse_id", verseId);
  membershipQuery = includeHistorical
    ? membershipQuery.in("status", ["active", "left", "banned"])
    : membershipQuery.eq("status", "active");
  const { data: memberRows, error: memErr } = await membershipQuery
    .order("joined_at", { ascending: true });
  if (memErr) throw memErr;
  const rows = memberRows || [];
  if (rows.length === 0) return [];

  const subaccountIds = [...new Set(rows.map((r) => Number(r.subaccount_id)).filter(Number.isFinite))];
  if (subaccountIds.length === 0) return [];

  const { data: subRows, error: subErr } = await db
    .from("verse_sub_accounts")
    .select("id, user_id, verse_id, profiledata")
    .in("id", subaccountIds);
  if (subErr) throw subErr;

  const profileBySubaccount = new Map();
  for (const s of subRows || []) {
    if (Number(s.verse_id) !== Number(verseId)) continue;
    profileBySubaccount.set(Number(s.id), s);
  }

  return rows.flatMap((r) => {
    const subaccount = profileBySubaccount.get(Number(r.subaccount_id));
    if (!subaccount || Number(subaccount.user_id) !== Number(r.user_id)) return [];
    const pd = subaccount.profiledata || {};
    const metadata = _safeJson(pd.metadata) || {};
    return [{
      id:           Number(r.user_id),
      membership_id: Number(r.id),
      subaccount_id: r.subaccount_id != null ? Number(r.subaccount_id) : null,
      role:         String(r.role || "member"),
      // PHASE 6 — the custom role a member holds, or null. It rides on the
      // membership row's metadata rather than in `role`, because the database's
      // Channel Hub chat authority recognises only `owner | mod | member` and
      // denies on anything else (see `CUSTOM_ROLE_METADATA_KEY`). `role` is
      // therefore the floor-safe GRADE and this is the GRANT.
      custom_role:  String(
        (r.metadata && typeof r.metadata === "object" ? r.metadata.custom_role : null) ?? "",
      ).trim().toLowerCase() || null,
      status:       String(r.status || "active"),
      joined_at:    r.joined_at || null,
      display_name: pd.displayName || pd.display_name || pd.username || null,
      username:     pd.username || null,
      avatar_url:   rosterMediaUrl(pd.pfp || pd.avatar || pd.avatar_url, { verseId, rendition: PROFILE_MEDIA_RENDITIONS.AVATAR }),
      banner_url:   rosterMediaUrl(pd.banner || pd.banner_url, { verseId, rendition: PROFILE_MEDIA_RENDITIONS.BANNER }),
      bio:          pd.bio || "",
      links:        Array.isArray(pd.links) ? pd.links : [],
      metadata: {
        ...metadata,
        identifier: metadata.identifier || `ch-${verseId}-${r.user_id}`,
      },
      // VERSE-B6S2 (S20): the timeout an operator needs to see, and only that.
      // Read from the membership row's metadata like `custom_role`; the notes
      // beside it (`mute_note`, …) stay owner-facing and never leave here. Only
      // when the caller is an operator (the handler decides), and only a
      // timeout that hasn't ended.
      ...(includeRestriction ? { restriction: projectMembershipRestriction(r.metadata) } : {}),
    }];
  });
}

/** `{ mutedUntil }` for a timeout still running, else null. Exported for tests. */
export function projectMembershipRestriction(membershipMetadata, now = Date.now()) {
  const metadata = membershipMetadata && typeof membershipMetadata === "object" ? membershipMetadata : null;
  const until = metadata?.muted_until ? Date.parse(String(metadata.muted_until)) : NaN;
  return Number.isFinite(until) && until > now ? { mutedUntil: new Date(until).toISOString() } : null;
}

export async function sendRoomMessageByRoomId({
  roomId,
  verseType,
  channelKey,
  senderSubAccId,
  content,
  replyToId = null,
  mediaUrl = null,
  mediaType = null,
  mediaStorageProvider = null,
  mediaStorageBucket = null,
  mediaStorageObjectKey = null,
  // PHASE 11UX — Optional first-class channel id (verse_chat_channels.id).
  // When supplied, persists the message as part of that channel so the
  // Channel Hub recipe can fetch by channel_id without parsing channel_key.
  channelId = null,
  // Recipe instance soft link. Stamps the message so even after channel
  // renames/archives we can trace it back to a recipe instance for
  // analytics and the chat disappearance debugging trail. Nullable.
  recipeInstanceId = null,
  // Contract §3.3 insert-hold admission (see insertDmMessage).
  mediaAdmission = null,
  // CS6-ROOM-RETRY (migration 22): see sendRoomMessage.
  operationColumns = {},
}) {
  // The envelope is bound to the row id, so the id is chosen here rather
  // than by the database default.
  const id = randomUUID();
  const insertRow = {
    ...(operationColumns || {}),
    id,
    verse_type: verseType,
    channel_key: channelKey,
    room_id: roomId,
    sender_subaccount_id: senderSubAccId,
    ...messageColumns({ table: "verse_chat_messages", id, text: content }),
    reply_to_message_id: replyToId,
    media_url: mediaUrl,
    media_type: mediaType,
    media_storage_provider: mediaStorageProvider,
    media_storage_bucket: mediaStorageBucket,
    media_storage_object_key: mediaStorageObjectKey,
  };
  if (channelId != null) insertRow.channel_id = channelId;
  if (recipeInstanceId != null) insertRow.recipe_instance_id = recipeInstanceId;
  if (mediaAdmission) insertRow.media_admission = mediaAdmission;

  const { data, error } = await supabase
    .from("verse_chat_messages")
    .insert([insertRow])
    .select(`
      id, verse_type, channel_key, room_id, channel_id, recipe_instance_id, sender_subaccount_id, content, content_enc, reply_to_message_id, media_url, media_type, media_storage_provider, media_storage_bucket, media_storage_object_key, created_at, edited_at,
      sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (id, profiledata)
    `)
    .single();
  if (error) throw error;
  return openMessageRow({ table: "verse_chat_messages", row: data });
}

// ─────────────────────────────────────────────────────────────────────
// Referrals — attribution for a PUBLIC Verse
//
// A referral carries CREDIT, not access. Nothing here grants anything: the
// visibility gate admits any account to a public Verse with or without a code,
// which is exactly why these rows can be minted by someone who is not the
// owner. See `scripts/sql/2026-08-27_verse_referrals.sql`.
// ─────────────────────────────────────────────────────────────────────

/** One person's durable referral code for one Verse, or null. */
export async function fetchVerseReferral({ verseId, referrerUserId }) {
  const { data, error } = await supabase
    .from("verse_referrals")
    .select("id, verse_id, referrer_user_id, code, created_at")
    .eq("verse_id", verseId)
    .eq("referrer_user_id", Number(referrerUserId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function fetchVerseReferralByCode(code) {
  const clean = String(code || "").trim();
  if (!clean) return null;
  const { data, error } = await supabase
    .from("verse_referrals")
    .select("id, verse_id, referrer_user_id, code, created_at")
    .eq("code", clean)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Get-or-create, and it must be BOTH.
 *
 * `(verse_id, referrer_user_id)` is UNIQUE precisely so a link already pasted
 * somewhere keeps working — so a second share cannot mint a second code. Two
 * concurrent shares race here, and the loser gets a 23505 rather than a
 * duplicate; re-reading on conflict turns that into the same answer the winner
 * got, which is what "get or create" has to mean under concurrency.
 */
export async function ensureVerseReferral({ verseId, referrerUserId, code }) {
  const existing = await fetchVerseReferral({ verseId, referrerUserId });
  if (existing) return existing;

  const { data, error } = await supabase
    .from("verse_referrals")
    .insert({ verse_id: verseId, referrer_user_id: Number(referrerUserId), code })
    .select("id, verse_id, referrer_user_id, code, created_at")
    .single();

  if (error) {
    if (String(error.code) === "23505") {
      const raced = await fetchVerseReferral({ verseId, referrerUserId });
      if (raced) return raced;
    }
    throw error;
  }
  return data;
}

/**
 * Credit a join to a referral. Returns the row, or null when this person was
 * already credited to this Verse.
 *
 * FIRST REFERRAL WINS, enforced by the UNIQUE `(verse_id, joined_user_id)`
 * rather than by a read-then-write here — the read-then-write version has a
 * window in which two arrivals through two different links both look like the
 * first one.
 */
export async function recordVerseReferralConversion({ referralId, verseId, joinedUserId }) {
  const { data, error } = await supabase
    .from("verse_referral_conversions")
    .insert({
      referral_id: referralId,
      verse_id: verseId,
      joined_user_id: Number(joinedUserId),
    })
    .select("id, referral_id, verse_id, joined_user_id, created_at")
    .single();

  if (error) {
    // Already credited — to this referral or to someone else's. Either way
    // there is nothing to do and nothing to report as a failure.
    if (String(error.code) === "23505") return null;
    throw error;
  }
  return data;
}

/** How many people have joined through one referral code. */
export async function countVerseReferralConversions(referralId) {
  const { count, error } = await supabase
    .from("verse_referral_conversions")
    .select("id", { count: "exact", head: true })
    .eq("referral_id", referralId);
  if (error) throw error;
  return count || 0;
}

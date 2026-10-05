import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { appendCacheBuster, resolvePublicStorageUrl } from "../shared/storageUrl.js";
import * as repository from "../moderationArch/moderation/repository.js";
import { DECISION_STATES, SUBJECT_TYPES, VISIBILITY_STATES } from "../moderationArch/shared/contracts.js";
import * as seedAssetModel from "./seedAssetModel.js";
import * as verseModel from "./verseModel.js";

const OFFICIAL_RORA_USERNAME = "rora";
const OFFICIAL_RORA_NAME = "Rora";
const PROMOTION_CONTENT_ORIGIN = "seed_asset_promotion";
const authorCache = new Map();

function normalizeText(value) {
  return String(value || "").trim();
}

function isEligibleForPromotion(asset) {
  return Boolean(
    asset
    && asset.status === "processed"
    && asset.moderation_status === "approved"
    && asset.feed_eligible === true
  );
}

function buildSeedAssetCaption(asset) {
  return normalizeText(asset?.caption_raw);
}

function buildSeedAssetAltText(asset) {
  return (
    buildSeedAssetCaption(asset)
    || normalizeText(asset?.attribution_text)
    || "Curated by Rora"
  );
}

function buildSeedAssetImageUrl(asset) {
  const cacheBuster =
    asset?.processed_at
    || asset?.updated_at
    || asset?.published_at
    || asset?.id
    || "1";

  return (
    appendCacheBuster(resolvePublicStorageUrl(asset?.storage_object_key || null), cacheBuster)
    || normalizeText(asset?.image_url)
    || normalizeText(asset?.thumb_url)
    || null
  );
}

function buildPromotedMedia(asset) {
  const imageUrl = buildSeedAssetImageUrl(asset);
  if (!imageUrl) return [];

  return [{
    id: `seed-${asset.id}`,
    alt: buildSeedAssetAltText(asset),
    kind: "image",
    name: normalizeText(asset?.source_asset_id) || `seed-${asset.id}.jpg`,
    size: 0,
    isCover: true,
    url: imageUrl,
    storagePath: normalizeText(asset?.storage_object_key) || null,
  }];
}

function buildPromotedHashtags(asset) {
  return [...new Set(
    (Array.isArray(asset?.tags_raw) ? asset.tags_raw : [])
      .map((tag) => normalizeText(tag).replace(/^#/, ""))
      .filter(Boolean)
  )].slice(0, 10);
}

function buildPromotedMetadata(asset) {
  return {
    contentOrigin: PROMOTION_CONTENT_ORIGIN,
    editorial: {
      managedBy: "rora_official",
      curated: true,
    },
    seedAsset: {
      id: asset?.id || null,
      sourcePlatform: asset?.source_platform || null,
      sourceAssetId: asset?.source_asset_id || null,
      sourceUrl: asset?.source_url || null,
      sourcePageUrl: asset?.source_page_url || null,
      creatorName: asset?.creator_name || null,
      creatorUrl: asset?.creator_url || null,
      licenseType: asset?.license_type || null,
      licenseUrl: asset?.license_url || null,
      attributionText: asset?.attribution_text || null,
      storageObjectKey: asset?.storage_object_key || null,
      width: asset?.width ?? null,
      height: asset?.height ?? null,
      promotedAt: new Date().toISOString(),
    },
  };
}

/**
 * Normalize an embedding into the `[a,b,c]` literal pgvector accepts.
 *
 * THIS GUARD USED TO REQUIRE AN ARRAY, and that single condition is what left
 * 98.8% of the feed corpus with no vector. PostgREST returns a `vector` column
 * as a STRING — `"[0.0266,0.1110,…]"` — never a JS array, so `Array.isArray`
 * rejected every real embedding this function was ever handed. The label
 * beside it is a plain string and copied fine, which is why promoted posts
 * ended up carrying an aesthetic NAME with no vector behind it: the feed could
 * read what a post was called and never what it looked like.
 *
 * Both shapes are accepted now. The string path validates rather than trusts —
 * a malformed literal reaching a `vector(512)` column is a write that fails at
 * the database with a message nobody reads, and returning null here degrades
 * to "no vector" instead, which the caller already handles.
 */
function coerceVectorLiteral(value) {
  if (Array.isArray(value)) {
    if (!value.length) return null;
    const numbers = value
      .map((entry) => Number(entry))
      .filter((entry) => Number.isFinite(entry));
    if (!numbers.length) return null;
    return `[${numbers.join(",")}]`;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return null;
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return null;
    // Re-parsed rather than passed through: a literal that is already correct
    // survives unchanged, and one carrying a NaN, an empty slot or a stray
    // token is refused here rather than at the column.
    const numbers = inner.split(",").map((entry) => Number(entry.trim()));
    if (numbers.some((entry) => !Number.isFinite(entry))) return null;
    return `[${numbers.join(",")}]`;
  }

  return null;
}

function computePromotionModeration(asset) {
  if (asset?.status === "processed" && asset?.moderation_status === "approved" && asset?.feed_eligible === true) {
    return {
      visibilityState: VISIBILITY_STATES.VISIBLE,
      decisionState: DECISION_STATES.CLEAN,
    };
  }

  if (asset?.moderation_status === "review") {
    return {
      visibilityState: VISIBILITY_STATES.QUARANTINED,
      decisionState: DECISION_STATES.PENDING_REVIEW,
    };
  }

  return {
    visibilityState: VISIBILITY_STATES.REMOVED,
    decisionState: DECISION_STATES.PENDING_REVIEW,
  };
}

function resolvePromotionModerationState({ asset, visibilityState = null, decisionState = null } = {}) {
  const computed = computePromotionModeration(asset);
  if (!visibilityState || !decisionState) return computed;

  if (
    visibilityState === VISIBILITY_STATES.VISIBLE
    && decisionState === DECISION_STATES.CLEAN
    && !isEligibleForPromotion(asset)
  ) {
    return computed;
  }

  return {
    visibilityState,
    decisionState,
  };
}

async function fetchOfficialRoraUser() {
  const { data, error } = await supabase
    .from("rora")
    .select("id, username, name")
    .eq("username", OFFICIAL_RORA_USERNAME)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

async function fetchOfficialRoraSubaccountByUser({ userId, verseType }) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, acc_settings")
    .eq("user_id", userId)
    .eq("versetype", seedAssetModel.normalizeSeedVerseType(verseType))
    .is("deactivated_at", null)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

async function fallbackOfficialRoraSubaccount({ verseType }) {
  const rows = await verseModel.listSubAccountsByVerseType({
    verseType: seedAssetModel.normalizeSeedVerseType(verseType),
    pageSize: 200,
    maxRows: 400,
  });

  return rows.find((row) => {
    const profile = row?.profiledata && typeof row.profiledata === "object" ? row.profiledata : {};
    const username = normalizeText(profile?.username).replace(/^@+/, "").toLowerCase();
    const handle = normalizeText(profile?.handle).replace(/^@+/, "").toLowerCase();
    const name = normalizeText(profile?.name || profile?.displayName).toLowerCase();
    return username === OFFICIAL_RORA_USERNAME || handle === OFFICIAL_RORA_USERNAME || name === OFFICIAL_RORA_NAME.toLowerCase();
  }) || null;
}

async function getPostById(postId) {
  if (!postId) return null;
  const { data, error } = await supabase
    .from("rora_posts")
    .select("id, user_id, verse_subaccount_id, verse_type, metadata")
    .eq("id", Number(postId))
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

async function resolveOfficialRoraAuthor(verseType) {
  const normalizedVerseType = seedAssetModel.normalizeSeedVerseType(verseType);
  if (authorCache.has(normalizedVerseType)) return authorCache.get(normalizedVerseType);

  const officialUser = await fetchOfficialRoraUser();
  if (!officialUser?.id) {
    throw new Error(`Official Rora user '${OFFICIAL_RORA_USERNAME}' not found`);
  }

  const subAcc =
    await fetchOfficialRoraSubaccountByUser({
      userId: officialUser.id,
      verseType: normalizedVerseType,
    })
    || await fallbackOfficialRoraSubaccount({ verseType: normalizedVerseType });

  if (!subAcc?.id) {
    throw new Error(`Official Rora subaccount not found for verse '${normalizedVerseType}'`);
  }

  const author = {
    userId: Number(subAcc.user_id || officialUser.id),
    subAccId: Number(subAcc.id),
    verseType: normalizedVerseType,
  };
  authorCache.set(normalizedVerseType, author);
  return author;
}

async function detachMissingPromotedLink(asset) {
  if (!asset?.id || !asset?.promoted_post_id) return asset;
  const post = await getPostById(asset.promoted_post_id);
  if (post?.id) return asset;
  return seedAssetModel.updateSeedAsset(asset.id, { promoted_post_id: null });
}

async function upsertPromotedPostFeatureProjection({ asset, postId }) {
  const features = await seedAssetModel.getSeedAssetFeatures(asset?.id);
  if (!features) {
    await verseModel.upsertEmbeddingJob({
      postId,
      verseType: asset.verse_type,
      payload: {
        media: buildPromotedMedia(asset),
        caption: buildSeedAssetCaption(asset),
      },
      status: "pending",
    });
    return null;
  }

  const patch = {
    post_id: Number(postId),
    verse_type: seedAssetModel.normalizeSeedVerseType(asset?.verse_type),
    aesthetic_vec: features?.aesthetic_vec || {},
    top_aesthetic: features?.top_aesthetic || null,
    top_aesthetics: Array.isArray(features?.top_aesthetics) ? features.top_aesthetics : [],
    emb_model: features?.emb_model || null,
    emb_version: features?.emb_version || null,
    emb_updated_at: features?.emb_updated_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const imgLiteral = coerceVectorLiteral(features?.img_emb);
  const txtLiteral = coerceVectorLiteral(features?.txt_emb);
  if (imgLiteral) patch.img_emb = imgLiteral;
  if (txtLiteral) patch.txt_emb = txtLiteral;

  const { data, error } = await supabase
    .from("verse_feed_post_features")
    .upsert(patch, { onConflict: "post_id,verse_type" })
    .select("*")
    .single();

  if (error) {
    logger.warn(
      { err: error, context: "seedAssetPromotion.featureProjection", assetId: asset?.id, postId },
      "Promoted post feature projection failed; queuing normal embedding job"
    );
    await verseModel.upsertEmbeddingJob({
      postId,
      verseType: asset.verse_type,
      payload: {
        media: buildPromotedMedia(asset),
        caption: buildSeedAssetCaption(asset),
      },
      status: "pending",
    });
    return null;
  }

  return data;
}

export async function syncPromotedPostModerationState({
  asset,
  promotedPostId,
  visibilityState = null,
  decisionState = null,
} = {}) {
  if (!asset?.id || !promotedPostId) return null;

  const post = await getPostById(promotedPostId);
  if (!post?.id) {
    await seedAssetModel.updateSeedAsset(asset.id, { promoted_post_id: null });
    return null;
  }

  const resolvedState = resolvePromotionModerationState({
    asset,
    visibilityState,
    decisionState,
  });
  const nextVisibilityState = resolvedState.visibilityState;
  const nextDecisionState = resolvedState.decisionState;
  const previous = await repository.getSubjectState(SUBJECT_TYPES.POST, promotedPostId);

  if (previous) {
    // Seed approval covers the seed asset. It cannot release an independently
    // edited/reviewed promoted post; approve that post's displayed snapshot.
    if (nextVisibilityState === VISIBILITY_STATES.VISIBLE) return previous;
    if (
      previous.visibility_state === nextVisibilityState
      && previous.decision_state === nextDecisionState
    ) {
      return previous;
    }

    return repository.updateSubjectState(SUBJECT_TYPES.POST, promotedPostId, {
      visibility_state: nextVisibilityState,
      decision_state: nextDecisionState,
      metadata: {
        ...(previous.metadata || {}),
        contentOrigin: PROMOTION_CONTENT_ORIGIN,
        sourceSeedAssetId: asset.id,
      },
    });
  }

  return repository.upsertSubjectState({
    automatic: true,
    subjectType: SUBJECT_TYPES.POST,
    subjectId: promotedPostId,
    originArchitecture: "verse",
    verseType: post.verse_type || asset.verse_type || null,
    ownerUserId: post.user_id || null,
    ownerSubaccountId: post.verse_subaccount_id || null,
    visibilityState: nextVisibilityState,
    decisionState: nextDecisionState,
    metadata: {
      contentOrigin: PROMOTION_CONTENT_ORIGIN,
      sourceSeedAssetId: asset.id,
    },
  });
}

export async function promoteSeedAssetToPost({ assetId, assetRow = null } = {}) {
  let asset = assetRow || await seedAssetModel.getSeedAssetById(assetId);
  if (!asset) {
    throw new Error(`Seed asset not found: ${assetId}`);
  }

  asset = await detachMissingPromotedLink(asset);

  if (!isEligibleForPromotion(asset)) {
    return {
      asset,
      postId: Number(asset?.promoted_post_id || 0) || null,
      created: false,
      skipped: true,
      reason: "not_eligible",
    };
  }

  if (asset.promoted_post_id) {
    await upsertPromotedPostFeatureProjection({ asset, postId: asset.promoted_post_id });
    await syncPromotedPostModerationState({ asset, promotedPostId: asset.promoted_post_id });
    return {
      asset,
      postId: Number(asset.promoted_post_id),
      created: false,
      skipped: false,
      reason: "already_promoted",
    };
  }

  const author = await resolveOfficialRoraAuthor(asset.verse_type);
  const mediaPayload = buildPromotedMedia(asset);
  if (!mediaPayload.length) {
    logger.warn(
      { context: "seedAssetPromotion.missingMedia", assetId: asset.id, verseType: asset.verse_type },
      "Skipping seed asset promotion because no usable media URL was available"
    );
    return {
      asset,
      postId: null,
      created: false,
      skipped: true,
      reason: "missing_media",
    };
  }

  const { data, error } = await supabase.rpc("promote_seed_asset_to_post", {
    p_asset_id: asset.id,
    p_user_id: author.userId,
    p_verse_subaccount_id: author.subAccId,
    p_verse_id: author.verseType,
    p_caption: buildSeedAssetCaption(asset),
    p_media: mediaPayload,
    p_hashtags: buildPromotedHashtags(asset),
    p_metadata: buildPromotedMetadata(asset),
  });

  if (error) throw error;

  const rpcRow = Array.isArray(data) ? data[0] : data;
  const postId = Number(rpcRow?.post_id || 0) || null;
  if (!postId) {
    throw new Error(`Promotion RPC did not return a post id for seed asset ${asset.id}`);
  }

  asset = await seedAssetModel.getSeedAssetById(asset.id) || { ...asset, promoted_post_id: postId };

  await upsertPromotedPostFeatureProjection({ asset, postId });
  await syncPromotedPostModerationState({ asset, promotedPostId: postId });

  logger.info(
    {
      context: "seedAssetPromotion.promote",
      assetId: asset.id,
      postId,
      created: Boolean(rpcRow?.created),
      verseType: asset.verse_type,
    },
    "Seed asset promoted to real verse post"
  );

  return {
    asset,
    postId,
    created: Boolean(rpcRow?.created),
    skipped: false,
    reason: rpcRow?.created ? "created" : "already_promoted",
  };
}

export async function ensureSeedAssetPromotionState({
  assetId,
  assetRow = null,
  visibilityState = null,
  decisionState = null,
} = {}) {
  const asset = assetRow || await seedAssetModel.getSeedAssetById(assetId);
  if (!asset) return { asset: null, postId: null, created: false, skipped: true, reason: "missing" };

  if (isEligibleForPromotion(asset)) {
    return promoteSeedAssetToPost({ assetRow: asset });
  }

  if (asset.promoted_post_id) {
    await syncPromotedPostModerationState({
      asset,
      promotedPostId: asset.promoted_post_id,
      visibilityState,
      decisionState,
    });
  }

  return {
    asset,
    postId: Number(asset.promoted_post_id || 0) || null,
    created: false,
    skipped: true,
    reason: "not_eligible",
  };
}

export async function promoteEligibleSeedAssets({ verseType, limit = 24 } = {}) {
  const normalizedVerseType = seedAssetModel.normalizeSeedVerseType(verseType);
  const assets = await seedAssetModel.listPromotableSeedAssets({
    verseType: normalizedVerseType,
    limit,
    onlyMissingPromotedPost: true,
  });

  const results = [];
  for (const asset of assets) {
    try {
      results.push(await promoteSeedAssetToPost({ assetRow: asset }));
    } catch (err) {
      logger.error(
        { err, context: "seedAssetPromotion.backfill", assetId: asset?.id, verseType: normalizedVerseType },
        "Failed to promote eligible seed asset"
      );
      results.push({
        asset,
        postId: null,
        created: false,
        skipped: true,
        reason: "error",
        error: err.message,
      });
    }
  }

  return results;
}

export async function getPromotedPostIdForSeedAsset(assetId) {
  const asset = await seedAssetModel.getSeedAssetById(assetId);
  return Number(asset?.promoted_post_id || 0) || null;
}

export function buildPromotedSeedFallbackPayload(asset) {
  return {
    text: buildSeedAssetCaption(asset),
    media: buildPromotedMedia(asset),
    metadata: buildPromotedMetadata(asset),
  };
}

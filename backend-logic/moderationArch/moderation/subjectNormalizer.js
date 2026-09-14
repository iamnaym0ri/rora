/**
 * Subject Normalizer
 *
 * Converts any content type from any architecture (Main or Verse)
 * into a canonical NormalizedSubject shape for moderation evaluation.
 *
 * This is the single entry point that the moderation decision engine
 * uses — it never sees raw DB rows directly.
 */

import { SUBJECT_TYPES, ORIGIN_ARCH } from "../shared/contracts.js";
import { supabase } from "../../shared/db.js";
import {
  getSeedAssetById,
  getSeedAssetFeatures,
  normalizeSeedVerseType,
} from "../../verseArch/seedAssetModel.js";
import { revealForModeration } from "../../roraArch/contracts/protectedConversations.js";

/**
 * Normalize a Main post (rora_posts, no verse_type) into moderation subject.
 */
export function normalizeMainPost(row) {
  return {
    subject_type: SUBJECT_TYPES.POST,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.MAIN,
    verse_type: null,
    user_id: Number(row.user_id),
    verse_subaccount_id: null,
    content_kind: "post",
    text_payload: row.text_content || row.caption || null,
    media_payload: row.media || null,
    metadata_snapshot: {
      post_type: row.post_type,
      hashtags: row.hashtags,
      mentions: row.mentions,
      visibility: row.visibility,
      metadata: row.metadata,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a Verse post (rora_posts with verse_type).
 */
export function normalizeVersePost(row) {
  return {
    subject_type: SUBJECT_TYPES.POST,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: row.verse_type || null,
    user_id: Number(row.user_id),
    verse_subaccount_id: row.verse_subaccount_id ? Number(row.verse_subaccount_id) : null,
    content_kind: "post",
    text_payload: row.text_content || row.caption || null,
    media_payload: row.media || null,
    metadata_snapshot: {
      post_type: row.post_type,
      hashtags: row.hashtags,
      mentions: row.mentions,
      visibility: row.visibility,
      metadata: row.metadata,
      verse_type: row.verse_type,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a comment (rora_comments).
 */
export function normalizeComment(row, originArch = ORIGIN_ARCH.MAIN) {
  return {
    subject_type: SUBJECT_TYPES.COMMENT,
    subject_id: String(row.id),
    origin_architecture: originArch,
    verse_type: row.verse_type || null,
    user_id: Number(row.user_id),
    verse_subaccount_id: row.verse_subaccount_id ? Number(row.verse_subaccount_id) : null,
    content_kind: "comment",
    text_payload: row.text || row.content || null,
    media_payload: null,
    metadata_snapshot: {
      post_id: row.post_id,
      parent_comment_id: row.parent_comment_id || null,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a Main DM message (main_messages).
 */
export function normalizeMainDm(row) {
  return {
    subject_type: SUBJECT_TYPES.MAIN_DM_MESSAGE,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.MAIN,
    verse_type: null,
    user_id: Number(row.sender_id),
    verse_subaccount_id: null,
    content_kind: "main_dm",
    text_payload: row.body || null,
    media_payload: row.meta?.attachments || null,
    metadata_snapshot: {
      thread_id: row.thread_id,
      meta: row.meta,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a Verse DM message (dm_messages).
 */
export function normalizeVerseDm(row, verseType = null) {
  return {
    subject_type: SUBJECT_TYPES.VERSE_DM_MESSAGE,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: verseType,
    user_id: Number(row.sender_id || row.user_id),
    verse_subaccount_id: row.sender_subaccount_id ? Number(row.sender_subaccount_id) : null,
    content_kind: "verse_dm",
    text_payload: row.content || row.body || null,
    media_payload: row.media || row.attachments || null,
    metadata_snapshot: {
      thread_id: row.thread_id,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a Verse chat message (verse_chat_messages).
 *
 * ─── The media gap this closes ─────────────────────────────────────────────
 *
 * This read `row.attachments || row.media`. Neither column exists on
 * `verse_chat_messages`, which stores media as `media_url` + `media_type`. So
 * `media_payload` came back null for every chat message ever written, and the
 * moderation pipeline scanned the TEXT of a message while the image attached to
 * it went unexamined — in the global room, in every aesthetic room, everywhere.
 *
 * `main_messages` genuinely uses `attachments`, which is why the same normalizer
 * shape worked there and hid the problem here. Both spellings are accepted below
 * so neither path depends on the other's column naming.
 */
export function normalizeVerseChatMessage(row, verseType = null) {
  const mediaUrl = String(row.media_url || "").trim();
  const mediaPayload =
    row.attachments ||
    row.media ||
    (mediaUrl
      ? [{
          url: mediaUrl,
          // Default to "image" rather than null: an unlabelled attachment must
          // still reach an image scanner, and mislabelling a video as an image
          // costs one wasted scan where skipping it costs a missed violation.
          type: String(row.media_type || "image").split("/")[0] || "image",
          storage_provider: row.media_storage_provider || null,
          storage_bucket: row.media_storage_bucket || null,
          storage_object_key: row.media_storage_object_key || null,
        }]
      : null);

  return {
    subject_type: SUBJECT_TYPES.VERSE_CHAT_MESSAGE,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: verseType,
    user_id: Number(row.user_id || row.sender_id),
    verse_subaccount_id: row.subaccount_id ? Number(row.subaccount_id) : null,
    content_kind: "verse_chat",
    text_payload: row.content || row.body || null,
    media_payload: mediaPayload,
    // A moderator opening the queue needs to know WHERE this happened, not just
    // what was said. The room key distinguishes the global room from an
    // aesthetic room, and both from a self-verse channel.
    metadata_snapshot: {
      chat_id: row.chat_id || row.channel_key || row.channel_id,
      channel_key: row.channel_key || row.chat_id || null,
      room_id: row.room_id ?? null,
      channel_id: row.channel_id ?? null,
      verse_id: row.verse_id ?? null,
      has_media: !!mediaPayload,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Normalize a user profile (user_profiles / rora).
 */
export function normalizeUserProfile(userId, profileData) {
  return {
    subject_type: SUBJECT_TYPES.USER_PROFILE,
    subject_id: String(userId),
    origin_architecture: ORIGIN_ARCH.MAIN,
    verse_type: null,
    user_id: Number(userId),
    verse_subaccount_id: null,
    content_kind: "profile",
    text_payload: [profileData.bio, profileData.name, profileData.username]
      .filter(Boolean)
      .join(" | "),
    media_payload: [profileData.profile_picture, profileData.banner_picture]
      .filter(Boolean)
      .map((url) => ({ url, type: "image" })),
    metadata_snapshot: profileData,
    created_at: profileData.updated_at || new Date().toISOString(),
  };
}

/**
 * Normalize a verse subaccount profile (verse_sub_accounts).
 */
export function normalizeVerseProfile(row) {
  const pd = row.profiledata || {};
  return {
    subject_type: SUBJECT_TYPES.VERSE_PROFILE,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: row.versetype || null,
    user_id: Number(row.user_id),
    verse_subaccount_id: Number(row.id),
    content_kind: "profile",
    text_payload: [pd.displayName, pd.bio, pd.tagline].filter(Boolean).join(" | "),
    media_payload: [pd.profilePicture, pd.banner].filter(Boolean).map((url) => ({ url, type: "image" })),
    metadata_snapshot: pd,
    created_at: row.created_at || new Date().toISOString(),
  };
}

function buildSeedAssetMediaPayload(row) {
  const primaryUrl = String(row?.image_url || row?.thumb_url || "").trim();
  if (!primaryUrl) return null;
  return [{ url: primaryUrl, type: "image" }];
}

export function normalizeSeedAsset(row, featureRow = null) {
  return {
    subject_type: SUBJECT_TYPES.SEED_ASSET,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: normalizeSeedVerseType(row.verse_type || "aesthetics"),
    user_id: null,
    verse_subaccount_id: null,
    content_kind: "seed_asset",
    text_payload: row.caption_raw || null,
    media_payload: buildSeedAssetMediaPayload(row),
    metadata_snapshot: {
      source_platform: row.source_platform || null,
      source_asset_id: row.source_asset_id || null,
      source_url: row.source_url || null,
      source_page_url: row.source_page_url || null,
      creator_name: row.creator_name || null,
      creator_url: row.creator_url || null,
      license_type: row.license_type || null,
      license_url: row.license_url || null,
      attribution_text: row.attribution_text || null,
      storage_object_key: row.storage_object_key || null,
      width: row.width ?? null,
      height: row.height ?? null,
      tags_raw: Array.isArray(row.tags_raw) ? row.tags_raw : [],
      source_payload: row.source_payload || {},
      hotlink_only: Boolean(row.hotlink_only),
      can_store_binary: Boolean(row.can_store_binary),
      feed_eligible: Boolean(row.feed_eligible),
      promoted_post_id: row.promoted_post_id ?? null,
      moderation_status: row.moderation_status || null,
      status: row.status || null,
      processed_at: row.processed_at || null,
      published_at: row.published_at || null,
      curated_label: row.curated_label || null,
      feature_snapshot: featureRow ? {
        verse_type: featureRow.verse_type || null,
        top_aesthetic: featureRow.top_aesthetic || null,
        top_aesthetics: featureRow.top_aesthetics || [],
        top_aesthetic_sim: featureRow.top_aesthetic_sim ?? null,
        emb_model: featureRow.emb_model || null,
        emb_version: featureRow.emb_version ?? null,
        emb_updated_at: featureRow.emb_updated_at || null,
      } : null,
    },
    created_at: row.created_at || new Date().toISOString(),
  };
}

/**
 * Auto-detect and normalize from a raw content payload.
 * Used by write-time hooks when the source type is already known.
 *
 * @param {string} contentKind - "main_post" | "verse_post" | "comment" | "main_dm" | "verse_dm" | "verse_chat" | "user_profile" | "verse_profile"
 * @param {Object} row - The raw DB row or write payload
 * @param {Object} opts - { verseType, originArch }
 */
export function normalize(contentKind, row, opts = {}) {
  switch (contentKind) {
    case "main_post":
      return normalizeMainPost(row);
    case "verse_post":
      return normalizeVersePost(row);
    case "comment":
      return normalizeComment(row, opts.originArch || ORIGIN_ARCH.MAIN);
    case "main_dm":
      return normalizeMainDm(row);
    case "verse_dm":
      return normalizeVerseDm(row, opts.verseType);
    case "verse_chat":
      return normalizeVerseChatMessage(row, opts.verseType);
    case "user_profile":
      return normalizeUserProfile(row.id || row.user_id, row);
    case "verse_profile":
      return normalizeVerseProfile(row);
    default:
      throw new Error(`[subjectNormalizer] Unknown content kind: ${contentKind}`);
  }
}

/**
 * Fetch a subject's raw data from the DB for retrospective normalization.
 * Used by the backfill process and report inspection.
 */
export async function fetchAndNormalize(subjectType, subjectId) {
  const id = subjectType === SUBJECT_TYPES.POST || subjectType === SUBJECT_TYPES.COMMENT
    ? Number(subjectId)
    : subjectId;

  switch (subjectType) {
    case SUBJECT_TYPES.POST: {
      const { data } = await supabase.from("rora_posts").select("*").eq("id", id).single();
      if (!data) return null;
      return data.verse_type ? normalizeVersePost(data) : normalizeMainPost(data);
    }
    case SUBJECT_TYPES.COMMENT: {
      const { data } = await supabase.from("rora_comments").select("*").eq("id", id).single();
      if (!data) return null;
      const arch = data.verse_subaccount_id ? ORIGIN_ARCH.VERSE : ORIGIN_ARCH.MAIN;
      return normalizeComment(data, arch);
    }
    // Message bodies may be sealed. A reviewer is not a participant, so the
    // body is opened through the audited reveal (the codec logs the subject
    // and the reason, never the content). The reveal also drops the `*_enc`
    // column, and every normalizer below copies named fields rather than
    // spreading the row, so no envelope reaches a snapshot.
    case SUBJECT_TYPES.MAIN_DM_MESSAGE: {
      const { data } = await supabase.from("main_messages").select("*").eq("id", id).single();
      return data
        ? normalizeMainDm(revealForModeration({ table: "main_messages", row: data, reason: "moderation_subject" }))
        : null;
    }
    case SUBJECT_TYPES.VERSE_DM_MESSAGE: {
      const { data } = await supabase.from("dm_messages").select("*").eq("id", id).single();
      return data
        ? normalizeVerseDm(revealForModeration({ table: "dm_messages", row: data, reason: "moderation_subject" }))
        : null;
    }
    case SUBJECT_TYPES.VERSE_CHAT_MESSAGE: {
      const { data } = await supabase.from("verse_chat_messages").select("*").eq("id", id).single();
      return data
        ? normalizeVerseChatMessage(revealForModeration({ table: "verse_chat_messages", row: data, reason: "moderation_subject" }))
        : null;
    }
    case SUBJECT_TYPES.USER_PROFILE: {
      const [{ data: user }, { data: profile }] = await Promise.all([
        supabase.from("rora").select("*").eq("id", id).single(),
        supabase.from("user_profiles").select("*").eq("user_id", id).single(),
      ]);
      if (!user) return null;
      return normalizeUserProfile(id, { ...user, ...profile });
    }
    case SUBJECT_TYPES.VERSE_PROFILE: {
      const { data } = await supabase.from("verse_sub_accounts").select("*").eq("id", id).single();
      return data ? normalizeVerseProfile(data) : null;
    }
    case SUBJECT_TYPES.SEED_ASSET: {
      const [asset, features] = await Promise.all([
        getSeedAssetById(String(subjectId)),
        getSeedAssetFeatures(String(subjectId)),
      ]);
      return asset ? normalizeSeedAsset(asset, features) : null;
    }
    default:
      return null;
  }
}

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
 */
export function normalizeVerseChatMessage(row, verseType = null) {
  return {
    subject_type: SUBJECT_TYPES.VERSE_CHAT_MESSAGE,
    subject_id: String(row.id),
    origin_architecture: ORIGIN_ARCH.VERSE,
    verse_type: verseType,
    user_id: Number(row.user_id || row.sender_id),
    verse_subaccount_id: row.subaccount_id ? Number(row.subaccount_id) : null,
    content_kind: "verse_chat",
    text_payload: row.content || row.body || null,
    media_payload: row.attachments || row.media || null,
    metadata_snapshot: {
      chat_id: row.chat_id || row.channel_id,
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
    case SUBJECT_TYPES.MAIN_DM_MESSAGE: {
      const { data } = await supabase.from("main_messages").select("*").eq("id", id).single();
      return data ? normalizeMainDm(data) : null;
    }
    case SUBJECT_TYPES.VERSE_DM_MESSAGE: {
      const { data } = await supabase.from("dm_messages").select("*").eq("id", id).single();
      return data ? normalizeVerseDm(data) : null;
    }
    case SUBJECT_TYPES.VERSE_CHAT_MESSAGE: {
      const { data } = await supabase.from("verse_chat_messages").select("*").eq("id", id).single();
      return data ? normalizeVerseChatMessage(data) : null;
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
    default:
      return null;
  }
}

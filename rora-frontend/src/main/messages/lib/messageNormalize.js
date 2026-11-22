import { lookIntoUnread } from './unreadCounts.js';
import { getVerseMeta } from "../../utils/verseVisuals.js";
import { isComingSoonVerse } from "../../utils/verseAvailability.js";
import { normalizeVersePriorityKey, sortRowsByMainPriority } from "../../utils/versePriority.js";
import { getSafeNavigationTarget } from "../../utils/safeNavigation.js";

const LOOK_INTO_RECIPE_FONT_CLASSES = Object.freeze({
  channel_hub: "verse-font-channel-hub",
  reader: "verse-font-reader",
  showcase_wall: "verse-font-showcase",
  showcase: "verse-font-showcase",
});

export function isAestheticLookIntoVerse(row = {}) {
  if (row?.isPredefined === false) return false;
  const identity = String(row?.verseKey || row?.templateKey || row?.verseName || "")
    .trim()
    .toLowerCase();
  return identity === "aesthetic"
    || identity === "aesthetics"
    || identity === "aesthetic_club"
    || identity === "aesthetic verse";
}

export function lookIntoVerseFontClass(row = {}, fallback = "") {
  const recipeKey = String(row?.recipeKey || row?.communicationModel?.recipeKey || "")
    .trim()
    .toLowerCase();
  if (row?.isPredefined === false && LOOK_INTO_RECIPE_FONT_CLASSES[recipeKey]) {
    return LOOK_INTO_RECIPE_FONT_CLASSES[recipeKey];
  }
  if (isAestheticLookIntoVerse(row)) return "verse-font-aesthetics main-aesthetic-verse-label";
  return String(row?.fontClass || fallback || "verse-font-default").trim();
}

export function isImageUrl(url) {
  const value = String(url || "").toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(value);
}

export function isImageMime(type) {
  return String(type || "").toLowerCase().startsWith("image/");
}

// A video attachment plays in the conversation (owner, W-M: "an actual video on
// the chat instead of a file"), through ProtectedVideo like every uploaded video.
export function isVideoMime(type) {
  return String(type || "").toLowerCase().startsWith("video/");
}

export function isVideoUrl(url) {
  const value = String(url || "").toLowerCase();
  return /\.(mp4|m4v|mov|webm)(\?|$)/.test(value);
}

export function attachmentNameFromUrl(url, fallback = "attachment") {
  const raw = String(url || "").trim();
  if (!raw) return fallback;
  const tail = raw.split("/").pop() || "";
  const clean = tail.split("?")[0] || "";
  if (!clean) return fallback;
  try {
    return decodeURIComponent(clean);
  } catch {
    return clean;
  }
}

function toSafeAttachmentUrl(rawUrl) {
  const target = getSafeNavigationTarget(rawUrl, { allowExternal: true });
  return target?.href || "";
}

export function normalizeMessageMeta(meta) {
  if (!meta) return {};
  if (typeof meta === "object" && !Array.isArray(meta)) return meta;
  if (typeof meta === "string") {
    try {
      const parsed = JSON.parse(meta);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function normalizeMedia(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap((item) => normalizeMedia(item));
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return normalizeMedia(parsed);
    } catch {
      return [{ url: value, type: isImageUrl(value) ? "image" : "file" }];
    }
  }
  if (typeof value === "object") {
    const directUrl = String(
      value.url ||
      value.src ||
      value.publicUrl ||
      value.public_url ||
      value.mediaUrl ||
      value.media_url ||
      value.image ||
      value.image_url ||
      value.href ||
      value.fileUrl ||
      value.file_url ||
      value.path ||
      ""
    ).trim();
    const nested = [
      ...normalizeMedia(value.visualMedia),
      ...normalizeMedia(value.mediaUrls),
      ...normalizeMedia(value.media_urls),
      ...normalizeMedia(value.images),
      ...normalizeMedia(value.previewImages),
      ...normalizeMedia(value.items),
    ];

    if (directUrl) {
      const type = value.type || value.kind || value.mediaType || value.media_type || (isImageUrl(directUrl) ? "image" : "");
      return [{ ...value, url: directUrl, type }, ...nested];
    }

    if (nested.length > 0) {
      return nested.map((item) => {
        if (!item || typeof item !== "object") return item;
        if (item.type || item.kind) return item;
        return { ...item, type: "image" };
      });
    }

    return [value];
  }
  return [];
}

export function normalizeAttachmentRows(value) {
  return normalizeMedia(value)
    .map((item, idx) => {
      if (!item) return null;
      if (typeof item === "string") {
        const safeUrl = toSafeAttachmentUrl(item);
        return {
          url: safeUrl,
          type: isImageUrl(safeUrl) ? "image/*" : "",
          name: attachmentNameFromUrl(safeUrl || item),
          size: null,
        };
      }

      const rawUrl = item.url || item.href || item.publicUrl || item.public_url || item.mediaUrl || item.media_url || item.image || item.image_url || item.fileUrl || item.file_url || item.path || null;
      const url = toSafeAttachmentUrl(rawUrl);
      const type = item.type || item.mime || item.mimetype || item.mimeType || item.mediaType || item.media_type || item.fileType || item.file_type || "";
      const name = item.name || item.fileName || item.file_name || item.originalName || item.original_name || (url ? attachmentNameFromUrl(url) : `attachment-${idx + 1}`);

      return {
        url,
        type,
        name,
        size: item.size || item.sizeBytes || null,
        id: item.id || item.attachmentId || null,
        attachmentId: item.attachmentId || item.id || null,
        mediaClass: item.mediaClass || null,
        access: item.access || null,
        // Its box is drawn at this size before its bytes arrive (list 02 A2).
        width: Number(item.width) > 0 ? Number(item.width) : null,
        height: Number(item.height) > 0 ? Number(item.height) : null,
      };
    })
    .filter(Boolean);
}

export function messageMedia(message, mode = "main") {
  if (mode === "lookInto") {
    return normalizeAttachmentRows(message?.attachments || []);
  }
  const meta = normalizeMessageMeta(message?.meta);
  const rawMedia = normalizeMedia(message?.attachments || meta.media || meta.attachments || []);
  return normalizeAttachmentRows(rawMedia);
}

export function makeComposerDraft(file) {
  const safeFile = file instanceof File ? file : null;
  if (!safeFile) return null;
  const previewUrl = isImageMime(safeFile.type) || isVideoMime(safeFile.type) ? URL.createObjectURL(safeFile) : null;
  return {
    id: `draft_${Date.now()}_${Math.random().toString(16).slice(2)}`,
    file: safeFile,
    previewUrl,
    name: safeFile.name || "attachment",
    type: safeFile.type || "",
    size: Number(safeFile.size) || null,
    uploadProgress: 0,
  };
}

export function revokeComposerDraft(draft) {
  if (draft?.previewUrl) {
    try {
      URL.revokeObjectURL(draft.previewUrl);
    } catch {
      // Ignore stale object URL cleanup failures.
    }
  }
}

export function toMainMessage(row) {
  const safe = row && typeof row === "object" ? row : {};
  const meta = normalizeMessageMeta(safe.meta);
  const attachments = Array.isArray(safe.attachments)
    ? safe.attachments
    : normalizeMedia(meta.attachments || meta.media || []);
  return {
    id: safe.id,
    threadId: safe.threadId || safe.thread_id,
    senderId: Number(safe.senderId || safe.sender_id),
    body: safe.body || "",
    meta,
    attachments,
    createdAt: safe.createdAt || safe.created_at || null,
    // When it became readable to the conversation (delivery order); a held
    // message keeps its creation time and gains this on release.
    visibleAt: safe.visibleAt || safe.visible_at || null,
    editedAt: safe.editedAt || safe.edited_at || null,
    pending: !!safe.pending,
    // The sender's own view of moderation/admission (never present for others).
    ...(safe._moderation && typeof safe._moderation === "object" ? { _moderation: safe._moderation } : {}),
  };
}

export function toLookIntoMessage(row) {
  const safe = row && typeof row === "object" ? row : {};
  const messageId = safe.messageId || safe.id;
  return {
    id: messageId,
    messageId,
    threadId: safe.threadId || safe.thread_id,
    senderSubaccountId: Number(safe.senderSubaccountId || safe.sender_subaccount_id),
    senderDisplayName: safe.senderDisplayName || safe.sender_display_name || "Unknown",
    senderPfp: safe.senderPfp || safe.sender_pfp || null,
    text: safe.text || safe.content || "",
    attachments: normalizeAttachmentRows(safe.attachments || []),
    replyToMessageId: safe.replyToMessageId || safe.reply_to_message_id || null,
    createdAt: safe.createdAt || safe.created_at || null,
    editedAt: safe.editedAt || safe.edited_at || null,
    pending: !!safe.pending,
    // Preserve the server's owner projection on history, polling and receipts.
    ...(safe._moderation && typeof safe._moderation === "object" ? { _moderation: safe._moderation } : {}),
  };
}

function extractGifUrl(item) {
  const direct = item?.url || null;
  if (direct) return direct;
  const fmts = item?.media_formats || {};
  return fmts?.gif?.url || fmts?.tinygif?.url || fmts?.nanogif?.url || null;
}

export function mapGifProviderResults(results = []) {
  return (results || [])
    .map((item) => {
      const url = extractGifUrl(item);
      const preview = item?.previewUrl || item?.media_formats?.tinygif?.url || url;
      if (!url) return null;
      const providerId = String(item?.providerId || item?.id || "").trim();
      if (!providerId) return null;
      return {
        provider: "giphy",
        providerId,
        id: providerId,
        url,
        previewUrl: preview,
        width: Number(item?.width) || null,
        height: Number(item?.height) || null,
        title: item?.title || item?.content_description || "GIF",
      };
    })
    .filter(Boolean);
}

// Backward-compatible alias for older imports.
export const mapTenorResults = mapGifProviderResults;

export function userLabel(entity) {
  if (!entity) return "Unknown";
  return entity.name || entity.username || "Unknown";
}

export function threadAvatar(thread) {
  if (String(thread?.kind || "").toLowerCase() === "group") {
    // A group's picture lives in the thread's own meta — it belongs to the
    // group, not to any participant, so there is no counterpart to fall back
    // on and an empty string is the correct answer for a group without one.
    return thread?.meta?.avatarUrl || thread?.avatar || "";
  }
  return (
    thread?.counterpart?.profilePicture ||
    thread?.counterpart?.pfp ||
    thread?.counterpart?.avatar ||
    thread?.avatar ||
    ""
  );
}

export function buildLookIntoRows(summaries = [], metaMap = {}, priority = {}) {
  const rows = [];

  for (const summary of summaries || []) {
    const verseKey = String(summary?.verseKey || "").trim().toLowerCase();
    const verseMeta = getVerseMeta(verseKey, metaMap);
    const comingSoon = isComingSoonVerse(verseKey);
    const baseCaps = summary?.capabilities || {};
    const communicationModel = summary?.communicationModel && typeof summary.communicationModel === "object"
      ? summary.communicationModel
      : null;
    // Phase 5: distinguish self-verse instances that share the base template key
    // (`aesthetic_club`). `verseKey` stays the versetype (API param + meta lookup);
    // `instanceKey` is the per-instance grouping/selection key so two self-verses
    // never collapse into one Look Into row.
    const verseIdNum = Number(summary?.verseId);
    const hasVerseId = Number.isFinite(verseIdNum) && verseIdNum > 0;
    const isPredefined = summary?.isPredefined === true;
    const instanceKey = (!isPredefined && hasVerseId) ? `v:${verseIdNum}` : verseKey;
    const base = {
      verseKey,
      instanceKey,
      subaccountId: summary?.subaccountId ?? null,
      unreadAvailable: summary?.unreadAvailable,
      unreadIncludedInTotal: summary?.unreadIncludedInTotal,
      verseId: hasVerseId ? verseIdNum : null,
      slug: summary?.slug || null,
      isPredefined,
      defaultSurface: summary?.defaultSurface || null,
      recipeKey: summary?.recipeKey || null,
      templateKey: summary?.templateKey || null,
      legacyVerseKey: summary?.legacyVerseKey || verseKey,
      instanceNavTarget: summary?.instanceNavTarget || null,
      communicationModel,
      surfaceKind: communicationModel?.medium || "direct_message",
      verseName: summary?.verseName || verseMeta?.displayName || verseKey,
      accentColor: summary?.accentColor || verseMeta?.accentColor || "#8ea0b9",
      fontClass: lookIntoVerseFontClass({
        ...summary,
        verseKey,
        isPredefined,
        recipeKey: summary?.recipeKey || communicationModel?.recipeKey || null,
      }, verseMeta?.fontClass),
      nativeFontFamily: String(summary?.nativeFontFamily || "").trim() || null,
      iconUrl: summary?.iconUrl || verseMeta?.iconUrl || null,
      capabilities: {
        canReply: baseCaps.canReply !== false,
        canPreview: baseCaps.canPreview !== false,
        canSendMedia: baseCaps.canSendMedia !== false,
        canEnterVerse: baseCaps.canEnterVerse !== false && !comingSoon,
        comingSoon,
      },
      enterVerseUrl: summary?.enterVerseUrl || null,
    };

    const targetRows = Array.isArray(summary?.targets) ? summary.targets : [];
    if (targetRows.length > 0) {
      for (const target of targetRows) {
        const targetCaps = target?.capabilities || {};
        const surfaceKind = target?.surfaceKind || base.surfaceKind;
        rows.push({
          ...base,
          ...target,
          surfaceKind,
          targetId: target?.targetId || null,
          // `threadId` remains the selected-row coordinate inside Main. Native
          // recipes carry their real channel/work coordinate alongside it.
          threadId: target?.threadId || target?.targetId || null,
          title: target?.title || null,
          otherParties: Array.isArray(target?.otherParties) ? target.otherParties : [],
          unreadCount: lookIntoUnread({ ...base, ...target, surfaceKind }),
          lastMessagePreview: target?.lastMessagePreview || "",
          lastMessageAt: target?.lastMessageAt || null,
          capabilities: {
            ...base.capabilities,
            ...targetCaps,
            canEnterVerse: (targetCaps.canEnterVerse ?? base.capabilities.canEnterVerse) !== false && !comingSoon,
            comingSoon,
          },
          enterVerseUrl: target?.enterVerseUrl || base.enterVerseUrl,
        });
      }
      continue;
    }

    const threadRows = Array.isArray(summary?.threads) ? summary.threads : [];
    if (threadRows.length > 0) {
      for (const thread of threadRows) {
        const threadCaps = thread.capabilities || {};
        rows.push({
          ...base,
          threadId: thread.threadId || null,
          title: thread.title || null,
          isGroup: !!thread.isGroup,
          otherParties: Array.isArray(thread.otherParties) ? thread.otherParties : [],
          unreadCount: lookIntoUnread({ ...base, ...thread }),
          lastMessagePreview: thread.lastMessagePreview || "",
          lastMessageAt: thread.lastMessageAt || null,
          capabilities: {
            ...base.capabilities,
            ...threadCaps,
            canEnterVerse: (threadCaps.canEnterVerse ?? base.capabilities.canEnterVerse) !== false && !comingSoon,
            comingSoon,
          },
          enterVerseUrl: thread.enterVerseUrl || base.enterVerseUrl,
        });
      }
      continue;
    }

    const fallbackThreadId = summary?.lastMessage?.threadId || null;
    rows.push({
      ...base,
      threadId: fallbackThreadId,
      title: summary?.lastMessage?.threadTitle || null,
      isGroup: false,
      otherParties: [],
      unreadCount: lookIntoUnread({ ...base, ...summary }),
      lastMessagePreview: summary?.lastMessage?.body || "",
      lastMessageAt: summary?.lastActivityAt || summary?.lastMessage?.sentAt || null,
      enterVerseUrl: fallbackThreadId
        ? base.enterVerseUrl || `/verse/${encodeURIComponent(summary?.verseKey || "")}?surface=messaging&threadId=${fallbackThreadId}`
        : base.enterVerseUrl || `/verse/${encodeURIComponent(summary?.verseKey || "")}?surface=messaging`,
    });
  }

  const fallbackSort = (a, b) => {
    const aUnread = Number(a.unreadCount || 0);
    const bUnread = Number(b.unreadCount || 0);
    if (aUnread !== bUnread) return bUnread - aUnread;
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return bTime - aTime;
  };

  return sortRowsByMainPriority(rows, {
    defaultVerse: normalizeVersePriorityKey(priority?.defaultVerse),
    pinnedVerses: [],
    favouriteVerses: [],
    keyOf: (row) => row?.verseKey,
    fallback: fallbackSort,
  });
}

export function groupLookIntoByVerse(rows = []) {
  const grouped = new Map();
  for (const row of rows || []) {
    // Phase 5: group by the per-instance key so two self-verses sharing
    // `aesthetic_club` do not collapse into one Look Into group.
    const key = String(row?.instanceKey || row?.verseKey || "unknown");
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  return grouped;
}

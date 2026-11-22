import useNativeDmFailureRecovery from "../../platform/useNativeDmFailureRecovery.jsx";
import useRoomFailureRemoval from '../../platform/useRoomFailureRemoval.jsx';
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { mergeChatWindow, chatPageCursor } from './channel-hub/runtime/chatHistoryWindow.js';
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, EllipsisVertical, LogOut, Trash2, UserMinus, UserPlus } from "lucide-react";
import MessageRow from "../../components/threadActions/MessageRow.jsx";
import ChatImageAttachment from '../../components/media/ChatImageAttachment.jsx';
import { senderMediaView, MEDIA_REMOVED_MESSAGE } from '../../main/messages/lib/admissionState.js';
import axios from "../../axios.jsx";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { verseHeldScope, verseHeldReceipt, verseHeldItems } from "../../platform/verseHeldMessages.js";
import useHeldText from "../../platform/useHeldText.js";
import useHeldTextDoorbell from "../../components/discussion/useHeldTextDoorbell.js";
import HeldMessages from "../../main/messages/components/HeldMessages.jsx";
import { textScreeningOutcome } from "../../platform/textScreeningOutcome.js";
import { useDurableFields } from "../../platform/useDurableFields.js";
import { isEmptyMessageDraft } from "../../platform/emptyMessageDraft.js";
import { unusableFileError, unusableFileMessage } from "../../platform/mediaRefusal.js";
import InfoLink from "../../pages/legal/InfoLink.jsx";
import { useVerse, useVerseBehavior, useVerseRuntime } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import { FileI, SendI } from "../../assets/svg.jsx";
import { formatShortDate } from "../../main/utils/verseVisuals.js";
import useBodyScrollLock from "../../main/mobile/useBodyScrollLock.js";
import RestrictedComposerBlock from "./restrictedComposerBlock.jsx";
import ChannelEmptyStateBlock from "./channelEmptyStateBlock.jsx";
import MentionRichText from "../../main/components/MentionRichText.jsx";
import { subscribeToVerseChat } from "../../main/lib/roraRealtimeAdapter.js";
import { holdBackgroundInertAll } from "../../utils/backgroundInert.js";
import "../../verse.css";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { verseContentCache } from "../../verses/verseContentCache.js";

// PHASE 11UX v2 — pick the right channel-empty variant from the active
// channel's policy + the current user's role. Core contract #5 + gap §8.6.
function pickEmptyKind({ channel, isOwner, isAnnouncementMode, canPost }) {
  if (!canPost && !isAnnouncementMode) return "restricted_no_access";
  const kind = String(channel?.kind || channel?.channel_kind || "").toLowerCase();
  if (kind === "rules")          return isOwner ? "rules_owner" : "rules_member";
  if (kind === "announcements" || isAnnouncementMode) return isOwner ? "announcements_owner" : "announcements_member";
  if (kind === "media")          return "media";
  return isOwner ? "text" : "text_member";
}

// PHASE 11UX v2 — resolve the restricted-composer reason code from the
// active channel. Maps the backend write_policy + posting_mode into the
// reason keys consumed by RestrictedComposerBlock.
function pickRestrictionReason({ channel, isAnnouncementMode }) {
  if (isAnnouncementMode) return "announcements";
  const write = String(channel?.writePolicy || channel?.write_policy || "").toLowerCase();
  const posting = String(channel?.postingMode || channel?.posting_mode || "").toLowerCase();
  if (write === "owner")  return "owner-only";
  if (write === "mod")    return "mod-only";
  if (posting === "announcements") return "announcements";
  if (write === "members") return "members-only";
  return "generic";
}

function attachmentNameFromUrl(url, fallback = "attachment") {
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

function extensionFromMime(type) {
  const t = String(type || "").toLowerCase();
  if (!t || !t.includes("/")) return "";
  const map = {
    "application/pdf": "pdf",
    "application/json": "json",
    "application/zip": "zip",
    "application/x-zip-compressed": "zip",
    "application/x-rar-compressed": "rar",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "text/plain": "txt",
  };
  if (map[t]) return map[t];
  const generic = t.split("/")[1] || "";
  return generic.replace(/^x-/, "").replace(/\+.+$/, "");
}

function isImageMime(type) {
  return typeof type === "string" && type.toLowerCase().startsWith("image/");
}

function isImageUrl(url) {
  const u = String(url || "").toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(u);
}

function makeFileDraft(file) {
  const safeFile = file instanceof File ? file : null;
  if (!safeFile) return null;
  const previewUrl = isImageMime(safeFile.type) ? URL.createObjectURL(safeFile) : null;
  return {
    id: `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    file: safeFile,
    name: safeFile.name || "attachment",
    type: safeFile.type || "",
    previewUrl,
  };
}

function revokeDraftPreview(draft) {
  if (draft?.previewUrl) {
    try {
      URL.revokeObjectURL(draft.previewUrl);
    } catch {
      // Ignore stale object URL cleanup failures.
    }
  }
}

function safeLower(value) {
  return String(value || "").trim().toLowerCase();
}

export default function ChatBlock({
  verseId: verseIdProp,
  data,
  ui,
  behavior,
  headless = false,
  runtimeObserver = null,
}) {
  const { emitIntent, currentUserRole, verseRooms, rawPayload, verseManifest } = useVerse();
  const runtime = useVerseRuntime();
  const chatPresencePolicy = useVerseBehavior("chat.presence");
  const atmosphere = ui?.atmosphere || "open";
  const role = String(currentUserRole || "").toLowerCase();
  const isOwner = role === "owner";
  const isMod = role === "mod" || role === "moderator";
  const isAnnouncementMode = atmosphere === "announcement";
  // PHASE 11UX Phase 2 — Composer / restricted-state alignment.
  // The composer is the user-facing reflection of the backend
  // write_policy + posting_mode. Backend remains authority (sendChatMessage
  // re-checks via checkChannelWriteAllowed); the UI must not show a
  // writable composer when the backend will reject the send. Read the
  // active channel from the data prop the ChannelStage forwards.
  const activeChannelForPolicy = data?.activeChannel || data?.channel || null;
  const channelWritePolicy = String(
    activeChannelForPolicy?.write_policy || activeChannelForPolicy?.writePolicy || "",
  ).toLowerCase();
  const channelPostingMode = String(
    activeChannelForPolicy?.posting_mode || activeChannelForPolicy?.postingMode || "",
  ).toLowerCase();
  const channelKindLower = String(
    activeChannelForPolicy?.kind || activeChannelForPolicy?.channel_kind || "",
  ).toLowerCase();
  const policyAnnounce = channelPostingMode === "announcements"
    || channelKindLower === "announcements"
    || channelKindLower === "rules";
  const canPost = (() => {
    if (isAnnouncementMode || policyAnnounce) return isOwner;
    if (channelWritePolicy === "owner") return isOwner;
    if (channelWritePolicy === "mod") return isOwner || isMod;
    // members / "" / unknown → allow (backend remains authority).
    return true;
  })();
  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [threadMeta, setThreadMeta] = useState(data?.thread || null);
  const [files, setFiles] = useState([]);
  const [justSentId, setJustSentId] = useState(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [groupModalMode, setGroupModalMode] = useState(null);
  const [groupQuery, setGroupQuery] = useState("");
  const [groupResults, setGroupResults] = useState([]);
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);
  const [groupSearching, setGroupSearching] = useState(false);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState("");
  const [messageStatus, setMessageStatus] = useState("initial");
  const [messageSourceKey, setMessageSourceKey] = useState(null);
  const [history, setHistory] = useState({ cursor: null, older: false, loading: false, error: false });
  const historyRef = useRef(history);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [messageMutationId, setMessageMutationId] = useState(null);
  const [messageMutationError, setMessageMutationError] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");

  const listRef = useRef(null);
  const fileInputRef = useRef(null);
  const fileDraftsRef = useRef([]);
  const headerMenuRef = useRef(null);
  const groupModalRef = useRef(null);
  const groupModalRestoreFocusRef = useRef(null);
  const mountedRef = useRef(true);
  const loadGenerationRef = useRef(0);
  const activeLoadAbortRef = useRef(null);
  const messageSourceKeyRef = useRef(null);

  const verseId = runtime.verseId ?? verseIdProp;
  const kind = behavior?.kind || data?.kind || "room";
  const verseType = runtime.verseType || behavior?.verseType || data?.verseType;
  const threadId = behavior?.threadId || data?.threadId || null;
  const accessibleRooms = useMemo(() => (
    Array.isArray(verseRooms)
      ? verseRooms.filter((entry) => entry && entry.status !== "archived")
      : []
  ), [verseRooms]);
  const requestedRoomId = Number(
    behavior?.room_id ??
    data?.room_id ??
    behavior?.roomId ??
    data?.roomId ??
    data?.room?.id
  );
  const requestedChannelKey = String(data?.channelKey || behavior?.channelKey || "").trim();
  const room = useMemo(() => {
    if (data?.room && typeof data.room === "object") return data.room;
    if (Number.isFinite(requestedRoomId)) {
      return accessibleRooms.find((entry) => Number(entry?.id) === requestedRoomId) || null;
    }
    if (requestedChannelKey) {
      const requestedKey = requestedChannelKey.toLowerCase();
      const match = accessibleRooms.find((entry) => String(entry?.name || "").trim().toLowerCase() === requestedKey);
      if (match) return match;
    }
    if (kind === "room" && runtime.mode === "self-verse" && accessibleRooms.length > 0) {
      return accessibleRooms[0];
    }
    return null;
  }, [accessibleRooms, data?.room, kind, requestedChannelKey, requestedRoomId, runtime.mode]);
  const resolvedRoomId = Number(room?.id);
  const roomId = Number.isFinite(requestedRoomId)
    ? requestedRoomId
    : Number.isFinite(resolvedRoomId)
    ? resolvedRoomId
    : NaN;
  const channelKey = String(room?.name || requestedChannelKey || "global").trim();
  const requestedChannelId = Number(
    behavior?.channel_id ??
    data?.channel_id ??
    behavior?.channelId ??
    data?.channelId
  );
  const channelId = Number.isFinite(requestedChannelId) && requestedChannelId > 0
    ? requestedChannelId
    : null;
  const selfSubAccId = runtime.subaccountId || null;
  const autoFetch = behavior?.autoFetch ?? true;
  const pollMs = behavior?.pollMs ?? chatPresencePolicy?.pollMs ?? 2500;
  const heartbeatMs = behavior?.heartbeatMs ?? chatPresencePolicy?.heartbeatMs ?? 0;
  const currentMessageSourceKey = kind === "room" && channelId
    ? `${verseId}:${Number.isFinite(roomId) ? roomId : "room"}:${channelId}`
    : kind === "dm" && threadId
      ? `${verseId}:dm:${threadId}`
      : null;
  // Refinement list 02 correction (owner, 22 Nov 2026: "any and all data that is cachable"): a channel read before in
  // this app session opens on its last-read messages at the first frame (verses/verseContentCache.js: per account,
  // in memory, reset with the session); the normal read and realtime then run over them, quietly.
  const chatCacheKey = kind === "room" && autoFetch && currentMessageSourceKey ? currentMessageSourceKey : null;
  const chatSeedRef = useRef(undefined);
  if (chatSeedRef.current === undefined) {
    const cached = chatCacheKey ? verseContentCache.read("hub-chat", chatCacheKey) : null;
    chatSeedRef.current = cached?.messages?.length ? { key: chatCacheKey } : null;
    if (chatSeedRef.current) {
      messageSourceKeyRef.current = chatCacheKey;
      historyRef.current = { cursor: cached.history?.cursor || null, older: false, loading: false, error: false };
      setMessages(cached.messages);
      setHistory(historyRef.current);
      setMessageSourceKey(chatCacheKey);
      setMessageStatus("ready");
    }
  }
  const heldScope = useMemo(() => verseHeldScope({ kind, verseId, verseType, threadId, channelKey, roomId, channelId }),
    [kind, verseId, verseType, threadId, channelKey, roomId, channelId]);
  const [composer, composerSetters, composerRecovery] = useDurableFields(
    !headless && heldScope ? `verse-desktop-message:${JSON.stringify(heldScope)}` : null,
    { text: '', reply: null, fileRefusal: '' },
    { isEmpty: isEmptyMessageDraft },
  );
  const { text, reply: replyTo, fileRefusal } = composer;
  const { setText, setReply: setReplyTo, setFileRefusal } = composerSetters;
  const submissionKey = JSON.stringify([runtime.userId, heldScope, headless]);
  const submissionRef = useRef(submissionKey); submissionRef.current = submissionKey;
  const latestDraft = useRef(null); latestDraft.current = { text, replyTo, editingMessageId, editDraft };

  useEffect(() => {
    fileDraftsRef.current = files;
  }, [files]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadGenerationRef.current += 1;
      activeLoadAbortRef.current?.abort();
      fileDraftsRef.current.forEach(revokeDraftPreview);
    };
  }, []);

  const normalizeMessage = useCallback((m) => {
    const row = m && typeof m === "object" ? m : {};
    const pd = row.sender?.profiledata || row.profiledata || {};
    const mediaUrl =
      row.mediaUrl ||
      row.media_url ||
      row.fileUrl ||
      row.file_url ||
      row.attachmentUrl ||
      row.attachment_url ||
      null;
    const mediaType =
      row.mediaType ||
      row.media_type ||
      row.fileType ||
      row.file_type ||
      row.attachmentType ||
      row.attachment_type ||
      null;
    const mediaName =
      row.mediaName ||
      row.media_name ||
      row.fileName ||
      row.file_name ||
      row.attachmentName ||
      row.attachment_name ||
      null;

    const explicitAttachments = Array.isArray(row.attachments)
      ? row.attachments
      : Array.isArray(row.files)
        ? row.files
        : [];

    const normalizedAttachments = explicitAttachments
      .map((a, index) => {
        const url =
          a?.url ||
          a?.href ||
          a?.mediaUrl ||
          a?.media_url ||
          a?.fileUrl ||
          a?.file_url ||
          a?.attachmentUrl ||
          a?.attachment_url ||
          null;
        const type =
          a?.type ||
          a?.mime ||
          a?.mimetype ||
          a?.mediaType ||
          a?.media_type ||
          a?.mimeType ||
          a?.fileType ||
          a?.file_type ||
          mediaType ||
          "";
        const name =
          a?.name ||
          a?.fileName ||
          a?.file_name ||
          a?.originalName ||
          a?.original_name ||
          (url ? attachmentNameFromUrl(url) : "") ||
          (type ? `attachment-${index + 1}` : "");
        if (!name && !url) return null;
        // Additive (R4B §9.4): preserve the Channel Hub committed-attachment
        // descriptor fields when present so the Switchboard can offer an
        // authorized Open. Legacy rendering only reads name/type/url and is
        // unaffected; these are null/absent for legacy attachments.
        return {
          name: name || "attachment",
          type,
          url,
          ...(a?.id ? { id: a.id } : {}),
          ...(a?.mediaClass ? { mediaClass: a.mediaClass } : {}),
          ...(Number.isFinite(a?.sizeBytes) ? { sizeBytes: a.sizeBytes } : {}),
          ...(a?.access ? { access: a.access } : {}),
        };
      })
      .filter(Boolean);

    if (normalizedAttachments.length === 0 && mediaUrl) {
      normalizedAttachments.push({
        name: mediaName || attachmentNameFromUrl(mediaUrl),
        type: mediaType || "",
        url: mediaUrl,
      });
    } else if (normalizedAttachments.length === 0 && mediaType) {
      const ext = extensionFromMime(mediaType);
      normalizedAttachments.push({
        name: mediaName || (ext ? `attachment.${ext}` : "attachment"),
        type: mediaType || "",
        url: null,
      });
    }

    const username =
      row.userHandle ||
      row.user_handle ||
      row.senderHandle ||
      row.sender_handle ||
      pd.username ||
      (row.sender_subaccount_id != null ? `sub-${row.sender_subaccount_id}` : "anon");

    return {
      id: row.id,
      senderSubAccId:
        row.senderSubAccId ||
        row.sender_subaccount_id ||
        row.sender?.id ||
        row.subAccId ||
        row.subaccount_id ||
        null,
      userHandle: username,
      displayName: pd.name || username,
      pfp: pd.pfp || null,
      content: row.content || "",
      createdAt: row.createdAt || row.created_at || null,
      editedAt: row.editedAt || row.edited_at || null,
      _moderation: row._moderation || null,
      replyToId: row.replyToId || row.reply_to_message_id || null,
      replyToSnippet: row.replyToSnippet || null,
      replyToName: row.replyToName || null,
      replyToHandle: row.replyToHandle || null,
      attachments: normalizedAttachments,
    };
  }, []);

  const enrichReplies = useCallback((normalized) => {
    const byId = new Map(normalized.map((x) => [String(x.id), x]));

    return normalized.map((m) => {
      if (!m.replyToId) return m;

      const parent = byId.get(String(m.replyToId));
      if (!parent) {
        return {
          ...m,
          replyToName: m.replyToName || "Message",
          replyToHandle: m.replyToHandle || "",
          replyToSnippet: m.replyToSnippet || "Reply",
        };
      }

      return {
        ...m,
        replyToName: parent.displayName || parent.userHandle || "User",
        replyToHandle: parent.userHandle || "",
        replyToSnippet:
          parent.content?.trim()?.slice(0, 120) ||
          (parent.attachments?.length ? "[attachment]" : "[message]"),
      };
    });
  }, []);

  const handleIntent = useCallback((type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "ChatBlock", payload, meta });
  }, [emitIntent]);

  // blueprint §6 — username/displayName → member lookup for mention
  // clicks. The rail payload is the single source we have client-side;
  // a missing match falls back to a server lookup if the mention syntax
  // ever evolves to include subaccount_id.
  const memberByHandle = useMemo(() => {
    const list = Array.isArray(rawPayload?.verse?.members) ? rawPayload.verse.members : [];
    const map = new Map();
    for (const m of list) {
      const candidates = [m.username, m.display_name, m.displayName, m.name]
        .filter((v) => typeof v === "string" && v.trim().length)
        .map((v) => v.trim().toLowerCase());
      for (const c of candidates) {
        if (!map.has(c)) map.set(c, m);
      }
    }
    return map;
  }, [rawPayload?.verse?.members]);

  // blueprint §9.3 — anonymous_compact suppresses DM/mention deep-links so
  // the identifier never leaks the `ch-{verseId}-{userId}` shape via an
  // overlay open. The serializer also redacts the identifier, but
  // gating the click here avoids even the empty-state UI.
  const anonymousMode = verseManifest?.runtime?.channelHubAccount?.style === "anonymous_compact";
  const onMentionClick = useCallback((username) => {
    if (!username || verseType !== "channel_hub" || anonymousMode) return;
    const key = String(username).trim().toLowerCase();
    const member = memberByHandle.get(key);
    if (!member) return;
    emitIntent({
      type: "OPEN_CHANNEL_HUB_ACCOUNT",
      from: "ChatBlock.mention",
      payload: { member },
    });
  }, [emitIntent, memberByHandle, verseType, anonymousMode]);

  const openProfileFromMessage = useCallback((message) => {
    const subAccId = message?.senderSubAccId;
    if (!subAccId) return;
    // blueprint §6 — the chat author chip is one of the six Channel Hub
    // overlay entry points. Route through OPEN_CHANNEL_HUB_ACCOUNT so the
    // Channel Hub policy / publicFields / styles all apply. Non-channel
    // verses keep the legacy OPEN_USER_OVERLAY behavior.
    if (verseType === "channel_hub") {
      emitIntent({
        type: "OPEN_CHANNEL_HUB_ACCOUNT",
        from: "ChatBlock",
        payload: {
          member: {
            subaccount_id: subAccId,
            display_name: message?.displayName || null,
            avatar_url: message?.pfp || null,
          },
        },
      });
      return;
    }
    emitIntent({
      type: "OPEN_USER_OVERLAY",
      from: "ChatBlock",
      payload: { subAccId, verseType },
    });
  }, [emitIntent, verseType]);

  const messagesById = useMemo(() => new Map(messages.map(message => [String(message.id), message])), [messages]);
  const replyOriginal = replyTo?.id ? messagesById.get(String(replyTo.id)) : null;
  const replyRemoved = replyOriginal && String(replyOriginal.senderSubAccId) === String(selfSubAccId)
    && senderMediaView(replyOriginal).removed;

  const startReply = useCallback((message) => {
    if (!message?.id) return;
    if (String(message.senderSubAccId) === String(selfSubAccId) && senderMediaView(message).removed) return;
    // Persist only the reply draft, never a message/media snapshot or signed URL.
    setReplyTo({ id: String(message.id), content: String(message.content || '').slice(0, 140),
      displayName: message.displayName, userHandle: message.userHandle,
      hasAttachments: Boolean(message.attachments?.length) });
  }, [setReplyTo, selfSubAccId]);

  const loadMessages = useCallback(async ({ earlier = false, latest = false } = {}) => {
    if (!autoFetch) return;
    if (String(nativeSessionBoundary.account()) !== String(runtime.userId)) return;
    if (kind === "dm" && (!threadId || !verseType)) return;
    if (kind === "room" && ((!channelKey && !Number.isFinite(roomId)) || !verseType)) return;
    const paged = verseManifest?.recipe?.key === 'channel_hub' && kind === 'room' && Boolean(channelId);
    if (paged && historyRef.current.loading) return;
    const cursor = paged && earlier ? historyRef.current.cursor : null;
    if (earlier && !cursor) return;
    if (paged && (earlier || latest)) {
      historyRef.current = { ...historyRef.current, loading: true, error: false };
      setHistory(historyRef.current);
    }

    const generation = ++loadGenerationRef.current;
    activeLoadAbortRef.current?.abort();
    const abortController = new AbortController();
    activeLoadAbortRef.current = abortController;
    if (messageSourceKeyRef.current !== currentMessageSourceKey) setMessageStatus("loading");

    try {
      const res = kind === "dm"
        ? await axios.get("/verses/dm/messages", {
            params: { verseType, verseId, threadId, limit: 50 },
            signal: abortController.signal,
          })
        : await axios.get("/verses/chat/messages", {
            params: {
              verseType,
              verseId,
              channelKey: channelKey || undefined,
              room_id: Number.isFinite(roomId) ? roomId : undefined,
              channel_id: channelId || undefined,
              limit: 50,
              ...(cursor ? { cursor } : {}),
            },
            signal: abortController.signal,
          });
      const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
      const normalized = rows.map(normalizeMessage);
      const withReplies = enrichReplies(normalized);
      if (
        !mountedRef.current
        || generation !== loadGenerationRef.current
        || abortController.signal.aborted
      ) return;
      if (paged) {
        const prior = historyRef.current;
        if (res.data?.hasMore === true && !chatPageCursor(res.data)) throw new Error('Missing history cursor');
        setMessages(current => latest || (!prior.older && !earlier) || messageSourceKeyRef.current !== currentMessageSourceKey
          ? withReplies : enrichReplies(mergeChatWindow(current, withReplies, { earlier, older: prior.older })));
        historyRef.current = { cursor: earlier || latest || !prior.older ? chatPageCursor(res.data) : prior.cursor,
          older: latest ? false : earlier || prior.older, loading: false, error: false };
        setHistory(historyRef.current);
      } else setMessages(withReplies);
      messageSourceKeyRef.current = currentMessageSourceKey;
      setMessageSourceKey(currentMessageSourceKey);
      setMessageStatus("ready");
      if (kind === "dm") setThreadMeta(res.data?.thread || null);
    } catch (error) {
      const cancelled = abortController.signal.aborted
        || error?.code === "ERR_CANCELED"
        || error?.name === "CanceledError";
      if (cancelled || generation !== loadGenerationRef.current || !mountedRef.current) return;
      if (paged) {
        const denied = [401, 403, 404, 410].includes(error?.response?.status);
        if (denied) setMessages([]);
        const invalidCursor = earlier && error?.response?.status === 400;
        historyRef.current = { ...historyRef.current, cursor: denied || invalidCursor ? null : historyRef.current.cursor, loading: false, error: true };
        setHistory(historyRef.current);
        if (earlier && !denied) return;
      }
      if (messageSourceKeyRef.current !== currentMessageSourceKey) setMessages([]);
      messageSourceKeyRef.current = currentMessageSourceKey;
      setMessageSourceKey(currentMessageSourceKey);
      setMessageStatus("error");
    } finally {
      if (activeLoadAbortRef.current === abortController) activeLoadAbortRef.current = null;
    }
  }, [autoFetch, channelKey, channelId, currentMessageSourceKey, enrichReplies, kind, normalizeMessage, roomId, threadId, verseId, verseType, verseManifest?.recipe?.key, runtime.userId]);

  const dmFailure = useNativeDmFailureRecovery({ enabled: kind === 'dm' && !headless, account: runtime.userId,
    verseKey: verseType, verseId, threadId, self: selfSubAccId, refresh: loadMessages });
  const roomFailure = useRoomFailureRemoval({ enabled: kind === 'room' && !headless && messageStatus === 'ready',
    account: runtime.userId, self: selfSubAccId, refresh: loadMessages,
    target: { verseType, verseId: verseId == null ? null : Number(verseId), channelKey,
      room_id: Number.isFinite(roomId) ? roomId : undefined, channel_id: channelId ? Number(channelId) : undefined } });
  useEffect(() => {
    if (kind !== 'dm' && files.length) void roomFailure.stage(files.map(item => item.file)).catch(() => {});
    // The recovery hook owns the current account/room boundary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, kind, verseType, verseId, channelKey, roomId]);

  // Refinement list 03 part 3: held.text.changed rings this held list; its reread falls back to 60 s while the
  // doorbell is live and stays at 30 s while it is not (components/discussion/heldTextReadOptions.js).
  const heldEnabled = !headless && messageStatus === "ready";
  const heldDoorbell = useHeldTextDoorbell(heldEnabled);
  const heldMessages = useHeldText(runtime.userId, heldScope, heldEnabled,
    loadMessages, 'messages', { query: { surface: heldScope?.surface }, read: verseHeldItems }, heldDoorbell.read);
  heldDoorbell.ref.current = heldMessages;
  const heldMessagesRef = useRef(heldMessages); heldMessagesRef.current = heldMessages;

  useEffect(() => nativeSessionBoundary.onReset(() => {
    loadGenerationRef.current++;
    activeLoadAbortRef.current?.abort();
    setMessages([]);
    setFiles(previous => { previous.forEach(revokeDraftPreview); return []; });
    setEditingMessageId(null); setEditDraft(""); setMessageMutationId(null);
    setMessageMutationError(""); setSending(false); setSendError("");
  }), []);

  useEffect(() => {
    loadGenerationRef.current += 1;
    activeLoadAbortRef.current?.abort();
    activeLoadAbortRef.current = null;
    // The channel this view opened on from its cached copy keeps it; its first read replaces it quietly.
    const seeded = chatSeedRef.current?.key === chatCacheKey && chatCacheKey != null;
    if (!seeded) chatSeedRef.current = null;
    if (!seeded) {
      historyRef.current = { cursor: null, older: false, loading: false, error: false };
      setHistory(historyRef.current);
    }
    setFiles((prev) => {
      prev.forEach(revokeDraftPreview);
      return [];
    });
    if (!seeded) setMessages([]);
    setThreadMeta(data?.thread || null);
    setJustSentId(null);
    setSending(false);
    setSendError("");
    setHeaderMenuOpen(false);
    setEditingMessageId(null);
    setEditDraft("");
    setDeleteConfirmId(null);
    setMessageMutationId(null);
    setMessageMutationError("");
    setGroupModalMode(null);
    setGroupQuery("");
    setGroupResults([]);
    setGroupSelectedIds([]);
    setGroupError("");
    if (!seeded) {
      messageSourceKeyRef.current = null;
      setMessageSourceKey(null);
      setMessageStatus(autoFetch ? "loading" : "ready");
    }
  }, [autoFetch, channelKey, channelId, data?.thread, kind, roomId, threadId, verseType, verseId, runtime.userId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The channel's newest messages as last read (up to 100; never a row still sending, failed or holding a local
  // preview), for the next visit.
  useEffect(() => {
    if (!chatCacheKey || messageStatus !== "ready" || messageSourceKey !== chatCacheKey || history.older) return;
    const settled = messages.filter((row) => row?.id != null && !row.pending && !row.failed && !row.local && !row.optimistic
      && !JSON.stringify(row).includes("blob:")).slice(-100);
    if (settled.length) verseContentCache.write("hub-chat", chatCacheKey, { messages: settled, history: { cursor: history.cursor } });
  }, [chatCacheKey, history.cursor, history.older, messageSourceKey, messageStatus, messages]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages, verseId]);

  useEffect(() => {
    const canPoll =
      autoFetch &&
      ((kind === "dm" && threadId && verseType) || (kind === "room" && (channelKey || Number.isFinite(roomId)) && verseType));

    if (!canPoll) return undefined;

    // Realtime first, polling as the floor.
    //
    // This polled every 2.5s per viewer per open thread — for Verse rooms AND
    // Verse DMs, both of which run through this component — whether or not
    // anything had been said. The table is small, so the win is not latency; it
    // is that the poll cost is paid per viewer regardless of traffic, which is
    // the part that scales badly.
    //
    // The interval is retuned, never removed. If the Rora gateway cannot
    // subscribe, the original cadence remains, so the worst case is today's
    // behaviour rather than a thread that silently stops updating.
    let realtimeLive = false;
    let timer = setInterval(async () => {
      try {
        if (document.visibilityState !== "visible") return;
        await loadMessages();
      } catch {
        // Polling is best-effort.
      }
    }, pollMs);
    const retune = (ms) => {
      clearInterval(timer);
      timer = setInterval(async () => {
        try {
          if (document.visibilityState !== "visible") return;
          await loadMessages();
        } catch { /* best-effort */ }
      }, ms);
    };

    let subscription = null;
    let debounce = null;
    const onChange = () => {
      // SUBSCRIBED IS NOT PROOF OF DELIVERY — retune on the first event that
      // actually ARRIVES, never on subscription status.
      //
      // Waiting for a delivered signal keeps this self-correcting: a successful
      // subscription status alone never changes the polling floor.
      if (!realtimeLive) {
        realtimeLive = true;
        retune(Math.max(pollMs * 12, 30000));
      }
      // A burst of messages emits one event each. Coalesce, or an active room
      // trades one fetch every 2.5s for one per message.
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => { void loadMessages(); }, 200);
    };

    const numericVerseId = Number(verseId);
    const topicRoomId = Number.isFinite(roomId) && roomId > 0 ? roomId : null;
    const canSubscribe = kind === "room"
      && Number.isFinite(numericVerseId)
      && numericVerseId > 0
      && (channelId || topicRoomId);

    if (canSubscribe) {
      subscription = subscribeToVerseChat({
        verseId: numericVerseId,
        roomId: topicRoomId,
        channelId,
        onChange,
        onStatus: (status) => {
          // Deliberately does NOT speed anything up on SUBSCRIBED — see
          // onChange. It only ever slows back down when delivery has stopped.
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            if (realtimeLive) {
              realtimeLive = false;
              retune(pollMs);
            }
          }
        },
      });
    }

    return () => {
      clearInterval(timer);
      if (debounce) clearTimeout(debounce);
      try { subscription?.unsubscribe?.(); } catch { /* already gone */ }
    };
  }, [autoFetch, channelId, channelKey, kind, loadMessages, pollMs, roomId, threadId, verseId, verseType]);

  useEffect(() => {
    if (kind !== "room" || !heartbeatMs || !channelKey || !verseType) return undefined;

    let alive = true;

    const beat = async () => {
      try {
        if (!alive || document.visibilityState !== "visible") return;
        await axios.post("/verses/chat/presence/heartbeat", {
          verseType,
          verseId,
          channelKey,
          room_id: Number.isFinite(roomId) ? roomId : undefined,
          channel_id: channelId || undefined,
        });
      } catch {
        // Presence heartbeat is best-effort.
      }
    };

    void beat();
    const timer = setInterval(() => void beat(), heartbeatMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [channelId, channelKey, heartbeatMs, kind, roomId, verseId, verseType]);

  useEffect(() => {
    if (kind !== "dm" || !behavior?.markReadOnOpen || !threadId || !verseType) return;
    axios.post("/verses/dm/read", {
      verseType,
      verseId,
      threadId,
    }).catch(() => {
      // Read state is best-effort.
    });
  }, [behavior?.markReadOnOpen, kind, threadId, verseId, verseType]);

  useEffect(() => {
    if (!headerMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (headerMenuRef.current?.contains(event.target)) return;
      setHeaderMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [headerMenuOpen]);

  const isNearBottom = (el, px = 80) =>
    el.scrollHeight - el.scrollTop - el.clientHeight < px;

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (isNearBottom(el)) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const onPickFiles = (event) => {
    if (sending || fileRefusal) { event.target.value = ''; return; }
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;
    const maxFiles = Math.max(1, Number(behavior?.maxAttachments) || 1);
    const drafts = picked.map(makeFileDraft).filter(Boolean);
    setFiles((prev) => {
      const next = [...prev, ...drafts];
      const clipped = next.slice(0, maxFiles);
      const dropped = next.slice(maxFiles);
      dropped.forEach(revokeDraftPreview);
      return clipped;
    });
    event.target.value = "";
  };

  const removeFile = (idx) => {
    setFiles((prev) => {
      const removed = prev[idx];
      revokeDraftPreview(removed);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const send = async () => {
    if (sending || fileRefusal || !heldScope || String(nativeSessionBoundary.account()) !== String(runtime.userId)) return;
    const content = text.trim();
    if (!content && files.length === 0) return;
    if (kind === "dm" && (!threadId || !verseType)) {
      setSendError("This conversation is not ready yet. Try reopening it before sending.");
      return;
    }

    const tempId = `tmp-${Date.now()}`;
    const selfHandle = runtime.subaccount?.profiledata?.username || "me";
    const outgoingFiles = files;
    const outgoingReply = replyTo;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && submissionRef.current === submissionKey
      && String(nativeSessionBoundary.account()) === String(runtime.userId) && nativeSessionBoundary.current(generation);
    setSending(true);
    setSendError("");

    const optimistic = normalizeMessage({
      id: tempId,
      senderSubAccId: selfSubAccId,
      userHandle: selfHandle,
      displayName: runtime.subaccount?.profiledata?.name || selfHandle,
      content,
      createdAt: new Date().toISOString(),
      attachments: outgoingFiles.map((file) => ({ name: file.name, type: file.type })),
      replyToId: replyTo?.id || null,
      replyToSnippet:
        replyTo?.content?.trim()?.slice(0, 120) ||
        (replyTo?.hasAttachments ? "[attachment]" : "[message]"),
      replyToName: replyTo?.displayName || replyTo?.userHandle || null,
      replyToHandle: replyTo?.userHandle || null,
    });

    setMessages((current) => [...current, optimistic]);
    setJustSentId(tempId);

    handleIntent("SEND_CHAT_MESSAGE", {
      kind,
      room_id: kind === "room" && Number.isFinite(roomId) ? roomId : undefined,
      channel_id: kind === "room" ? channelId || undefined : undefined,
      channelKey: kind === "room" ? channelKey : undefined,
      threadId: kind === "dm" ? threadId : undefined,
      content,
      replyToId: optimistic.replyToId,
      attachments: optimistic.attachments,
    });

    try {
      let response;
      if (kind === "dm") {
        if (outgoingFiles.length > 0) {
          const form = new FormData();
          form.append("verseType", String(verseType));
          if (verseId != null) form.append("verseId", String(verseId));
          form.append("threadId", String(threadId));
          if (content) form.append("content", content);
          if (optimistic.replyToId) form.append("replyToMessageId", String(optimistic.replyToId));
          outgoingFiles.forEach((file) => form.append("attachments", file.file, file.name));
          response = await axios.post("/verses/dm/message", form);
        } else {
          response = await axios.post("/verses/dm/message", {
            verseType,
            verseId,
            threadId,
            content,
            replyToMessageId: optimistic.replyToId,
          });
        }
      } else {
        if (outgoingFiles.length > 0) {
          const form = new FormData();
          form.append("verseType", String(verseType || ""));
          if (channelKey) form.append("channelKey", String(channelKey || ""));
          if (Number.isFinite(roomId)) form.append("room_id", String(roomId));
          if (channelId) form.append("channel_id", String(channelId));
          if (verseId != null) form.append("verseId", String(verseId));
          if (content) form.append("content", content);
          if (optimistic.replyToId) form.append("replyToId", String(optimistic.replyToId));
          outgoingFiles.forEach((file) => form.append("attachments", file.file, file.name));
          response = await roomFailure.send(form, current);
        } else {
          response = await roomFailure.send({
            verseType,
            verseId,
            channelKey,
            room_id: Number.isFinite(roomId) ? roomId : undefined,
            channel_id: channelId || undefined,
            content,
            replyToId: optimistic.replyToId,
          }, current);
        }
      }

      if (!current()) return;
      if (kind === 'dm') dmFailure.remember(response.data?.message?.id, outgoingFiles.map(file => file.file));
      const held = verseHeldReceipt(response, heldScope, { text: content, hasAttachments: outgoingFiles.length > 0 });
      if (held) heldMessages.accept(held);
      setMessages(previous => previous.filter(message => String(message.id) !== tempId));
      outgoingFiles.forEach(revokeDraftPreview);
      setFiles(previous => previous.filter(file => !outgoingFiles.includes(file)));
      if (latestDraft.current.text === text) setText("");
      if (latestDraft.current.replyTo === outgoingReply) setReplyTo(null);
      if (kind === 'room' && !held) await roomFailure.ack();
      if (!held) await loadMessages();
    } catch (error) {
      if (!current()) return;
      setMessages((current) => current.filter((message) => String(message?.id) !== tempId));
      setJustSentId(null);
      if (unusableFileError(error)) {
        outgoingFiles.forEach(revokeDraftPreview);
        setFiles(previous => previous.filter(file => !outgoingFiles.includes(file)));
        setFileRefusal(error.response.data.code);
        setSendError('');
        return;
      }
      setSendError(textScreeningOutcome(error)?.message || "Delivery is not confirmed. Your draft is kept; check the conversation before sending again.");
    } finally {
      if (current()) setSending(false);
    }
  };

  const mutationTarget = useCallback(() => (
    kind === "dm"
      ? { verseType, verseId, threadId }
      : {
          verseType,
          verseId,
          channelKey,
          room_id: Number.isFinite(roomId) ? roomId : undefined,
          channel_id: channelId || undefined,
        }
  ), [channelId, channelKey, kind, roomId, threadId, verseId, verseType]);

  const editMessage = useCallback(async (messageId, content) => {
    const value = String(content || "").trim();
    if (!messageId || !value || messageMutationId || !heldScope || String(nativeSessionBoundary.account()) !== String(runtime.userId)) return false;
    setMessageMutationId(String(messageId));
    setMessageMutationError("");
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && submissionRef.current === submissionKey
      && String(nativeSessionBoundary.account()) === String(runtime.userId) && nativeSessionBoundary.current(generation);
    try {
      const path = kind === "dm" ? "/verses/dm/messages" : "/verses/chat/messages";
      const response = await axios.patch(`${path}/${encodeURIComponent(String(messageId))}`, {
        ...mutationTarget(),
        content: value,
      });
      if (!current()) return false;
      const held = verseHeldReceipt(response, heldScope, { text: value, messageId });
      if (held) {
        // Channel Hub supplies its own editor/review surface. Until that
        // consumer is adapted, a held write must not report a saved edit.
        if (headless) return false;
        heldMessagesRef.current.accept(held);
        if (latestDraft.current.editingMessageId === String(messageId) && latestDraft.current.editDraft === editDraft) {
          setEditingMessageId(null); setEditDraft("");
        }
        return true;
      }
      const editedAt = response.data?.message?.edited_at || response.data?.message?.editedAt || new Date().toISOString();
      setMessages((current) => current.map((message) => (
        String(message.id) === String(messageId)
          ? { ...message, content: value, editedAt }
          : message
      )));
      if (latestDraft.current.editingMessageId === String(messageId) && latestDraft.current.editDraft === editDraft) {
        setEditingMessageId(null); setEditDraft("");
      }
      await loadMessages();
      return true;
    } catch (error) {
      if (current()) setMessageMutationError(textScreeningOutcome(error)?.message || "The edit is not confirmed. Your text is kept; check the conversation before trying again.");
      return false;
    } finally {
      if (current()) setMessageMutationId(null);
    }
  }, [kind, loadMessages, messageMutationId, mutationTarget, submissionKey, runtime.userId, heldScope, headless, editDraft]);

  const deleteMessage = useCallback(async (messageId) => {
    if (!messageId || messageMutationId) return false;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && submissionRef.current === submissionKey
      && String(nativeSessionBoundary.account()) === String(runtime.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return false;
    setMessageMutationId(String(messageId));
    setMessageMutationError("");
    try {
      const path = kind === "dm" ? "/verses/dm/messages" : "/verses/chat/messages";
      const response = await axios.delete(`${path}/${encodeURIComponent(String(messageId))}`, {
        data: mutationTarget(),
      });
      if (!current()) return false;
      if (response.data?.ok !== true || response.data.deleted !== true || response.data.messageId !== String(messageId)) {
        throw new Error("Removal is not confirmed. Check the conversation before trying again.");
      }
      if (kind === 'room') await roomFailure.removed(String(messageId));
      if (!current()) return false;
      setMessages((current) => current.filter((message) => String(message.id) !== String(messageId)));
      setReplyTo((current) => (String(current?.id || "") === String(messageId) ? null : current));
      setDeleteConfirmId(null);
      if (String(editingMessageId || "") === String(messageId)) {
        setEditingMessageId(null);
        setEditDraft("");
      }
      await loadMessages();
      return true;
    } catch (error) {
      if (current()) setMessageMutationError(error?.response?.data?.error || "Could not delete this message.");
      return false;
    } finally {
      if (current()) setMessageMutationId(null);
    }
  }, [editingMessageId, kind, loadMessages, messageMutationId, mutationTarget, setReplyTo, submissionKey, runtime.userId, roomFailure]);

  const messageActions = useMemo(() => ({ editMessage, deleteMessage,
    loadEarlier: () => loadMessages({ earlier: true }), showLatest: () => loadMessages({ latest: true }),
  }), [deleteMessage, editMessage, loadMessages]);

  const currentMembers = useMemo(
    () => (Array.isArray(threadMeta?.members) ? threadMeta.members : []),
    [threadMeta]
  );
  const currentMemberIds = useMemo(
    () => new Set(currentMembers.map((member) => String(member.id))),
    [currentMembers]
  );
  const isGroupThread = kind === "dm" && !!threadMeta?.isGroup;
  const isGroupAuthor =
    isGroupThread && String(threadMeta?.createdBySubaccountId || "") === String(selfSubAccId || "");
  const showGroupMenu = !!ui?.enableGroupMenu && isGroupThread;

  useEffect(() => {
    if (groupModalMode !== "add") {
      setGroupResults([]);
      setGroupSearching(false);
      return;
    }

    const query = String(groupQuery || "").trim();
    if (!query) {
      setGroupResults([]);
      setGroupSearching(false);
      return;
    }

    let cancelled = false;
    setGroupSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get("/verses/users/search", {
          params: {
            verseType,
            verseId,
            q: query,
            limit: 8,
          },
        });
        const rows = Array.isArray(res.data?.users) ? res.data.users : [];
        if (cancelled) return;
        setGroupResults(
          rows.filter((user) => {
            const userId = String(user?.id || "");
            return userId && !currentMemberIds.has(userId) && userId !== String(selfSubAccId || "");
          })
        );
      } catch {
        if (!cancelled) setGroupResults([]);
      } finally {
        if (!cancelled) setGroupSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentMemberIds, groupModalMode, groupQuery, selfSubAccId, verseId, verseType]);

  const toggleGroupSelection = useCallback((id) => {
    const key = String(id);
    setGroupSelectedIds((prev) => (
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    ));
  }, []);

  const closeGroupModal = useCallback(() => {
    setGroupModalMode(null);
    setGroupQuery("");
    setGroupResults([]);
    setGroupSelectedIds([]);
    setGroupError("");
    setGroupBusy(false);
  }, []);

  const runGroupAction = useCallback(async (mode) => {
    if (!threadId || !verseType) return;
    if ((mode === "add" || mode === "remove") && groupSelectedIds.length === 0) return;

    setGroupBusy(true);
    setGroupError("");
    try {
      if (mode === "add") {
        await axios.post("/verses/dm/group/members/add", {
          verseType,
          verseId,
          threadId,
          participantSubAccIds: groupSelectedIds,
        });
      } else {
        await axios.post("/verses/dm/group/members/remove", {
          verseType,
          verseId,
          threadId,
          participantSubAccIds: groupSelectedIds,
        });
      }

      closeGroupModal();
      await loadMessages();
    } catch (error) {
      setGroupError(error?.response?.data?.error || "Could not update the group.");
    } finally {
      setGroupBusy(false);
    }
  }, [closeGroupModal, groupSelectedIds, loadMessages, threadId, verseId, verseType]);

  const handleLeaveGroup = useCallback(async () => {
    if (!threadId || !verseType) return;
    setGroupBusy(true);
    try {
      await axios.post("/verses/dm/group/leave", {
        verseType,
        verseId,
        threadId,
      });
      closeGroupModal();
      handleIntent("LEAVE_DM_THREAD");
    } catch (error) {
      setGroupError(error?.response?.data?.error || "Could not leave the group.");
    } finally {
      setGroupBusy(false);
      setHeaderMenuOpen(false);
    }
  }, [closeGroupModal, handleIntent, threadId, verseId, verseType]);

  const handleDeleteGroup = useCallback(async () => {
    if (!threadId || !verseType) return;
    setGroupBusy(true);
    try {
      await axios.post("/verses/dm/thread/delete", {
        verseType,
        verseId,
        threadId,
      });
      closeGroupModal();
      handleIntent("LEAVE_DM_THREAD");
    } catch (error) {
      setGroupError(error?.response?.data?.error || "Could not delete the group.");
    } finally {
      setGroupBusy(false);
      setHeaderMenuOpen(false);
    }
  }, [closeGroupModal, handleIntent, threadId, verseId, verseType]);

  const handleBack = useCallback(() => {
    if (ui?.backIntent === "room" || kind === "room") {
      handleIntent("LEAVE_CHAT_ROOM");
      return;
    }
    handleIntent("LEAVE_DM_THREAD");
  }, [handleIntent, kind, ui?.backIntent]);

  const displayTitle = useMemo(() => {
    if (kind === "room") return ui?.title || room?.name || "Room";
    const otherProfile =
      threadMeta?.other?.profiledata ||
      threadMeta?.others?.[0]?.profiledata ||
      threadMeta?.members?.find((member) => String(member?.id || "") !== String(selfSubAccId || ""))?.profiledata ||
      null;
    const directTitle =
      otherProfile?.name ||
      otherProfile?.displayName ||
      otherProfile?.username ||
      "";

    if (threadMeta?.isGroup) {
      return threadMeta?.title || ui?.title || "Messages";
    }

    return directTitle || ui?.title || "Messages";
  }, [
    kind,
    selfSubAccId,
    threadMeta?.isGroup,
    threadMeta?.members,
    threadMeta?.other?.profiledata,
    threadMeta?.others,
    threadMeta?.title,
    room?.name,
    ui?.title,
  ]);

  const composerPlaceholder = useMemo(() => {
    if (ui?.placeholder) return ui.placeholder;
    if (kind === "room") {
      const channelName = data?.activeChannel?.name
        || data?.channel?.name
        || data?.channelSlug
        || String(displayTitle || "").replace(/^#/, "");
      return `Message #${channelName || "channel"}`;
    }
    return "Message";
  }, [data?.activeChannel, data?.channel, data?.channelSlug, displayTitle, kind, ui?.placeholder]);

  const removableMembers = useMemo(
    () => currentMembers.filter((member) => String(member.id) !== String(threadMeta?.createdBySubaccountId || "")),
    [currentMembers, threadMeta?.createdBySubaccountId]
  );

  const selectedMemberSet = useMemo(() => new Set(groupSelectedIds.map(String)), [groupSelectedIds]);
  const filteredRemovableMembers = useMemo(() => {
    const query = safeLower(groupQuery);
    if (!query) return removableMembers;
    return removableMembers.filter((member) => {
      const username = safeLower(member?.profiledata?.username);
      const name = safeLower(member?.profiledata?.name);
      return username.includes(query) || name.includes(query);
    });
  }, [groupQuery, removableMembers]);

  const groupModalIsConfirmation = groupModalMode === "confirm-delete" || groupModalMode === "confirm-leave";
  const groupModalHost = typeof document === "undefined"
    ? null
    : document.querySelector(".rora-verse-runtime") || document.body;
  useBodyScrollLock(Boolean(groupModalMode));

  useEffect(() => {
    if (!groupModalMode || !groupModalRef.current) return undefined;
    groupModalRestoreFocusRef.current = document.activeElement;
    const runtimeRoot = groupModalRef.current.closest(".rora-verse-runtime");
    const modalRoot = groupModalRef.current.closest(".v-chat-groupModalRoot");
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js.
    const releaseHidden = holdBackgroundInertAll(
      runtimeRoot ? Array.from(runtimeRoot.children).filter((node) => node !== modalRoot) : [],
      { ariaHidden: true },
    );

    const focusFrame = window.requestAnimationFrame(() => {
      const preferred = groupModalRef.current?.querySelector("input, button:not([disabled])");
      (preferred || groupModalRef.current)?.focus?.();
    });
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeGroupModal();
        return;
      }
      if (event.key !== "Tab" || !groupModalRef.current) return;
      const focusable = Array.from(groupModalRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ));
      if (!focusable.length) {
        event.preventDefault();
        groupModalRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", onKeyDown);
      releaseHidden();
      const restoreTarget = groupModalRestoreFocusRef.current;
      window.requestAnimationFrame(() => restoreTarget?.isConnected && restoreTarget.focus?.());
    };
  }, [closeGroupModal, groupModalMode]);

  useEffect(() => {
    if (typeof runtimeObserver !== "function") return;
    const sourceMatches = messageSourceKey === currentMessageSourceKey;
    runtimeObserver({
      sourceKey: sourceMatches
        ? messageSourceKey
        : messageStatus === "loading"
          ? currentMessageSourceKey
          : null,
      status: messageStatus,
      verseId,
      roomId: Number.isFinite(roomId) ? roomId : null,
      channelId,
      messages: sourceMatches ? messages : [],
      history: sourceMatches ? history : null,
      actions: messageActions,
    });
  }, [channelId, currentMessageSourceKey, history, messageActions, messageSourceKey, messageStatus, messages, roomId, runtimeObserver, verseId]);

  if (headless) return null;

  return (
    <div className={`v-chat atmosphere-${atmosphere}`}>
      <div className="v-chat-head">
        <div className="v-chat-headMain">
          <div className="v-chat-title">
            <div className="v-chat-name">{displayTitle}</div>
            {atmosphere === "intimate" && currentMembers.length > 0 ? (
              <div className="v-chat-memberCount">{currentMembers.length} here</div>
            ) : null}
          </div>
        </div>

        <div className="v-chat-headActions" ref={headerMenuRef}>
          {showGroupMenu ? (
            <>
              <button
                type="button"
                className="v-chat-menuBtn"
                onClick={() => setHeaderMenuOpen((open) => !open)}
                aria-label="Open group actions"
                aria-expanded={headerMenuOpen}
              >
                <span className="v-chat-menuBtnIcon" aria-hidden="true">
                  <EllipsisVertical size={18} />
                </span>
              </button>

              {headerMenuOpen ? (
                <div className="v-chat-menu">
                  {isGroupAuthor ? (
                    <>
                      <button type="button" onClick={() => { setGroupModalMode("add"); setHeaderMenuOpen(false); }}>
                        <UserPlus size={14} />
                        <span>Add members</span>
                      </button>
                      <button type="button" onClick={() => { setGroupModalMode("remove"); setHeaderMenuOpen(false); }}>
                        <UserMinus size={14} />
                        <span>Remove members</span>
                      </button>
                      <button type="button" className="is-danger" onClick={() => { setGroupModalMode("confirm-delete"); setHeaderMenuOpen(false); }}>
                        <Trash2 size={14} />
                        <span>Delete group</span>
                      </button>
                    </>
                  ) : (
                    <button type="button" className="is-danger" onClick={() => { setGroupModalMode("confirm-leave"); setHeaderMenuOpen(false); }}>
                      <LogOut size={14} />
                      <span>Leave group</span>
                    </button>
                  )}
                </div>
              ) : null}
            </>
          ) : null}

          {ui?.showLeave ? (
            <button
              type="button"
              className="v-chat-leave"
              onClick={() => handleIntent("LEAVE_CHAT_ROOM")}
            >
              Leave
            </button>
          ) : null}

          {ui?.showBack ? (
            <button type="button" className="v-chat-back" onClick={handleBack} aria-label="Back to threads">
              <span className="v-chat-backIcon" aria-hidden="true">
                <ArrowLeft size={18} />
              </span>
            </button>
          ) : null}
        </div>
      </div>

      <div className={`v-chat-list ${!messages.length ? "v-chat-center" : "v-chat-start"}`} ref={listRef}>
        {messages.map((m) => {
          const isSelfMessage = selfSubAccId != null
            && String(m.senderSubAccId || "") === String(selfSubAccId);
          const mediaView = isSelfMessage ? senderMediaView(m) : { removed: false, loadingOnError: false };
          const mediaFailed = mediaView.failed;
          const mediaUnavailable = mediaView.removed || mediaFailed;
          const replyParent = m.replyToId ? messagesById.get(String(m.replyToId)) : null;
          const replyParentRemoved = replyParent && String(replyParent.senderSubAccId) === String(selfSubAccId)
            && senderMediaView(replyParent).removed;
          const canEditMessage = isSelfMessage
            && !m.attachments?.length
            && Boolean(String(m.content || "").trim())
            && String(m.content || "").trim() !== "[attachment]";
          const isEditing = String(editingMessageId || "") === String(m.id);
          const isDeleting = String(deleteConfirmId || "") === String(m.id);
          const isMutating = String(messageMutationId || "") === String(m.id);
          // The avatar is the control that opens the sender's profile, the way
          // the phone runtime's avatar is (AestheticPhoneMessages). A <div>
          // with a role rather than a <button>, so it keeps its exact look.
          const avatarOpensProfile = m.senderSubAccId ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `Open ${m.displayName || (m.userHandle ? `@${m.userHandle}` : "user")}'s profile`,
            onClick: () => openProfileFromMessage(m),
            onKeyDown: (event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              openProfileFromMessage(m);
            },
          } : {};
          return (
          <MessageRow
            key={m.id}
            className={`v-chat-msg ${m.id === justSentId ? "is-justsent" : ""}`}
            // A tap anywhere on the message opens the sender's profile; the
            // row is not a button, though. As one it wrapped the actions,
            // links and edit field, and its Enter/Space handler took those
            // keys from them (a space typed while editing was lost). Screen
            // readers and keyboards open the profile from the avatar.
            onRowClick={() => openProfileFromMessage(m)}
            rowAttrs={{ title: "Open profile", "data-msg-id": m.id }}
            showActions={!mediaUnavailable}
            canReply={!isEditing && !mediaUnavailable}
            canEdit={Boolean(canEditMessage && !mediaUnavailable && !isEditing)}
            canDelete={isSelfMessage && !mediaUnavailable && !isEditing}
            messageText={mediaUnavailable || m.content === "[attachment]" ? "" : m.content}
            attachments={mediaUnavailable ? [] : m.attachments || []}
            reportSubject={isSelfMessage ? null : { messageId: m.id }}
            confirmingDelete={isDeleting}
            busy={isMutating}
            deleteLabel="Delete message"
            onReply={() => startReply(m)}
            onEdit={() => {
              setMessageMutationError("");
              setDeleteConfirmId(null);
              setEditingMessageId(String(m.id));
              setEditDraft(String(m.content || ""));
            }}
            onRequestDelete={() => {
              setMessageMutationError("");
              setEditingMessageId(null);
              setDeleteConfirmId(String(m.id));
            }}
            onConfirmDelete={() => void deleteMessage(m.id)}
            onCancelDelete={() => setDeleteConfirmId(null)}
            // The Verse rooms keep their own report path: a room report carries
            // channel and room context the global user-report modal has no
            // field for, and the moderation service resolves it from those.
            onReport={() => emitIntent({
              type: "OPEN_REPORT_TARGET_SHEET",
              from: "ChatBlock",
              payload: {
                target_type: "message",
                message_id: m.id,
                channel_id: channelId || null,
                room_id: resolvedRoomId || null,
                contextLabel: m.displayName
                  ? `message from @${m.userHandle || m.displayName}`
                  : `message #${m.id}`,
              },
            })}
          >
            <div className="v-chat-avatarWrap" {...avatarOpensProfile}>
              {m.pfp ? (
                <CardContain
                  dataType="image"
                  dimensions="2.5rem"
                  border="1px solid rgba(255,255,255,0.10)"
                  shape="circle"
                  upData={true}
                  content={m.pfp}
                />
              ) : (
                <div className="v-chat-avatarFallback" aria-hidden="true">
                  {(m.displayName || "?").trim().charAt(0).toUpperCase() || "?"}
                </div>
              )}
            </div>

            <div className="v-chat-body">
              <div className="v-chat-meta">
                <span className="v-chat-displayName">{m.displayName}</span>
                <span className="v-chat-handle">@{m.userHandle}</span>
                <span className="v-chat-time">{m.createdAt ? formatShortDate(m.createdAt) : ""}</span>
              </div>

              {mediaView.removed ? <p className="v-chat-text" role="status">
                {MEDIA_REMOVED_MESSAGE}{mediaView.guidelines ? <> <InfoLink to="/community-guidelines">Community guidelines</InfoLink></> : null}
              </p> : mediaFailed ? (kind === 'dm' ? dmFailure.controls(m) : roomFailure(m)) : <>
              {m.replyToId ? (
                <div className="v-chat-replyPreview">
                  <div className="v-chat-replyPreviewLine" />
                  <div className="v-chat-replyPreviewBody">
                    <div className="v-chat-replyPreviewAuthor">
                      {m.replyToName ? m.replyToName : (m.replyToHandle ? `@${m.replyToHandle}` : "Message")}
                    </div>
                    <div className="v-chat-replyPreviewText">
                      {replyParentRemoved ? MEDIA_REMOVED_MESSAGE : m.replyToSnippet || "Reply"}
                    </div>
                  </div>
                </div>
              ) : null}

              {Array.isArray(m.attachments) && m.attachments.length > 0 ? (
                <div className="v-chat-attachments">
                  {m.attachments.map((a, i) => (
                    (a?.url && (isImageMime(a?.type) || isImageUrl(a?.url))) ? (
                      <ChatImageAttachment key={`${verseId}:${m.id}:${i}:${a.url}`} attachment={a}
                        verseId={verseId || 0} loadingOnError={mediaView.loadingOnError} />
                    ) : a?.url ? (
                      <a
                        key={i}
                        className="v-chat-attachment is-file"
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <span className="v-chat-attachmentFile">
                          <FileI size={14} />
                        </span>
                        <span className="v-chat-attachmentName">{a.name || "attachment"}</span>
                      </a>
                    ) : (
                      <span key={i} className="v-chat-attachment is-file">
                        <span className="v-chat-attachmentFile">
                          <FileI size={14} />
                        </span>
                        <span className="v-chat-attachmentName">{a.name || "attachment"}</span>
                      </span>
                    )
                  ))}
                </div>
              ) : null}

              {isEditing ? (
                <div className="v-chat-edit" onClick={(event) => event.stopPropagation()}>
                  <input
                    value={editDraft}
                    maxLength={kind === "dm" ? 5000 : 2000}
                    autoFocus
                    disabled={isMutating}
                    onChange={(event) => setEditDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        setEditingMessageId(null);
                        setEditDraft("");
                      }
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void editMessage(m.id, editDraft);
                      }
                    }}
                  />
                  <button type="button" disabled={isMutating} onClick={() => { setEditingMessageId(null); setEditDraft(""); }}>Cancel</button>
                  <button type="button" disabled={isMutating || !editDraft.trim()} onClick={() => void editMessage(m.id, editDraft)}>
                    {isMutating ? "Saving…" : "Save"}
                  </button>
                </div>
              ) : m.content && !(m.content === "[attachment]" && Array.isArray(m.attachments) && m.attachments.length > 0) ? (
                <>
                  <MentionRichText
                    text={m.content}
                    className="v-chat-text"
                    mentionClassName="v-chat-mention"
                    onMentionClick={verseType === "channel_hub" ? onMentionClick : undefined}
                  />
                  {m.editedAt ? <span className="v-chat-edited"> (edited)</span> : null}
                </>
              ) : null}
              {messageMutationError && (isEditing || isDeleting || isMutating) ? (
                <div className="v-chat-mutationError" role="alert">{messageMutationError} <InfoLink to="/community-guidelines">Community guidelines</InfoLink></div>
              ) : null}
              </>}
            </div>
          </MessageRow>
          );
        })}

        {dmFailure.recoveryRows}
        {kind === 'room' && roomFailure.recoveryRows}
        {!messages.length ? (
          <ChannelEmptyStateBlock
            ui={{
              kind: pickEmptyKind({
                channel: data?.activeChannel || data?.channel,
                isOwner,
                isAnnouncementMode,
                canPost,
              }),
            }}
          />
        ) : null}
      </div>

      {replyTo ? (
        <div className="v-chat-replybar">
          <div className="v-chat-replybarMeta">
            <div className="v-chat-replybarTop">
              Replying to <span className="v-chat-replybarName">@{replyTo.userHandle || "anon"}</span>
            </div>
            <div className="v-chat-replybarSnippet">
              {replyRemoved ? MEDIA_REMOVED_MESSAGE : (replyTo.content || "").slice(0, 140) || "[message]"}
            </div>
          </div>

          <button type="button" className="v-chat-replybarClose" onClick={() => setReplyTo(null)}>
            ×
          </button>
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="v-chat-files">
          {files.map((f, idx) => (
            <div key={f.id || idx} className="v-chat-file">
              <div className="v-chat-fileMain">
                {f.previewUrl ? (
                  <img className="v-chat-filePreview" src={f.previewUrl} alt={f.name} />
                ) : (
                  <span className="v-chat-fileIcon">
                    <FileI size={15} />
                  </span>
                )}
                <span>{f.name}</span>
              </div>
              <button type="button" onClick={() => removeFile(idx)}>Remove</button>
            </div>
          ))}
        </div>
      ) : null}

      <HeldMessages model={heldMessages} />
      {fileRefusal || sendError || composerRecovery.notice ? (
        <div className="v-chat-sendError" role="alert">
          <span>{fileRefusal ? unusableFileMessage(fileRefusal) : sendError || composerRecovery.notice}</span>
          {fileRefusal && composerRecovery.notice ? <span>{composerRecovery.notice}</span> : null}
          {fileRefusal ? <button type="button" disabled={sending} onClick={() => setFileRefusal('')}>Remove refused files</button> : sendError ? <>
            <InfoLink to="/community-guidelines">Community guidelines</InfoLink>
            <button type="button" onClick={() => setSendError("")}>Dismiss</button>
          </> : null}
        </div>
      ) : null}

      {canPost ? (
        <div className="v-chat-compose">
          <button
            type="button"
            className="v-chat-attach"
            aria-label="add file"
            title="Attach images or files"
            disabled={sending || Boolean(fileRefusal)}
            onClick={() => fileInputRef.current?.click()}
          >
            +
          </button>

          <NativeFileInput
            ref={fileInputRef}
            className="v-chat-attachInput"
            type="file"
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,application/*,text/*"
            onChange={onPickFiles}
            disabled={sending || Boolean(fileRefusal)}
          />

          <input
            value={text}
            onChange={(event) => { setText(event.target.value); setSendError(""); }}
            placeholder={composerPlaceholder}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            disabled={sending}
          />

          <button
            className="v-chat-sendBtn"
            type="button"
            onClick={() => void send()}
            aria-label="Send message"
            title="Send"
            disabled={sending || Boolean(fileRefusal) || (!text.trim() && files.length === 0)}
          >
            {sending ? <span className="v-chat-sendBtnStatus">Sending…</span> : (
              <span className="v-chat-sendBtnIcon" aria-hidden="true">
                <SendI size={18} />
              </span>
            )}
          </button>
        </div>
      ) : (
        <RestrictedComposerBlock
          reasonCode={pickRestrictionReason({
            channel: data?.activeChannel || data?.channel,
            isAnnouncementMode,
          })}
        />
      )}

      {groupModalMode && groupModalHost ? createPortal((
        <div
          className="v-chat-groupModalRoot"
          role={groupModalIsConfirmation ? "alertdialog" : "dialog"}
          aria-modal="true"
          aria-labelledby="aesthetic-chat-group-modal-title"
          data-aesthetic-local-modal="true"
        >
          <button type="button" className="v-chat-groupModalBackdrop" onClick={closeGroupModal} tabIndex={-1} aria-hidden="true" />
          <div ref={groupModalRef} className="v-chat-groupModalCard" tabIndex={-1}>
            <div className="v-chat-groupModalTitle" id="aesthetic-chat-group-modal-title">
              {groupModalMode === "add"
                ? "Add members"
                : groupModalMode === "remove"
                  ? "Remove members"
                  : groupModalMode === "confirm-delete"
                    ? "Delete this group?"
                    : "Leave this group?"}
            </div>

            {!groupModalIsConfirmation ? (
              <input
                className="v-chat-groupModalInput"
                value={groupQuery}
                onChange={(event) => setGroupQuery(event.target.value)}
                placeholder={groupModalMode === "add" ? "Search usernames" : "Search current members"}
              />
            ) : (
              <p className="v-chat-groupModalCopy">
                {groupModalMode === "confirm-delete"
                  ? "This permanently removes the group conversation for its members."
                  : "You’ll leave this group and return to your message list."}
              </p>
            )}

            <ErrorToast message={groupError} id="chat-group-error" />

            {!groupModalIsConfirmation ? <div className="v-chat-groupModalList">
              {groupModalMode === "add" ? (
                <>
                  {groupSearching ? <LoadingState compact /> : null}
                  {!groupSearching && groupResults.length === 0 ? (
                    <div className="v-chat-groupModalHint">No matching users.</div>
                  ) : null}
                  {groupResults.map((user) => {
                    const username = user?.profiledata?.username || "";
                    const name = user?.profiledata?.name || username || "User";
                    const selected = selectedMemberSet.has(String(user.id));
                    return (
                      <button
                        key={user.id}
                        type="button"
                        className={`v-chat-groupModalRow${selected ? " is-selected" : ""}`}
                        onClick={() => toggleGroupSelection(user.id)}
                      >
                        <div className="v-chat-groupModalRowCopy">
                          <span>{name}</span>
                          <small>@{username}</small>
                        </div>
                        <span className={`v-chat-groupModalCheck${selected ? " is-on" : ""}`}>{selected ? "Selected" : "Select"}</span>
                      </button>
                    );
                  })}
                </>
              ) : (
                <>
                  {!filteredRemovableMembers.length ? (
                    <div className="v-chat-groupModalHint">No removable members.</div>
                  ) : null}
                  {filteredRemovableMembers.map((member) => {
                    const username = member?.profiledata?.username || "";
                    const name = member?.profiledata?.name || username || "User";
                    const selected = selectedMemberSet.has(String(member.id));
                    return (
                      <button
                        key={member.id}
                        type="button"
                        className={`v-chat-groupModalRow${selected ? " is-selected" : ""}`}
                        onClick={() => toggleGroupSelection(member.id)}
                      >
                        <div className="v-chat-groupModalRowCopy">
                          <span>{name}</span>
                          <small>@{username}</small>
                        </div>
                        <span className={`v-chat-groupModalCheck${selected ? " is-on" : ""}`}>{selected ? "Selected" : "Select"}</span>
                      </button>
                    );
                  })}
                </>
              )}
            </div> : null}

            <div className="v-chat-groupModalActions">
              <button type="button" onClick={closeGroupModal}>
                Cancel
              </button>
              <button
                type="button"
                className={groupModalIsConfirmation ? "is-danger" : ""}
                disabled={groupBusy || (!groupModalIsConfirmation && groupSelectedIds.length === 0)}
                onClick={() => {
                  if (groupModalMode === "confirm-delete") void handleDeleteGroup();
                  else if (groupModalMode === "confirm-leave") void handleLeaveGroup();
                  else void runGroupAction(groupModalMode);
                }}
              >
                {groupBusy
                  ? "Working…"
                  : groupModalMode === "add"
                    ? "Add"
                    : groupModalMode === "remove"
                      ? "Remove"
                      : groupModalMode === "confirm-delete"
                        ? "Delete group"
                        : "Leave group"}
              </button>
            </div>
          </div>
        </div>
      ), groupModalHost) : null}
    </div>
  );
}

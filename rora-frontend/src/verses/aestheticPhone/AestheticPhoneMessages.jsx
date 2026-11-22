import ImageViewer from '../../components/media/ImageViewer.jsx';
import useNativeDmFailureRecovery from "../../platform/useNativeDmFailureRecovery.jsx";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
// AESTHETIC PHONE — Phase 5 Messages.
// Owner: Verse runtime (phone). Renders ONLY inside
// `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`.
//
// Surface map (blueprint §Messages):
//   - inbox: DMs / Rooms segmented control with pinned `main` ✦,
//     public rooms, DM thread list with online dot,
//     group glyph, unread markers, loading / empty / error states.
//   - room chat detail: full-screen route-like state above the shell with
//     keyboard-safe composer, attachment sheet, group/details sheet, and
//     polling/realtime fallback status. Tab bar hides while detail is open
//     (gated by the shell via routeState).
//   - DM thread detail: same shape; marks read through existing /dm/read on
//     open, sends through existing POST /dm/message.
//
// Implementation rule (blueprint §Implementation rule): existing endpoints
// only. Endpoints used here all already exist:
//   GET    /verses/dm/threads
//   GET    /verses/dm/messages
//   POST   /verses/dm/thread
//   POST   /verses/dm/message     (json + multipart)
//   PATCH/DELETE /verses/dm/messages/:messageId
//   POST   /verses/dm/read
//   POST   /verses/dm/group/leave
//   POST   /verses/dm/thread/delete
//   POST   /verses/dm/group/members/add
//   POST   /verses/dm/group/members/remove
//   GET    /verses/chat/messages
//   POST   /verses/chat/send       (json + multipart)
//   PATCH/DELETE /verses/chat/messages/:messageId
//   POST   /verses/chat/presence/heartbeat
//
// The shared sender-owned message mutation contract is also consumed here so
// this phone-native renderer keeps parity with the recipe-shared ChatBlock.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  FileText,
  Hash,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  Users,
  UserPlus,
  WifiOff,
  X,
} from "lucide-react";
import axios from "../../axios.jsx";
import MessageRow from "../../components/threadActions/MessageRow.jsx";
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import InfoLink from '../../pages/legal/InfoLink.jsx';
import { senderMediaView, MEDIA_REMOVED_MESSAGE } from '../../main/messages/lib/admissionState.js';
import useRoomFailureRemoval from '../../platform/useRoomFailureRemoval.jsx';
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import { useDismissLayer } from "../../platform/useDismissLayer.js";
import { slideAestheticBack } from "./aestheticSlideBack.js";
import useHeldText from "../../platform/useHeldText.js";
import useHeldTextDoorbell from "../../components/discussion/useHeldTextDoorbell.js";
import { verseHeldScope, verseHeldItems, verseHeldReceipt } from "../../platform/verseHeldMessages.js";
import { useDurableFields } from "../../platform/useDurableFields.js";
import { isEmptyMessageDraft } from "../../platform/emptyMessageDraft.js";
import { unusableFileError, unusableFileMessage } from "../../platform/mediaRefusal.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import HeldMessages from "../../main/messages/components/HeldMessages.jsx";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { AESTHETIC_ROOMS_ENABLED, isAestheticRoomRoute } from "./aestheticRooms.js";

const ROOM_POLL_MS = 2500;
const DM_POLL_MS = 2500;
const PRESENCE_HEARTBEAT_MS = 45000;
const MAX_POLL_BACKOFF_MS = 30000;
const MAX_RECORDED_POLL_FAILURES = 6;

function nextPollDelay(baseDelay, failures) {
  const exponent = Math.min(Math.max(0, Number(failures) || 0), 4);
  return Math.min(MAX_POLL_BACKOFF_MS, baseDelay * (2 ** exponent));
}

const safeStr = (v) => String(v ?? "").trim();
const safeLower = (v) => safeStr(v).toLowerCase();

function isImageMimeOrUrl(name, type, url) {
  const t = String(type || "").toLowerCase();
  if (t.startsWith("image/")) return true;
  const u = String(url || name || "").toLowerCase();
  return /\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/.test(u);
}

function formatTimeLabel(value) {
  if (!value) return "";
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return "";
  const now = Date.now();
  const diff = now - ts;
  if (diff < 60_000) return "now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function messageDayKey(value) {
  if (!value) return "unknown";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function messageDayLabel(value) {
  if (!value) return "Earlier";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Earlier";
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startToday - startDate) / 86_400_000);
  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function attachmentTypeLabel(type, name) {
  const cleanType = safeStr(type);
  if (cleanType) return cleanType.split(";")[0];
  const ext = safeStr(name).split(".").pop();
  return ext && ext !== name ? ext.toUpperCase() : "file";
}

function formatActiveAgo(value) {
  if (!value) return "";
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return "";
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60_000) return "now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function presenceDetails(source = {}, fallbackOnline = false) {
  const pd = source?.profiledata || source?.profileData || source?.profile || {};
  const rawPresence = source?.presence || pd?.presence || {};
  const presenceObj = rawPresence && typeof rawPresence === "object" ? rawPresence : {};
  const rawStatus = safeLower(
    presenceObj.status ||
    source?.presenceStatus ||
    source?.presence_status ||
    source?.activityStatus ||
    source?.activity_status ||
    pd?.presenceStatus ||
    rawPresence
  );
  const dnd = Boolean(
    presenceObj.doNotDisturb ||
    presenceObj.do_not_disturb ||
    source?.doNotDisturb ||
    source?.do_not_disturb ||
    rawStatus.includes("dnd") ||
    rawStatus.includes("disturb")
  );
  const lastActiveAt =
    presenceObj.lastActiveAt ||
    presenceObj.last_active_at ||
    presenceObj.lastSeenAt ||
    presenceObj.last_seen_at ||
    source?.lastActiveAt ||
    source?.last_active_at ||
    source?.lastSeenAt ||
    source?.last_seen_at ||
    pd?.lastActiveAt ||
    pd?.last_active_at ||
    null;

  if (dnd) return { state: "dnd", label: "Do not disturb" };
  if (rawStatus.includes("idle") || rawStatus.includes("away")) return { state: "idle", label: "Idle" };
  if (rawStatus.includes("online") || rawStatus.includes("active") || fallbackOnline) {
    return { state: "active", label: "Active now" };
  }
  const activeAgo = formatActiveAgo(lastActiveAt);
  if (activeAgo) return { state: "offline", label: activeAgo === "now" ? "Active now" : `Active ${activeAgo}` };
  return { state: "offline", label: "Offline" };
}

function buildGroupFallbackTitle(thread) {
  const others = Array.isArray(thread?.others) ? thread.others : [];
  const labels = others
    .map((member) => member?.profiledata?.name || member?.profiledata?.username || "")
    .filter(Boolean)
    .slice(0, 3);
  return labels.length ? labels.join(", ") : "Group chat";
}

function normalizeThreadRow(row) {
  const t = row && typeof row === "object" ? row : {};
  const isGroup = !!(t.isGroup ?? t.is_group);
  const other = t.other || null;
  const otherPd = other?.profiledata || {};
  const others = Array.isArray(t.others) ? t.others : [];
  const username = otherPd.username || "";
  const title = isGroup
    ? (t.title || buildGroupFallbackTitle(t))
    : (otherPd.name || username || t.title || "Direct Message");
  const pfp = isGroup ? (others[0]?.profiledata?.pfp || null) : (otherPd.pfp || null);
  const presence = other?.presence || otherPd.presence || null;
  const isOnline =
    presence === "online" ||
    presence === true ||
    !!t.isOnline ||
    !!t.online;
  const status = presenceDetails(other || otherPd || t, isOnline);
  return {
    id: String(t.id),
    threadId: t.id,
    title,
    username,
    handle: !isGroup && username ? `@${username}` : "",
    pfp,
    last: t.lastMessageText || t.last_message_text || t.last || "",
    lastAt: t.lastMessageAt || t.last_message_at || t.lastAt || t.updatedAt || t.updated_at || null,
    isGroup,
    isOnline,
    presenceStatus: status.state,
    presenceLabel: status.label,
    memberCount: Array.isArray(t.members) ? t.members.length : (Array.isArray(t.others) ? t.others.length + 1 : 0),
    members: Array.isArray(t.members) ? t.members : [],
    others,
    other,
    unreadCount: Number(t.unreadCount || 0),
    counterpartSubAccId: !isGroup ? other?.id || null : null,
    createdBySubaccountId: t.createdBySubaccountId || t.created_by_subaccount_id || null,
  };
}

function normalizeMessage(row) {
  const m = row && typeof row === "object" ? row : {};
  const pd = m.sender?.profiledata || m.profiledata || {};
  const mediaUrl =
    m.mediaUrl ||
    m.media_url ||
    m.fileUrl ||
    m.file_url ||
    m.attachmentUrl ||
    m.attachment_url ||
    null;
  const mediaType =
    m.mediaType ||
    m.media_type ||
    m.fileType ||
    m.file_type ||
    m.attachmentType ||
    m.attachment_type ||
    null;
  const explicitAttachments = Array.isArray(m.attachments)
    ? m.attachments
    : Array.isArray(m.files)
      ? m.files
      : [];
  const attachments = explicitAttachments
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
        mediaType ||
        "";
      const name = a?.name || a?.fileName || a?.file_name || `attachment-${index + 1}`;
      if (!url && !name) return null;
      return { name, type, url };
    })
    .filter(Boolean);
  if (attachments.length === 0 && mediaUrl) {
    attachments.push({
      name: m.mediaName || m.media_name || "attachment",
      type: mediaType || "",
      url: mediaUrl,
    });
  }
  const username =
    m.userHandle ||
    m.user_handle ||
    m.senderHandle ||
    m.sender_handle ||
    pd.username ||
    (m.sender_subaccount_id != null ? `sub-${m.sender_subaccount_id}` : "anon");
  const replyToId =
    m.replyToId ??
    m.reply_to_message_id ??
    m.replyToMessageId ??
    m.reply_to_id ??
    null;
  return {
    id: String(m.id ?? `m-${Math.random().toString(36).slice(2, 9)}`),
    senderSubAccId:
      m.senderSubAccId ||
      m.sender_subaccount_id ||
      m.sender?.id ||
      m.subAccId ||
      null,
    username,
    displayName: pd.name || username,
    pfp: pd.pfp || null,
    content: m.content || "",
    createdAt: m.createdAt || m.created_at || null,
    editedAt: m.editedAt || m.edited_at || null,
    _moderation: m._moderation || null,
    attachments,
    replyToId: replyToId != null ? String(replyToId) : null,
  };
}

function buildOptimisticMessage({ tempId, runtime, content, files, replyToId }) {
  const selfHandle = runtime?.subaccount?.profiledata?.username || "me";
  const selfName = runtime?.subaccount?.profiledata?.name || selfHandle;
  return {
    id: tempId,
    senderSubAccId: runtime?.subaccountId || null,
    username: selfHandle,
    displayName: selfName,
    pfp: runtime?.subaccount?.profiledata?.pfp || null,
    content,
    createdAt: new Date().toISOString(),
    attachments: (files || []).map((f) => ({ name: f.name, type: f.type, url: null })),
    replyToId: replyToId || null,
    pending: true,
  };
}

// One-line preview of a message for reply chips/quotes. Falls back to an
// attachment label when the message is media-only.
function replySnippetFromMessage(message) {
  const text = String(message?.content || "").trim();
  if (text) return text;
  if (Array.isArray(message?.attachments) && message.attachments.length) {
    const first = message.attachments[0];
    return first?.name || "Attachment";
  }
  return "Message";
}

function AestheticPhoneChatSheet({
  children,
  onClose,
  dataRole,
  ariaLabel,
  role = "dialog",
  className = "",
}) {
  // Thin wrapper over the shared verse bottom-sheet primitive. The chat sheet's
  // own `av-phone-chat-sheet__*` classes remain as content skin; geometry,
  // swipe-down, scroll-lock and the full-cover scrim come from the primitive.
  return (
    <AestheticBottomSheet
      open
      onClose={onClose}
      dataRole={dataRole}
      ariaLabel={ariaLabel}
      role={role}
      cardClassName={className}
      bodyClassName={`av-phone-chat-sheet__card${className ? ` ${className}` : ""}`}
    >
      {children}
    </AestheticBottomSheet>
  );
}

/* ─────────────────────────────────────────────────────────────────
 * INBOX
 * ──────────────────────────────────────────────────────────────── */

function AestheticPhoneMessagesInbox({
  verseName,
  verseType,
  verseId,
  displayName,
  verseRooms,
  recipeState,
  selectedSegment,
  onSelectSegment,
  threads,
  threadsLoading,
  threadsError,
  onRefresh,
  onOpenRoom,
  onOpenDm,
}) {
  const swipeRef = useRef(null);
  const [groupDraftOpen, setGroupDraftOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupSelectedIds, setGroupSelectedIds] = useState([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState("");

  // Pinned `main` first, then public rooms by sort order. Where data exists
  // we honor it; otherwise we synthesize a minimal `main` placeholder so the
  // pinned slot is never empty for the Aesthetic Verse.
  const orderedRooms = useMemo(() => {
    const rows = Array.isArray(verseRooms) ? verseRooms.slice() : [];
    rows.sort((a, b) => Number(a?.sort_index || 0) - Number(b?.sort_index || 0));
    const mainIdx = rows.findIndex((r) => safeLower(r?.name) === "main");
    if (mainIdx > 0) {
      const [main] = rows.splice(mainIdx, 1);
      rows.unshift(main);
    }
    return rows;
  }, [verseRooms]);

  // Recipe state may carry per-room unread + active counts. We honor it if
  // present, otherwise the row renders without a count (no fabricated data).
  const readsByRoomId = useMemo(() => {
    const reads = Array.isArray(recipeState?.reads) ? recipeState.reads : [];
    const map = new Map();
    reads.forEach((row) => {
      const id = Number(row?.room_id ?? row?.channel_id);
      if (Number.isFinite(id)) map.set(id, row);
    });
    return map;
  }, [recipeState?.reads]);

  const hasMainPinned = orderedRooms.some((r) => safeLower(r?.name) === "main");
  const groupCandidates = useMemo(
    () => threads.filter((thread) => !thread.isGroup && thread.counterpartSubAccId),
    [threads]
  );
  const groupSelectedSet = useMemo(
    () => new Set(groupSelectedIds.map(String)),
    [groupSelectedIds]
  );

  const closeGroupDraft = useCallback(() => {
    setGroupDraftOpen(false);
    setGroupTitle("");
    setGroupSelectedIds([]);
    setGroupError("");
    setGroupBusy(false);
  }, []);

  const toggleGroupCandidate = useCallback((thread) => {
    const key = String(thread?.id || "");
    if (!key) return;
    setGroupSelectedIds((prev) => (
      prev.some((id) => String(id) === key)
        ? prev.filter((id) => String(id) !== key)
        : [...prev, key]
    ));
  }, []);

  const createGroup = useCallback(async () => {
    const selectedThreads = groupCandidates.filter((thread) => groupSelectedSet.has(String(thread.id)));
    const participantSubAccIds = Array.from(
      new Set(selectedThreads.map((thread) => Number(thread.counterpartSubAccId)).filter((id) => Number.isFinite(id)))
    );
    if (!participantSubAccIds.length) {
      setGroupError("Select at least one direct message.");
      return;
    }
    setGroupBusy(true);
    setGroupError("");
    try {
      await axios.post("/verses/dm/thread", {
        verseType,
        verseId,
        participantSubAccIds,
        title: groupTitle.trim(),
        isGroup: true,
      });
      closeGroupDraft();
      await onRefresh?.();
    } catch (error) {
      setGroupError(error?.response?.data?.error || "Could not create the group.");
    } finally {
      setGroupBusy(false);
    }
  }, [closeGroupDraft, groupCandidates, groupSelectedSet, groupTitle, onRefresh, verseId, verseType]);

  const handleSwipeStart = useCallback((event) => {
    const touch = event.touches?.[0];
    if (!touch) return;
    swipeRef.current = { x: touch.clientX, y: touch.clientY };
  }, []);

  const handleSwipeEnd = useCallback(
    (event) => {
      const start = swipeRef.current;
      const touch = event.changedTouches?.[0];
      swipeRef.current = null;
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      onSelectSegment(dx < 0 ? "rooms" : "dms");
    },
    [onSelectSegment]
  );

  return (
    <section
      className="av-phone-messages-inbox"
      data-role="phone-messages-inbox"
      data-segment={selectedSegment}
      onTouchStart={AESTHETIC_ROOMS_ENABLED ? handleSwipeStart : undefined}
      onTouchEnd={AESTHETIC_ROOMS_ENABLED ? handleSwipeEnd : undefined}
    >
      <header className="av-phone-messages-inbox__header">
        <div className="av-phone-messages-inbox__titleGroup">
          <span className="av-phone-messages-inbox__kicker">{displayName} DMs</span>
          <p className="av-phone-messages-inbox__sub">{AESTHETIC_ROOMS_ENABLED ? "Direct messages and rooms" : "Direct messages"}</p>
        </div>
        <div className="av-phone-messages-inbox__headerActions">
          {threadsLoading ? (
            <span className="av-phone-messages-inbox__spinner" aria-label="Refreshing">
              <Loader2 size={16} />
            </span>
          ) : null}
          {!AESTHETIC_ROOMS_ENABLED || selectedSegment === "dms" ? (
            <button
              type="button"
              className="av-phone-messages-inbox__groupBtn"
              data-role="phone-dm-create-group"
              aria-label="Create group"
              onClick={() => setGroupDraftOpen(true)}
            >
              <Users size={17} />
            </button>
          ) : null}
        </div>
      </header>

      {AESTHETIC_ROOMS_ENABLED ? (<div
        className="av-phone-messages-inbox__segments"
        role="tablist"
        data-role="phone-messages-segments"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedSegment === "dms"}
          className="av-phone-messages-inbox__segment"
          data-segment="dms"
          data-active={selectedSegment === "dms" ? "true" : "false"}
          onClick={() => onSelectSegment("dms")}
        >
          <MessageCircle size={14} />
          <span>DMs</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={selectedSegment === "rooms"}
          className="av-phone-messages-inbox__segment"
          data-segment="rooms"
          data-active={selectedSegment === "rooms" ? "true" : "false"}
          onClick={() => onSelectSegment("rooms")}
        >
          <Hash size={14} />
          <span>Rooms</span>
        </button>
      </div>) : null}

      {threadsError ? (
        <div
          className="av-phone-messages-inbox__error"
          data-role="phone-messages-error"
          role="alert"
        >
          <span>{threadsError}</span>
          <button type="button" onClick={onRefresh} data-role="phone-messages-retry">
            Retry
          </button>
        </div>
      ) : null}

      {AESTHETIC_ROOMS_ENABLED && selectedSegment === "rooms" ? (
        <div
          className="av-phone-messages-inbox__rooms"
          data-role="phone-messages-rooms"
        >
          {hasMainPinned ? null : (
            <button
              type="button"
              className="av-phone-messages-row av-phone-messages-row--pinned"
              data-role="phone-room-row"
              data-room-key="main"
              data-pinned="true"
              onClick={() =>
                onOpenRoom({
                  id: null,
                  name: "main",
                  label: "main",
                })
              }
            >
              <span className="av-phone-messages-row__glyph av-phone-messages-row__glyph--pinned">
                <Sparkles size={16} />
              </span>
              <span className="av-phone-messages-row__main">
                <span className="av-phone-messages-row__title">main</span>
                <span className="av-phone-messages-row__sub">Pinned room</span>
              </span>
            </button>
          )}

          {orderedRooms.map((room) => {
            const name = safeStr(room?.name);
            const isPinned = safeLower(name) === "main";
            const roomId = Number(room?.id);
            const reads = Number.isFinite(roomId) ? readsByRoomId.get(roomId) : null;
            const unread = Number(reads?.unread_count || room?.unreadCount || 0);
            const liveCount = Number(room?.activeCount || room?.live_count || 0);
            return (
              <button
                key={room.id || name}
                type="button"
                className={[
                  "av-phone-messages-row",
                  isPinned ? "av-phone-messages-row--pinned" : "",
                  unread > 0 ? "has-unread" : "",
                ].filter(Boolean).join(" ")}
                data-role="phone-room-row"
                data-room-key={name || ""}
                data-room-id={Number.isFinite(roomId) ? roomId : ""}
                data-pinned={isPinned ? "true" : "false"}
                onClick={() =>
                  onOpenRoom({
                    id: Number.isFinite(roomId) ? roomId : null,
                    name,
                    label: safeStr(room?.label || room?.title || name || "Room"),
                  })
                }
              >
                <span
                  className={`av-phone-messages-row__glyph ${
                    isPinned ? "av-phone-messages-row__glyph--pinned" : ""
                  }`}
                >
                  {isPinned ? <Sparkles size={16} /> : <Hash size={16} />}
                </span>
                <span className="av-phone-messages-row__main">
                  <span className="av-phone-messages-row__title">
                    {name || "Room"}
                  </span>
                  <span className="av-phone-messages-row__sub">
                    {liveCount > 0
                      ? `${liveCount} live`
                      : safeStr(room?.description) || "Aesthetic room"}
                  </span>
                </span>
                {unread > 0 ? (
                  <span
                    className="av-phone-messages-row__badge"
                    data-role="phone-room-unread"
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </button>
            );
          })}

          {!orderedRooms.length && !threadsLoading ? (
            <div
              className="av-phone-messages-inbox__empty"
              data-role="phone-rooms-empty"
            >
              <h4>Rooms haven&apos;t opened yet.</h4>
              <p>Open <b>#main</b> above or wait — public rooms appear as the verse fills out.</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {selectedSegment === "dms" ? (
        <div
          className="av-phone-messages-inbox__dms"
          data-role="phone-messages-dms"
        >
          {!threads.length && !threadsLoading && !threadsError ? (
            <div
              className="av-phone-messages-inbox__empty"
              data-role="phone-dms-empty"
            >
              <h4>No DMs yet.</h4>
              <p>Start from a profile when you&apos;re ready. New conversations will collect here.</p>
            </div>
          ) : null}
          {threads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              className={[
                "av-phone-messages-row",
                "av-phone-messages-row--dm",
                thread.unreadCount > 0 ? "has-unread" : "",
              ].filter(Boolean).join(" ")}
              data-role="phone-dm-row"
              data-thread-id={thread.threadId || thread.id}
              data-group={thread.isGroup ? "true" : "false"}
              data-online={thread.isOnline ? "true" : "false"}
              onClick={() => onOpenDm(thread)}
            >
              <span className="av-phone-messages-row__avatar">
                {thread.pfp ? (
                  <img src={thread.pfp} alt="" />
                ) : (
                  <span className="av-phone-messages-row__avatarFallback">
                    {(thread.title || "?").charAt(0).toUpperCase() || "?"}
                  </span>
                )}
                {thread.isGroup ? (
                  <span
                    className="av-phone-messages-row__groupGlyph"
                    data-role="phone-dm-group"
                    aria-label="Group thread"
                  >
                    <Users size={11} />
                  </span>
                ) : thread.isOnline ? (
                  <span
                    className="av-phone-messages-row__onlineDot"
                    data-role="phone-dm-online"
                    aria-label="Online"
                  />
                ) : null}
              </span>
              <span className="av-phone-messages-row__main">
                <span className="av-phone-messages-row__title">{thread.title}</span>
                <span className="av-phone-messages-row__sub">
                  {thread.last || (thread.handle || "Direct Message")}
                </span>
              </span>
              <span className="av-phone-messages-row__meta">
                {thread.unreadCount > 0 ? (
                  <span
                    className="av-phone-messages-row__badge"
                    data-role="phone-dm-unread"
                  >
                    {thread.unreadCount > 99 ? "99+" : thread.unreadCount}
                  </span>
                ) : null}
                <span className="av-phone-messages-row__time">
                  {formatTimeLabel(thread.lastAt)}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Direct URL anchor — verseName is exposed so direct-URL parity
       * (?surface=messaging&threadId=…) still resolves into this inbox. */}
      <span className="av-phone-messages-inbox__anchor" aria-hidden="true" data-verse={verseName} />

      {groupDraftOpen ? (
        <AestheticPhoneChatSheet
          className="av-phone-dm-group-draft"
          dataRole="phone-dm-group-create-sheet"
          ariaLabel="Create group"
          onClose={closeGroupDraft}
        >
          <h4>Create group</h4>
          <label className="av-phone-chat-sheet__field">
            <span>Group name</span>
            <input
              value={groupTitle}
              onChange={(event) => setGroupTitle(event.target.value)}
              placeholder="Name the group"
            />
          </label>
          <div className="av-phone-chat-sheet__list" data-role="phone-dm-group-candidates">
            {groupCandidates.length ? (
              groupCandidates.map((thread) => {
                const selected = groupSelectedSet.has(String(thread.id));
                return (
                  <button
                    key={thread.id}
                    type="button"
                    className="av-phone-chat-sheet__member av-phone-chat-sheet__member--button"
                    data-selected={selected ? "true" : "false"}
                    onClick={() => toggleGroupCandidate(thread)}
                  >
                    <span>{thread.title}</span>
                    <small>{thread.handle || "Direct message"}</small>
                    <em>{selected ? <Check size={14} /> : null}</em>
                  </button>
                );
              })
            ) : (
              <div className="av-phone-chat-sheet__hint">Start a DM before making a group.</div>
            )}
          </div>
          <ErrorToast message={groupError} id="aesthetic-messages-group-error" />
          <button
            type="button"
            className="av-phone-chat-sheet__row"
            disabled={groupBusy || groupSelectedIds.length === 0}
            onClick={() => void createGroup()}
          >
            <Users size={16} />
            <span>{groupBusy ? "Creating..." : "Create group"}</span>
          </button>
          <button type="button" className="av-phone-chat-sheet__row" onClick={closeGroupDraft}>
            <X size={16} />
            <span>Cancel</span>
          </button>
        </AestheticPhoneChatSheet>
      ) : null}
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────────
 * CHAT DETAIL — shared full-screen surface for both rooms and DMs.
 * ──────────────────────────────────────────────────────────────── */

export function AestheticPhoneChatDetail({
  kind, // "room" | "dm"
  verseType,
  verseId,
  room, // { id, name, label } for kind === "room"
  thread, // { threadId, label, isGroup, members } for kind === "dm"
  onBack,
  runtime,
  enableAttachments,
  enableGroupManage,
  refreshThreads,
}) {
  const { emitIntent } = useVerse();
  const mountedRef = useRef(true);
  const listRef = useRef(null);
  const fileInputRef = useRef(null);
  const activeRequestRef = useRef(null);
  const requestSequenceRef = useRef(0);
  const requestInFlightRef = useRef(false);
  const failureCountRef = useRef(0);
  const hasLoadedMessagesRef = useRef(false);
  // Scroll-position bookkeeping for smart auto-scroll + "new messages" pill.
  const atBottomRef = useRef(true);
  const seenIdsRef = useRef(new Set());
  const didInitialScrollRef = useRef(false);
  const [messages, setMessages] = useState([]);
  const [threadMeta, setThreadMeta] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [activeSheet, setActiveSheet] = useState(null); // null | "attach" | "group" | "details"
  const [pollFailures, setPollFailures] = useState(0);
  const [presenceStatus, setPresenceStatus] = useState("idle"); // idle | online | offline
  // Reply target: { id, name, snippet } of the message being replied to, or null.
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [newMessageCount, setNewMessageCount] = useState(0);
  // Full-screen image lightbox: { url, alt } or null.
  const [lightbox, setLightbox] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [deleteMessageId, setDeleteMessageId] = useState(null);
  const [messageMutationId, setMessageMutationId] = useState(null);
  const [messageMutationError, setMessageMutationError] = useState("");

  // Stable identifiers used in fetch params + dependency arrays.
  const roomId = Number.isFinite(Number(room?.id)) ? Number(room.id) : null;
  const channelKey = safeStr(room?.name || "");
  const threadId = thread?.threadId || thread?.id || null;
  const isGroup = !!(threadMeta?.isGroup ?? threadMeta?.is_group ?? thread?.isGroup);
  const conversationKey = [
    runtime?.userId || "",
    runtime?.subaccountId || "",
    kind,
    verseType || "",
    verseId || "",
    kind === "dm" ? (threadId || "") : (roomId ?? channelKey),
  ].join(":");
  const conversationKeyRef = useRef(conversationKey);
  const heldScope = verseHeldScope({ kind, verseId, verseType, threadId, channelKey, roomId });
  const [composer, composerSetters, composerRecovery] = useDurableFields(
    heldScope ? `verse-phone-message:${JSON.stringify(heldScope)}` : null,
    { text: '', reply: null, fileRefusal: '' },
    { isEmpty: isEmptyMessageDraft },
  );
  const { text: draft, reply: replyTarget, fileRefusal } = composer;
  const { setText: setDraft, setReply: setReplyTarget, setFileRefusal } = composerSetters;
  const activeSubmissionKey = JSON.stringify([runtime?.userId, runtime?.subaccountId, heldScope]);
  const activeSubmissionRef = useRef(activeSubmissionKey); activeSubmissionRef.current = activeSubmissionKey;
  const latestDraft = useRef(null); latestDraft.current = { draft, files, replyTarget, editingMessageId, editDraft };

  const dmPeer = useMemo(() => {
    if (kind !== "dm") return null;
    const other =
      threadMeta?.other ||
      thread?.other ||
      threadMeta?.others?.[0] ||
      thread?.others?.[0] ||
      null;
    const pd = other?.profiledata || other?.profileData || other?.profile || {};
    const title =
      isGroup
        ? (threadMeta?.title || thread?.label || "Group chat")
        : (pd.name || pd.displayName || pd.username || thread?.label || "Messages");
    const pfp =
      threadMeta?.pfp ||
      thread?.pfp ||
      pd.pfp ||
      pd.avatar ||
      pd.avatarUrl ||
      threadMeta?.others?.[0]?.profiledata?.pfp ||
      thread?.others?.[0]?.profiledata?.pfp ||
      "";
    const status = isGroup
      ? {
          state: "group",
          label: Array.isArray(threadMeta?.members) && threadMeta.members.length
            ? `${threadMeta.members.length} members`
            : "Group chat",
        }
      : presenceDetails(other || thread || {}, thread?.isOnline);
    return {
      title,
      pfp,
      initial: safeStr(title).charAt(0).toUpperCase() || "?",
      status,
      // 1:1 DM peer's subaccount id — used to deep-link the header avatar to
      // their aesthetic profile. Null for group threads.
      subAccId: isGroup
        ? null
        : (other?.id || other?.subAccId || other?.sub_acc_id || pd?.id || thread?.counterpartSubAccId || null),
    };
  }, [isGroup, kind, thread, threadMeta]);

  const openPeerProfile = useCallback(() => {
    const peerSubAccId = dmPeer?.subAccId;
    if (kind !== "dm" || isGroup || !peerSubAccId) return;
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticPhoneChatDetail",
      payload: { subAccId: peerSubAccId, tab: "posts" },
    });
  }, [dmPeer?.subAccId, emitIntent, isGroup, kind]);

  // Any message-bubble author avatar (rooms + group DMs) opens that sender's
  // profile, so every pfp in the thread is navigable.
  const openMessageAuthor = useCallback((subAccId) => {
    if (!subAccId) return;
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticPhoneChatDetail",
      payload: { subAccId, tab: "posts" },
    });
  }, [emitIntent]);

  const titleLabel = useMemo(() => {
    if (kind === "room") return channelKey ? `#${channelKey}` : (room?.label || "Room");
    return dmPeer?.title || "Messages";
  }, [kind, channelKey, room?.label, dmPeer?.title]);

  const subTitle = useMemo(() => {
    if (kind === "room") {
      const live = Number(room?.activeCount || 0);
      return live > 0 ? `${live} live now` : "Aesthetic room";
    }
    return dmPeer?.status?.label || (presenceStatus === "online" ? "Active now" : "Offline");
  }, [kind, presenceStatus, room?.activeCount, dmPeer?.status?.label]);

  // Track lifecycle.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSequenceRef.current += 1;
      activeRequestRef.current?.abort?.();
      activeRequestRef.current = null;
      requestInFlightRef.current = false;
    };
  }, []);

  // Reset state whenever the target room/thread changes.
  useEffect(() => {
    conversationKeyRef.current = conversationKey;
    requestSequenceRef.current += 1;
    activeRequestRef.current?.abort?.();
    activeRequestRef.current = null;
    requestInFlightRef.current = false;
    failureCountRef.current = 0;
    hasLoadedMessagesRef.current = false;
    setMessages([]);
    setThreadMeta(null);
    setFiles([]);
    setSendError("");
    setActiveSheet(null);
    setSending(false);
    setLoading(true);
    setLoadError("");
    setPollFailures(0);
    setPresenceStatus("idle");
    setLightbox(null);
    setEditingMessageId(null);
    setEditDraft("");
    setDeleteMessageId(null);
    setMessageMutationId(null);
    setMessageMutationError("");
    setGroupBusy(false);
    setGroupError("");
    // Reset scroll bookkeeping so the new thread jumps to its latest message.
    atBottomRef.current = true;
    seenIdsRef.current = new Set();
    didInitialScrollRef.current = false;
    setIsAtBottom(true);
    setNewMessageCount(0);
  }, [conversationKey]);

  const loadMessages = useCallback(async ({ showLoading = false } = {}) => {
    if (!mountedRef.current || conversationKeyRef.current !== conversationKey) return { stale: true };
    if (requestInFlightRef.current) return { skipped: true };

    const requestKey = conversationKey;
    const requestSequence = ++requestSequenceRef.current;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    activeRequestRef.current = controller;
    requestInFlightRef.current = true;
    if (showLoading && !hasLoadedMessagesRef.current) {
      setLoading(true);
      setLoadError("");
    }

    const isCurrentRequest = () => (
      mountedRef.current
      && conversationKeyRef.current === requestKey
      && requestSequenceRef.current === requestSequence
    );

    try {
      if (kind === "dm") {
        if (!threadId || !verseType) return { skipped: true };
        const res = await axios.get("/verses/dm/messages", {
          params: { verseType, verseId, threadId, limit: 50 },
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!isCurrentRequest()) return { stale: true };
        const rows = Array.isArray(res?.data?.messages) ? res.data.messages : [];
        setMessages(rows.map(normalizeMessage));
        setThreadMeta(res?.data?.thread || null);
      } else {
        if (!channelKey && !Number.isFinite(roomId)) return { skipped: true };
        if (!verseType) return { skipped: true };
        const res = await axios.get("/verses/chat/messages", {
          params: {
            verseType,
            verseId,
            channelKey: channelKey || undefined,
            room_id: Number.isFinite(roomId) ? roomId : undefined,
            limit: 50,
          },
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!isCurrentRequest()) return { stale: true };
        const rows = Array.isArray(res?.data?.messages) ? res.data.messages : [];
        setMessages(rows.map(normalizeMessage));
      }
      if (isCurrentRequest()) {
        hasLoadedMessagesRef.current = true;
        failureCountRef.current = 0;
        setLoadError("");
        setPollFailures(0);
        setPresenceStatus((s) => (s === "offline" ? "online" : s));
      }
      return { ok: true };
    } catch (err) {
      if (!isCurrentRequest() || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return { stale: true };
      }
      const status = err?.response?.status || 0;
      const nextFailures = Math.min(
        MAX_RECORDED_POLL_FAILURES,
        failureCountRef.current + 1
      );
      failureCountRef.current = nextFailures;
      setPollFailures(nextFailures);
      if (nextFailures >= 2) setPresenceStatus("offline");

      // Transient failures preserve history; an authority denial retires it.
      const denied = [401, 403, 404].includes(status);
      if (denied) {
        setMessages([]);
        setThreadMeta(null);
        setLightbox(null);
        setActiveSheet(null);
        hasLoadedMessagesRef.current = false;
      }
      if (!hasLoadedMessagesRef.current) {
        if (status === 401 || status === 403) {
          setLoadError("This conversation is restricted.");
        } else if (status === 404) {
          setLoadError("Conversation not found.");
        } else {
          setLoadError("Could not load messages.");
        }
      }
      return { ok: false };
    } finally {
      if (requestSequenceRef.current === requestSequence) {
        requestInFlightRef.current = false;
        activeRequestRef.current = null;
      }
      if (isCurrentRequest()) setLoading(false);
    }
  }, [kind, channelKey, roomId, threadId, verseType, verseId, conversationKey]);

  // Refinement list 03 part 3: held.text.changed rings this held list; its reread falls back to 60 s while the
  // doorbell is live and stays at 30 s while it is not (components/discussion/heldTextReadOptions.js).
  const heldEnabled = !loading && !loadError;
  const heldDoorbell = useHeldTextDoorbell(heldEnabled);
  const heldMessages = useHeldText(runtime?.userId, heldScope, heldEnabled,
    loadMessages, 'messages', { query: { surface: heldScope?.surface }, read: verseHeldItems }, heldDoorbell.read);
  heldDoorbell.ref.current = heldMessages;

  // One sequential visibility-aware poller. Failures back off instead of
  // feeding state back into this effect and causing an immediate retry storm.
  useEffect(() => {
    let stopped = false;
    let timer = null;
    const baseDelay = kind === "dm" ? DM_POLL_MS : ROOM_POLL_MS;

    const schedule = () => {
      if (stopped) return;
      const delay = nextPollDelay(baseDelay, failureCountRef.current);
      timer = window.setTimeout(run, delay);
    };

    const run = async (showLoading = false) => {
      if (stopped) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        schedule();
        return;
      }
      await loadMessages({ showLoading });
      schedule();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || stopped) return;
      if (timer != null) window.clearTimeout(timer);
      timer = null;
      void run(!hasLoadedMessagesRef.current);
    };

    void run(true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stopped = true;
      if (timer != null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [kind, loadMessages]);

  const dmFailure = useNativeDmFailureRecovery({ enabled: kind === 'dm', account: runtime?.userId,
    verseKey: verseType, verseId, threadId, self: runtime?.subaccountId, refresh: loadMessages });
  const roomFailure = useRoomFailureRemoval({ enabled: kind === 'room' && !loading && !loadError,
    account: runtime?.userId, self: runtime?.subaccountId, refresh: loadMessages,
    target: { verseType, verseId: verseId == null ? null : Number(verseId), channelKey, room_id: Number.isFinite(roomId) ? roomId : undefined } });
  useEffect(() => {
    if (kind !== 'dm' && files.length) void roomFailure.stage(files.map(item => item.file)).catch(() => {});
    // The recovery hook owns the current account/room boundary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, kind, verseType, verseId, channelKey, roomId]);

  const retryMessages = useCallback(() => {
    return loadMessages({ showLoading: !hasLoadedMessagesRef.current });
  }, [loadMessages]);

  // Presence heartbeat for rooms only — visibility-aware.
  useEffect(() => {
    if (kind !== "room") return undefined;
    if (!channelKey || !verseType) return undefined;
    let alive = true;
    const beat = async () => {
      try {
        if (!alive) return;
        if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
        await axios.post("/verses/chat/presence/heartbeat", {
          verseType,
          verseId,
          channelKey,
          room_id: Number.isFinite(roomId) ? roomId : undefined,
        });
        if (alive && mountedRef.current) setPresenceStatus("online");
      } catch {
        if (alive && mountedRef.current) setPresenceStatus("offline");
      }
    };
    void beat();
    const timer = setInterval(beat, PRESENCE_HEARTBEAT_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [kind, channelKey, roomId, verseType, verseId]);

  // Mark DM read on open. Best-effort, swallow failures.
  useEffect(() => {
    if (kind !== "dm") return;
    if (!threadId || !verseType) return;
    axios.post("/verses/dm/read", { verseType, verseId, threadId }).catch(() => {
      /* /dm/read is best-effort. */
    });
  }, [kind, threadId, verseId, verseType]);

  // Auto-scroll to bottom on new messages — only when user is already near
  // the bottom, otherwise leave their scroll position alone.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleAttachClick = useCallback(() => {
    if (!enableAttachments) return;
    setActiveSheet("attach");
  }, [enableAttachments]);

  const handleNativePick = useCallback(() => {
    if (!enableAttachments) return;
    fileInputRef.current?.click();
  }, [enableAttachments]);

  const handleFilesPicked = useCallback((event) => {
    if (sending || fileRefusal) { event.target.value = ''; return; }
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;
    const drafts = picked.map((file) => ({
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name || "attachment",
      type: file.type || "",
      previewUrl: isImageMimeOrUrl(file.name, file.type) ? URL.createObjectURL(file) : null,
    }));
    setFiles((prev) => [...prev, ...drafts]);
    setActiveSheet(null);
    event.target.value = "";
  }, [fileRefusal, sending]);

  const removeFile = useCallback((id) => {
    setFiles((prev) => {
      const removed = prev.find((f) => f.id === id);
      if (removed?.previewUrl) {
        try { URL.revokeObjectURL(removed.previewUrl); } catch { /* ignore */ }
      }
      return prev.filter((f) => f.id !== id);
    });
  }, []);

  useEffect(() => () => {
    latestDraft.current.files.forEach((f) => {
      if (f.previewUrl) {
        try { URL.revokeObjectURL(f.previewUrl); } catch { /* ignore */ }
      }
    });
  }, []);

  // Index loaded messages by id so a reply quote can resolve the message it
  // points at (both sides are normally within the loaded window).
  const messagesById = useMemo(() => {
    const map = new Map();
    messages.forEach((m) => map.set(String(m.id), m));
    return map;
  }, [messages]);

  const selfSubAccId = runtime?.subaccountId != null ? String(runtime.subaccountId) : null;
  const replyOriginal = replyTarget?.id ? messagesById.get(String(replyTarget.id)) : null;
  const replyRemoved = replyOriginal && String(replyOriginal.senderSubAccId) === selfSubAccId
    && senderMediaView(replyOriginal).removed;

  useEffect(() => {
    if (!lightbox?.messageId) return;
    const original = messagesById.get(String(lightbox.messageId));
    if (!original || String(original.senderSubAccId) !== selfSubAccId) return;
    const view = senderMediaView(original);
    if (view.removed || view.failed) setLightbox(null);
    else if (view.loadingOnError !== lightbox.loadingOnError) setLightbox(previous => ({ ...previous, loadingOnError: view.loadingOnError }));
  }, [lightbox, messagesById, selfSubAccId, kind]);

  const scrollToBottom = useCallback((behavior = "smooth") => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    atBottomRef.current = true;
    setIsAtBottom(true);
    setNewMessageCount(0);
  }, []);

  // Track whether the viewer is parked at the latest message. The "new
  // messages" pill only matters while they're scrolled up reading history.
  const handleListScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < 80;
    atBottomRef.current = atBottom;
    setIsAtBottom(atBottom);
    if (atBottom) setNewMessageCount(0);
  }, []);

  // Smart auto-scroll: jump to the latest on first load and whenever the
  // viewer is already at the bottom or just sent a message. If a message
  // arrives while they're scrolled up, surface the "x new messages" pill
  // instead of yanking the viewport.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const seen = seenIdsRef.current;
    const fresh = messages.filter((m) => !seen.has(String(m.id)));

    if (!didInitialScrollRef.current) {
      if (messages.length) {
        el.scrollTo({ top: el.scrollHeight });
        atBottomRef.current = true;
        setIsAtBottom(true);
        didInitialScrollRef.current = true;
      }
    } else if (fresh.length) {
      const hasOwn = fresh.some(
        (m) => selfSubAccId != null && String(m.senderSubAccId) === selfSubAccId
      );
      if (hasOwn || atBottomRef.current) {
        // Defer to after paint so scrollHeight reflects the new rows.
        requestAnimationFrame(() => scrollToBottom(didInitialScrollRef.current ? "smooth" : "auto"));
      } else {
        const incoming = fresh.filter(
          (m) => selfSubAccId == null || String(m.senderSubAccId) !== selfSubAccId
        ).length;
        if (incoming > 0) setNewMessageCount((c) => c + incoming);
      }
    }

    seenIdsRef.current = new Set(messages.map((m) => String(m.id)));
  }, [messages, selfSubAccId, scrollToBottom]);

  const startReply = useCallback((message) => {
    if (!message?.id) return;
    const isSelf =
      message.senderSubAccId != null &&
      selfSubAccId != null &&
      String(message.senderSubAccId) === selfSubAccId;
    if (isSelf && senderMediaView(message).removed) return;
    setReplyTarget({
      id: String(message.id),
      name: isSelf ? "You" : (message.displayName || message.username || "Message"),
      snippet: replySnippetFromMessage(message),
    });
  }, [selfSubAccId, setReplyTarget]);

  const clearReply = useCallback(() => setReplyTarget(null), [setReplyTarget]);

  const closeLightbox = useCallback(() => {
    setLightbox(null);
  }, []);

  const openLightbox = useCallback((event, attachment, message, mediaView) => {
    if (!attachment?.url) return;
    // The image viewer is the topmost local layer. A previously open chat
    // sheet must not remain interactive behind it.
    setActiveSheet(null);
    setLightbox({
      url: attachment.url,
      alt: attachment.name || "attachment",
      type: attachment.type || "image",
      messageId: message.id,
      loadingOnError: mediaView.loadingOnError,
    });
  }, []);



  const messageMutationTarget = useCallback(() => (
    kind === "dm"
      ? { verseType, verseId, threadId }
      : {
          verseType,
          verseId,
          channelKey,
          room_id: Number.isFinite(roomId) ? roomId : undefined,
        }
  ), [channelKey, kind, roomId, threadId, verseId, verseType]);

  const saveMessageEdit = useCallback(async (messageId) => {
    const content = editDraft.trim();
    if (!messageId || !content || messageMutationId) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;
    setMessageMutationId(String(messageId));
    setMessageMutationError("");
    try {
      const path = kind === "dm" ? "/verses/dm/messages" : "/verses/chat/messages";
      const response = await axios.patch(`${path}/${encodeURIComponent(String(messageId))}`, {
        ...messageMutationTarget(),
        content,
      });
      if (!current()) return;
      const held = verseHeldReceipt(response, heldScope, { text: content, messageId });
      if (held) {
        heldMessages.accept(held);
        if (latestDraft.current.editingMessageId === String(messageId) && latestDraft.current.editDraft === editDraft) {
          setEditingMessageId(null); setEditDraft("");
        }
        return;
      }
      const editedAt = response.data?.message?.edited_at || response.data?.message?.editedAt || new Date().toISOString();
      setMessages((current) => current.map((message) => String(message.id) === String(messageId)
        ? { ...message, content, editedAt }
        : message));
      if (latestDraft.current.editingMessageId === String(messageId) && latestDraft.current.editDraft === editDraft) {
        setEditingMessageId(null); setEditDraft("");
      }
      await loadMessages();
    } catch (error) {
      if (current()) setMessageMutationError(error?.response?.data?.error || error?.message || "Could not edit this message.");
    } finally {
      if (current()) setMessageMutationId(null);
    }
  }, [editDraft, kind, loadMessages, messageMutationId, messageMutationTarget, activeSubmissionKey, heldScope, heldMessages, runtime?.userId]);

  const removeMessage = useCallback(async (messageId) => {
    if (!messageId || messageMutationId) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;
    setMessageMutationId(String(messageId));
    setMessageMutationError("");
    try {
      const path = kind === "dm" ? "/verses/dm/messages" : "/verses/chat/messages";
      const response = await axios.delete(`${path}/${encodeURIComponent(String(messageId))}`, {
        data: messageMutationTarget(),
      });
      if (!current()) return;
      if (response.data?.ok !== true || response.data.deleted !== true || response.data.messageId !== String(messageId)) {
        throw new Error("Removal is not confirmed. Check the conversation before trying again.");
      }
      if (kind === 'room') await roomFailure.removed(String(messageId));
      if (!current()) return;
      setMessages((current) => current.filter((message) => String(message.id) !== String(messageId)));
      setReplyTarget((current) => String(current?.id || "") === String(messageId) ? null : current);
      setDeleteMessageId(null);
      setEditingMessageId(null);
      await loadMessages();
    } catch (error) {
      if (current()) setMessageMutationError(error?.response?.data?.error || "Could not delete this message.");
    } finally {
      if (current()) setMessageMutationId(null);
    }
  }, [kind, loadMessages, messageMutationId, messageMutationTarget, setReplyTarget, activeSubmissionKey, runtime?.userId, roomFailure]);

  const handleSend = useCallback(async () => {
    const content = draft.trim();
    if (!content && !files.length) return;
    if (sending || fileRefusal || loading || loadError) return;

    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;

    const replyToId = replyTarget?.id || null;
    const tempId = `tmp-${Date.now()}`;
    const optimistic = buildOptimisticMessage({ tempId, runtime, content, files, replyToId });
    setSending(true);
    setSendError("");
    setMessages((prev) => [...prev, optimistic]);
    try {
      let response;
      if (kind === "dm") {
        if (!threadId || !verseType) throw new Error("missing thread");
        if (files.length > 0) {
          const form = new FormData();
          form.append("verseType", String(verseType));
          if (verseId != null) form.append("verseId", String(verseId));
          form.append("threadId", String(threadId));
          if (content) form.append("content", content);
          if (replyToId) form.append("replyToMessageId", String(replyToId));
          files.forEach((f) => form.append("attachments", f.file, f.name));
          response = await axios.post("/verses/dm/message", form);
        } else {
          response = await axios.post("/verses/dm/message", {
            verseType,
            verseId,
            threadId,
            content,
            ...(replyToId ? { replyToMessageId: replyToId } : {}),
          });
        }
      } else {
        if (!verseType || (!channelKey && !Number.isFinite(roomId))) {
          throw new Error("missing room");
        }
        if (files.length > 0) {
          const form = new FormData();
          form.append("verseType", String(verseType));
          if (channelKey) form.append("channelKey", channelKey);
          if (Number.isFinite(roomId)) form.append("room_id", String(roomId));
          if (verseId != null) form.append("verseId", String(verseId));
          if (content) form.append("content", content);
          if (replyToId) form.append("replyToId", String(replyToId));
          files.forEach((f) => form.append("attachments", f.file, f.name));
          response = await roomFailure.send(form, current);
        } else {
          response = await roomFailure.send({
            verseType,
            verseId,
            channelKey,
            room_id: Number.isFinite(roomId) ? roomId : undefined,
            content,
            ...(replyToId ? { replyToId } : {}),
          }, current);
        }
      }
      if (!current()) return;
      if (kind === 'dm') dmFailure.remember(response.data?.message?.id, files.map(file => file.file));
      const held = verseHeldReceipt(response, heldScope, { text: content, hasAttachments: files.length > 0 });
      if (held) heldMessages.accept(held);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      // Clear draft + previews on success, refetch.
      files.forEach((f) => {
        if (f.previewUrl) {
          try { URL.revokeObjectURL(f.previewUrl); } catch { /* ignore */ }
        }
      });
      setFiles((latest) => latest.filter(file => !files.includes(file)));
      if (latestDraft.current.draft === draft) setDraft("");
      if (latestDraft.current.replyTarget === replyTarget) setReplyTarget(null);
      if (kind === 'room' && !held) await roomFailure.ack();
      if (!held) await loadMessages();
    } catch (err) {
      if (!current()) return;
      if (unusableFileError(err)) {
        files.forEach(file => { if (file.previewUrl) URL.revokeObjectURL(file.previewUrl); });
        setFiles(latest => latest.filter(file => !files.includes(file)));
        setFileRefusal(err.response.data.code);
        setMessages(prev => prev.filter(message => message.id !== tempId));
        setSendError('');
        return;
      }
      const message =
        err?.response?.data?.error ||
        err?.message ||
        "Message failed to send.";
      // Remove the optimistic row so the user can retry against draft.
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setSendError(String(message));
    } finally {
      if (current()) setSending(false);
    }
  }, [
    draft,
    files,
    sending,
    loading,
    loadError,
    fileRefusal,
    setFileRefusal,
    setDraft,
    setReplyTarget,
    runtime,
    kind,
    threadId,
    verseType,
    verseId,
    channelKey,
    roomId,
    loadMessages,
    replyTarget,
    activeSubmissionKey,
    heldScope,
    heldMessages,
    dmFailure,
    roomFailure,
  ]);

  const handleRetry = useCallback(() => {
    setSendError("");
    void handleSend();
  }, [handleSend]);

  // Sheet close hooks back-order rule (sheet → detail → inbox).
  const handleBackPress = useCallback(() => {
    if (lightbox) {
      closeLightbox();
      return;
    }
    if (activeSheet) {
      setActiveSheet(null);
      return;
    }
    onBack?.();
  }, [activeSheet, closeLightbox, lightbox, onBack]);
  // Release 2.2.18 (owner item 18): an open chat is a page with somewhere to go back to. Without a layer on the
  // native back stack, Android Back skipped it and the left-edge swipe never started (verseNav's swipe answers the
  // top layer). The picture viewer and sheets register above this one, so Back closes them first.
  useDismissLayer(true, handleBackPress);

  // Group manage actions reuse existing endpoints.
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState("");
  const handleLeaveGroup = useCallback(async () => {
    if (kind !== "dm" || !threadId || !verseType || groupBusy) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;
    setGroupBusy(true);
    setGroupError("");
    try {
      await axios.post("/verses/dm/group/leave", { verseType, verseId, threadId });
      if (!current()) return;
      if (typeof refreshThreads === "function") void Promise.resolve(refreshThreads()).catch(() => {});
      onBack?.();
    } catch (err) {
      if (current()) setGroupError(err?.response?.data?.error || "Could not leave the group.");
    } finally {
      if (current()) setGroupBusy(false);
    }
  }, [kind, threadId, verseType, verseId, refreshThreads, onBack, groupBusy, activeSubmissionKey, runtime?.userId]);

  const handleDeleteGroup = useCallback(async () => {
    if (kind !== "dm" || !threadId || !verseType || groupBusy) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;
    setGroupBusy(true);
    setGroupError("");
    try {
      await axios.post("/verses/dm/thread/delete", { verseType, verseId, threadId });
      if (!current()) return;
      if (typeof refreshThreads === "function") void Promise.resolve(refreshThreads()).catch(() => {});
      onBack?.();
    } catch (err) {
      if (current()) setGroupError(err?.response?.data?.error || "Could not delete the group.");
    } finally {
      if (current()) setGroupBusy(false);
    }
  }, [kind, threadId, verseType, verseId, refreshThreads, onBack, groupBusy, activeSubmissionKey, runtime?.userId]);

  const handleDeleteThread = useCallback(async () => {
    if (kind !== "dm" || !threadId || !verseType || groupBusy) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => mountedRef.current && activeSubmissionRef.current === activeSubmissionKey
      && String(nativeSessionBoundary.account()) === String(runtime?.userId) && nativeSessionBoundary.current(generation);
    if (!current()) return;
    setGroupBusy(true);
    setGroupError("");
    try {
      await axios.post("/verses/dm/thread/delete", { verseType, verseId, threadId });
      if (!current()) return;
      if (typeof refreshThreads === "function") void Promise.resolve(refreshThreads()).catch(() => {});
      onBack?.();
    } catch (err) {
      if (current()) setGroupError(err?.response?.data?.error || "Could not delete the thread.");
    } finally {
      if (current()) setGroupBusy(false);
    }
  }, [kind, threadId, verseType, verseId, refreshThreads, onBack, groupBusy, activeSubmissionKey, runtime?.userId]);

  const isOfflineBanner = pollFailures >= 2;
  const composerDisabled = sending || loading || Boolean(loadError);
  const canSend = (!!draft.trim() || files.length > 0) && !composerDisabled && !fileRefusal;
  const messageGroups = useMemo(() => {
    const groups = [];
    messages.forEach((message) => {
      const key = messageDayKey(message.createdAt);
      const last = groups[groups.length - 1];
      if (!last || last.key !== key) {
        groups.push({ key, label: messageDayLabel(message.createdAt), items: [message] });
        return;
      }
      last.items.push(message);
    });
    return groups;
  }, [messages]);

  return (
    <div
      className="av-phone-chat-detail"
      data-role={kind === "dm" ? "phone-dm-detail" : "phone-room-detail"}
      data-kind={kind}
      data-sheet-open={activeSheet ? activeSheet : "false"}
    >
      <header className="av-phone-chat-detail__header" data-role="phone-chat-header">
        <button
          type="button"
          className="av-phone-chat-detail__back"
          data-role="phone-chat-back"
          aria-label="Back to Messages"
          onClick={handleBackPress}
        >
          <ArrowLeft size={20} />
        </button>
        {kind === "dm" && dmPeer?.subAccId ? (
          <button
            type="button"
            className="av-phone-chat-detail__avatar is-link"
            data-kind={kind}
            data-role="phone-chat-peer-link"
            data-status={dmPeer?.status?.state || "offline"}
            onClick={openPeerProfile}
            aria-label={`Open ${dmPeer?.title || "user"}'s profile`}
          >
            {dmPeer?.pfp ? <img src={dmPeer.pfp} alt="" /> : <em>{dmPeer?.initial || "?"}</em>}
          </button>
        ) : (
          <span
            className="av-phone-chat-detail__avatar"
            data-kind={kind}
            data-status={kind === "dm" ? (dmPeer?.status?.state || "offline") : "room"}
            aria-hidden="true"
          >
            {kind === "dm" ? (
              dmPeer?.pfp ? (
                <img src={dmPeer.pfp} alt="" />
              ) : (
                <em>{dmPeer?.initial || "?"}</em>
              )
            ) : (
              <Hash size={18} />
            )}
          </span>
        )}
        <div className="av-phone-chat-detail__titleGroup">
          {kind === "dm" && dmPeer?.subAccId ? (
            <button
              type="button"
              className="av-phone-chat-detail__title av-phone-chat-detail__title--link"
              data-role="phone-chat-peer-title-link"
              onClick={openPeerProfile}
            >
              {titleLabel}
            </button>
          ) : (
            <h3 className="av-phone-chat-detail__title">{titleLabel}</h3>
          )}
          {subTitle ? (
            <span className="av-phone-chat-detail__sub">{subTitle}</span>
          ) : null}
        </div>
        <div className="av-phone-chat-detail__headerActions">
          {kind === "dm" && enableGroupManage && isGroup ? (
            <button
              type="button"
              className="av-phone-chat-detail__iconBtn"
              data-role="phone-chat-group-open"
              aria-label="Group settings"
              onClick={() => setActiveSheet("group")}
            >
              <Users size={18} />
            </button>
          ) : null}
          <button
            type="button"
            className="av-phone-chat-detail__iconBtn av-phone-chat-detail__iconBtn--more"
            data-role="phone-chat-details"
            aria-label="Conversation options"
            onClick={() => setActiveSheet("details")}
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </header>

      {isOfflineBanner ? (
        <div
          className="av-phone-chat-detail__statusBanner"
          data-role="phone-chat-offline"
          role="status"
        >
          <WifiOff size={14} />
          <span>Reconnecting…</span>
        </div>
      ) : null}

      <div
        ref={listRef}
        className="av-phone-chat-detail__list"
        data-role="phone-chat-list"
        data-loading={loading ? "true" : "false"}
        onScroll={handleListScroll}
      >
        {loading ? (
          <div className="av-phone-chat-detail__loading" data-role="phone-chat-loading">
            <Loader2 size={18} />
            <span>Loading…</span>
          </div>
        ) : null}

        <HeldMessages model={heldMessages} />
        {dmFailure.recoveryRows}
        {kind === 'room' && roomFailure.recoveryRows}

        <ErrorToast message={messageMutationError} id="aesthetic-chat-message-mutation-error" />
        {!loading && loadError ? (
          <div
            className="av-phone-chat-detail__loadError"
            data-role="phone-chat-error"
            role="alert"
          >
            <span>{loadError}</span>
            <button type="button" onClick={() => void retryMessages()}>
              Retry
            </button>
          </div>
        ) : null}

        {!loading && !loadError && messages.length === 0 ? (
          <div
            className="av-phone-chat-detail__empty"
            data-role="phone-chat-empty"
          >
            <span>{kind === "dm" ? "Thread is brand new." : "Room is quiet."}</span>
            <em>{kind === "dm" ? "Send the first line — they'll get the notification." : "Be the first to post — the room rallies around early voices."}</em>
          </div>
        ) : null}

        {messageGroups.map((group) => (
          <section
            key={group.key}
            className="av-phone-chat-day"
            data-role="phone-chat-day-group"
          >
            <div className="av-phone-chat-day__label">{group.label}</div>
            {group.items.map((m) => {
              const isSelf = m.senderSubAccId && runtime?.subaccountId && String(m.senderSubAccId) === String(runtime.subaccountId);
              const mediaView = isSelf ? senderMediaView(m) : { removed: false, loadingOnError: false };
              const mediaFailed = mediaView.failed;
              const mediaUnavailable = mediaView.removed || mediaFailed;
              const replyParent = m.replyToId ? messagesById.get(String(m.replyToId)) : null;
              const replyParentIsSelf =
                replyParent?.senderSubAccId != null &&
                selfSubAccId != null &&
                String(replyParent.senderSubAccId) === selfSubAccId;
              const replyName = m.replyToId
                ? (replyParent
                    ? (replyParentIsSelf ? "You" : (replyParent.displayName || replyParent.username || "Message"))
                    : "Message")
                : null;
              const replySnippet = replyParentIsSelf && senderMediaView(replyParent).removed
                ? MEDIA_REMOVED_MESSAGE : replyParent ? replySnippetFromMessage(replyParent) : "Original message";
              return (
                <MessageRow
                  as="article"
                  key={m.id}
                  className={[
                    "av-phone-chat-msg",
                    isSelf ? "is-self" : "",
                    m.pending ? "is-pending" : "",
                  ].filter(Boolean).join(" ")}
                  rowAttrs={{
                    "data-role": "phone-chat-msg",
                    "data-own": isSelf ? "true" : "false",
                    "data-msg-id": m.id,
                  }}
                  // This runtime is touch-only: swipe right replies and a long
                  // press opens the menu (both on by default), with the
                  // ellipsis as the discoverable fallback.
                  size="compact"
                  showActions={!mediaUnavailable}
                  canReply={!m.pending && !mediaUnavailable}
                  canEdit={Boolean(isSelf && !mediaUnavailable && !m.pending && m.content && m.content !== "[attachment]" && !m.attachments?.length && String(editingMessageId || "") !== String(m.id))}
                  canDelete={Boolean(isSelf && !mediaUnavailable && !m.pending)}
                  messageText={mediaUnavailable || m.content === "[attachment]" ? "" : m.content}
                  attachments={mediaUnavailable ? [] : m.attachments || []}
                  imageSaveVerseId={verseId || 0}
                  confirmingDelete={String(deleteMessageId || "") === String(m.id)}
                  busy={String(messageMutationId || "") === String(m.id)}
                  deleteLabel="Delete message"
                  onReply={() => startReply(m)}
                  onEdit={() => {
                    setMessageMutationError("");
                    setDeleteMessageId(null);
                    setEditingMessageId(String(m.id));
                    setEditDraft(String(m.content || ""));
                  }}
                  onRequestDelete={() => {
                    setMessageMutationError("");
                    setEditingMessageId(null);
                    setDeleteMessageId(String(m.id));
                  }}
                  onConfirmDelete={() => void removeMessage(m.id)}
                  onCancelDelete={() => setDeleteMessageId(null)}
                >
                  {!isSelf && m.senderSubAccId ? (
                    <button
                      type="button"
                      className="av-phone-chat-msg__avatar is-link"
                      data-role="phone-chat-msg-author-link"
                      onClick={() => openMessageAuthor(m.senderSubAccId)}
                      aria-label={`Open ${m.displayName || "user"}'s profile`}
                    >
                      {m.pfp ? (
                        <img src={m.pfp} alt="" />
                      ) : (
                        <span>{(m.displayName || "?").charAt(0).toUpperCase()}</span>
                      )}
                    </button>
                  ) : (
                    <div className="av-phone-chat-msg__avatar" aria-hidden="true">
                      {m.pfp ? (
                        <img src={m.pfp} alt="" />
                      ) : (
                        <span>{(m.displayName || "?").charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                  )}
                  <div className="av-phone-chat-msg__body">
                    <div className="av-phone-chat-msg__meta">
                      <span className="av-phone-chat-msg__name">{m.displayName}</span>
                      <span className="av-phone-chat-msg__time">{formatTimeLabel(m.createdAt)}</span>
                    </div>
                    {mediaView.removed ? <p className="av-phone-chat-msg__text" role="status">
                      {MEDIA_REMOVED_MESSAGE}{mediaView.guidelines ? <> <InfoLink to="/community-guidelines">Community guidelines</InfoLink></> : null}
                    </p> : mediaFailed ? (kind === 'dm' ? dmFailure.controls(m) : roomFailure(m)) : <>
                    {m.replyToId ? (
                      <button
                        type="button"
                        className="av-phone-chat-msg__quote"
                        data-role="phone-chat-msg-quote"
                        onClick={() => {
                          if (!replyParent) return;
                          const node = listRef.current?.querySelector(
                            `[data-msg-id="${CSS.escape(String(replyParent.id))}"]`
                          );
                          node?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }}
                      >
                        <span className="av-phone-chat-msg__quoteBar" aria-hidden="true" />
                        <span className="av-phone-chat-msg__quoteCopy">
                          <b>{replyName}</b>
                          <em>{replySnippet.slice(0, 120)}</em>
                        </span>
                      </button>
                    ) : null}
                    {m.attachments?.length ? (
                      <div className="av-phone-chat-msg__attachments">
                        {m.attachments.map((a, idx) =>
                          a.url && isImageMimeOrUrl(a.name, a.type, a.url) ? (
                            <button
                              key={idx}
                              type="button"
                              className="av-phone-chat-msg__attach is-image"
                              data-role="phone-chat-image"
                              onClick={(event) => openLightbox(event, a, m, mediaView)}
                              aria-label="Open image full screen"
                            >
                              <ProtectedImage key={`${a.url}:${mediaView.loadingOnError}`} src={a.url} loadingOnError={mediaView.loadingOnError} alt={a.name || "attachment"} loading="lazy" />
                            </button>
                          ) : (
                            <a
                              key={idx}
                              className="av-phone-chat-msg__attach is-file"
                              href={a.url || "#"}
                              target={a.url ? "_blank" : undefined}
                              rel={a.url ? "noopener noreferrer" : undefined}
                              onClick={(event) => {
                                if (!a.url) event.preventDefault();
                              }}
                            >
                              <FileText size={16} aria-hidden="true" />
                              <span>
                                <b>{a.name || "attachment"}</b>
                                <em>{attachmentTypeLabel(a.type, a.name)}</em>
                              </span>
                            </a>
                          )
                        )}
                      </div>
                    ) : null}
                    {String(editingMessageId || "") === String(m.id) ? (
                      <div className="av-phone-chat-msg__edit">
                        <input
                          value={editDraft}
                          maxLength={kind === "dm" ? 5000 : 2000}
                          autoFocus
                          disabled={String(messageMutationId || "") === String(m.id)}
                          onChange={(event) => setEditDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") { setEditingMessageId(null); setEditDraft(""); }
                            if (event.key === "Enter") { event.preventDefault(); void saveMessageEdit(m.id); }
                          }}
                        />
                        <button type="button" onClick={() => { setEditingMessageId(null); setEditDraft(""); }}>Cancel</button>
                        <button type="button" disabled={!editDraft.trim()} onClick={() => void saveMessageEdit(m.id)}>
                          {String(messageMutationId || "") === String(m.id) ? "Saving…" : "Save"}
                        </button>
                      </div>
                    ) : m.content ? (
                      <p className="av-phone-chat-msg__text">
                        {m.content}{m.editedAt ? <span className="av-phone-chat-msg__edited"> (edited)</span> : null}
                      </p>
                    ) : null}
                    </>}
                  </div>
                </MessageRow>
              );
            })}
          </section>
        ))}

        {newMessageCount > 0 && !isAtBottom ? (
          <button
            type="button"
            className="av-phone-chat-detail__jump"
            data-role="phone-chat-new-messages"
            onClick={() => scrollToBottom("smooth")}
          >
            <ChevronDown size={15} aria-hidden="true" />
            <span>
              {newMessageCount} new message{newMessageCount === 1 ? "" : "s"}
            </span>
          </button>
        ) : null}
      </div>

      {fileRefusal || sendError || composerRecovery.notice ? (
        <div
          className="av-phone-chat-detail__sendError"
          data-role="phone-chat-send-error"
          role="alert"
        >
          <span>{fileRefusal ? unusableFileMessage(fileRefusal) : sendError || composerRecovery.notice}</span>
          {fileRefusal && composerRecovery.notice ? <span>{composerRecovery.notice}</span> : null}
          {fileRefusal ? <button type="button" disabled={sending} onClick={() => setFileRefusal('')}>Remove refused files</button> : sendError ? <button type="button" onClick={handleRetry} data-role="phone-chat-send-retry">
            Retry
          </button> : null}
        </div>
      ) : null}

      {files.length > 0 ? (
        <div
          className="av-phone-chat-detail__pending"
          data-role="phone-chat-pending"
        >
          {files.map((f) => (
            <div key={f.id} className="av-phone-chat-detail__pendingItem">
              {f.previewUrl ? (
                <img src={f.previewUrl} alt={f.name} />
              ) : (
                <ImageIcon size={14} />
              )}
              <span>{f.name}</span>
              <button type="button" aria-label="Remove" onClick={() => removeFile(f.id)}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {replyTarget ? (
        <div className="av-phone-chat-detail__replyBar" data-role="phone-chat-replybar">
          <span className="av-phone-chat-detail__replyBarAccent" aria-hidden="true" />
          <div className="av-phone-chat-detail__replyBarCopy">
            <b>Replying to {replyTarget.name}</b>
            <em>{replyRemoved ? MEDIA_REMOVED_MESSAGE : replyTarget.snippet}</em>
          </div>
          <button
            type="button"
            className="av-phone-chat-detail__replyBarClose"
            data-role="phone-chat-replybar-close"
            aria-label="Cancel reply"
            onClick={clearReply}
          >
            <X size={16} />
          </button>
        </div>
      ) : null}

      <div
        className="av-phone-chat-detail__composer"
        data-role="phone-chat-composer"
      >
        {enableAttachments ? (
          <button
            type="button"
            className="av-phone-chat-detail__iconBtn av-phone-chat-detail__attach"
            data-role="phone-chat-attach"
            aria-label="Add attachment"
            disabled={composerDisabled || Boolean(fileRefusal)}
            onClick={handleAttachClick}
          >
            <Paperclip size={18} />
          </button>
        ) : null}

        <NativeFileInput
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,application/pdf,text/*"
          data-role="phone-chat-native-file"
          className="av-phone-chat-detail__nativeFile"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFilesPicked}
          disabled={composerDisabled || Boolean(fileRefusal)}
        />

        <textarea
          className="av-phone-chat-detail__input"
          data-role="phone-chat-input"
          placeholder={kind === "dm" ? "Message" : `Message #${channelKey || "room"}`}
          value={draft}
          rows={1}
          disabled={composerDisabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (canSend) void handleSend();
            }
          }}
        />

        <button
          type="button"
          className="av-phone-chat-detail__send"
          data-role="phone-chat-send"
          aria-label="Send message"
          disabled={!canSend}
          onClick={() => void handleSend()}
        >
          <Send size={18} />
        </button>
      </div>

      {activeSheet === "attach" && enableAttachments ? (
        <AestheticPhoneChatSheet
          dataRole="phone-chat-attachment-sheet"
          ariaLabel="Attachments"
          onClose={() => setActiveSheet(null)}
        >
          <h4>Attach</h4>
          <button
            type="button"
            className="av-phone-chat-sheet__row"
            data-role="phone-chat-attach-from-device"
            onClick={handleNativePick}
          >
            <ImageIcon size={16} />
            <span>From device</span>
          </button>
          <button
            type="button"
            className="av-phone-chat-sheet__row is-danger"
            onClick={() => setActiveSheet(null)}
          >
            Cancel
          </button>
        </AestheticPhoneChatSheet>
      ) : null}

      {activeSheet === "group" && enableGroupManage && kind === "dm" && isGroup ? (
        <AestheticPhoneChatSheet
          dataRole="phone-chat-group-sheet"
          ariaLabel="Group"
          onClose={() => setActiveSheet(null)}
        >
          <h4>Group</h4>
          <div className="av-phone-chat-sheet__title">
            {threadMeta?.title || thread?.label || "Group chat"}
          </div>
          <div className="av-phone-chat-sheet__list" data-role="phone-chat-group-members">
            {(Array.isArray(threadMeta?.members) ? threadMeta.members : (thread?.members || []))
              .slice(0, 12)
              .map((member) => {
                const handle = member?.profiledata?.username || `sub-${member?.id || "x"}`;
                return (
                  <div key={member?.id || handle} className="av-phone-chat-sheet__member">
                    <span>{member?.profiledata?.name || handle}</span>
                    <small>@{handle}</small>
                  </div>
                );
              })}
          </div>
          <ErrorToast message={groupError} id="aesthetic-chat-thread-error" />
          {String(threadMeta?.createdBySubaccountId || "") === String(runtime?.subaccountId || "") ? (
            <button
              type="button"
              className="av-phone-chat-sheet__row is-danger"
              data-role="phone-chat-group-delete"
              disabled={groupBusy}
              onClick={() => void handleDeleteGroup()}
            >
              <Trash2 size={16} />
              <span>Delete group</span>
            </button>
          ) : (
            <button
              type="button"
              className="av-phone-chat-sheet__row is-danger"
              data-role="phone-chat-group-leave"
              disabled={groupBusy}
              onClick={() => void handleLeaveGroup()}
            >
              <UserPlus size={16} style={{ transform: "rotate(45deg)" }} />
              <span>Leave group</span>
            </button>
          )}
          <button
            type="button"
            className="av-phone-chat-sheet__row"
            onClick={() => setActiveSheet(null)}
          >
            Close
          </button>
        </AestheticPhoneChatSheet>
      ) : null}

      {activeSheet === "details" ? (
        <AestheticPhoneChatSheet
          dataRole="phone-chat-details-sheet"
          ariaLabel="Details"
          onClose={() => setActiveSheet(null)}
        >
          <h4>Details</h4>
          <div className="av-phone-chat-sheet__title">{titleLabel}</div>
          <div className="av-phone-chat-sheet__hint">
            {kind === "dm"
              ? (isGroup ? "Group thread" : "Direct message")
              : "Public room"}
          </div>
          <ErrorToast message={groupError} id="aesthetic-chat-thread-error" />
          {kind === "dm" ? (
            <>
              <button
                type="button"
                className="av-phone-chat-sheet__row is-danger"
                data-role="phone-chat-thread-delete"
                disabled={groupBusy}
                onClick={() => void handleDeleteThread()}
              >
                <Trash2 size={16} />
                <span>{groupBusy ? "Deleting..." : "Delete thread"}</span>
              </button>
              <button
                type="button"
                className="av-phone-chat-sheet__row"
                data-role="phone-chat-thread-block"
                disabled
              >
                <Ban size={16} />
                <span>Block</span>
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="av-phone-chat-sheet__row"
            onClick={() => setActiveSheet(null)}
          >
            Close
          </button>
        </AestheticPhoneChatSheet>
      ) : null}

      {lightbox ? <ImageViewer key={`${verseId}:${lightbox.messageId}:${lightbox.url}`}
        src={lightbox.url} name={lightbox.alt} type={lightbox.type} loadingOnError={lightbox.loadingOnError}
        verseId={verseId || 0} onClose={closeLightbox} /> : null}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
 * SHARED — read active detail target from routeState.
 * ──────────────────────────────────────────────────────────────── */

function useActiveMessagesDetail(routeState) {
  const activeRoomId = Number(routeState?.activeRoomId || 0) || null;
  const activeRoomKey = safeStr(routeState?.activeRoomKey || "");
  const activeDmThreadId = routeState?.activeDmThreadId || null;
  // Release 2.2.17 (owner item 17): rooms are off in the Aesthetic Verse (aestheticRooms.js).
  const isRoomDetailOpen = isAestheticRoomRoute(routeState);
  const isDmDetailOpen = !!activeDmThreadId;
  return {
    activeRoomId,
    activeRoomKey,
    activeDmThreadId,
    isRoomDetailOpen,
    isDmDetailOpen,
  };
}

/* ─────────────────────────────────────────────────────────────────
 * INBOX HOST — renders inside av-phone-content. Always fetches the
 * DM threads so opening a thread can resolve its title locally even
 * before the detail's own fetch finishes.
 * ──────────────────────────────────────────────────────────────── */

export default function AestheticPhoneMessages({ verseName }) {
  const {
    routeState,
    setRouteState,
    emitIntent,
    verseRooms,
    recipeState,
  } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = runtime.verseType || verseName || "aesthetics";
  const verseId = runtime.verseId || null;
  const displayName =
    runtime?.subaccount?.profiledata?.name ||
    runtime?.subaccount?.profiledata?.displayName ||
    runtime?.subaccount?.profiledata?.username ||
    "Your";

  const initialSegment = AESTHETIC_ROOMS_ENABLED && routeState?.chatMode === "room" ? "rooms" : "dms";
  const [selectedSegment, setSelectedSegment] = useState(initialSegment);

  const [threads, setThreads] = useState([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [threadsError, setThreadsError] = useState("");

  const { isRoomDetailOpen, isDmDetailOpen } = useActiveMessagesDetail(routeState);

  useEffect(() => {
    if (routeState?.chatMode === "dm" && selectedSegment !== "dms") {
      setSelectedSegment("dms");
    }
  }, [routeState?.chatMode, selectedSegment]);

  const persistSegment = useCallback(
    (next) => {
      setSelectedSegment(next);
      setRouteState((s) => ({ ...(s || {}), phoneMessagesSegment: next }));
    },
    [setRouteState]
  );

  const refreshThreads = useCallback(async () => {
    if (!verseType) return;
    setThreadsLoading(true);
    setThreadsError("");
    try {
      const res = await axios.get("/verses/dm/threads", {
        params: { verseType, verseId },
      });
      const rows = Array.isArray(res?.data?.threads) ? res.data.threads : [];
      setThreads(rows.map(normalizeThreadRow));
    } catch (err) {
      const status = err?.response?.status || 0;
      if (status === 403) setThreadsError("Messages are unavailable for this account.");
      else setThreadsError("Could not load messages.");
    } finally {
      setThreadsLoading(false);
    }
  }, [verseType, verseId]);

  useEffect(() => {
    if (!isRoomDetailOpen && !isDmDetailOpen) {
      void refreshThreads();
    }
  }, [refreshThreads, isRoomDetailOpen, isDmDetailOpen]);

  const handleOpenRoom = useCallback(
    (roomLike) => {
      emitIntent({
        type: "OPEN_CHAT_ROOM",
        from: "AestheticPhoneMessages",
        payload: {
          room: {
            id: roomLike?.id ?? null,
            name: roomLike?.name || "",
            label: roomLike?.label || roomLike?.name || "Room",
          },
          verseType,
          verseId,
        },
      });
    },
    [emitIntent, verseType, verseId]
  );

  const handleOpenDm = useCallback(
    (thread) => {
      emitIntent({
        type: "OPEN_DM_THREAD",
        from: "AestheticPhoneMessages",
        payload: {
          threadId: thread.threadId || thread.id,
          label: thread.title,
          verseType,
          verseId,
        },
      });
    },
    [emitIntent, verseType, verseId]
  );

  return (
    <div
      className="av-phone-messages"
      data-role="phone-messages"
      data-mode={isDmDetailOpen ? "dm" : isRoomDetailOpen ? "room" : "inbox"}
    >
      <AestheticPhoneMessagesInbox
        verseName={verseName}
        verseType={verseType}
        verseId={verseId}
        displayName={displayName}
        verseRooms={verseRooms}
        recipeState={recipeState}
        selectedSegment={selectedSegment}
        onSelectSegment={persistSegment}
        threads={threads}
        threadsLoading={threadsLoading}
        threadsError={threadsError}
        onRefresh={refreshThreads}
        onOpenRoom={handleOpenRoom}
        onOpenDm={handleOpenDm}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────
 * DETAIL LAYER — full-screen route layer rendered by the shell at
 * the same DOM depth as Phase 3 PostFocus / Phase 4 Composer so its
 * z-index escapes the `.av-phone-content` stacking context.
 * ──────────────────────────────────────────────────────────────── */

export function AestheticPhoneMessagesDetailLayer({ verseName }) {
  const { routeState, emitIntent } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = runtime.verseType || verseName || "aesthetics";
  const verseId = runtime.verseId || null;
  const {
    activeRoomId,
    activeRoomKey,
    activeDmThreadId,
    isRoomDetailOpen,
    isDmDetailOpen,
  } = useActiveMessagesDetail(routeState);

  // The detail layer fetches DM threads once on mount of a DM detail so
  // it can resolve the thread title/isGroup locally without waiting on
  // the inbox host (which unmounts when the detail covers the viewport).
  const [threads, setThreads] = useState([]);
  const refreshThreads = useCallback(async () => {
    if (!verseType) return;
    try {
      const res = await axios.get("/verses/dm/threads", {
        params: { verseType, verseId },
      });
      const rows = Array.isArray(res?.data?.threads) ? res.data.threads : [];
      setThreads(rows.map(normalizeThreadRow));
    } catch {
      /* best-effort; the detail's own fetch still drives the source of truth */
    }
  }, [verseType, verseId]);
  useEffect(() => {
    if (isDmDetailOpen) void refreshThreads();
  }, [isDmDetailOpen, refreshThreads]);
  // Release 2.2.18 (owner item 20): the other person's Active / Idle / "Active 5m ago" stays current while the
  // chat is open (the thread list carries each member's presence).
  useEffect(() => {
    if (!isDmDetailOpen) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshThreads();
    }, 30_000);
    return () => clearInterval(timer);
  }, [isDmDetailOpen, refreshThreads]);

  // Release 2.2.18 (owner items 13 and 18): leaving a chat slides it away as a finished swipe does.
  const handleBackFromRoom = useCallback(() => {
    slideAestheticBack(() => emitIntent({ type: "LEAVE_CHAT_ROOM", from: "AestheticPhoneMessagesDetailLayer", payload: {} }));
  }, [emitIntent]);
  const handleBackFromDm = useCallback(() => {
    slideAestheticBack(() => emitIntent({ type: "LEAVE_DM_THREAD", from: "AestheticPhoneMessagesDetailLayer", payload: {} }));
  }, [emitIntent]);

  // Both chat send endpoints already accept multipart with `attachments`
  // parts (parity with the existing chatBlock); the attachment sheet is
  // gated on that guarantee.
  const enableAttachments = true;
  const enableGroupManage = true;

  const activeRoom = useMemo(() => {
    if (!isRoomDetailOpen) return null;
    return {
      id: activeRoomId,
      name: activeRoomKey,
      label: routeState?.activeRoomLabel || activeRoomKey || "Room",
      activeCount: Number(routeState?.activeRoom?.activeCount || 0),
    };
  }, [isRoomDetailOpen, activeRoomId, activeRoomKey, routeState?.activeRoomLabel, routeState?.activeRoom]);

  const activeThread = useMemo(() => {
    if (!isDmDetailOpen) return null;
    const fromList = threads.find((t) => String(t.id) === String(activeDmThreadId));
    return {
      threadId: activeDmThreadId,
      label: routeState?.activeDmThreadLabel || fromList?.title || "Messages",
      isGroup: !!fromList?.isGroup,
      pfp: fromList?.pfp || "",
      other: fromList?.other || null,
      isOnline: !!fromList?.isOnline,
      presenceStatus: fromList?.presenceStatus || "offline",
      presenceLabel: fromList?.presenceLabel || "",
      members: fromList?.members || [],
      others: fromList?.others || [],
    };
  }, [isDmDetailOpen, threads, activeDmThreadId, routeState?.activeDmThreadLabel]);

  if (isRoomDetailOpen && activeRoom) {
    return (
      <AestheticPhoneChatDetail
        key={`room:${verseType}:${verseId || ""}:${activeRoom.id ?? activeRoom.name}`}
        kind="room"
        verseType={verseType}
        verseId={verseId}
        room={activeRoom}
        onBack={handleBackFromRoom}
        runtime={runtime}
        enableAttachments={enableAttachments}
        enableGroupManage={false}
        refreshThreads={refreshThreads}
      />
    );
  }

  if (isDmDetailOpen && activeThread) {
    return (
      <AestheticPhoneChatDetail
        key={`dm:${verseType}:${verseId || ""}:${activeThread.threadId ?? activeThread.id ?? ""}`}
        kind="dm"
        verseType={verseType}
        verseId={verseId}
        thread={activeThread}
        onBack={handleBackFromDm}
        runtime={runtime}
        enableAttachments={enableAttachments}
        enableGroupManage={enableGroupManage}
        refreshThreads={refreshThreads}
      />
    );
  }
  return null;
}

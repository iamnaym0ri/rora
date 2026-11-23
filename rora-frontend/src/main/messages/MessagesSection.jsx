import NativeSubmissionRows from './components/NativeSubmissionRows.jsx';
import { reportCommentFailure } from '../../components/discussion/reportCommentFailure.js';
import useCallHistory from './vc/hooks/useCallHistory.js';
import CallTimelineCard from './vc/components/CallTimelineCard.jsx';
import { mergeCallTimeline } from './vc/lib/callLifecycle.js';
import ImageViewer from '../../components/media/ImageViewer.jsx';
import useMessagesUnread from './useMessagesUnread.js';
import UnreadBadge from './components/UnreadBadge.jsx';
import { activeMainConversation } from './notifications/activeMainConversation.js';
import { isUnusableFileMessage, unusableFileError, unusableFileCode, unusableFileMessage } from '../../platform/mediaRefusal.js';
import { ReliableSendTransportError } from '../../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { openSharedVersePost } from '../components/SharedVersePostDialog.jsx';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../utils/verseDisplay.js';
import { reorderAttachments } from './lib/reorderAttachments.js';
import { clearLookIntoSendGuard, guardLookIntoSend, lookIntoSendFailure, restoreLookIntoGuardDraft } from './lib/lookIntoSendGuard.js';
import LookIntoSendRecovery from './components/LookIntoSendRecovery.jsx';
import ChatJump from './components/ChatJump.jsx';
import { messageArrivalRows } from './lib/messageArrivals.js';
import MessageDelivery from './components/MessageDelivery.jsx';
import useHeldText from '../../platform/useHeldText.js';
import { mainMessageHeldTarget, mainMessageHeldReceipt, mainMessageHeldItems } from './lib/heldMainMessage.js';
import { lookIntoHeldScope, lookIntoHeldReceipt, lookIntoHeldItems, lookIntoScreeningOutcome } from './lib/heldLookIntoMessage.js';
import { showTextScreeningNotice } from '../../platform/textScreeningNotice.jsx';
import HeldMessages from './components/HeldMessages.jsx';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { CloseDmDialog, ConversationOptionsMenu, MuteDialog } from './components/ConversationActions.jsx';
import {
  blockedComposerNotice, blockRelationFrom, closeDmToast, conversationHandle, conversationMenuItems, mutedUntilText,
  muteFailureText, muteToast, muteUnavailable, readMutedUntil, requestMute, requestUnmute, unmuteToast,
} from './lib/conversationActions.js';
import { MESSAGE_ATTACHMENT_RELEASE } from './lib/attachmentRelease.js';
import { NATIVE_STAGED_ENDPOINT, nativeAttachmentRefusal } from './lib/nativeAttachmentActions.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { isWebPhone } from '../../webPhone/zone.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { isEmptyMessageDraft } from '../../platform/emptyMessageDraft.js';
import { composingAttachments, composingHubAttachments, useReliableSubmissions } from '../../platform/useReliableAction.js';
import { providerGifAttachment } from './lib/hubProviderGif.js';
import { createSendQueues } from './lib/sendQueues.js';
import { senderMediaView, MEDIA_REMOVED_MESSAGE } from './lib/admissionState.js';
import { scanRetrySubmission, scanRetrySource, scanRetryKey, rememberScanRetry } from './lib/admissionRetry.js';
import { readRetryMessage } from './lib/readRetryMessage.js';
import { nativeRetrySubmission, nativeRetrySource, nativeRetryKey, readFailedNativeDm, finishNativeDmRetry, deleteNativeFailedCopy } from './lib/nativeDmAdmissionRetry.js';
import MediaRemoval from './components/MediaRemoval.jsx';
import { useDismissLayer } from '../../platform/useDismissLayer.js';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Ban, ChevronDown, ChevronLeft, ChevronRight, FileText, Phone, PhoneOff, Settings, Settings2, Video } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import { getVerseMeta, mergeVerseMetadata, resolveHeroAsset } from "../utils/verseVisuals.js";
import { isComingSoonVerse } from "../utils/verseAvailability.js";
import { useAuth } from "../../useAuth.js";
import { useMain } from "../useMain.js";
import { emitVerseEnter } from "../verses/verseEvents.js";
import usePollingLoop from "./hooks/usePollingLoop.js";
import { useSwipeBack } from "../mobile/swipeGestures.js";
import useMessageScroll from "./hooks/useMessageScroll.js";
import usePhoneListNavigation from "./hooks/usePhoneListNavigation.js";
import { realtimeStatus, subscribeToMessageSignals, subscribeToThreadInserts } from "../lib/roraRealtimeAdapter.js";
import { isNativeTrial } from "../../platform/native.js";
import { sendFailureDecision, stoppedSendLabel } from "../../platform/reliableSendPolicy.js";
import { createCoalescedRuns } from "../../platform/coalescedRuns.js";
import { classifyThreadEvent, createOwnReadEchoFold } from "../../platform/ownReadEcho.js";
import { createThreadLoadOrder } from "../../platform/threadLoadOrder.js";
import { conversationRead, setActiveThread } from "../../platform/notificationBridge.js";
import { dateKeyFromIso, dedupeById, formatDateHeading, formatMessageTime } from "./lib/cursorUtils.js";
import { fullLoadLimit, keptBeforeGapPage, olderBeyondReread, olderCursorAfter, PAGE_SIZE, pagingAfter } from "./lib/threadPaging.js";
import { ATTACHMENT_RULES, attachmentAccept, attachmentNotice, checkAttachment } from "./lib/attachmentTypes.js";
import { fetchGifTrending, mapGifProviderError } from "./lib/gifProviderClient.js";
import {
  buildLookIntoRows,
  lookIntoVerseFontClass,
  isImageMime,
  isImageUrl,
  isVideoMime,
  isVideoUrl,
  makeComposerDraft,
  messageMedia,
  normalizeMessageMeta,
  revokeComposerDraft,
  threadAvatar,
  toLookIntoMessage,
  toMainMessage,
  userLabel,
} from "./lib/messageNormalize.js";
import ThreadList from "./components/ThreadList.jsx";
import LookIntoRail from "./components/LookIntoRail.jsx";
import LookIntoNativeConversation from "./components/LookIntoNativeConversation.jsx";
import useChannelFailureRecovery from '../../blocks/features/channel-hub/runtime/send/useChannelFailureRecovery.jsx';
import HubComposerRecovery from './components/HubComposerRecovery.jsx';
import LookIntoWorkDiscussion from "./components/LookIntoWorkDiscussion.jsx";
import MessageComposer from "./components/MessageComposer.jsx";
import GifPickerModal from "./components/GifPickerModal.jsx";
import CallBanner from "./components/CallBanner.jsx";
import { useCall } from "./CallContext.js";
import {
  isNativeLookIntoTarget,
  editLookIntoMessage,
  deleteLookIntoMessage,
  loadNativeLookIntoConversation,
  LOOK_INTO_MEDIUM,
  markNativeLookIntoRead,
  sendNativeLookIntoReply,
} from "./lib/lookIntoCommunication.js";
import { useAttachmentAccess } from "../../blocks/features/channel-hub/runtime/send/useAttachmentAccess.js";
import LoadingState from "../../components/LoadingState.jsx";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import SharedPostCard from "./components/SharedPostCard.jsx";
import SharedBoardCard from "./components/SharedBoardCard.jsx";
import SharedPostDeepLinkPrompt from "./components/SharedPostDeepLinkPrompt.jsx";
import JoinVerseModal from "./components/JoinVerseModal.jsx";
import MessageRow from "../../components/threadActions/MessageRow.jsx";
import ConversationMenu, { CloseDmConfirm } from "./components/ConversationMenu.jsx";
import GroupCreateModal from "./components/GroupCreateModal.jsx";
import GroupManageModal from "./components/GroupManageModal.jsx";
import { useUserModeration } from "../moderation/userModerationContext.js";
import { REPORT_SUBJECT_TYPES } from "../moderation/reportCatalog.js";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import { buildVersePreviewPath } from "../utils/versePreviewRoute.js";
import { buildDeepLinkOrigin, deepLinkDestinationState, rememberDeepLinkOrigin } from "../utils/deepLinkReturn.js";
import { resolveSharedVerseContentPath } from "./lib/sharedContentNavigation.js";
import { conversationMemory } from "./lib/conversationMemory.js";
import { lookIntoUnread } from "./lib/unreadCounts.js";
import { readReadingAnchor } from "./lib/readingAnchor.js";
import { newestShown, withoutSendCopies } from "./lib/sendCopies.js";
import { createUnsentSends, liveSendRows, unsentEntry, unsentMeta, unsentPayload, unsentRow } from "./lib/unsentSends.js";
import { announceMessagesRead } from "./useMessagesUnread.js";
// DM pictures are server-minted media: the phone apps' origin is not same-site with the API, whose
// media answer `Cross-Origin-Resource-Policy: same-site`, so a plain <img> was refused there ("Image
// unavailable", W-A on the A16). ProtectedImage is the same <img> on the web and the credentialed fetch in the app.
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { DEFAULT_PFP_URL } from "../utils/profileDefaults.js";
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import MessageMediaSwap from "./components/MessageMediaSwap.jsx";
import SharedReplyPost from "./components/SharedReplyPost.jsx";
import { checkSharedPostsDue, markSharedPostsGap } from "./lib/sharedPostCache.js";
import { sharedPostReplyPreview } from "./lib/sharedReplyPreview.js";
import { confirmVerseJoined } from "../utils/verseJoinedToast.js";
import { enterRow } from "./lib/rowEntry.js";
import { swapOwnUrl } from "../profileLibrary/ownIdentityFreshness.js";
import { readThrough } from "../../platform/resourceCache.js";
import { FLOOR_LIST_REFRESH, listRefreshNeeded } from "./lib/idleReaders.js";
import { HELD_TEXT_FALLBACK_MS, HELD_TEXT_POLL_MS, heldTextDoorbell } from "../lib/heldTextDoorbell.js";
import { sizeOf, sizedFrameStyle } from "./lib/mediaSizes.js";
import useThreadTyping from "./hooks/useThreadTyping.js";
import TypingIndicator from "./components/TypingIndicator.jsx";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { usePersonaHeartbeat } from "../../platform/personaPresence.js";
import TrackerCoreCard from "../../verses/aestheticPhone/TrackerCoreCard.jsx";
import { sharedTrackerDisplay } from "../../verses/aestheticTrackerDisplay.js";

const COMPOSER_MIN_HEIGHT = 40;
const COMPOSER_MAX_HEIGHT = 176;
const ACTIVE_POLL_MS = 4500;
const LIST_POLL_MS = 15000;
const BG_POLL_MS = 60000;
// While the gateway stream is open, the open thread arrives on its topic, the
// list on the `messages.unread` doorbell, and every reconnect resyncs both. The
// polls remain only as a floor against a silently dropped stream (PERF-2).
const REALTIME_FLOOR_POLL_MS = 60000;
// A gap read asked for again within this of the last sync is skipped (list 02 A8a).
const GAP_READ_SETTLED_MS = 2000;
// DMs that stopped "Not sent", kept per account and conversation past this
// screen and a restart until retried or deleted (unsentSends.js).
const unsentSends = createUnsentSends(recoveryStore);

function isGifAttachment(item) {
  return String(item?.type || "").toLowerCase() === "gif";
}

// A conversation named in the URL (a notification tap or a link) is the first
// thing painted: the panel starts open and the thread starts loading on mount,
// rather than the list showing until the thread list arrives (8B device test).
function threadIdFromUrl() {
  try {
    const raw = new URLSearchParams(window.location.search).get("threadId");
    return raw && /^\d+$/.test(raw) ? Number(raw) : null;
  } catch {
    return null;
  }
}

// Things in an open DM a swipe back must not start on: carousels that move
// sideways themselves, and the composer. A message itself does not count: on
// a phone its reply is a swipe LEFT (PHONE_REPLY_SWIPE), so a swipe right is
// back from anywhere, as on every other screen. Both used to be a swipe right,
// and one gesture ran both (a swipe back also armed a reply).
const PHONE_THREAD_SWIPE_IGNORE = [
  "[data-message-carousel='true']",
  ".shared-post-card-media",
  ".shared-post-overlay-media",
  ".shared-post-carousel-btn",
  ".main-message-composer",
  ".main-chat-compose",
].join(", ");
const PHONE_REPLY_SWIPE = "left";

// Discord-style runs on a phone (owner, 8B): a message from the same sender as
// the one before it, on the same day and within this window, with no reply
// quote and not opening the unread part, continues that message's group. It
// shows only its text, aligned under the first message; tapping it shows its
// time where the picture would be.
const MESSAGE_GROUP_WINDOW_MS = 7 * 60 * 1000;
function continuesMessageGroup(previous, message, { sender, replyTo, startsUnread = false }) {
  if (!previous || startsUnread || replyTo(message)) return false;
  if (String(sender(previous)) !== String(sender(message))) return false;
  if (dateKeyFromIso(previous.createdAt) !== dateKeyFromIso(message.createdAt)) return false;
  const gap = new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime();
  return Number.isFinite(gap) && gap >= 0 && gap <= MESSAGE_GROUP_WINDOW_MS;
}

function normalizeGifPayload(gif) {
  if (!gif || typeof gif !== "object") return null;
  const providerId = String(gif.providerId || gif.id || "").trim();
  const url = String(gif.url || "").trim();
  if (!providerId || !url) return null;
  const width = Number(gif.width);
  const height = Number(gif.height);
  return {
    type: "gif",
    provider: "giphy",
    providerId,
    url,
    previewUrl: gif.previewUrl || null,
    width: Number.isFinite(width) && width > 0 ? width : null,
    height: Number.isFinite(height) && height > 0 ? height : null,
  };
}


function linkifyMessage(text) {
  const source = String(text || "");
  if (!source) return null;
  const regex = /(https?:\/\/[^\s]+)/g;
  const nodes = [];
  let lastIndex = 0;
  let idx = 0;
  let match = regex.exec(source);
  while (match) {
    const url = match[0];
    const start = match.index;
    if (start > lastIndex) nodes.push(source.slice(lastIndex, start));
    nodes.push(
      <a
        key={`msg-link-${idx++}`}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
      >
        {url}
      </a>
    );
    lastIndex = start + url.length;
    match = regex.exec(source);
  }
  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function DateSeparator({ label }) {
  return (
    <div className="main-chat-date-separator">
      <span>{label}</span>
    </div>
  );
}

function UnreadMarker() {
  return (
    <div className="main-chat-unread-marker">
      <span>Unread messages</span>
    </div>
  );
}

function mergeById(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const key = row?.id ?? row?.messageId;
    if (key == null) continue;
    map.set(String(key), row);
  }
  return [...map.values()];
}

// The conversation list names a different newest message than the rows held
// (one arrived, or the newest was deleted, while it was not open): a gap
// (list 01). Unknown when the list has no summary for it.
function summaryAhead(summary, rows = []) {
  const last = summary?.lastMessage;
  if (last?.id == null) return false;
  let newest = null;
  for (const row of rows || []) {
    if (!row || row.pending || row.failed) continue;
    const at = Date.parse(row.createdAt || "") || 0;
    if (!newest || at > newest.at || (at === newest.at && Number(row.id) > Number(newest.row.id))) newest = { at, row };
  }
  return !newest || String(newest.row.id) !== String(last.id);
}

function firstTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

// The same Look Into conversation, however much else each copy carries.
function sameLookIntoThread(a, b) {
  return Boolean(a && b) && String(a.verseKey || "") === String(b.verseKey || "")
    && String(a.threadId || "") === String(b.threadId || "")
    && String(a.verseId || a.instanceKey || "") === String(b.verseId || b.instanceKey || "");
}

// A Look Into conversation's key in conversationMemory (list 02 A6).
function lookIntoMemoryKey(target) {
  if (!target?.verseKey || !target?.threadId) return "";
  return `${target.verseKey}:${target.verseId || target.instanceKey || ""}:${target.threadId}`;
}

function buildCursor(createdAt, id) {
  if (!createdAt || id == null) return null;
  return `${createdAt}|${id}`;
}

function messageSnippet(text, hasAttachment = false) {
  const base = String(text || "").trim();
  if (base) return base.slice(0, 120);
  return hasAttachment ? "[attachment]" : "[message]";
}

function isEmojiOnlyMessage(text) {
  const raw = String(text || "").trim();
  if (!raw) return false;
  const compact = raw.replace(/\s+/g, "");
  if (!compact || compact.length > 12) return false;
  return /^[\p{Extended_Pictographic}\uFE0F\u200D]+$/u.test(compact);
}

function isAestheticVerseLabel(value) {
  return String(value || "").toLowerCase().includes("aesthetic");
}

function decorateVerseTitle(value) {
  const clean = String(value || "").replace(/✨/g, "").trim();
  if (!clean) return "Aesthetic Verse";
  return /^aesthetics?(?: verse)?$/i.test(clean) ? "Aesthetic Verse" : clean;
}

function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

function firstNumberId(...values) {
  for (const value of values) {
    const next = Number(value);
    if (Number.isFinite(next) && next > 0) return next;
  }
  return null;
}

function firstTextValue(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

function resolveSharedPostId(sharedContent = {}) {
  const navTarget = sharedContent?.navTarget || {};
  const params = navTarget?.params || {};
  return firstTextValue(
    navTarget.postId,
    navTarget.post_id,
    params.postId,
    params.post_id,
    sharedContent.postId,
    sharedContent.post_id,
    sharedContent.contentId,
    sharedContent.id
  );
}

function resolveSharedPostVerseType(sharedContent = {}) {
  const navTarget = sharedContent?.navTarget || {};
  const params = navTarget?.params || {};
  const explicit = normalizeVerseKey(firstTextValue(
    navTarget.verseType,
    navTarget.verseKey,
    navTarget.verse_type,
    navTarget.verse_key,
    params.verseType,
    params.verseKey,
    params.verse_type,
    params.verse_key,
    sharedContent.verseType,
    sharedContent.verseKey,
    sharedContent.verse_type,
    sharedContent.verse_key
  ));
  if (explicit) return explicit;
  const contentType = String(sharedContent?.contentType || "").trim().toLowerCase();
  if (contentType.endsWith("_post")) return normalizeVerseKey(contentType.slice(0, -"_post".length));
  if (contentType === "verse-post" || contentType === "verse_post") {
    return normalizeVerseKey(navTarget.verse || params.verse || "");
  }
  return "";
}

function resolveSharedPostVerseId(sharedContent = {}) {
  const navTarget = sharedContent?.navTarget || {};
  const params = navTarget?.params || {};
  return firstNumberId(
    navTarget.verseId,
    navTarget.verse_id,
    params.verseId,
    params.verse_id,
    sharedContent.verseId,
    sharedContent.verse_id
  );
}

function resolveSharedMainPostOwnerId(sharedContent = {}) {
  const navTarget = sharedContent?.navTarget || {};
  const params = navTarget?.params || {};
  return firstNumberId(
    navTarget.profileUserId,
    navTarget.profile_user_id,
    navTarget.userId,
    navTarget.user_id,
    params.profileUserId,
    params.profile_user_id,
    params.userId,
    params.user_id,
    sharedContent.profileUserId,
    sharedContent.profile_user_id,
    sharedContent.authorUserId,
    sharedContent.author_user_id,
    sharedContent.ownerUserId,
    sharedContent.owner_user_id,
    sharedContent.userId,
    sharedContent.user_id
  );
}

function resolveSharedPostKind(sharedContent = {}) {
  const value = String(sharedContent?.postType || sharedContent?.contentType || "").trim().toLowerCase();
  return value.includes("tweet") ? "tweet" : "post";
}

// A long conversation name steps down in size before it is cut short, so it
// never runs into the call buttons (owner, 6 Nov).
function chatHeadNameSize(name) {
  const length = [...String(name || "")].length;
  return length > 19 ? " is-name-xlong" : length > 14 ? " is-name-long" : "";
}

export default function MessagesSection({ versePriorityContext = null, refreshVersePriorityContext = null }) {
  const { user } = useAuth();
  const unreadCounts = useMessagesUnread({ userId: user?.id, enabled: Boolean(user?.id) });
  const {
    inboxFocusIntent,
    clearInboxFocusIntent,
    setVerseSettingsOpen,
    openProfileForUser,
    openProfileByUsername,
    pushInboxFocusIntent,
    returnToPreviousMainPage,
  } = useMain();
  const navigate = useNavigate();
  const location = useLocation();
  // Restore the already displayed Look Into detour before the first paint.
  // The account/session-scoped memory never goes into history or storage.
  const [lookIntoReturnMemory] = useState(() => (
    location.state?.messageThreadReturn?.mode === "lookInto"
      ? conversationMemory.lookIntoReturn(user?.id, location.state.messageThreadReturn.token)
      : null
  ));
  const { isPhone } = useMobileViewport();
  const { openBlock, openReport } = useUserModeration();
  const fileInputRef = useRef(null);
  const composerInputRef = useRef(null);
  const composerDraftsRef = useRef([]);
  const pendingThreadIdRef = useRef(null);
  const selectedThreadIdRef = useRef(null);
  const threadsRef = useRef([]);
  const mainSinceCursorRef = useRef(null);
  // Which thread `messages` currently holds (set by full loads, and by a
  // conversation coming back whole from memory), and the newest message
  // already credited as read per thread. See the read-credit effect.
  const loadedThreadRef = useRef(null);
  const readCreditRef = useRef(new Map());
  // The same as loadedThreadRef, as state, so the read credit runs again when a
  // load lands. Returning to Messages reloads a remembered conversation
  // quietly (no loading state), so nothing else re-ran it: new messages there
  // stayed unread until another one arrived (8B follow-through).
  const [loadedThreadKey, setLoadedThreadKey] = useState(null);
  // Our own read rings our own open view; that one doorbell is not reread.
  const ownReadEchoRef = useRef(null);
  if (!ownReadEchoRef.current) ownReadEchoRef.current = createOwnReadEchoFold();
  // Full and since loads of the open conversation can overlap; an older full
  // load never takes away what a newer since load brought (threadLoadOrder.js).
  const threadLoadOrderRef = useRef(null);
  if (!threadLoadOrderRef.current) threadLoadOrderRef.current = createThreadLoadOrder();
  // rereadOpenConversation, for effects declared before it.
  const rereadOpenConversationRef = useRef(null);
  const gapReadOpenConversationRef = useRef(null);
  // A message from someone typing ends their "is typing" (useThreadTyping).
  const typingArrivedRef = useRef(null);
  // The DM send queues (see sendMainMessage): one per conversation
  // (lib/sendQueues.js), so a message waiting out a retry never holds up the
  // messages behind it, here or elsewhere; stopped ones wait in failedSendsRef
  // for a tap or a delete. A pending or stopped row whose send is in neither is
  // left over (it settled while another conversation was open, or before
  // Messages was left), and a full load does not keep it next to the server's
  // copy. Each job carries its row, which its conversation gets back whenever
  // its rows are replaced (liveSendRows); one stopped "Not sent" is also kept
  // past this screen (unsentSends, adopted by adoptUnsentSendsRef).
  const deliverJobRef = useRef(null);
  const sendQueuesRef = useRef(null);
  if (!sendQueuesRef.current) sendQueuesRef.current = createSendQueues({ deliver: (job) => deliverJobRef.current?.(job) });
  const failedSendsRef = useRef(new Map());
  // Local bytes never enter persistent storage. Keep a bounded set while the
  // server owns a held message; normal remote media takes over on release.
  const sentMediaRef = useRef(new Map());
  // A send's row keeps its React key when the server's copy replaces it, so
  // its media box stays mounted and crosses to the server's copy (list 01).
  const rowKeyRef = useRef(new Map());
  // The local previews a just-settled send showed, by the server's id, for
  // that crossing; kept a few seconds only (their blob URLs are released).
  const settledPreviewRef = useRef(new Map());
  // Messages whose media could not be loaded, read again once each.
  const mediaRereadRef = useRef(new Set());
  // New messages, ours or arriving, that enter with a short fade and rise
  // (list 01 item 3), by row key: when they were added. History, memory and
  // older pages never enter.
  const enteringRef = useRef(new Map());
  // When the Main conversation on screen was opened (list 03 A3: its opening
  // read brings history, never entries).
  const openedAtRef = useRef({ threadId: "", at: 0 });
  const markEntering = useCallback((key) => {
    if (key == null) return;
    enteringRef.current.set(String(key), Date.now());
    if (enteringRef.current.size > 40) enteringRef.current.delete(enteringRef.current.keys().next().value);
  }, []);
  const scanRetryFlight = useRef(new Set());
  useEffect(() => {
    const clear = () => {
      for (const value of sentMediaRef.current.values()) value.files.forEach(revokeComposerDraft);
      sentMediaRef.current.clear();
    };
    const detach = nativeSessionBoundary.onReset(clear);
    return () => { detach(); clear(); };
  }, []);
  // Submissions this screen is saving: their journal row is written before
  // their job joins its queue, and a real tap renders inside its own event,
  // in between. Such a row is this screen's own, never one left by an earlier
  // session (8B media window F-MW1: a text showed twice for about a second).
  const preparingScopesRef = useRef(new Set());
  const adoptUnsentSendsRef = useRef(null);
  // Every DM send of this mount still on its way, waiting out a retry, or stopped.
  const liveSendJobs = () => [...sendQueuesRef.current.jobs(), ...failedSendsRef.current.values()];
  // Server ids each send was settled to by its operation: such a copy is that
  // send's, and never stands for another one still pending (sendCopies.js).
  const settledSendIdsRef = useRef(new Set());
  // reconcileSends, for loadThread declared before it; and which of our own
  // messages the open conversation's loads have shown so far.
  const reconcileSendsRef = useRef(null);
  const ownShownRef = useRef({ threadId: null, ids: new Set() });
  const viewerIdRef = useRef(null);
  viewerIdRef.current = user?.id ?? null;
  // How many of the server's messages the open conversation shows, and where
  // the loaded history ends ("Load older" asks from there): see loadThread.
  const loadedRowsRef = useRef(0);
  const olderCursorRef = useRef(null);
  // The messages on screen, for a reread that cannot reach back to all of them.
  const shownRowsRef = useRef([]);
  // Main conversations that joined an already open stream and are owed one
  // since load after their opening load lands (see onUpdate's "subscribed").
  const sinceAfterOpenRef = useRef(new Set());
  const lookIntoSinceCursorRef = useRef(lookIntoReturnMemory?.sinceCursor || null);
  const lookIntoThreadRef = useRef(lookIntoReturnMemory?.thread || null);
  const lookIntoThreadLoadRef = useRef({ seq: 0 });
  const tabletActionPillRef = useRef(null);
  const tabletCollapsedRailSwipeRef = useRef(null);
  const restoredThreadIntentRef = useRef(lookIntoReturnMemory?.token || "");
  // Where a conversation's list was when a profile was opened from it, for
  // coming back to the same place (useMessageScroll).
  const scrollRestoreRef = useRef(lookIntoReturnMemory ? {
    key: `lookInto:${lookIntoReturnMemory.thread.verseKey}:${lookIntoReturnMemory.thread.threadId}`,
    fromBottom: Number(location.state?.messageThreadReturn?.scrollFromBottom) || 0,
    anchor: location.state?.messageThreadReturn?.scrollAnchor || null,
  } : null);
  const chatBodyRef = useRef(null);
  // Rows that have entered (list 02 A4): a row grows in once, whatever renders
  // it again (its server copy taking over, a remount).
  const enteredRowsRef = useRef(new Set());
  const enterRowRef = useCallback((el) => {
    const key = el?.getAttribute("data-enter-key");
    if (!key || enteredRowsRef.current.has(key)) return;
    enteredRowsRef.current.add(key);
    if (enteredRowsRef.current.size > 80) enteredRowsRef.current.delete(enteredRowsRef.current.values().next().value);
    enterRow(el, { scroller: chatBodyRef.current, reduced: prefersReducedMotion() });
  }, []);
  // Closing a phone conversation reveals its list, not a new conversation.
  // Reuse the existing anchor restore when the same chat is opened again.
  const phoneReadingPositionsRef = useRef(new Map());
  useEffect(() => {
    phoneReadingPositionsRef.current.clear();
    return nativeSessionBoundary.onReset(() => phoneReadingPositionsRef.current.clear());
  }, [user?.id]);

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [threads, setThreads] = useState(() => conversationMemory.threads(user?.id) || []);
  const [contacts, setContacts] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(threadIdFromUrl);
  const [messages, setMessages] = useState(() => (
    selectedThreadId != null ? conversationMemory.conversation(user?.id, selectedThreadId)?.rows || [] : []
  ));
  const [pagination, setPagination] = useState({ hasMore: false, nextBefore: null, nextSince: null, limit: 40 });
  const [threadError, setThreadError] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(() => !conversationMemory.threads(user?.id));
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // The last older page did not come: the list stays as it is, with a note.
  const [olderError, setOlderError] = useState(false);
  // A DM no longer locks the composer while it sends: sendMainMessage queues it.
  const sending = false;
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [messageEditDraft, setMessageEditDraft] = useState("");
  const messageEditRef = useRef(null);
  messageEditRef.current = { id: editingMessageId, text: messageEditDraft };
  const [deleteConfirmMessageId, setDeleteConfirmMessageId] = useState(null);
  const [mutatingMessageId, setMutatingMessageId] = useState(null);
  const [selectedActionMessageId, setSelectedActionMessageId] = useState(null);

  const [contactQuery, setContactQuery] = useState("");
  const [startingDmId, setStartingDmId] = useState(null);
  const [composerFiles, setComposerFiles] = useState([]);
  const [lookIntoReplyTargetSubaccountId, setLookIntoReplyTargetSubaccountId] = useState(() => lookIntoReturnMemory ? String(location.state?.messageThreadReturn?.replyTargetSubaccountId || "") : "");

  const [lookInto, setLookInto] = useState(lookIntoReturnMemory?.summaries || []);
  const [loadingLookInto, setLoadingLookInto] = useState(!lookIntoReturnMemory);
  const [lookIntoThread, setLookIntoThread] = useState(lookIntoReturnMemory?.thread || null);
  const [lookIntoMessages, setLookIntoMessages] = useState(lookIntoReturnMemory?.rows || []);
  const [lookIntoReturnPending, setLookIntoReturnPending] = useState(Boolean(lookIntoReturnMemory));
  const [lookIntoReturnMounted, setLookIntoReturnMounted] = useState(!lookIntoReturnMemory);
  // Let the initial mount (including StrictMode's effect replay) finish before
  // consuming the one-shot scroll anchor. Layout state updates precede paint.
  useLayoutEffect(() => { setLookIntoReturnMounted(true); }, []);
  const [loadingLookIntoThread, setLoadingLookIntoThread] = useState(false);
  const [lookIntoThreadError, setLookIntoThreadError] = useState("");
  const [lookIntoSelfSubaccountId, setLookIntoSelfSubaccountId] = useState(lookIntoReturnMemory?.selfSubaccountId || null);
  const [lookIntoSending, setLookIntoSending] = useState(false);
  const lookIntoEditFlight = useRef(false);
  const [workComposerTarget, setWorkComposerTarget] = useState(null);
  const workDiscussionReader = useRef(null);
  const [activeMode, setActiveMode] = useState(lookIntoReturnMemory ? "lookInto" : "main");
  const draftScope = activeMode === 'main' ? `message:main:${selectedThreadId || 'none'}` : `message:lookInto:${lookIntoThread?.verseKey || ''}:${lookIntoThread?.threadId || ''}`;
  // Release 2.2.18 (owner item 20): reading a Verse conversation through Look Into is being in that Verse for the
  // person on the other side, who can't tell the two apart; your persona there shows as active meanwhile.
  usePersonaHeartbeat({
    verseType: activeMode === "lookInto" && lookIntoThread?.threadId ? (lookIntoThread?.verseKey || null) : null,
    verseId: lookIntoThread?.verseId ?? null,
  });
  // An empty draft (no text, reply or files) is never kept, in a DM too: a reply
  // started and cancelled used to leave a saved empty row (list 01 correction).
  const [savedDraft, setSavedDraft, draftRecovery] = useDurableDraft(draftScope, { text: '', reply: null, files: [], selection: 0 },
    { isEmpty: isEmptyMessageDraft });
  const composerText = savedDraft.text || '';
  const composerReply = savedDraft.reply || null;
  const setComposerText = useCallback(value => setSavedDraft(old => ({ ...old, text: typeof value === 'function' ? value(old.text) : value })), [setSavedDraft]);
  const setComposerReply = useCallback(value => setSavedDraft(old => ({ ...old, reply: typeof value === 'function' ? value(old.reply) : value })), [setSavedDraft]);
  // Each DM submission has its own journal entry under its conversation
  // (media-safety contract), so a text never waits for a media send's slot.
  const mainSubmissions = useReliableSubmissions(`message:main:${selectedThreadId || 'none'}`, 'main_message', '/rora/main/messages/send');
  const nativeSubmissions = useReliableSubmissions(`message:native:${lookIntoThread?.verseKey || ''}:${lookIntoThread?.verseId || ''}:${lookIntoThread?.threadId || ''}`, 'native_message', NATIVE_STAGED_ENDPOINT);
  const [nativeLocal, setNativeLocal] = useState({});
  const nativeLocalRef = useRef(nativeLocal); nativeLocalRef.current = nativeLocal;
  const nativeFlights = useRef(new Set());
  const nativeSentFiles = useRef(new Map());
  const nativeRetryPicker = useRef(null);
  const nativeRecoveryActive = useRef(true);
  const rememberNativeFiles = useCallback((target, id, files) => {
    if (!nativeRecoveryActive.current || !id || !files?.length) return;
    const key = nativeRetryKey(target, id);
    nativeSentFiles.current.set(key, files.map(item => item.file));
    while (nativeSentFiles.current.size > 8 || [...nativeSentFiles.current.values()].flat().reduce((sum, file) => sum + file.size, 0) > 64 * 1024 * 1024) {
      nativeSentFiles.current.delete(nativeSentFiles.current.keys().next().value);
    }
  }, []);
  useEffect(() => {
    const files = nativeSentFiles.current;
    nativeRecoveryActive.current = true;
    return () => { nativeRecoveryActive.current = false; files.clear(); nativeRetryPicker.current?.(); };
  }, []);
  useEffect(() => () => nativeRetryPicker.current?.(), [draftScope]);
  useEffect(() => () => { Object.values(nativeLocalRef.current).forEach(local => local.files.forEach(revokeComposerDraft)); }, []);
  useEffect(() => nativeSessionBoundary.onReset(() => {
    Object.values(nativeLocalRef.current).forEach(local => local.files.forEach(revokeComposerDraft));
    setNativeLocal({}); nativeFlights.current.clear();
    nativeSentFiles.current.clear(); nativeRetryPicker.current?.();
  }), []);
  const dropNativeLocal = useCallback(scope => {
    nativeLocalRef.current[scope]?.files.forEach(revokeComposerDraft);
    setNativeLocal(old => { const next = { ...old }; delete next[scope]; return next; });
  }, []);
  const nativeSendLock = useRef(false);
  const draftScopeRef = useRef(draftScope);
  draftScopeRef.current = draftScope;
  useEffect(() => { setLookIntoSending(false); }, [draftScope]);
  const [leftRailTab, setLeftRailTab] = useState(lookIntoReturnMemory ? "lookInto" : "dms");
  const [isTabletMessagesLayout, setIsTabletMessagesLayout] = useState(false);

  const openReportSubject = useCallback((subject) => openReport(subject), [openReport]);

  // A requested browser download or closed native sheet is not evidence that
  // another app actually retained a copy.
  const reportAttachmentSave = useCallback((result) => {
    if (result?.ok && result.outcome !== "sheet_closed") toast.success(`Download requested: ${result.filename}`);
    else if (result?.reason === "cancelled" || result?.outcome === "sheet_closed") return;
    else toast.error("Could not save that file.");
  }, []);

  const reportTextCopy = useCallback((ok) => {
    if (ok) toast.success("Copied");
    else toast.error("Could not copy that.");
  }, []);
  const [tabletRailExpanded, setTabletRailExpanded] = useState(false);
  const [tabletCollapsedRailMode, setTabletCollapsedRailMode] = useState("dms");
  const [tabletLookIntoVerseIndex, setTabletLookIntoVerseIndex] = useState(0);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);

  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [selectedGif, setSelectedGif] = useState(null);
  const [gifAvailability, setGifAvailability] = useState({
    checked: false,
    status: "unknown",
    message: "",
    cooldownUntil: 0,
  });
  const gifAvailabilityRef = useRef({
    checked: false,
    status: "unknown",
    message: "",
    cooldownUntil: 0,
  });

  const [, setUploadPercent] = useState(0);
  const [attachmentsNotice, setAttachmentsNotice] = useState("");
  const [mainUnreadMarkerMessageId, setMainUnreadMarkerMessageId] = useState(null);
  const lookIntoAttachmentAccess = useAttachmentAccess({
    verseId: activeMode === "lookInto" && lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL
      ? Number(lookIntoThread?.verseId) || null
      : null,
  });

  const [realtimeState, setRealtimeState] = useState("off");
  const [realtimeFallback, setRealtimeFallback] = useState(false);
  const [realtimeDetail, setRealtimeDetail] = useState("");
  const [isHidden, setIsHidden] = useState(typeof document !== "undefined" ? document.hidden : false);
  const realtimeEnabled = ["1", "true"].includes(
    String(import.meta.env.VITE_RORA_REALTIME || "").trim().toLowerCase()
  );
  const showDevRealtimeLabel = String(import.meta.env.VITE_MAIN_MESSAGES_SHOW_REALTIME_LABEL || "").trim() === "1";

  const [sharedPostDeepLinkPrompt, setSharedPostDeepLinkPrompt] = useState(null);
  const [sharedPostDeepLinkBusy, setSharedPostDeepLinkBusy] = useState(false);
  const [imageViewer, setImageViewer] = useState(null);
  const [joinVerseModal, setJoinVerseModal] = useState(null);
  const [forwardShareTarget, setForwardShareTarget] = useState(null);

  // Group creation moved out of the rail into a dedicated overlay: it now
  // carries a name, a picture, a description and a member picker, which the
  // three-field inline panel had no room for.
  const [groupCreateOpen, setGroupCreateOpen] = useState(false);
  const [groupManageOpen, setGroupManageOpen] = useState(false);
  const [closeDmConfirmOpen, setCloseDmConfirmOpen] = useState(false);
  const [conversationActionBusy, setConversationActionBusy] = useState(false);
  // Release 2.2.19n (owner, 20 Nov: N16–N21): the phone ⋮'s centred dialogs (Close DM, Mute). Each keeps who it is
  // about while it fades out, after a closed conversation has already left the screen.
  const [conversationDialog, setConversationDialog] = useState(null);
  const [muteBusyDuration, setMuteBusyDuration] = useState(null);
  // The open DM's block relation (GET /settings/blocks/relation/:id): read when the DM opens and after a block, so
  // the composer can say why nothing can be sent instead of failing each send.
  const [dmRelation, setDmRelation] = useState(null);
  const [dmRelationReads, setDmRelationReads] = useState(0);

  // Phase 3 phone stack: thread list <-> active thread. Only consulted while the shell is in phone mode (<600px).
  const [phoneThreadOpen, setPhoneThreadOpen] = useState(() => lookIntoReturnMemory ? location.state?.messageThreadReturn?.phoneThreadOpen === true : threadIdFromUrl() !== null);

  const openImageAttachmentViewer = useCallback((item = {}) => {
    const url = String(item?.url || "").trim();
    if (!url) return;
    setImageViewer({
      url,
      saveSrc: item.saveSrc === undefined ? url : item.saveSrc,
      messageId: item.messageId || null,
      lookInto: item.lookInto === true,
      verseId: item.lookInto === true ? lookIntoThread?.verseId || 0 : null,
      type: item.type || "image",
      loadingOnError: item.loadingOnError === true,
      name: String(item?.name || "attachment").trim() || "attachment",
    });
  }, [lookIntoThread?.verseId]);

  const closeImageAttachmentViewer = useCallback(() => {
    setImageViewer(null);
  }, []);



  useEffect(() => {
    setImageViewer(old => {
      if (!old?.lookInto || !old.messageId) return old;
      const row = lookIntoMessages.find(message => String(message.id || message.messageId) === String(old.messageId));
      if (activeMode !== 'lookInto' || !row) return null;
      const view = String(row.senderSubaccountId) === String(lookIntoSelfSubaccountId) ? senderMediaView(row) : null;
      if (view?.removed || view?.failed) return null;
      return view && view.loadingOnError !== old.loadingOnError ? { ...old, loadingOnError: view.loadingOnError } : old;
    });
  }, [activeMode, lookIntoMessages, lookIntoSelfSubaccountId]);

  useEffect(() => { setImageViewer(null); }, [activeMode, selectedThreadId, lookIntoThread?.verseId, lookIntoThread?.threadId, lookIntoThread?.channelId, user?.id]);

  const closePhoneThread = useCallback(() => {
    const scroller = chatBodyRef.current;
    const key = activeMode === "main"
      ? `main:${selectedThreadId || ""}`
      : `lookInto:${lookIntoThread?.verseKey || ""}:${lookIntoThread?.threadId || ""}`;
    if (scroller && scroller.clientHeight > 0) {
      const positions = phoneReadingPositionsRef.current;
      positions.delete(key);
      positions.set(key, { key, fromBottom: Math.max(0, scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight), anchor: readReadingAnchor(scroller) });
      if (positions.size > 24) positions.delete(positions.keys().next().value);
    }
    setPhoneThreadOpen(false);
  }, [activeMode, selectedThreadId, lookIntoThread]);

  // The conversation as it is now (which one, every loaded page by memory, and
  // the message being read), written into this Messages history entry before
  // leaving it for a profile, a shared Verse post or a Verse preview, so each of
  // them comes back to it rather than to the list (8B W-A: a shared Verse link
  // opened from a DM came back without the conversation or its place).
  const rememberConversationReturn = useCallback(() => {
    const returnToken = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const previousState = location.state && typeof location.state === "object" ? location.state : {};
    const path = `${location.pathname || "/main/messages"}${location.search || ""}${location.hash || ""}`;
    const state = {
      ...previousState,
      messageThreadReturn: {
        token: returnToken,
        mode: activeMode,
        threadId: activeMode === "main" ? selectedThreadId : (lookIntoThread?.threadId || null),
        instanceKey: activeMode === "lookInto" ? (lookIntoThread?.instanceKey || lookIntoThread?.verseKey || "") : "",
        replyTargetSubaccountId: activeMode === "lookInto" ? lookIntoReplyTargetSubaccountId : "",
        phoneThreadOpen: isPhone ? phoneThreadOpen : false,
        scrollFromBottom: (() => {
          const scroller = chatBodyRef.current;
          return scroller ? Math.max(0, Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight)) : 0;
        })(),
        // The message being read and where it sits: the way back can find a
        // longer or shorter list, where a distance alone lands elsewhere.
        scrollAnchor: readReadingAnchor(chatBodyRef.current),
      },
    };
    // The phone's system Back pops history to this entry, so it carries the
    // same snapshot as the profile's own back button and swipe: both return to
    // this conversation, and the next Back closes it to the list (owner, 8B
    // round 2). Already applied here, so it restores only after a remount.
    if (activeMode === "lookInto" && lookIntoThread && !loadingLookIntoThread && !lookIntoThreadError && !lookIntoReturnPending) {
      conversationMemory.rememberLookIntoReturn(user?.id, returnToken, {
        thread: lookIntoThread,
        summaries: lookInto,
        rows: lookIntoMessages,
        selfSubaccountId: lookIntoSelfSubaccountId,
        sinceCursor: lookIntoSinceCursorRef.current,
      });
    }
    restoredThreadIntentRef.current = returnToken;
    navigate(path, { replace: true, state });
    return { path, state };
  }, [activeMode, isPhone, location.hash, location.pathname, location.search, location.state, lookIntoReplyTargetSubaccountId, lookIntoThread, lookInto, lookIntoMessages, lookIntoSelfSubaccountId, loadingLookIntoThread, lookIntoThreadError, lookIntoReturnPending, user?.id, navigate, phoneThreadOpen, selectedThreadId]);

  const openProfileFromConversation = useCallback((userId, username = "") => {
    const { path, state } = rememberConversationReturn();
    const returnTo = { section: "messages", path, state };
    // The thread already names the person: open by username, which the
    // profile's own resolve authorizes, without the pullUser round trip.
    if (username && openProfileByUsername(username, { returnTo })) return Promise.resolve(true);
    return openProfileForUser(userId, { returnTo });
  }, [openProfileByUsername, openProfileForUser, rememberConversationReturn]);
  const call = useCall();
  const { roomStatus, participants: roomParticipants, activeCall, callBusy, callRefused,
    callSession, lkSession, handleVoiceCallClick, handleVideoCallClick, cancelCall,
    configure: configureCall } = call;

  useEffect(() => {
    gifAvailabilityRef.current = gifAvailability;
  }, [gifAvailability]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const syncLayout = () => setIsTabletMessagesLayout(mediaQueryList.matches);

    syncLayout();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }

    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => {
    if (isTabletMessagesLayout) {
      setTabletRailExpanded(false);
      return;
    }
    setTabletActionsOpen(false);
  }, [isTabletMessagesLayout]);

  useEffect(() => {
    if (!tabletActionsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (tabletActionPillRef.current?.contains(target)) return;
      setTabletActionsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletActionsOpen]);

  const formatRealtimeReason = useCallback((reason) => {
    const key = String(reason || "").trim().toLowerCase();
    if (key === "disabled") return "disabled flag: set VITE_RORA_REALTIME=1 and restart dev server";
    if (key === "not_configured") return "missing VITE_BACKEND_URL or VITE_API_BASE_URL in frontend env";
    if (key === "missing_thread_id") return "no active thread selected";
    if (key === "channel_error") return "realtime channel error";
    if (key === "timed_out") return "realtime channel timed out";
    if (key === "closed") return "realtime channel closed";
    if (key === "subscribed") return "gateway stream connected";
    if (key === "connecting" || key === "joining") return "gateway stream connecting...";
    if (!key) return "";
    return key;
  }, []);

  useEffect(() => {
    selectedThreadIdRef.current = selectedThreadId;
  }, [selectedThreadId]);

  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadContacts = useCallback(async (query = "") => {
    try {
      const res = await axios.get("/rora/main/messages/contacts", {
        params: query.trim() ? { q: query.trim() } : {},
      });
      setContacts(res.data?.contacts || []);
    } catch {
      setContacts([]);
    }
  }, []);

  const refreshThreads = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingThreads(true);
    try {
      // With its ETag (list 03 part 2): unchanged, a 304 answers from the kept copy.
      const data = await readThrough(axios, viewerIdRef.current, "messages.threads", "/rora/main/messages/threads");
      const nextThreads = data?.threads || [];
      setThreads(nextThreads);
      const pendingThreadId = String(pendingThreadIdRef.current || "");
      if (pendingThreadId) {
        const matched = nextThreads.find((row) => String(row.id) === pendingThreadId);
        if (matched) {
          setSelectedThreadId(matched.id);
          setActiveMode("main");
          setLeftRailTab("dms");
          pendingThreadIdRef.current = null;
          return;
        }
      }

      const currentSelectedThreadId = selectedThreadIdRef.current;
      if (!currentSelectedThreadId && nextThreads.length > 0) {
        setSelectedThreadId(nextThreads[0].id);
      } else if (
        currentSelectedThreadId &&
        !nextThreads.some((row) => String(row.id) === String(currentSelectedThreadId)) &&
        nextThreads.length > 0
      ) {
        setSelectedThreadId(nextThreads[0].id);
      }
    } catch (error) {
      if (!silent) toast.error(error?.response?.data?.message || "Failed to load threads.");
    } finally {
      if (!silent) setLoadingThreads(false);
    }
  }, []);

  // Only the open conversation's newest full load lands: a slower, older
  // answer, or one for a conversation since left, is dropped (8B, A3).
  const threadLoadRef = useRef({ seq: 0 });
  // When the open Main conversation was last known in sync (opened from
  // memory, or a full or gap read landed): the floor poll counts from here.
  const mainSyncedAtRef = useRef(0);
  const loadThread = useCallback(async (
    threadId,
    {
      before = null,
      appendOlder = false,
      since = null,
      silent = false,
      // A gap read (list 01): one page of the newest messages, merged into
      // what is shown (keptBeforeGapPage), instead of a reread of all of it.
      gap = false,
      // A gap read only the floor poll asked for (nothing rang): the shared
      // posts on screen are read again only when due (sharedPostCache.js).
      floorGap = false,
    } = {}
  ) => {
    if (!threadId) return [];
    const full = !since && !appendOlder;
    const seq = full ? ++threadLoadRef.current.seq : threadLoadRef.current.seq;
    const load = appendOlder ? 0 : threadLoadOrderRef.current.start();
    // A reread of the conversation on screen covers every message it shows, so
    // a doorbell takes away neither "Load older" pages nor the top of a long
    // chat (threadPaging.js; 8B Main closure).
    const reread = full && loadedThreadRef.current === String(threadId);
    const limit = full && !gap ? fullLoadLimit({ reread, shown: loadedRowsRef.current }) : PAGE_SIZE;
    if (!silent) {
      if (appendOlder) setLoadingOlder(true);
      else if (!since) setLoadingThread(true);
      if (!since) {
        setThreadError("");
        setOlderError(false);
      }
    }

    try {
      const res = await axios.get(`/rora/main/messages/threads/${threadId}`, {
        params: {
          limit,
          ...(before ? { before } : {}),
          ...(since ? { since } : {}),
        },
      });
      if (String(threadId) !== String(selectedThreadIdRef.current) || (full && seq !== threadLoadRef.current.seq)) return [];
      // An older page asked for before a full load moved where the loaded
      // history ends would sit above a gap: dropped, and "Load older" asks
      // again from the new end.
      if (appendOlder && before !== olderCursorRef.current) return [];
      const nextMessages = (res.data?.messages || []).map(toMainMessage);
      for (const row of nextMessages) {
        const local = sentMediaRef.current.get(String(row.id));
        const view = senderMediaView(row);
        if (view.removed) setImageViewer(old => String(old?.messageId) === String(row.id) ? null : old);
        else setImageViewer(old => old && String(old.messageId) === String(row.id)
          ? { ...old, loadingOnError: view.loadingOnError } : old);
        if (local && (!local.owned() || view.removed || (!view.loadingOnError && !view.failed))) {
          setImageViewer(old => local.files.some(file => file.previewUrl === old?.url) ? null : old);
          // Its box may still be crossing from the preview (list 01 item 4).
          if (!view.removed && local.owned()) {
            settledPreviewRef.current.set(String(row.id), local.files.map((file) => file.previewUrl || null));
            window.setTimeout(() => settledPreviewRef.current.delete(String(row.id)), 5000);
          }
          window.setTimeout(() => local.files.forEach(revokeComposerDraft), 5000);
          sentMediaRef.current.delete(String(row.id));
        }
      }
      if (!since && !appendOlder) {
        loadedThreadRef.current = String(threadId);
        setLoadedThreadKey(String(threadId));
      }
      const owedSince = full && sinceAfterOpenRef.current.delete(String(threadId));
      if (since) threadLoadOrderRef.current.added(load, nextMessages.map((row) => row.id));
      // A send still on its way, or stopped unconfirmed; any other pending row
      // is left over (see sendQueuesRef).
      const sendLive = (row) => sendQueuesRef.current.has((job) => String(job.optimisticId) === String(row.id))
        || failedSendsRef.current.has(String(row.id));
      // A reread that cannot reach back to everything on screen (beyond the
      // server's 200, or pushed up by new messages) keeps the older rows
      // shown, so loaded history neither vanishes nor jumps (threadPaging.js).
      const shownServerRows = shownRowsRef.current.filter((row) => !row.pending && !row.failed && String(row.threadId ?? threadId) === String(threadId));
      // Refinement list 03 A3: a message that reaches the conversation on
      // screen by a since or gap read (a doorbell, the floor poll, a resync,
      // the list's summary ringing first), not by its realtime insert, enters
      // like one and ends its sender's typing line. Only a few, newer than all
      // shown, on a conversation already on screen (not its opening read).
      if (!appendOlder && (since || reread) && mainConversationVisibleRef.current
        && openedAtRef.current.threadId === String(threadId) && Date.now() - openedAtRef.current.at > 1500) {
        const shownIds = new Set(shownServerRows.map((row) => String(row.id)));
        const newestShown = shownServerRows[shownServerRows.length - 1];
        const after = (a, b) => {
          const ta = Date.parse(a?.createdAt || ""), tb = Date.parse(b?.createdAt || "");
          return ta !== tb ? ta > tb : Number(a?.id) > Number(b?.id);
        };
        const arrivedRows = nextMessages.filter((row) => !shownIds.has(String(row.id)) && (!newestShown || after(row, newestShown)));
        if (arrivedRows.length > 0 && arrivedRows.length <= 3) {
          arrivedRows.forEach((row) => { markEntering(row.id); typingArrivedRef.current?.(row.senderId); });
        }
      }
      const keptOlder = !reread ? []
        : gap ? keptBeforeGapPage(shownServerRows, nextMessages, res.data?.pagination?.hasMore === true) || []
          : olderBeyondReread(shownServerRows, nextMessages);
      setMessages((prev) => (
        since
          ? mergeById([...prev, ...nextMessages])
          : appendOlder
            ? mergeById([...nextMessages, ...prev])
            // A full reload keeps this conversation's messages still on their
            // way (or not sent), which the server cannot know about yet, and
            // what a since load that started after it brought. Those whose
            // rows went while another conversation was open come back from
            // their jobs (owner, 6 Oct: a message that did not go vanished).
            : mergeById([
                ...keptOlder,
                ...nextMessages,
                ...threadLoadOrderRef.current.keepAfterFull(load, prev.filter((row) => !row.pending && !row.failed), nextMessages.map((row) => row.id)),
                ...liveSendRows(liveSendJobs(), threadId),
                ...prev.filter((row) => (row.pending || row.failed) && String(row.threadId) === String(threadId) && sendLive(row)),
              ])
      ));

      // One of ours the conversation had not shown yet: a send waiting for its
      // answer may be it (reconcileSends asks by its operation ID).
      if (!appendOlder && viewerIdRef.current != null) {
        if (ownShownRef.current.threadId !== String(threadId)) ownShownRef.current = { threadId: String(threadId), ids: new Set() };
        const shown = ownShownRef.current.ids;
        const arrived = nextMessages.filter((row) => Number(row.senderId) === Number(viewerIdRef.current) && !shown.has(String(row.id)));
        arrived.forEach((row) => shown.add(String(row.id)));
        if (arrived.length > 0) reconcileSendsRef.current?.(threadId);
      }

      const nextPagination = res.data?.pagination || { hasMore: false, nextBefore: null, limit: PAGE_SIZE };
      // A since answer's hasMore is about newer messages: it leaves "Load
      // older" alone (threadPaging.js). So does a reread that kept older rows:
      // the loaded history still ends where it did.
      if (!since && keptOlder.length === 0) olderCursorRef.current = olderCursorAfter(nextPagination);
      setPagination((prev) => (keptOlder.length > 0 ? prev : pagingAfter(prev, nextPagination, since ? "since" : appendOlder ? "older" : "full")));
      // A full or gap read is what the server has now: the remembered copy is
      // in sync until the next gap (conversationMemory.js).
      if (full) {
        conversationMemory.markSynced(viewerIdRef.current, threadId);
        mainSyncedAtRef.current = Date.now();
      }
      // A gap read: the shared posts on screen are read again (list 02 A1);
      // after the floor poll's alone, only those due (5 min), not every 60 s.
      if (gap) { if (floorGap) checkSharedPostsDue(); else markSharedPostsGap(); }

      const newest = nextMessages[nextMessages.length - 1];
      const nextSince = nextPagination?.nextSince || buildCursor(newest?.createdAt, newest?.id);
      // In request order only: a load that started before the one that last
      // set the cursor knows less, and would move it back past rows on screen.
      if (!appendOlder && (nextSince || (!since && nextMessages.length === 0)) && threadLoadOrderRef.current.mayMoveCursor(load)) {
        mainSinceCursorRef.current = nextSince || null;
      }

      // Marking read is not done here any more: see the read-credit effect below.

      // This conversation joined the stream after this load had begun: what
      // landed in between rang nobody, so fetch what is newer once (an empty
      // conversation has no cursor: reread it).
      if (owedSince) {
        if (mainSinceCursorRef.current) void loadThread(threadId, { since: mainSinceCursorRef.current, silent: true });
        else void rereadOpenConversationRef.current?.("main", threadId);
      }

      if (newest) {
        setThreads((prev) => {
          let changed = false;
          const next = prev.map((row) => {
            if (String(row.id) !== String(threadId)) return row;
            const nextUpdatedAt = newest.createdAt || row.updatedAt;
            const shouldUpdate = (
              String(row?.lastMessage?.id ?? "") !== String(newest.id ?? "") ||
              String(row?.lastMessage?.senderId ?? "") !== String(newest.senderId ?? "") ||
              String(row?.lastMessage?.body ?? "") !== String(newest.body ?? "") ||
              String(row?.lastMessage?.createdAt ?? "") !== String(newest.createdAt ?? "") ||
              String(row?.updatedAt ?? "") !== String(nextUpdatedAt ?? "")
            );
            if (!shouldUpdate) return row;
            changed = true;
            return {
              ...row,
              lastMessage: {
                id: newest.id,
                senderId: newest.senderId,
                body: newest.body,
                attachments: messageMedia(newest),
                meta: newest.meta || {},
                createdAt: newest.createdAt,
              },
              updatedAt: nextUpdatedAt,
            };
          });
          return changed ? next : prev;
        });
      }
      return nextMessages;
    } catch (error) {
      // An older page that did not come leaves the conversation on screen as it
      // was; the note above the list says so and offers to try again. (It used
      // to replace the whole conversation with "Failed to load conversation.")
      if (appendOlder) {
        if (!silent) setOlderError(true);
        return [];
      }
      // A full load superseded on its way speaks for nothing: its answer would
      // have been dropped too.
      if (!since && !silent && (!full || seq === threadLoadRef.current.seq)) {
        setThreadError(error?.response?.data?.message || "Failed to load conversation.");
      }
      return [];
    } finally {
      if (appendOlder) {
        if (!silent) setLoadingOlder(false);
      } else if (full && seq === threadLoadRef.current.seq) {
        // Only the newest full load ends the loading state, silent or not. One
        // superseded on its way (a doorbell's reread started meanwhile) had its
        // answer dropped above; ending the loading state for it showed "No
        // messages yet." until the newer load landed (8B round 3, cold tap).
        setLoadingThread(false);
      }
    }
  }, [markEntering]);

  // Held texts (list 03 part 2): `held.text.changed` rings both held lists
  // below; their background reread is every 60 s while it can ring, 30 s while not.
  useSyncExternalStore(heldTextDoorbell.subscribeLive, heldTextDoorbell.liveVersion, heldTextDoorbell.liveVersion);
  const heldRead = { interval: heldTextDoorbell.live() ? HELD_TEXT_FALLBACK_MS : HELD_TEXT_POLL_MS };
  const heldMessages = useHeldText(user?.id, mainMessageHeldTarget(selectedThreadId),
    activeMode === 'main' && selectedThreadId != null && loadedThreadKey === String(selectedThreadId) && !threadError,
    () => loadThread(selectedThreadId, { before: null, appendOlder: false, since: null, silent: true }), 'messages',
    { query: { surface: 'main_dm' }, read: (data, scope) => mainMessageHeldItems(data, scope, messages) }, heldRead);
  const heldMessagesRef = useRef(heldMessages);
  heldMessagesRef.current = heldMessages;

  // The list poll fires on a fixed interval whether or not the previous
  // request has answered, so a slow answer stacked identical requests behind
  // it. A background poll now skips while a summary request is in flight; an
  // explicit refresh (mount, after a send or read) still starts a new one, and
  // only the newest request's answer is applied, so an older, slower poll can
  // never overwrite a fresher list.
  const lookIntoLoadRef = useRef({ seq: 0, inFlight: 0, lifetime: 0 });
  useEffect(() => () => {
    // Unmount and StrictMode cleanup retire callbacks from that effect lifetime.
    lookIntoLoadRef.current.seq += 1;
    lookIntoLoadRef.current.lifetime += 1;
    lookIntoThreadLoadRef.current.seq += 1;
  }, []);
  const loadLookInto = useCallback(async ({ silent = false, background = false } = {}) => {
    const load = lookIntoLoadRef.current;
    if (background && load.inFlight > 0) return;
    load.seq += 1;
    const seq = load.seq;
    const generation = nativeSessionBoundary.capture();
    const current = () => seq === load.seq && nativeSessionBoundary.current(generation);
    load.inFlight += 1;
    if (!silent) setLoadingLookInto(true);
    try {
      const data = await readThrough(axios, viewerIdRef.current, "messages.lookInto", "/rora/main/messages/look-into");
      if (current() && Array.isArray(data?.summaries)) setLookInto(data.summaries);
    } catch (error) {
      if (current() && [401, 403, 404].includes(error?.response?.status)) setLookInto([]);
    } finally {
      load.inFlight -= 1;
      if (current()) setLoadingLookInto(false);
    }
  }, []);

  const markLookIntoRead = useCallback(async (target) => {
    if (!target?.verseKey || !target?.threadId) return;
    const generation = nativeSessionBoundary.capture(), lifetime = lookIntoLoadRef.current.lifetime;
    try {
      if (isNativeLookIntoTarget(target)) {
        if (target?.capabilities?.canMarkRead !== true) return;
        await markNativeLookIntoRead(axios, target);
      } else {
        await axios.post("/rora/main/messages/look-into/read", {
          verseKey: target.verseKey,
          threadId: target.threadId,
          // Phase 5: instance identity so the backend resolves the subaccount by
          // (user_id, verse_id), never the shared aesthetic_club template key.
          ...(target.verseId ? { verseId: target.verseId } : {}),
        });
      }
      if (!nativeSessionBoundary.current(generation) || lifetime !== lookIntoLoadRef.current.lifetime) return;
      // A list request begun before this acknowledgment still contains unread
      // numbers from before the read; it cannot restore them afterward.
      lookIntoLoadRef.current.seq += 1;
      setLoadingLookInto(false);
      announceMessagesRead();
      setLookInto((prev) => prev.map((summary) => {
        const sameVerse = target.verseId
          ? String(summary.verseId || "") === String(target.verseId)
          : String(summary.verseKey) === String(target.verseKey);
        if (!sameVerse) return summary;
        const nextThreads = (summary.threads || []).map((thread) => (
          String(thread.threadId) === String(target.threadId)
            ? { ...thread, unreadCount: 0 }
            : thread
        ));
        const nextTargets = (summary.targets || []).map((entry) => (
          String(entry.targetId || entry.threadId) === String(target.targetId || target.threadId)
            ? { ...entry, unreadCount: 0 }
            : entry
        ));
        const oldThreadUnread = [
          ...(summary.threads || []),
          ...(summary.targets || []),
        ].find((entry) => (
          String(entry.targetId || entry.threadId) === String(target.targetId || target.threadId)
        ))?.unreadCount || 0;
        const nextUnread = Math.max(0, Number(summary.unreadCount || 0) - Number(oldThreadUnread || 0));
        return {
          ...summary,
          threads: nextThreads,
          targets: nextTargets,
          unreadCount: nextUnread,
          hasUnread: nextUnread > 0,
        };
      }));
    } catch {
      // no-op
    }
  }, []);

  // Look Into conversations kept for the app session (list 02 A6): the key a
  // load just synced, and the key opened from memory (its subscription's own
  // resync reads nothing).
  const lookIntoSyncedRef = useRef("");
  const lookIntoCacheOpenRef = useRef("");
  const loadLookIntoThread = useCallback(async (
    target,
    { since = null, silent = false, markReadOnLoad = false, restoring = false } = {}
  ) => {
    if (!target?.verseKey || !target?.threadId) return [];
    if (target.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) {
      // The shared native comment controller owns this route and its cursors.
      // Polling a flattened first page here would discard loaded reply pages.
      if (silent && !restoring) return workDiscussionReader.current?.refresh(target) || [];
      if (!silent || restoring) {
        lookIntoThreadLoadRef.current.seq += 1;
        setLoadingLookIntoThread(false); setLookIntoThreadError("");
        setLookIntoReturnPending(true);
      }
      return [];
    }
    const load = lookIntoThreadLoadRef.current;
    // A since/poll response cannot replace the opening or return validation.
    if (silent && !restoring && load.fullSeq === load.seq) return [];
    const seq = ++load.seq;
    if (!since && (!silent || restoring)) load.fullSeq = seq;
    const generation = nativeSessionBoundary.capture();
    const current = () => seq === load.seq && nativeSessionBoundary.current(generation)
      && sameLookIntoThread(lookIntoThreadRef.current, target);
    if (!silent && !since) {
      setLoadingLookIntoThread(true);
      setLookIntoThreadError("");
    }
    try {
      if (isNativeLookIntoTarget(target)) {
        const native = await loadNativeLookIntoConversation(axios, target);
        // Left, or another conversation opened, while this was on its way.
        if (!current()) return [];
        const rows = native.messages || [];
        lookIntoSyncedRef.current = lookIntoMemoryKey(target);
        setLookIntoMessages(rows);
        setLookIntoReturnPending(false);
        setLookIntoThreadError("");
        setLookIntoSelfSubaccountId(native.selfSubaccountId || target.selfSubaccountId || target.subaccountId || null);
        lookIntoSinceCursorRef.current = null;
        setLookIntoThread((prev) => ({
          ...(prev || {}),
          ...target,
          nativeCapabilities: native.capabilities || null,
          capabilities: {
            ...(target.capabilities || {}),
            ...(native.capabilities ? {
              canReply: native.capabilities.canReply !== false && native.capabilities.canComment !== false,
            } : {}),
          },
        }));
        if (markReadOnLoad) await markLookIntoRead(target);
        return rows;
      }
      const res = await axios.get("/rora/main/messages/look-into/thread", {
        params: {
          verseKey: target.verseKey,
          threadId: target.threadId,
          // Phase 5: instance identity for self-verse subaccount resolution.
          ...(target.verseId ? { verseId: target.verseId } : {}),
          limit: 50,
          ...(since ? { since } : {}),
        },
      });
      // Left, or another conversation opened, while this was on its way: its
      // rows must not replace that one's, nor reopen this one.
      if (!current()) return [];
      setLookIntoReturnPending(false);
      setLookIntoThreadError("");
      const rows = (res.data?.messages || []).map(toLookIntoMessage);
      // What the server has now: the kept copy is in sync (list 02 A6).
      lookIntoSyncedRef.current = lookIntoMemoryKey(target);
      setLookIntoMessages((prev) => (
        since ? mergeById([...prev, ...rows]) : rows
      ));
      setLookIntoSelfSubaccountId(res.data?.selfSubaccountId || null);
      const nextCursor = res.data?.pagination?.nextCursor || buildCursor(rows[rows.length - 1]?.createdAt, rows[rows.length - 1]?.messageId);
      if (nextCursor) {
        lookIntoSinceCursorRef.current = nextCursor;
      } else if (!since) {
        lookIntoSinceCursorRef.current = null;
      }
      setLookIntoThread((prev) => ({
        ...(prev || {}),
        ...target,
        thread: res.data?.thread || prev?.thread || null,
        enterVerseUrl: res.data?.enterVerseUrl || target.enterVerseUrl || prev?.enterVerseUrl || null,
      }));
      if (markReadOnLoad) {
        await markLookIntoRead(target);
      }
      return rows;
    } catch (error) {
      if (!current()) return [];
      if (restoring || [401, 403, 404].includes(error?.response?.status)) {
        setLookIntoReturnPending(true);
        conversationMemory.forgetLookIntoReturn();
        setLookIntoThreadError(error?.response?.data?.error || "Could not refresh this conversation. Reopen it to retry.");
        // A cached view is not permission to send, or to retain revoked data.
        if ([401, 403, 404].includes(error?.response?.status)) {
          setLookIntoMessages([]);
          conversationMemory.forgetLookInto(viewerIdRef.current, lookIntoMemoryKey(target));
        }
      } else if (!since && !silent) {
        setLookIntoThreadError(error?.response?.data?.error || "Failed to load Look Into thread.");
      }
      return [];
    } finally {
      if (load.fullSeq === seq) load.fullSeq = null;
      if (current()) setLoadingLookIntoThread(false);
    }
  }, [markLookIntoRead]);

  const restoreHubDraft = async ({ text, replyToMessageId }) => {
    if (composerText && composerText.trim() !== text) throw Error('Keep or clear your newer draft before restoring this message.');
    const owned = recoveryOwner(user?.id), startedScope = draftScope;
    const current = () => owned() && draftScopeRef.current === startedScope;
    const stored = await draftRecovery.persist({ ...savedDraft, text, files: [], gifHint: false,
      reply: replyToMessageId ? { mode: 'lookInto', messageId: replyToMessageId } : null });
    if (!stored || !current()) return false;
    setComposerFiles(old => { if (old !== composerFiles) return old; old.forEach(revokeComposerDraft); return []; }); setSelectedGif(null);
    setAttachmentsNotice('Pick attachments again before sending a new message.');
    return true;
  };
  const channelFailure = useChannelFailureRecovery({
    enabled: activeMode === 'lookInto' && (!isPhone || phoneThreadOpen) && !lookIntoReturnPending && !loadingLookIntoThread && !lookIntoThreadError
      && lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL && lookIntoThread?.recipeKey === 'channel_hub',
    account: Number(user?.id), verseId: Number(lookIntoThread?.verseId),
    roomId: Number(lookIntoThread?.roomId), channelId: Number(lookIntoThread?.channelId),
    self: Number(lookIntoSelfSubaccountId),
    restoreDraft: restoreHubDraft,
    refresh: () => loadLookIntoThread(lookIntoThread, { silent: true, markReadOnLoad: false }),
  });

  const lookIntoReviewScope = lookIntoHeldScope(lookIntoThread);
  const heldLookInto = useHeldText(user?.id, lookIntoReviewScope && { ...lookIntoReviewScope, viewKey: lookIntoThread.verseKey },
    activeMode === 'lookInto' && !lookIntoReturnPending,
    () => loadLookIntoThread(lookIntoThread, { silent: true, markReadOnLoad: false }), 'messages',
    { query: { surface: lookIntoHeldScope(lookIntoThread)?.surface }, read: data => lookIntoHeldItems(data, lookIntoThread) }, heldRead);
  const heldLookIntoRef = useRef(heldLookInto);
  heldLookIntoRef.current = heldLookInto;
  useEffect(() => heldTextDoorbell.listen(() => {
    void heldMessagesRef.current?.refresh?.();
    void heldLookIntoRef.current?.refresh?.();
  }), []);

  const receiveWorkDiscussion = useCallback((target, snapshot) => {
    if (!sameLookIntoThread(lookIntoThreadRef.current, target)) return;
    setLookIntoMessages(snapshot.rows);
    setLoadingLookIntoThread(snapshot.loading);
    setLookIntoReturnPending(!snapshot.loaded || snapshot.loading);
    setLookIntoSelfSubaccountId(target.selfSubaccountId || target.subaccountId || null);
    setLookIntoThread(previous => previous?.nativeCapabilities === snapshot.capabilities ? previous : {
      ...previous, nativeCapabilities: snapshot.capabilities,
      capabilities: { ...previous?.capabilities, canReply: snapshot.capabilities.canComment === true || snapshot.capabilities.canReply === true, canSendMedia: false },
    });
  }, []);

  useEffect(() => {
    lookIntoThreadRef.current = lookIntoThread;
  }, [lookIntoThread]);

  useEffect(() => {
    if (!lookIntoReturnMemory) return;
    // Revalidate directly; the summary request must not gate the return paint
    // or add a second serial network wait before the conversation request.
    void loadLookIntoThread(lookIntoReturnMemory.thread, { silent: true, restoring: true });
  }, [lookIntoReturnMemory, loadLookIntoThread]);

  // A thread named in the URL opens on every navigation, not only when this
  // screen mounts. A notification tap or link that arrives while Messages is
  // already showing navigates here without remounting it, and used to leave the
  // conversation list on screen with nothing opened (8B device test, Galaxy A16).
  // Each navigation is handled once (by location.key), so a later re-render never
  // reopens a conversation the person has backed out of.
  const handledThreadLinkKeyRef = useRef(null);
  useEffect(() => {
    if (handledThreadLinkKeyRef.current === location.key) return;
    const firstRun = handledThreadLinkKeyRef.current === null;
    handledThreadLinkKeyRef.current = location.key;
    try {
      const pending = new URLSearchParams(location.search).get("threadId") || sessionStorage.getItem("main.messages.openThreadId");
      if (pending) {
        pendingThreadIdRef.current = pending;
        setPhoneThreadOpen(true);
        sessionStorage.removeItem("main.messages.openThreadId");
        // On mount the first thread-list load consumes the pending id; once
        // mounted, reread the list so the same path selects it.
        if (!firstRun) void refreshThreads({ silent: true });
      }
    } catch {
      // ignore storage failures
    }
  }, [location.key, location.search, refreshThreads]);

  useEffect(() => {
    if (!inboxFocusIntent) return;
    if (String(inboxFocusIntent?.surface || "").toLowerCase() !== "messages") return;

    const focusTarget = inboxFocusIntent?.focusTarget || {};
    const navTarget = inboxFocusIntent?.navTarget || {};
    const threadId = firstTextId(
      String(focusTarget?.entityType || "").toLowerCase() === "thread" ? focusTarget?.entityId : null,
      navTarget?.threadId,
      navTarget?.thread_id
    );
    if (threadId) {
      pendingThreadIdRef.current = threadId;
      setPhoneThreadOpen(true);
      setSelectedThreadId(threadId);
      setActiveMode("main");
      setLeftRailTab("dms");
      try {
        sessionStorage.setItem("main.messages.openThreadId", threadId);
      } catch {
        // ignore storage failures
      }
    }
    clearInboxFocusIntent();
  }, [clearInboxFocusIntent, inboxFocusIntent]);

  useEffect(() => {
    loadMetadata();
    // A remembered list is already on screen: refresh it without a spinner.
    refreshThreads({ silent: Boolean(conversationMemory.threads(user?.id)) });
    loadContacts("");
    loadLookInto({ silent: Boolean(lookIntoReturnMemory) });
    // The account is fixed for this mount (a switch remounts the shell).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadContacts, loadLookInto, loadMetadata, refreshThreads, lookIntoReturnMemory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContacts(contactQuery);
    }, 240);
    return () => clearTimeout(timer);
  }, [contactQuery, loadContacts]);

  // A conversation seen recently opens on its remembered messages, before the
  // first paint, while the load below refreshes them without a spinner. The
  // one open last comes back whole (conversationMemory.js): every page "Load
  // older" brought, where it asks from next, and the since cursor. Coming back
  // from a profile opened in it found only its newest 40 messages, refreshed
  // by a one-page load, so the older pages and the place being read were gone
  // (iPhone, 8B Main closure). Its load is now a reread of everything shown
  // (threadPaging.js), which takes no page away.
  const rememberedThreadRef = useRef(null);
  // The conversation just opened from memory, and whether it was in sync
  // (`fresh`: opened with no read) or after a gap (one newest page is read).
  const cacheOpenRef = useRef(null);
  // Rereads skip a conversation that is not on screen and mark it here; it is
  // reread once when it is back (see rereadOpenConversation).
  const mainConversationVisibleRef = useRef(false);
  const staleMainThreadRef = useRef(null);
  const lookIntoConversationVisibleRef = useRef(false);
  const staleLookIntoThreadRef = useRef(null);
  useLayoutEffect(() => {
    rememberedThreadRef.current = null;
    cacheOpenRef.current = null;
    openedAtRef.current = { threadId: activeMode === "main" && selectedThreadId ? String(selectedThreadId) : "", at: Date.now() };
    if (activeMode !== "main" || !selectedThreadId) return;
    // Its messages kept "Not sent" from an earlier visit or session.
    adoptUnsentSendsRef.current?.(selectedThreadId);
    if (loadedThreadRef.current === String(selectedThreadId)) {
      // Still on screen (back from the other tab): in sync, nothing is read.
      const kept = conversationMemory.conversation(user?.id, selectedThreadId);
      const summary = (threadsRef.current || []).find((row) => String(row?.id) === String(selectedThreadId));
      cacheOpenRef.current = { threadId: String(selectedThreadId),
        fresh: Boolean(kept?.current) && !summaryAhead(summary, shownRowsRef.current) };
      return;
    }
    const memory = conversationMemory.conversation(user?.id, selectedThreadId);
    const remembered = memory?.rows;
    if (!remembered?.length) {
      // Its opening load starts in an effect, after the first paint: until
      // then it is loading, never "No messages yet." (8B round 3, a cold
      // open). That load, or a newer full load superseding it, ends it.
      setLoadingThread(true);
      return;
    }
    rememberedThreadRef.current = String(selectedThreadId);
    // Memory keeps the server's rows only: its sends on their way or stopped
    // come back with them, in the same render, so they are not taken for new
    // messages of ours (useMessageScroll would pull the view down to them).
    setMessages(mergeById([...remembered, ...liveSendRows(liveSendJobs(), selectedThreadId)]));
    // Where it was read last (list 01: messages, cursors and scroll), unless a
    // detour back to it already carries its own place.
    if (memory.scroll && scrollRestoreRef.current?.key !== `main:${selectedThreadId}`) {
      scrollRestoreRef.current = { key: `main:${selectedThreadId}`, ...memory.scroll };
    }
    if (memory.paging) {
      // Back whole: `messages` holds this conversation as its loads left it,
      // so the load below rereads all of it, "Load older" asks from where the
      // loaded history ends, and since loads go on from its newest message.
      loadedThreadRef.current = String(selectedThreadId);
      loadedRowsRef.current = remembered.length;
      shownRowsRef.current = remembered;
      olderCursorRef.current = olderCursorAfter(memory.paging.pagination);
      mainSinceCursorRef.current = memory.paging.sinceCursor;
      if (memory.paging.pagination) setPagination(memory.paging.pagination);
      // Release 2.2.19q (list 01): reopening a chat does not reload it. In
      // sync since its last read, and the list names no newer message than it
      // holds: shown as it is, with no read at all (realtime brings what is
      // new). Otherwise a gap: one page of the newest messages, merged in.
      const summary = (threadsRef.current || []).find((row) => String(row?.id) === String(selectedThreadId));
      cacheOpenRef.current = { threadId: String(selectedThreadId),
        fresh: memory.current && !summaryAhead(summary, remembered) };
      if (cacheOpenRef.current.fresh) setLoadedThreadKey(String(selectedThreadId));
    }
    // The account is fixed for this mount (a switch remounts the shell).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMode, selectedThreadId]);
  useEffect(() => {
    loadedRowsRef.current = messages.reduce((count, row) => (row.pending || row.failed ? count : count + 1), 0);
    shownRowsRef.current = messages;
    if (activeMode !== "main" || !selectedThreadId) return;
    if (loadedThreadRef.current !== String(selectedThreadId)) return;
    conversationMemory.rememberConversation(user?.id, selectedThreadId, messages, {
      pagination,
      sinceCursor: mainSinceCursorRef.current,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, pagination]);
  // The open Look Into conversation as shown, kept for a reopen (list 02 A6);
  // in sync when a load of it just landed.
  useEffect(() => {
    if (activeMode !== "lookInto" || !lookIntoThread || lookIntoReturnPending || lookIntoThreadError) return;
    if (lookIntoThread.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) return;
    const key = lookIntoMemoryKey(lookIntoThread);
    if (!key) return;
    const synced = lookIntoSyncedRef.current === key;
    if (synced) lookIntoSyncedRef.current = "";
    conversationMemory.rememberLookInto(user?.id, key, lookIntoMessages, {
      selfSubaccountId: lookIntoSelfSubaccountId,
      sinceCursor: lookIntoSinceCursorRef.current,
      thread: {
        thread: lookIntoThread.thread || null,
        enterVerseUrl: lookIntoThread.enterVerseUrl || null,
        nativeCapabilities: lookIntoThread.nativeCapabilities || null,
      },
    }, { synced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookIntoMessages, lookIntoThread, lookIntoReturnPending, lookIntoThreadError, lookIntoSelfSubaccountId]);
  // A send's row as last shown travels with its job (liveSendRows): what a
  // row came to show here (its place after a post, its stop) goes with it.
  useEffect(() => {
    const jobs = liveSendJobs();
    if (jobs.length === 0) return;
    for (const row of messages) {
      if (!row?.pending && !row?.failed) continue;
      for (const job of jobs) if (String(job.optimisticId) === String(row.id)) job.row = row;
    }
  }, [messages]);
  useEffect(() => {
    if (!loadingThreads && threads.length) conversationMemory.rememberThreads(user?.id, threads);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threads, loadingThreads]);

  useEffect(() => {
    if (activeMode !== "main") return;
    if (!selectedThreadId) return;
    const summary = (threadsRef.current || []).find((row) => String(row?.id) === String(selectedThreadId));
    const unreadCount = Number(summary?.unreadCount || 0);
    let cancelled = false;
    // Quiet when its messages are already on screen: remembered, or still held.
    const held = loadedThreadRef.current === String(selectedThreadId);
    const quiet = held || rememberedThreadRef.current === String(selectedThreadId);
    // Opened from memory (list 01): in sync, nothing is read; after a gap,
    // one page of the newest messages is.
    const cacheOpen = cacheOpenRef.current?.threadId === String(selectedThreadId) ? cacheOpenRef.current : null;
    if (cacheOpen?.fresh) {
      mainSyncedAtRef.current = Date.now();
      if (staleMainThreadRef.current === String(selectedThreadId)) staleMainThreadRef.current = null;
      setLoadingThread(false);
      setMainUnreadMarkerMessageId(null);
      return undefined;
    }
    // This full load supersedes a reread owed to it.
    if (staleMainThreadRef.current === String(selectedThreadId)) staleMainThreadRef.current = null;
    threadLoadOrderRef.current.reset();
    // "Load older" still holds the last conversation's cursor until this load
    // lands. A conversation `messages` still holds (back whole) keeps its own.
    if (!held) olderCursorRef.current = null;
    loadThread(selectedThreadId, { before: null, appendOlder: false, since: null, silent: quiet, gap: Boolean(cacheOpen) }).then((rows) => {
      if (cancelled) return;
      if (unreadCount > 0 && rows.length > 0) {
        const idx = Math.max(0, rows.length - unreadCount);
        setMainUnreadMarkerMessageId(rows[idx]?.id || null);
      } else {
        setMainUnreadMarkerMessageId(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeMode, selectedThreadId, loadThread]);

  useEffect(() => {
    composerDraftsRef.current = composerFiles;
  }, [composerFiles]);

  useEffect(() => (
    () => {
      composerDraftsRef.current.forEach(revokeComposerDraft);
    }
  ), []);

  const activeConversationKey = useMemo(() => {
    if (activeMode === "main") return `main:${selectedThreadId || ""}`;
    return `lookInto:${lookIntoThread?.verseKey || ""}:${lookIntoThread?.threadId || ""}`;
  }, [activeMode, selectedThreadId, lookIntoThread?.verseKey, lookIntoThread?.threadId]);
  useEffect(() => {
    const field = composerInputRef.current;
    if (field && Number.isInteger(savedDraft.selection)) field.setSelectionRange(savedDraft.selection, savedDraft.selection);
  }, [draftScope]); // eslint-disable-line react-hooks/exhaustive-deps
  // The conversation as shown: a send's server copy is not shown beside its
  // pending row, which stands for it until the send is settled by ID (W-A on
  // the A16: a lost or late answer showed both for about 0.9 s; sendCopies.js).
  // (Every settle also changes `messages`, so the settled ids are current here.)
  const shownMessages = useMemo(() => withoutSendCopies(messages, user?.id, { settled: settledSendIdsRef.current }), [messages, user?.id]);
  const arrivalRows = useMemo(() => messageArrivalRows(activeMode === 'main' ? shownMessages : lookIntoMessages,
    activeMode === 'main' ? { mainUserId: user?.id } : { subaccountId: lookIntoSelfSubaccountId || lookIntoThread?.subaccountId }),
  [activeMode, shownMessages, lookIntoMessages, user?.id, lookIntoSelfSubaccountId, lookIntoThread?.subaccountId]);
  const activeMessageCount = activeMode === "main" ? shownMessages.length : lookIntoMessages.length;
  const activeThreadLoading = activeMode === "main" ? loadingThread : loadingLookIntoThread;
  const lastActiveMessage = activeMode === "main" ? shownMessages[shownMessages.length - 1] : lookIntoMessages[lookIntoMessages.length - 1];
  // loadOlderMessages is defined further down (it needs the composer's state);
  // the hook reaches it through this ref.
  const loadOlderRef = useRef(null);
  const askOlderPage = useCallback(() => (loadOlderRef.current ? loadOlderRef.current() : false), []);
  const { bottomRef, awayFromBottom, newMessageCount, jumpToBottom, loadOlder: askForOlderPage } = useMessageScroll({
    scrollerRef: chatBodyRef,
    accountKey: user?.id,
    arrivalRows,
    restoreRef: scrollRestoreRef,
    conversationKey: activeConversationKey,
    // The list renders only once its thread has loaded, and on a phone only while
    // the conversation panel is open; both loading flags change only on full
    // loads, never on silent refreshes.
    ready: lookIntoReturnMounted && !activeThreadLoading && (!isPhone || phoneThreadOpen),
    messageCount: activeMessageCount,
    // A message just sent from here always brings the view down to it. Only a
    // new newest message can be one: "Load older" and a restored list leave it.
    lastMessageKey: lastActiveMessage ? String(lastActiveMessage.id ?? lastActiveMessage.messageId ?? "") : null,
    lastMessageMine: Boolean(lastActiveMessage?.pending)
      || (activeMode === "main" && String(lastActiveMessage?.senderId || "") === String(user?.id || "")),
    // Older history loads by itself near the top (owner, 2026-10-05: no
    // "Load older" button); after a failed page only "Try again" asks again.
    canLoadOlder: activeMode === "main" && Boolean(pagination?.hasMore && pagination?.nextBefore) && !loadingOlder && !olderError,
    loadingOlder: activeMode === "main" && loadingOlder,
    onReachTop: askOlderPage,
  });

  // Where each Main conversation is scrolled, kept with its messages for the
  // app session (list 01), so reopening it lands where it was read.
  useEffect(() => {
    const scroller = chatBodyRef.current;
    if (activeMode !== "main" || !selectedThreadId || loadedThreadKey !== String(selectedThreadId) || !scroller) return undefined;
    const threadId = selectedThreadId;
    let timer = 0;
    const save = () => {
      timer = 0;
      if (!scroller.clientHeight) return;
      conversationMemory.rememberScroll(user?.id, threadId, {
        fromBottom: Math.max(0, Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight)),
        anchor: readReadingAnchor(scroller),
      });
    };
    const onScroll = () => { window.clearTimeout(timer); timer = window.setTimeout(save, 150); };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      if (timer) { window.clearTimeout(timer); save(); }
    };
  }, [activeMode, selectedThreadId, loadedThreadKey, phoneThreadOpen, user?.id]);

  // Read is credited here: once per newest message, and only while that
  // conversation is on screen. It used to ride on every full thread load, but
  // marking read rings the thread-changed doorbell for every seat, this one
  // included, and the realtime handler answers a doorbell with a silent full
  // reload. Each reload re-posted read, which rang the doorbell again: about
  // five requests a second per open conversation, until the API answered 503
  // (8B device test, 2026-10-01). It also marked messages read on a phone
  // showing only the conversation list, which suppressed their notifications.
  // Only what someone else sent counts: a message sent from here is not news
  // to its sender, and crediting it rang every seat's doorbell twice per send
  // (once for the greyed copy, once when it settled).
  const newestMainMessageId = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const row = messages[index];
      if (row?.pending || row?.failed || String(row?.senderId ?? "") === String(user?.id ?? "")) continue;
      return String(row?.id ?? "");
    }
    return "";
  }, [messages, user?.id]);
  const mainConversationVisible = activeMode === "main" && Boolean(selectedThreadId)
    && !isHidden && (!isPhone || phoneThreadOpen);
  const mainConversationOnScreen = mainConversationVisible && !loadingThread;
  // Who is typing in the open Main conversation, and our own typing (list 01 item 6).
  const threadTyping = useThreadTyping({
    threadId: activeMode === "main" ? selectedThreadId : null,
    enabled: mainConversationVisible,
    selfId: user?.id,
    draft: composerText,
    http: axios,
  });
  typingArrivedRef.current = threadTyping.arrived;
  useLayoutEffect(() => {
    if (!mainConversationVisible) return undefined;
    return activeMainConversation.claim(selectedThreadId);
  }, [mainConversationVisible, selectedThreadId]);
  // A Look Into conversation on screen: the same test (8B round 3: a Verse DM
  // closed on the phone was reread in full on every doorbell).
  const lookIntoConversationVisible = activeMode === "lookInto" && Boolean(lookIntoThread?.threadId)
    && !isHidden && (!isPhone || phoneThreadOpen);
  useEffect(() => {
    if (!mainConversationOnScreen || !newestMainMessageId) return;
    const threadKey = String(selectedThreadId);
    if (loadedThreadKey !== threadKey) return;
    const previousCredit = readCreditRef.current.get(threadKey);
    if (previousCredit === newestMainMessageId) return;
    readCreditRef.current.set(threadKey, newestMainMessageId);
    // Only a read past an earlier credit from this view can be expected to
    // move the read mark, which is what makes the server ring this view again;
    // a first credit after opening may move nothing and ring nobody. Even
    // then another device may have read first: the read's answer settles it.
    if (previousCredit) ownReadEchoRef.current.expect(threadKey);
    axios.post(`/rora/main/messages/threads/${threadKey}/read`).then((res) => {
      // A doorbell has no kind, so a folded one is only our echo if the
      // server says this read moved the mark (`changed`). Otherwise it may
      // have been an edit or a delete: reread (ownReadEcho.js).
      if (ownReadEchoRef.current.settle(threadKey, res?.data?.changed === true)) void rereadOpenConversationRef.current?.("main", threadKey);
      // Its notification goes at once and the iPhone badge follows; so does
      // the Messages badge, which no doorbell would update for our own read.
      void conversationRead(threadKey);
      announceMessagesRead();
      setThreads((prev) => {
        let changed = false;
        const next = prev.map((row) => {
          if (String(row.id) !== threadKey || Number(row.unreadCount || 0) === 0) return row;
          changed = true;
          return { ...row, unreadCount: 0 };
        });
        return changed ? next : prev;
      });
    }).catch(() => {
      if (ownReadEchoRef.current.cancel(threadKey)) void rereadOpenConversationRef.current?.("main", threadKey);
      // Not credited, so a later reload or reopen tries again.
      if (readCreditRef.current.get(threadKey) === newestMainMessageId) readCreditRef.current.delete(threadKey);
    });
  }, [loadedThreadKey, mainConversationOnScreen, selectedThreadId, newestMainMessageId]);

  // The same on-screen test tells the phone which conversation is open, so a
  // push for it shows nothing while the app is in front (contract v2 §7).
  useEffect(() => {
    if (!mainConversationOnScreen || !selectedThreadId) return undefined;
    void setActiveThread(selectedThreadId);
    return () => { void setActiveThread(null); };
  }, [mainConversationOnScreen, selectedThreadId]);

  const syncComposerHeight = useCallback(() => {
    const field = composerInputRef.current;
    if (!field) return;
    field.style.height = `${COMPOSER_MIN_HEIGHT}px`;
    const next = Math.min(field.scrollHeight, COMPOSER_MAX_HEIGHT);
    field.style.height = `${Math.max(COMPOSER_MIN_HEIGHT, next)}px`;
    field.style.overflowY = field.scrollHeight > COMPOSER_MAX_HEIGHT ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    syncComposerHeight();
  }, [composerText, activeConversationKey, syncComposerHeight]);

  useEffect(() => {
    setSelectedGif(null);
    setGifPickerOpen(false);
    setUploadPercent(0);
    setAttachmentsNotice("");
    setEditingMessageId(null);
    setMessageEditDraft("");
    setDeleteConfirmMessageId(null);
    setMutatingMessageId(null);
    setComposerFiles((prev) => {
      prev.forEach(revokeComposerDraft);
      return [];
    });
  }, [activeConversationKey, activeMode]);
  useEffect(() => {
    // Look Into's open/restore path owns its target. A phone retains that
    // selection while the other tab's conversation is active.
    if (!isPhone && activeMode !== "lookInto") setLookIntoReplyTargetSubaccountId("");
  }, [activeMode, isPhone]);

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const lastListPollAtRef = useRef(0);
  const lastActivePollAtRef = useRef(0);
  // Decided per tick from the TRANSPORT, as ProfileActivityBar does: a topic
  // added to an already-open stream reports no SUBSCRIBED until the next
  // resync. A refused or closed thread topic sets realtimeState to "off", and a
  // dropped stream stops reading "open", so either restores the full cadence.
  const realtimeLive = () => realtimeEnabled && realtimeStatus().status === "open";

  // One list refresh per burst: the messages.unread doorbell and every reread
  // of the open conversation ask for it, and it runs 400 ms after the last ask.
  // List 04 item 2: an ask from the open conversation's floor read alone
  // (FLOOR_LIST_REFRESH) is skipped while the list's own 60 s floor covers it
  // (when the two floors met, the pair was read twice within 2 s); any other
  // ask reads (idleReaders.listRefreshNeeded).
  const listRefreshTimerRef = useRef(null);
  const listRefreshMustRef = useRef(false);
  const scheduleListRefresh = useCallback((reason) => {
    if (reason !== FLOOR_LIST_REFRESH) listRefreshMustRef.current = true;
    clearTimeout(listRefreshTimerRef.current);
    listRefreshTimerRef.current = setTimeout(() => {
      const floorOnly = !listRefreshMustRef.current;
      listRefreshMustRef.current = false;
      if (!listRefreshNeeded({ floorOnly, lastListReadAt: lastListPollAtRef.current, now: Date.now() })) return;
      lastListPollAtRef.current = Date.now();
      refreshThreads({ silent: true });
      loadLookInto({ silent: true });
    }, 400);
  }, [loadLookInto, refreshThreads]);
  useEffect(() => () => clearTimeout(listRefreshTimerRef.current), []);

  useEffect(() => {
    if (!realtimeEnabled) return undefined;
    // The dock badge already holds this topic, so this adds a handler, not a
    // server subscription. Rung on message inserts only, so it cannot echo
    // read-state changes back (D4).
    const sub = subscribeToMessageSignals({ onSignal: scheduleListRefresh });
    return () => sub.unsubscribe();
  }, [realtimeEnabled, scheduleListRefresh]);

  usePollingLoop(
    () => {
      if (realtimeLive() && Date.now() - lastListPollAtRef.current < REALTIME_FLOOR_POLL_MS) return;
      lastListPollAtRef.current = Date.now();
      refreshThreads({ silent: true });
      loadLookInto({ silent: true, background: true });
    },
    {
      enabled: true,
      visibleMs: LIST_POLL_MS,
      hiddenMs: BG_POLL_MS,
    }
  );

  usePollingLoop(
    () => {
      if (realtimeLive() && realtimeState !== "off"
        && Date.now() - Math.max(lastActivePollAtRef.current, activeMode === "main" ? mainSyncedAtRef.current : 0) < REALTIME_FLOOR_POLL_MS) return;
      lastActivePollAtRef.current = Date.now();

      if (activeMode === "main" && selectedThreadId) {
        // Realtime live: this is the floor poll, a gap (list 01): its newest
        // page, which also keeps edits, deletes and removals right.
        if (realtimeLive() && realtimeState !== "off") {
          if (loadedThreadRef.current === String(selectedThreadId)) void gapReadOpenConversationRef.current?.(selectedThreadId, { floor: true });
          return;
        }
        if (!mainSinceCursorRef.current) return;
        loadThread(selectedThreadId, {
          since: mainSinceCursorRef.current,
          silent: true,
        });
        return;
      }

      if (activeMode === "lookInto" && lookIntoThread?.threadId && lookIntoThread?.verseKey) {
        if (isNativeLookIntoTarget(lookIntoThread)) {
          loadLookIntoThread(lookIntoThread, { silent: true });
          return;
        }
        if (!lookIntoSinceCursorRef.current) return;
        loadLookIntoThread(lookIntoThread, {
          since: lookIntoSinceCursorRef.current,
          silent: true,
        });
      }
    },
    {
      enabled: (activeMode === "main" && !!selectedThreadId) || (activeMode === "lookInto" && !!lookIntoThread?.threadId),
      visibleMs: ACTIVE_POLL_MS,
      hiddenMs: BG_POLL_MS,
    }
  );

  useEffect(() => {
    if (activeMode !== "lookInto" || !lookIntoThread?.threadId) return;
    const onFocus = () => {
      markLookIntoRead(lookIntoThread);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [activeMode, lookIntoThread, markLookIntoRead]);

  const preflightGifProvider = useCallback(async () => {
    const snapshot = gifAvailabilityRef.current;
    const now = Date.now();
    if (snapshot.status === "ready") return true;
    if (snapshot.status === "unavailable") return false;
    if (snapshot.status === "cooldown" && Number(snapshot.cooldownUntil || 0) > now) {
      return false;
    }

    try {
      await fetchGifTrending({
        limit: 1,
        rating: "pg",
        media: "gif",
      });
      setGifAvailability({
        checked: true,
        status: "ready",
        message: "",
        cooldownUntil: 0,
      });
      return true;
    } catch (error) {
      const mapped = mapGifProviderError(error, "GIF search failed.");
      if (mapped.code === "provider_not_configured" || mapped.code === "provider_disabled") {
        setGifAvailability({
          checked: true,
          status: "unavailable",
          message: "GIFs unavailable right now.",
          cooldownUntil: 0,
        });
        return false;
      }
      if (mapped.code === "rate_limited") {
        const cooldownMs = Number(mapped.cooldownMs || 10_000);
        setGifAvailability({
          checked: true,
          status: "cooldown",
          message: "Slow down.",
          cooldownUntil: Date.now() + cooldownMs,
        });
        return false;
      }
      setGifAvailability((prev) => ({
        ...prev,
        checked: true,
        status: prev.status === "ready" ? "ready" : "unknown",
        message: mapped.message || "GIF search failed.",
      }));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!gifPickerOpen) return;
    void preflightGifProvider();
  }, [gifPickerOpen, preflightGifProvider]);

  useEffect(() => {
    if (gifAvailability.status !== "cooldown") return;
    const remaining = Number(gifAvailability.cooldownUntil || 0) - Date.now();
    if (remaining <= 0) {
      setGifAvailability((prev) => (
        prev.status === "cooldown"
          ? { ...prev, status: "unknown", message: "", cooldownUntil: 0 }
          : prev
      ));
      return;
    }
    const timer = setTimeout(() => {
      setGifAvailability((prev) => (
        prev.status === "cooldown"
          ? { ...prev, status: "unknown", message: "", cooldownUntil: 0 }
          : prev
      ));
    }, remaining);
    return () => clearTimeout(timer);
  }, [gifAvailability.cooldownUntil, gifAvailability.status]);

  // Doorbells for the open conversation (an edit, a read marker, a resync) each
  // asked for a full reread: one incoming DM rang six and made five full loads
  // at once (8B, A3). A burst now gathers for 200 ms, then shares one reread in
  // flight and at most one after it, per account and conversation, and asks
  // for one list refresh. A Main conversation that is not on screen (behind
  // the phone's list, or the app in the background) is not reread at all: it
  // is marked, and reread once when it is back (8B server trace: DM 164 made
  // four full loads of a conversation behind the list).
  const rereadsRef = useRef(null);
  if (!rereadsRef.current) rereadsRef.current = createCoalescedRuns({ leadingMs: 200 });
  const rereadOpenConversation = useCallback((mode, threadId) => (
    rereadsRef.current(`${user?.id || ""}:${mode}:${threadId}`, async () => {
      if (mode === "main") {
        if (String(threadId) !== String(selectedThreadIdRef.current)) return false;
        if (!mainConversationVisibleRef.current) {
          staleMainThreadRef.current = String(threadId);
          return false;
        }
        await loadThread(threadId, { silent: true });
        scheduleListRefresh();
        return true;
      }
      const target = lookIntoThreadRef.current;
      if (!target?.verseKey || String(target.threadId) !== String(threadId)) return false;
      if (!lookIntoConversationVisibleRef.current) {
        staleLookIntoThreadRef.current = String(threadId);
        return false;
      }
      await loadLookIntoThread(target, { silent: true });
      scheduleListRefresh();
      return true;
    }).catch(() => {
      // The polling floor and the next doorbell recover a failed reread.
    })
  ), [loadLookIntoThread, loadThread, scheduleListRefresh, user?.id]);
  rereadOpenConversationRef.current = rereadOpenConversation;

  // A gap in the open Main conversation (list 01: a realtime resync, the app
  // resuming, the floor poll, a doorbell while it was off screen, or the list
  // naming a newer message): one page of the newest messages, merged into what
  // is shown, never a reread of everything. Off screen, it waits until shown.
  const staleMainGapRef = useRef(null);
  // Whether a gap read asked for since the last one ran must read (a message
  // the list or a doorbell names), or may be skipped when just synced (a
  // resume or the stream's reconnect). A coalesced run reads the strongest ask.
  const gapReadMustRef = useRef(false);
  // Whether anything but the floor poll asked (then the shared posts shown are
  // read again; after the floor poll alone, only those due).
  const gapPostsRef = useRef(false);
  const gapReadOpenConversation = useCallback((threadId, { resync = false, floor = false } = {}) => {
    if (!resync) gapReadMustRef.current = true;
    if (!floor) gapPostsRef.current = true;
    return rereadsRef.current(`${user?.id || ""}:main-gap:${threadId}`, async () => {
      if (String(threadId) !== String(selectedThreadIdRef.current)) return false;
      if (!mainConversationVisibleRef.current) {
        staleMainGapRef.current = String(threadId);
        return false;
      }
      const must = gapReadMustRef.current;
      gapReadMustRef.current = false;
      const posts = gapPostsRef.current;
      gapPostsRef.current = false;
      // A resume and the stream's reconnect are one gap (list 02 A8a): read
      // less than 2 s ago, it is in sync, and a second read would bring nothing.
      if (!must && Date.now() - mainSyncedAtRef.current < GAP_READ_SETTLED_MS) {
        conversationMemory.markSynced(viewerIdRef.current, threadId);
        return true;
      }
      await loadThread(threadId, { silent: true, gap: true, floorGap: !posts });
      scheduleListRefresh(posts ? undefined : FLOOR_LIST_REFRESH);
      return true;
    }).catch(() => {
      // The polling floor and the next doorbell recover a failed gap read.
    });
  }, [loadThread, scheduleListRefresh, user?.id]);
  gapReadOpenConversationRef.current = gapReadOpenConversation;

  useEffect(() => {
    lookIntoConversationVisibleRef.current = lookIntoConversationVisible;
    if (!lookIntoConversationVisible) return;
    const threadKey = String(lookIntoThread?.threadId || "");
    if (!threadKey || staleLookIntoThreadRef.current !== threadKey) return;
    staleLookIntoThreadRef.current = null;
    void rereadOpenConversation("lookInto", threadKey);
  }, [lookIntoConversationVisible, lookIntoThread?.threadId, rereadOpenConversation]);

  useEffect(() => {
    const wasVisible = mainConversationVisibleRef.current;
    mainConversationVisibleRef.current = mainConversationVisible;
    if (!mainConversationVisible) return;
    const threadKey = String(selectedThreadId);
    // Back on screen (a phone reopen): its catch-up read is history too.
    if (!wasVisible) openedAtRef.current = { threadId: threadKey, at: Date.now() };
    if (staleMainThreadRef.current !== threadKey && staleMainGapRef.current !== threadKey) return;
    staleMainThreadRef.current = null;
    staleMainGapRef.current = null;
    // What rang while it was off screen is a gap (list 01): one newest page.
    void gapReadOpenConversation(threadKey);
  }, [mainConversationVisible, gapReadOpenConversation, selectedThreadId]);

  // The app back from the background is a gap (list 01): every remembered
  // conversation may have missed events, and the open one reads its newest page.
  const wasHiddenRef = useRef(isHidden);
  useEffect(() => {
    const resumed = wasHiddenRef.current && !isHidden;
    wasHiddenRef.current = isHidden;
    if (!resumed) return;
    conversationMemory.markGap(user?.id);
    if (activeMode === "main" && selectedThreadId && loadedThreadRef.current === String(selectedThreadId)) {
      void gapReadOpenConversation(selectedThreadId, { resync: true });
    }
  }, [isHidden, activeMode, selectedThreadId, gapReadOpenConversation, user?.id]);

  // The list names a newer message than the open conversation shows (it rang
  // before this conversation joined the stream, or was missed): a gap.
  const selectedSummaryLastId = useMemo(() => {
    const summary = threads.find((row) => String(row?.id) === String(selectedThreadId));
    return summary?.lastMessage?.id != null ? String(summary.lastMessage.id) : "";
  }, [threads, selectedThreadId]);
  const summaryGapAskedRef = useRef("");
  useEffect(() => {
    if (activeMode !== "main" || !selectedThreadId || !selectedSummaryLastId) return;
    if (loadedThreadKey !== String(selectedThreadId) || loadingThread) return;
    const summary = (threadsRef.current || []).find((row) => String(row?.id) === String(selectedThreadId));
    if (!summaryAhead(summary, shownRowsRef.current)) return;
    const asked = `${selectedThreadId}:${selectedSummaryLastId}`;
    if (summaryGapAskedRef.current === asked) return;
    summaryGapAskedRef.current = asked;
    void gapReadOpenConversation(selectedThreadId);
  }, [activeMode, selectedThreadId, selectedSummaryLastId, loadedThreadKey, loadingThread, gapReadOpenConversation]);

  useEffect(() => {
    if (!realtimeEnabled) {
      setRealtimeState("off");
      setRealtimeFallback(false);
      setRealtimeDetail(formatRealtimeReason("disabled"));
      return undefined;
    }

    // Recipe-native media use their own canonical stores. The existing realtime
    // adapter subscribes only to Main/Verse DM tables, so native conversations
    // truthfully advertise polling instead of subscribing with a fake thread id.
    if (activeMode === "lookInto" && [LOOK_INTO_MEDIUM.CHANNEL, LOOK_INTO_MEDIUM.WORK_DISCUSSION].includes(lookIntoThread?.surfaceKind)) {
      setRealtimeState("off");
      setRealtimeFallback(true);
      setRealtimeDetail("recipe polling");
      return undefined;
    }

    const threadId = activeMode === "main" ? selectedThreadId : lookIntoThread?.threadId;
    if (!threadId) {
      setRealtimeState("off");
      setRealtimeFallback(false);
      setRealtimeDetail(formatRealtimeReason("missing_thread_id"));
      return undefined;
    }

    setRealtimeState("connecting");
    setRealtimeFallback(false);
    setRealtimeDetail("subscribing...");

    const mode = activeMode === "main" ? "main" : "lookInto";
    const sub = subscribeToThreadInserts({
      mode,
      threadId: String(threadId),
      onInsert: async (payload) => {
        setRealtimeState("on");
        setRealtimeFallback(false);
        setRealtimeDetail(formatRealtimeReason("subscribed"));
        if (mode === "main") {
          const next = toMainMessage(payload?.new || {});
          if (!next?.id) return;
          // New to this conversation on screen: it enters (list 01 item 3).
          if (!(shownRowsRef.current || []).some((row) => String(row.id) === String(next.id))) markEntering(next.id);
          typingArrivedRef.current?.(next.senderId);
          setMessages((prev) => dedupeById([...prev, next]));
          if (Number(next.senderId) === Number(viewerIdRef.current) && ownShownRef.current.threadId === String(threadId) && !ownShownRef.current.ids.has(String(next.id))) {
            ownShownRef.current.ids.add(String(next.id));
            reconcileSendsRef.current?.(threadId);
          }
          const nextCursor = buildCursor(next.createdAt, next.id);
          if (nextCursor) mainSinceCursorRef.current = nextCursor;
          setThreads((prev) => prev.map((row) => (
            String(row.id) === String(threadId)
              ? {
                  ...row,
                  lastMessage: {
                    id: next.id,
                    senderId: next.senderId,
                    body: next.body,
                    attachments: messageMedia(next),
                    meta: next.meta || {},
                    createdAt: next.createdAt,
                  },
                  updatedAt: next.createdAt || row.updatedAt,
                }
              : row
          )));
          return;
        }

        const target = lookIntoThreadRef.current;
        if (!target?.verseKey || !target?.threadId) return;
        await loadLookIntoThread(target, {
          since: lookIntoSinceCursorRef.current,
          silent: true,
        });
        loadLookInto({ silent: true });
      },
      onUpdate: async (event) => {
        setRealtimeState("on");
        setRealtimeFallback(false);
        // This conversation just joined a stream that was already open: one
        // since load after its opening load covers what landed in between,
        // without a second full load that would supersede the opening one.
        if (mode === "main" && event?.eventType === "RESYNC" && event?.reason === "subscribed") {
          const threadKey = String(threadId);
          // Opened from memory (list 01): in sync, nothing is read; after a
          // gap, its newest page is already being read. A message that rang
          // meanwhile reaches the list, and the list's newer summary is a gap.
          if (cacheOpenRef.current?.threadId === threadKey) return;
          if (loadedThreadRef.current === threadKey && mainSinceCursorRef.current) {
            await loadThread(threadId, { since: mainSinceCursorRef.current, silent: true });
          } else if (loadedThreadRef.current === threadKey) {
            await rereadOpenConversation(mode, threadId);
          } else {
            sinceAfterOpenRef.current.add(threadKey);
          }
          return;
        }
        // The stream reopened (the app back, a dropped connection) or dropped a
        // backlog: a gap (list 01). Every remembered conversation may have
        // missed events; this one reads its newest page.
        if (mode === "main" && event?.eventType === "RESYNC") {
          conversationMemory.markGap(viewerIdRef.current);
          if (loadedThreadRef.current === String(threadId)) await gapReadOpenConversationRef.current?.(threadId, { resync: true });
          else sinceAfterOpenRef.current.add(String(threadId));
          return;
        }
        // Opened from memory (list 02 A6): the subscription's own resync reads
        // nothing; after a gap, what is newer is already being read.
        if (mode === "lookInto" && event?.eventType === "RESYNC" && event?.reason === "subscribed"
          && lookIntoCacheOpenRef.current && lookIntoCacheOpenRef.current === lookIntoMemoryKey(lookIntoThreadRef.current)) return;
        // Most likely the echo of our own read: fetch only what is newer than
        // the cursor, so a message that rang at the same moment still arrives
        // (a later doorbell or resync rereads everything).
        if (mode === "main" && classifyThreadEvent(ownReadEchoRef.current, threadId, event?.eventType) === "echo") {
          if (mainSinceCursorRef.current) await loadThread(threadId, { since: mainSinceCursorRef.current, silent: true });
          return;
        }
        await rereadOpenConversation(mode, threadId);
      },
      onDelete: async () => {
        setRealtimeState("on");
        setRealtimeFallback(false);
        await rereadOpenConversation(mode, threadId);
      },
      onStatus: (status) => {
        const normalized = String(status || "").trim().toUpperCase();
        if (normalized === "SUBSCRIBED") {
          setRealtimeState("on");
          setRealtimeFallback(false);
          setRealtimeDetail(formatRealtimeReason("subscribed"));
          return;
        }
        if (normalized === "CHANNEL_ERROR" || normalized === "TIMED_OUT" || normalized === "TOKEN_UNAVAILABLE" || normalized === "CLOSED") {
          setRealtimeState("off");
          setRealtimeFallback(true);
          setRealtimeDetail(formatRealtimeReason(normalized));
          return;
        }
        if (normalized === "CONNECTING" || normalized === "JOINING") {
          setRealtimeState("connecting");
          setRealtimeFallback(false);
          setRealtimeDetail(formatRealtimeReason(normalized));
        }
      },
    });

    if (!sub.ok) {
      setRealtimeState("off");
      setRealtimeFallback(true);
      setRealtimeDetail(formatRealtimeReason(sub.reason));
    }
    return () => sub.unsubscribe();
  }, [activeMode, formatRealtimeReason, loadLookInto, loadLookIntoThread, loadThread, lookIntoThread?.surfaceKind, lookIntoThread?.threadId, markEntering, realtimeEnabled, refreshThreads, rereadOpenConversation, selectedThreadId]);

  const selectedThread = useMemo(
    () => threads.find((row) => String(row.id) === String(selectedThreadId)) || null,
    [threads, selectedThreadId]
  );
  const viewerDisplayName = String(
    user?.displayName
    || user?.display_name
    || user?.name
    || user?.username
    || "Your"
  ).trim() || "Your";
  // Empty, not "Unknown", while a thread opened from a link waits for the list.
  const selectedMainThreadName = selectedThread ? (selectedThread.title || userLabel(selectedThread.counterpart)) : "";
  const selectedMainThreadAvatar = threadAvatar(selectedThread);
  const selectedMainThreadHandle = selectedThread?.kind !== "group" && selectedThread?.counterpart?.username
    ? `@${selectedThread.counterpart.username}`
    : "";
  const selectedMainThreadUserId = selectedThread?.kind !== "group"
    ? firstNumberId(selectedThread?.counterpart?.id, selectedThread?.counterpart?.userId)
    : null;
  // Release 2.2.19n (owner, 20 Nov: N16–N21): who the ⋮'s actions name ("@username"; a group by its name), and the
  // open DM's block relation, read on opening and after each block.
  const selectedConversationWho = selectedThread?.kind === "group"
    ? (selectedMainThreadName || "this group")
    : conversationHandle({ username: selectedThread?.counterpart?.username, name: selectedMainThreadName });
  useEffect(() => {
    const userId = activeMode === "main" ? selectedMainThreadUserId : null;
    if (!userId) return undefined;
    let cancelled = false;
    axios.get(`/rora/main/settings/blocks/relation/${encodeURIComponent(userId)}`)
      .then((res) => { if (!cancelled) setDmRelation(blockRelationFrom(userId, res.data)); })
      .catch(() => { /* unknown: the composer stays, and the server still refuses a blocked send */ });
    return () => { cancelled = true; };
  }, [activeMode, selectedMainThreadUserId, dmRelationReads]);
  const openDmRelation = activeMode === "main" && selectedMainThreadUserId != null
    && dmRelation?.userId === String(selectedMainThreadUserId) ? dmRelation : null;
  const composerBlockNotice = activeMode === "main" ? blockedComposerNotice(openDmRelation, selectedConversationWho) : "";
  const selfHandle = user?.username ? `@${user.username}` : "";
  const selectedParticipantProfiles = useMemo(() => new Map(
    (selectedThread?.participantProfiles || []).map((profile) => [String(profile?.id), profile])
  ), [selectedThread?.participantProfiles]);
  // The typer's own picture from the thread's participants; a one-to-one
  // conversation's is its counterpart's (list 02 A3). None: the default avatar.
  const typingAvatarFor = useCallback((userId) => (
    selectedParticipantProfiles.get(String(userId))?.pfp
    || (selectedThread?.kind !== "group" ? selectedMainThreadAvatar : "")
    || ""
  ), [selectedParticipantProfiles, selectedThread?.kind, selectedMainThreadAvatar]);

  const openForwardMainMessage = useCallback((message) => {
    if (!message?.id || message.pending || !selectedThreadId) return;
    const media = messageMedia(message);
    const body = String(message.body || "").trim();
    setForwardShareTarget({
      type: "message-forward",
      id: String(message.id),
      title: "Forward message",
      description: body && body !== "[attachment]" ? body.slice(0, 240) : "Forward this attachment in Rora.",
      internalOnly: true,
      preview: {
        kind: "message",
        text: body === "[attachment]" ? "" : body,
        mediaUrls: media.map((item) => item?.url).filter(Boolean),
      },
      internalShare: {
        mode: "message-forward",
        sourceThreadId: selectedThreadId,
        messageId: message.id,
      },
    });
  }, [selectedThreadId]);

  const joinedVerseKeys = useMemo(() => {
    const rows = versePriorityContext?.joinedVerses || [];
    return new Set(rows.map((row) => normalizeVerseKey(row?.verseType || row?.verseKey)).filter(Boolean));
  }, [versePriorityContext?.joinedVerses]);
  const joinedVerseIds = useMemo(() => new Set(
    (versePriorityContext?.joinedVerses || [])
      .map((row) => Number(row?.verseId || row?.verse_id))
      .filter((value) => Number.isInteger(value) && value > 0)
  ), [versePriorityContext?.joinedVerses]);

  const isUserInVerse = useCallback((verseType) => {
    const key = normalizeVerseKey(verseType);
    if (!key) return false;
    return joinedVerseKeys.has(key);
  }, [joinedVerseKeys]);

  const isUserInSharedVerse = useCallback((shared = {}) => {
    const verseId = resolveSharedPostVerseId(shared);
    if (verseId && joinedVerseIds.has(Number(verseId))) return true;
    return isUserInVerse(resolveSharedPostVerseType(shared));
  }, [isUserInVerse, joinedVerseIds]);

  const deepLinkToVersePost = useCallback(async ({ verseType, postId, verseId = null, sharedContent = null } = {}) => {
    const verseKey = normalizeVerseKey(verseType);
    const targetPostId = String(postId || "").trim();
    if (!verseKey || !targetPostId) {
      toast.error("Could not open this verse post.");
      return;
    }

    try {
      await Promise.race([
        emitVerseEnter({
          verseKey,
          surface: "messages",
          context: {
            verseId,
            slug: sharedContent?.verse?.slug || sharedContent?.verseSlug,
            source: "dm_shared_post",
            postId: targetPostId,
          },
        }),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } catch {
      // Do not block navigation on analytics/activity failures.
    }

    const routeState = {};
    if (Number.isFinite(Number(verseId)) && Number(verseId) > 0) {
      routeState.verseId = Number(verseId);
    }
    // Back from the Verse returns here through its Main deep-link origin
    // (verseNav returnToDeepLinkOrigin), carrying this conversation's snapshot.
    const conversation = rememberConversationReturn();
    const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      state: conversation.state,
    }));
    const exactPath = resolveSharedVerseContentPath(sharedContent || {});
    navigate(exactPath || `/verse/${encodeURIComponent(verseKey)}/feed?focusPostId=${encodeURIComponent(targetPostId)}`, {
      state: deepLinkDestinationState(origin, Object.keys(routeState).length ? routeState : null),
    });
  }, [location.hash, location.pathname, location.search, navigate, rememberConversationReturn]);

  // The Verse's own name for the join toast (list 01 item 8).
  const joinVerseName = useCallback((verseType, sharedContent = null) => (
    sharedContent?.verseName || getVerseMeta(normalizeVerseKey(verseType), metaMap)?.displayName || verseType
  ), [metaMap]);

  const joinVerseForSharedPost = useCallback(async (verseType, sharedContent = null) => {
    const verseKey = normalizeVerseKey(verseType);
    if (!verseKey) return false;
    const res = await axios.post("/rora/main/verses/join", { verseType: verseKey });
    await refreshVersePriorityContext?.();
    const alreadyJoined = res?.data?.alreadyJoined === true;
    if (alreadyJoined) confirmRora('Already joined');
    else confirmVerseJoined(joinVerseName(verseKey, sharedContent));
    return true;
  }, [joinVerseName, refreshVersePriorityContext]);

  const deepLinkToBoard = useCallback((verseType, boardId) => {
    if (!verseType || !boardId) return;
    const path = `/verse/${encodeURIComponent(verseType)}?surface=boards&boardId=${encodeURIComponent(boardId)}`;
    navigate(path);
  }, [navigate]);

  const handleBoardCardClick = useCallback((sharedContent, inVerse) => {
    const navTarget = sharedContent?.navTarget || {};
    const verseType = String(navTarget.verseType || sharedContent?.verseType || "").toLowerCase();
    const boardId = String(navTarget.boardId || sharedContent?.contentId || "");
    if (!verseType || !boardId) return;

    if (inVerse) {
      deepLinkToBoard(verseType, boardId);
    } else {
      setJoinVerseModal({ verseType, boardId, verseName: sharedContent?.verseName || null });
    }
  }, [deepLinkToBoard]);

  const handleJoinVerseFromBoard = useCallback(async () => {
    if (!joinVerseModal) return;
    const { verseType, boardId, verseName } = joinVerseModal;
    try {
      const res = await axios.post("/rora/main/verses/join", { verseType: verseType.toLowerCase() });
      if (res?.data?.alreadyJoined === true) confirmRora('Already joined');
      else confirmVerseJoined(verseName || joinVerseName(verseType));
      setJoinVerseModal(null);
      deepLinkToBoard(verseType, boardId);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to join verse.");
    }
  }, [joinVerseModal, deepLinkToBoard, joinVerseName]);

  const deepLinkToMainPost = useCallback(async (sharedContent = {}) => {
    const postId = resolveSharedPostId(sharedContent);
    if (!postId) {
      toast.error("Could not open this post.");
      return;
    }

    let ownerUserId = resolveSharedMainPostOwnerId(sharedContent);
    let postKind = resolveSharedPostKind(sharedContent);

    if (!ownerUserId) {
      try {
        const res = await axios.get(`/rora/main/content/${encodeURIComponent(postId)}`);
        ownerUserId = firstNumberId(res?.data?.author?.userId, res?.data?.authorUserId, res?.data?.userId);
        postKind = resolveSharedPostKind({ ...sharedContent, postType: res?.data?.postType });
      } catch {
        // The content endpoint only resolves Main-native posts; verse posts are routed separately.
      }
    }

    if (!ownerUserId) {
      toast.error("Could not find the profile for this post.");
      return;
    }

    pushInboxFocusIntent({
      surface: "profile",
      profileUserId: ownerUserId,
      mode: "content",
      navTarget: {
        route: "profile",
        userId: ownerUserId,
        postId,
        postType: postKind,
        view: "content",
      },
      focusTarget: {
        surface: "profile",
        entityType: postKind,
        entityId: postId,
        action: "highlight",
        view: "content",
      },
    });

    const search = postKind === "post" ? `?post=${encodeURIComponent(postId)}` : "";
    // The profile's Back returns to this conversation, as from its header name.
    const { path, state } = rememberConversationReturn();
    await openProfileForUser(ownerUserId, { ...(search ? { search } : {}), returnTo: { section: "messages", path, state } });
  }, [openProfileForUser, pushInboxFocusIntent, rememberConversationReturn]);

  const handleSharedPostOpen = useCallback(async (sharedContent) => {
    if (sharedContent?.access === 'locked' || sharedContent?.contentType === 'verse_post') {
      // The member dialog can leave Main for the Verse runtime. Preserve the
      // same thread and reading anchor used by every other conversation exit.
      const conversationReturn = rememberConversationReturn();
      openSharedVersePost({ ...sharedContent, conversationReturn }); return;
    }
    if (sharedContent?.contentType === 'profile') {
      if (sharedContent.canOpenProfile && (sharedContent.username || sharedContent.profileUserId)) navigate(`/profile/${encodeURIComponent(sharedContent.username || sharedContent.profileUserId)}`);
      return;
    }
    if (String(sharedContent?.contentType || "").trim().toLowerCase() === "verse") {
      const slug = String(
        sharedContent?.verseSlug
        || sharedContent?.navTarget?.slug
        || sharedContent?.navTarget?.params?.slug
        || ""
      ).trim();
      if (!slug) {
        toast.error("Could not open this Verse preview.");
        return;
      }
      // The preview's Back returns to an in-app origin with its state
      // (resolveVersePreviewReturn): this conversation, as it was.
      const conversation = rememberConversationReturn();
      navigate(buildVersePreviewPath(slug), {
        state: { versePreviewOrigin: { kind: "messages", path: conversation.path, state: conversation.state } },
      });
      return;
    }
    const postId = resolveSharedPostId(sharedContent);
    if (!postId) {
      toast.error("Could not open this post.");
      return;
    }

    const verseType = resolveSharedPostVerseType(sharedContent);
    if (verseType) {
      setSharedPostDeepLinkPrompt({
        sharedContent,
        verseType,
        verseId: resolveSharedPostVerseId(sharedContent),
        postId,
      });
      return;
    }

    await deepLinkToMainPost(sharedContent);
  }, [deepLinkToMainPost, navigate, rememberConversationReturn]);

  const confirmSharedPostDeepLink = useCallback(async ({ joinFirst = false } = {}) => {
    if (!sharedPostDeepLinkPrompt || sharedPostDeepLinkBusy) return;
    const { verseType, postId, verseId, sharedContent } = sharedPostDeepLinkPrompt;
    setSharedPostDeepLinkBusy(true);
    try {
      if (joinFirst && !verseId) {
        await joinVerseForSharedPost(verseType, sharedContent);
      }
      setSharedPostDeepLinkPrompt(null);
      await deepLinkToVersePost({ verseType, postId, verseId, sharedContent });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to open this verse post.");
    } finally {
      setSharedPostDeepLinkBusy(false);
    }
  }, [deepLinkToVersePost, joinVerseForSharedPost, sharedPostDeepLinkBusy, sharedPostDeepLinkPrompt]);

  const lookIntoRows = useMemo(
    () => buildLookIntoRows(lookInto, metaMap, { defaultVerse: versePriorityContext?.defaultVerse }),
    [lookInto, metaMap, versePriorityContext?.defaultVerse]
  );
  const groupedLookInto = useMemo(() => {
    const map = new Map();
    for (const row of lookIntoRows || []) {
      // Phase 5: key by per-instance key so two self-verses sharing
      // `aesthetic_club` stay as distinct Look Into groups (no collapse).
      const key = String(row?.instanceKey || row?.verseKey || "unknown");
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    }
    return map;
  }, [lookIntoRows]);
  const collapsedDmTargets = useMemo(() => (
    (threads || []).map((thread) => ({
      id: String(thread?.id || ""),
      label: thread?.title || userLabel(thread?.counterpart),
      avatar: threadAvatar(thread),
      threadId: thread?.id,
    }))
  ), [threads]);
  const collapsedLookIntoVerseKeys = useMemo(() => {
    const keys = Array.from(groupedLookInto.keys()).filter(Boolean);
    const aestheticsIndex = keys.findIndex((value) => isAestheticVerseLabel(value));
    if (aestheticsIndex <= 0) return keys;
    const next = [...keys];
    const [aesthetics] = next.splice(aestheticsIndex, 1);
    return [aesthetics, ...next];
  }, [groupedLookInto]);
  const activeCollapsedLookIntoVerseKey = collapsedLookIntoVerseKeys[tabletLookIntoVerseIndex] || collapsedLookIntoVerseKeys[0] || "";
  const collapsedLookIntoRows = useMemo(() => (
    activeCollapsedLookIntoVerseKey ? (groupedLookInto.get(activeCollapsedLookIntoVerseKey) || []) : []
  ), [activeCollapsedLookIntoVerseKey, groupedLookInto]);
  // Phase 5: the collapsed-rail group key may be a per-instance key (`v:<verseId>`)
  // for self-verses; resolve verse meta by the row's versetype, not the group key.
  const activeCollapsedLookIntoVerseMeta = getVerseMeta(
    collapsedLookIntoRows[0]?.verseKey || activeCollapsedLookIntoVerseKey,
    metaMap
  );
  const collapsedLookIntoBackground = resolveHeroAsset(activeCollapsedLookIntoVerseMeta);

  useEffect(() => {
    if (collapsedLookIntoVerseKeys.length === 0) {
      setTabletLookIntoVerseIndex(0);
      return;
    }
    setTabletLookIntoVerseIndex((current) => Math.min(current, collapsedLookIntoVerseKeys.length - 1));
  }, [collapsedLookIntoVerseKeys.length]);

  const startDm = useCallback(async (contact) => {
    try {
      setStartingDmId(contact.id);
      const res = await axios.post("/rora/main/messages/thread", {
        kind: "dm",
        targetUserId: contact.id,
      });
      const threadId = res.data?.thread?.id;
      if (threadId) {
        setPhoneThreadOpen(true);
        setActiveMode("main");
        setLeftRailTab("dms");
        setSelectedThreadId(threadId);
        await refreshThreads();
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not start DM.");
    } finally {
      setStartingDmId(null);
    }
  }, [refreshThreads]);

  // Selecting the freshly created group is what makes the overlay feel like
  // it built something, rather than dropping the user back on an unchanged
  // rail to go find it.
  // Closing is per-side. If the counterpart had already closed theirs, the
  // server reports `purged` and the conversation is gone for good — say so,
  // because that outcome is not reversible and the user chose only "close".
  const closeSelectedDm = useCallback(async (who = "") => {
    const threadId = selectedThreadIdRef.current;
    if (!threadId) return;
    setConversationActionBusy(true);
    try {
      const res = await axios.post(`/rora/main/messages/threads/${threadId}/close`);
      // Closed (or deleted for both): nothing of it is kept (list 01).
      conversationMemory.forgetConversation(user?.id, threadId);
      setCloseDmConfirmOpen(false);
      setConversationDialog((dialog) => (dialog ? { ...dialog, open: false } : dialog));
      setSelectedThreadId(null);
      setPhoneThreadOpen(false);
      // Release 2.2.19n (owner, 20 Nov: N21): the Rora toast says what was done as soon as the server agrees.
      const done = closeDmToast(who || "this person");
      confirmRora(res.data?.purged ? `${done}. It's deleted for both of you.` : done);
      await refreshThreads();
    } catch (error) {
      failRora(error?.response?.data?.message || "Couldn't close this DM. Try again.");
    } finally {
      setConversationActionBusy(false);
    }
  }, [refreshThreads, user?.id]);

  // Blocking severs the relationship, so the thread it was reached from is no
  // longer a thing to sit inside. Restricting deliberately does not: the
  // conversation stays open, it just stops ringing.
  const handleBlockCounterpart = useCallback(async () => {
    if (!selectedMainThreadUserId) return;
    const result = await openBlock({
      id: selectedMainThreadUserId,
      username: selectedThread?.counterpart?.username,
      name: selectedMainThreadName,
    });
    if (!result) return;
    setDmRelationReads((reads) => reads + 1);
    await refreshThreads();
    if (result.action === "block") {
      setSelectedThreadId(null);
      setPhoneThreadOpen(false);
    }
  }, [openBlock, refreshThreads, selectedMainThreadName, selectedMainThreadUserId, selectedThread?.counterpart?.username]);

  // Release 2.2.19n (owner, 20 Nov: N18): Block from the phone's ⋮ is the centred confirmation (the moderation
  // provider owns it, so a parent's time limit still leaves it usable). The DM stays open with its history, and the
  // composer gives way to a notice; the dialog shows the toast itself.
  const handlePhoneBlock = useCallback(async () => {
    if (!selectedMainThreadUserId) return;
    const userId = String(selectedMainThreadUserId);
    const result = await openBlock({
      id: selectedMainThreadUserId,
      username: selectedThread?.counterpart?.username,
      name: selectedMainThreadName,
    }, { confirm: true, relation: dmRelation?.userId === userId && dmRelation.blocked ? "block" : null });
    if (!result) return;
    setDmRelation((current) => ({
      userId,
      blocked: result.action === "block",
      blockedByTarget: current?.userId === userId ? current.blockedByTarget : false,
    }));
    setDmRelationReads((reads) => reads + 1);
    void refreshThreads({ silent: true });
  }, [dmRelation, openBlock, refreshThreads, selectedMainThreadName, selectedMainThreadUserId, selectedThread?.counterpart?.username]);

  // Release 2.2.19n (owner, 20 Nov: N19): mute is per person, per conversation, on the server
  // (POST/DELETE /rora/main/messages/threads/:id/mute). The row and the menu change only once it agrees.
  const applyThreadMute = useCallback((threadId, mutedUntil) => {
    setThreads((rows) => rows.map((row) => (String(row.id) === String(threadId) ? { ...row, mutedUntil } : row)));
  }, []);

  const muteConversation = useCallback(async (duration) => {
    const dialog = conversationDialog;
    if (!dialog?.threadId || muteBusyDuration) return;
    setMuteBusyDuration(duration);
    try {
      const mutedUntil = await requestMute(axios, dialog.threadId, duration);
      applyThreadMute(dialog.threadId, mutedUntil);
      setConversationDialog((current) => (current ? { ...current, open: false } : current));
      confirmRora(muteToast(dialog.who, duration));
    } catch (error) {
      if (muteUnavailable(error) || Number(error?.response?.status) === 404) {
        setConversationDialog((current) => (current ? { ...current, open: false } : current));
      }
      failRora(muteFailureText(error, "Couldn't mute. Try again."));
    } finally {
      setMuteBusyDuration(null);
    }
  }, [applyThreadMute, muteBusyDuration, conversationDialog]);

  const unmuteConversation = useCallback(async (threadId, who) => {
    if (!threadId) return;
    try {
      await requestUnmute(axios, threadId);
      applyThreadMute(threadId, null);
      confirmRora(unmuteToast(who));
    } catch (error) {
      failRora(muteFailureText(error, "Couldn't unmute. Try again."));
    }
  }, [applyThreadMute]);

  const handleReportCounterpart = useCallback(async () => {
    if (!selectedMainThreadUserId) return;
    await openReport({
      subjectType: REPORT_SUBJECT_TYPES.USER,
      subjectId: selectedMainThreadUserId,
      userId: selectedMainThreadUserId,
      originArchitecture: "main",
      displayName: selectedThread?.counterpart?.username || selectedMainThreadName,
      username: selectedThread?.counterpart?.username,
    });
  }, [openReport, selectedMainThreadName, selectedMainThreadUserId, selectedThread?.counterpart?.username]);

  const handleLeftGroup = useCallback(async () => {
    conversationMemory.forgetConversation(user?.id, selectedThreadIdRef.current);
    setGroupManageOpen(false);
    setSelectedThreadId(null);
    setPhoneThreadOpen(false);
    await refreshThreads();
    toast.success("You left the group.");
  }, [refreshThreads, user?.id]);

  const handleGroupCreated = useCallback(async (threadId) => {
    setGroupCreateOpen(false);
    if (threadId) {
      setPhoneThreadOpen(true);
      setActiveMode("main");
      setLeftRailTab("dms");
      setSelectedThreadId(String(threadId));
    }
    await refreshThreads();
  }, [refreshThreads]);

  const openMainThread = useCallback((threadId) => {
    if (!threadId) return;
    if (isPhone) scrollRestoreRef.current = phoneReadingPositionsRef.current.get(`main:${threadId}`) || null;
    setPhoneThreadOpen(true);
    setActiveMode("main");
    setLeftRailTab("dms");
    setSelectedThreadId(threadId);
    setMainUnreadMarkerMessageId(null);
    if (!isPhone) {
      setLookIntoThread(null);
      setLookIntoMessages([]);
      lookIntoSinceCursorRef.current = null;
      setLookIntoReplyTargetSubaccountId("");
    }
  }, [isPhone]);

  const openLookIntoThread = useCallback(async (row, options = {}) => {
    if (!row?.verseKey || !row?.threadId) return;
    if (row?.capabilities?.canPreview === false) {
      toast.error("This verse does not allow thread previews.");
      return;
    }
    const preserveReplyTarget = options?.preserveReplyTarget === true;
    const preferredReplyTargetId = options?.preferredReplyTargetId != null
      ? String(options.preferredReplyTargetId).trim()
      : null;
    // Kept from an earlier open this app session (list 02 A6, conversationMemory):
    // shown at once. In sync, nothing is read (the read credit still goes if it
    // has unread); after a gap, one read of what is newer.
    const key = row.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION ? "" : lookIntoMemoryKey(row);
    const kept = key ? conversationMemory.lookIntoConversation(user?.id, key) : null;
    lookIntoCacheOpenRef.current = kept ? key : "";
    setLookIntoReturnPending(!kept);
    setActiveMode("lookInto");
    setLeftRailTab("lookInto");
    if (!isPhone) setSelectedThreadId(null);
    // Its permissions are the list row's own, as a read would make them.
    const keptThread = kept?.extras.thread || {};
    const native = keptThread.nativeCapabilities || null;
    const opened = kept ? {
      ...row,
      thread: keptThread.thread || row.thread || null,
      enterVerseUrl: keptThread.enterVerseUrl || row.enterVerseUrl || null,
      nativeCapabilities: native,
      capabilities: { ...(row.capabilities || {}), ...(native ? { canReply: native.canReply !== false && native.canComment !== false } : {}) },
    } : row;
    setLookIntoThread(opened);
    lookIntoThreadRef.current = opened;
    lookIntoSinceCursorRef.current = kept?.extras.sinceCursor || null;
    if (kept) {
      setLookIntoMessages(kept.rows);
      setLookIntoSelfSubaccountId(kept.extras.selfSubaccountId || null);
      setLookIntoThreadError("");
      setLoadingLookIntoThread(false);
    }
    if (preferredReplyTargetId !== null) {
      setLookIntoReplyTargetSubaccountId(preferredReplyTargetId);
    } else if (!preserveReplyTarget) {
      setLookIntoReplyTargetSubaccountId("");
    }
    if (kept?.current) {
      if (Number(lookIntoUnread(row) || 0) > 0) await markLookIntoRead(opened);
      return;
    }
    if (kept) {
      // Kept on the device from an earlier launch (list 03 A4): the full page is
      // read again, quietly, so edits, deletes and removals since then land too.
      if (kept.restored) {
        await loadLookIntoThread(opened, { since: null, silent: true, restoring: true, markReadOnLoad: true });
        return;
      }
      const since = isNativeLookIntoTarget(opened) ? null : kept.extras.sinceCursor || null;
      await loadLookIntoThread(opened, { since, silent: true, markReadOnLoad: true });
      return;
    }
    await loadLookIntoThread(row, { since: null, markReadOnLoad: true });
  }, [isPhone, loadLookIntoThread, markLookIntoRead, user?.id]);

  // Phone-only: opening a Look Into row from the list pushes the active-thread
  // screen. Auto-open/tab-switch paths keep using openLookIntoThread directly
  // so they stay on the list screen.
  const openLookIntoThreadFromList = useCallback((row, options = {}) => {
    if (isPhone) scrollRestoreRef.current = phoneReadingPositionsRef.current.get(`lookInto:${row?.verseKey || ""}:${row?.threadId || ""}`) || null;
    setPhoneThreadOpen(true);
    return openLookIntoThread(row, options);
  }, [isPhone, openLookIntoThread]);

  // A profile is a detour from a conversation, not a reset of Messages. The
  // return snapshot lives in router state so a real route transition restores
  // the exact DM/Verse thread and the phone's list/thread layer.
  useEffect(() => {
    const intent = location.state?.messageThreadReturn;
    const token = String(intent?.token || "");
    if (!token || restoredThreadIntentRef.current === token) return;

    if (intent.mode === "lookInto") {
      const matchingRow = lookIntoRows.find((row) => (
        String(row?.threadId || "") === String(intent.threadId || "")
        && (!intent.instanceKey || String(row?.instanceKey || row?.verseKey || "") === String(intent.instanceKey))
      ));
      if (!matchingRow) return;
      restoredThreadIntentRef.current = token;
      scrollRestoreRef.current = {
        key: `lookInto:${matchingRow.verseKey || ""}:${matchingRow.threadId || ""}`,
        fromBottom: Number(intent.scrollFromBottom) || 0,
        anchor: intent.scrollAnchor || null,
      };
      setPhoneThreadOpen(intent.phoneThreadOpen === true);
      void openLookIntoThread(matchingRow, {
        preserveReplyTarget: true,
        preferredReplyTargetId: intent.replyTargetSubaccountId,
      });
      return;
    }

    if (!intent.threadId) return;
    restoredThreadIntentRef.current = token;
    scrollRestoreRef.current = {
      key: `main:${intent.threadId}`,
      fromBottom: Number(intent.scrollFromBottom) || 0,
      anchor: intent.scrollAnchor || null,
    };
    setActiveMode("main");
    setLeftRailTab("dms");
    setSelectedThreadId(intent.threadId);
    setPhoneThreadOpen(intent.phoneThreadOpen === true);
    setLookIntoThread(null);
    setLookIntoMessages([]);
  }, [location.state?.messageThreadReturn, lookIntoRows, openLookIntoThread]);

  useEffect(() => {
    setSelectedActionMessageId(null);
  }, [activeMode, lookIntoThread?.threadId, selectedThreadId]);

  useEffect(() => {
    if (isPhone) return;
    if (leftRailTab !== "lookInto" || activeMode !== "lookInto") return;
    if (loadingLookInto) return;
    if (lookIntoThread?.threadId) return;
    const firstPreviewable = lookIntoRows.find((row) => row?.threadId && row?.capabilities?.canPreview !== false);
    if (!firstPreviewable) return;
    void openLookIntoThread(firstPreviewable);
  }, [activeMode, isPhone, leftRailTab, loadingLookInto, lookIntoRows, lookIntoThread?.threadId, openLookIntoThread]);

  const findFirstLookIntoRow = useCallback(() => (
    (lookIntoRows || []).find((row) => row?.threadId && row?.capabilities?.canPreview !== false) || null
  ), [lookIntoRows]);

  const findLookIntoRowForTarget = useCallback((groupKeyRaw, targetIdRaw = "") => {
    // groupKey is the per-instance Look Into key (`v:<verseId>` for self-verses,
    // versetype for predefined) — matches groupedLookInto's keying.
    const groupKey = String(groupKeyRaw || "").trim().toLowerCase();
    if (!groupKey) return null;
    const rows = groupedLookInto.get(groupKey) || [];
    const openableRows = rows.filter((row) => row?.threadId && row?.capabilities?.canPreview !== false);
    if (openableRows.length === 0) return null;
    const targetId = String(targetIdRaw || "").trim();
    if (!targetId) return openableRows[0];
    return openableRows.find((row) => (
      (row?.otherParties || []).some((party) => (
        String(party?.subaccountId ?? party?.subAccountId ?? party?.id ?? "").trim() === targetId
      ))
    )) || openableRows[0];
  }, [groupedLookInto]);

  // Open a specific verse-DM by clicking a target inside the per-verse target
  // dropdown. Finds the matching row for that subaccount and pushes it through
  // the phone thread-open flow (so the back button returns to the list).
  const openLookIntoThreadForTarget = useCallback((verseKey, targetId) => {
    const row = findLookIntoRowForTarget(verseKey, targetId);
    if (!row) return;
    void openLookIntoThreadFromList(row, { preferredReplyTargetId: String(targetId || "") });
  }, [findLookIntoRowForTarget, openLookIntoThreadFromList]);

  const switchToDmRail = useCallback(() => {
    setTabletCollapsedRailMode("dms");
    setLeftRailTab("dms");
    // On a phone tabs select lists. Keep the conversation, draft/attachments
    // and reading state until the user actually opens another conversation.
    if (isPhone) return;
    const firstThreadId = threads?.[0]?.id || null;
    setActiveMode("main");
    setSelectedThreadId(firstThreadId);
    setLookIntoThread(null);
    setLookIntoMessages([]);
    lookIntoSinceCursorRef.current = null;
    setMainUnreadMarkerMessageId(null);
    setLookIntoReplyTargetSubaccountId("");
  }, [isPhone, threads]);

  const switchToLookIntoRail = useCallback(() => {
    setTabletCollapsedRailMode("lookInto");
    setLeftRailTab("lookInto");
    if (isPhone) return;
    setActiveMode("lookInto");
    setSelectedThreadId(null);
    setMainUnreadMarkerMessageId(null);
    const firstPreviewable = findFirstLookIntoRow();
    if (firstPreviewable) {
      void openLookIntoThread(firstPreviewable, { preserveReplyTarget: false });
      return;
    }
    setLookIntoThread(null);
    setLookIntoMessages([]);
    lookIntoSinceCursorRef.current = null;
    setLookIntoReplyTargetSubaccountId("");
  }, [findFirstLookIntoRow, isPhone, openLookIntoThread]);

  const enterVerseMessaging = useCallback(async (target) => {
    const row = target || lookIntoThread;
    if (!row?.verseKey) return;
    if (isComingSoonVerse(row.verseKey)) {
      toast.error("Cant enter, in development", { id: "verse-unauthorized" });
      return;
    }
    const params = new URLSearchParams();
    const nativeChannel = row?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL;
    const nativeDiscussion = row?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION;
    const enterSurface = nativeChannel ? "channel" : (nativeDiscussion ? "discussion" : "messages");
    if (nativeChannel) {
      params.set("room", String(row.roomId));
      params.set("channel", String(row.channelId));
    } else if (nativeDiscussion) {
      params.set("work", String(row.workId));
    } else {
      params.set("surface", "messaging");
      if (row?.threadId) params.set("threadId", String(row.threadId));
    }
    try {
      await Promise.race([
        emitVerseEnter({
          verseKey: row.verseKey,
          surface: enterSurface,
          context: {
            verseId: row?.verseId,
            slug: row?.slug,
            isPredefined: row?.isPredefined,
            threadId: row?.threadId ? String(row.threadId) : undefined,
            roomId: nativeChannel ? Number(row.roomId) : undefined,
            channelId: nativeChannel ? Number(row.channelId) : undefined,
            workId: nativeDiscussion ? String(row.workId) : undefined,
            mode: "lookInto",
          },
        }),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]);
    } catch {
      // Best effort; continue.
    }
    // Instance-aware routing for self-verses (channel_hub topic verses
    // share template_key='aesthetic_club' across instances, so the legacy
    // /verse/<verseKey> form would resolve to the wrong row). When the
    // Look Into summary carries slug + verseId we navigate via slug so the
    // backend resolveVerseIdByName() lands on the exact instance.
    const slug = String(row?.slug || "").trim();
    const isSelfVerse = slug && row?.isPredefined !== true;
    const verseId = Number(row?.verseId);
    const verseIdState = Number.isFinite(verseId) && verseId > 0
      ? {
          verseId,
          ...(nativeChannel ? { roomId: Number(row.roomId), channelId: Number(row.channelId) } : {}),
          ...(nativeDiscussion ? { workId: String(row.workId) } : {}),
        }
      : undefined;
    // Enter Verse is a detour from the current conversation just like a
    // shared post/profile. Both history Back and the Verse's own exit need
    // the same thread, reply target and reading position on return.
    const conversation = rememberConversationReturn();
    const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin({
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      state: conversation.state,
    }));
    const destinationState = deepLinkDestinationState(origin, verseIdState);
    if (isSelfVerse) {
      const surface = String(row?.defaultSurface || "messages").trim() || "messages";
      navigate(
        `/verse/${encodeURIComponent(slug)}/${encodeURIComponent(surface)}?${params.toString()}`,
        { state: destinationState }
      );
      return;
    }
    navigate(`/verse/${encodeURIComponent(row.verseKey)}?${params.toString()}`, { state: destinationState });
  }, [location.hash, location.pathname, location.search, lookIntoThread, navigate, rememberConversationReturn]);

  const lookIntoCapabilities = lookIntoThread?.capabilities || {};
  const lookIntoVerseComingSoon = isComingSoonVerse(lookIntoThread?.verseKey);
  const composerCanReply = activeMode === "main" ? true : !lookIntoReturnPending && lookIntoCapabilities.canReply !== false;
  const composerCanSendMedia = activeMode === "main" ? true : lookIntoCapabilities.canSendMedia !== false;
  const composerUsesSingleNativeMedia = activeMode === "lookInto"
    && lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL;
  const composerCanEnterVerse = activeMode === "main"
    ? false
    : (lookIntoCapabilities.canEnterVerse !== false && !lookIntoVerseComingSoon);
  const activeSending = activeMode === "main" ? sending : lookIntoSending;
  const gifCooldownActive = gifAvailability.status === "cooldown" && Number(gifAvailability.cooldownUntil || 0) > Date.now();
  const gifEnabled = gifAvailability.status !== "unavailable" && !gifCooldownActive;
  const gifStatusMessage = gifAvailability.status === "unavailable"
    ? "GIFs unavailable right now."
    : gifCooldownActive
      ? "Slow down. GIF search is temporarily limited."
      : (gifAvailability.status === "unknown" ? (gifAvailability.message || "") : "");
  const lookIntoFileRefusal = activeMode === 'lookInto' && unusableFileCode(savedDraft.fileRefusal) ? savedDraft.fileRefusal : '';
  const canSendNow = composerCanReply && !activeSending && !lookIntoFileRefusal && !(activeMode === 'lookInto' && savedDraft.sendGuard?.unknown) && (
    composerText.trim().length > 0 ||
    composerFiles.length > 0 ||
    !!selectedGif
  );

  // Asked by useMessageScroll as the reader nears the top (no button, owner
  // 2026-10-05): false when there is nothing to ask for, otherwise the load's
  // promise, which tells the hook when the page has landed.
  const loadOlderMessages = useCallback(() => {
    if (activeMode !== "main" || loadingOlder) return false;
    if (!selectedThreadId || !pagination?.hasMore || !pagination?.nextBefore) return false;
    return loadThread(selectedThreadId, {
      before: pagination.nextBefore,
      appendOlder: true,
    });
  }, [activeMode, loadingOlder, selectedThreadId, pagination, loadThread]);
  useLayoutEffect(() => {
    loadOlderRef.current = loadOlderMessages;
  }, [loadOlderMessages]);

  // Where a photo taken in this DM goes back to if Android ends the app while
  // the camera is open (8B, Galaxy A16; NativeFileInput, captureRestore.js):
  // the conversation's own link, and the snapshot the way back from a profile
  // carries, so a phone reopens the conversation at its place, not the list.
  const cameraReturnPlace = useCallback(() => {
    const scroller = chatBodyRef.current;
    return {
      path: `/main/messages?threadId=${encodeURIComponent(selectedThreadId)}`,
      state: {
        messageThreadReturn: {
          token: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          mode: "main",
          threadId: selectedThreadId,
          instanceKey: "",
          phoneThreadOpen: isPhone ? phoneThreadOpen : false,
          scrollFromBottom: scroller ? Math.max(0, Math.round(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight)) : 0,
          scrollAnchor: readReadingAnchor(scroller),
        },
      },
    };
  }, [isPhone, phoneThreadOpen, selectedThreadId]);
  const cameraReturn = activeMode === "main" && selectedThreadId ? { scope: draftScope, place: cameraReturnPlace } : null;

  const onPickComposerFiles = useCallback((event) => {
    if (lookIntoFileRefusal) { event.target.value = ''; return; }
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;
    if (!composerCanSendMedia) {
      setAttachmentsNotice("Media sharing is disabled for this verse.");
      event.target.value = "";
      return;
    }

    // What the server takes on this surface (attachmentTypes.js, from
    // backend middlewares/multer.js): a DM or Look Into message 3 files of up
    // to 12 MB in its listed types; a Channel Hub reply 1 of up to 10 MB. The
    // composer keeps to it and says why, rather than letting a send be refused.
    const surface = composerUsesSingleNativeMedia ? "channelHub" : "chat";
    const checked = picked.map((file) => checkAttachment(file, surface));
    const refused = checked.filter((row) => !row.ok);
    const drafts = checked.filter((row) => row.ok).map((row) => makeComposerDraft(row.file)).filter(Boolean);
    const next = [...composerFiles, ...drafts];
    const limit = ATTACHMENT_RULES[surface].maxFiles;
    const clipped = next.slice(0, limit);
    next.slice(limit).forEach(revokeComposerDraft);
    setAttachmentsNotice(attachmentNotice(refused, surface, { overLimit: next.length > limit }));
    setComposerFiles(clipped);
    setSavedDraft(old => ({ ...old, files: clipped.map(file => ({ name: file.name, size: file.size })), ...(composerUsesSingleNativeMedia ? { gifHint: false } : {}) }));
    if (composerUsesSingleNativeMedia) setSelectedGif(null);
    event.target.value = "";
  }, [composerCanSendMedia, composerUsesSingleNativeMedia, composerFiles, setSavedDraft, lookIntoFileRefusal]);

  const composingTarget = activeMode === 'main' && selectedThreadId
    ? { threadId: String(selectedThreadId) }
    : activeMode === 'lookInto' && lookIntoThread && !isNativeLookIntoTarget(lookIntoThread)
      ? { verseKey: lookIntoThread.verseKey, verseId: lookIntoThread.verseId == null ? null : Number(lookIntoThread.verseId), threadId: String(lookIntoThread.threadId) } : null;
  const composingTargetKey = JSON.stringify(composingTarget);
  useEffect(() => {
    if (!MESSAGE_ATTACHMENT_RELEASE.enabled || !composingTargetKey || composingTargetKey === 'null' || !composerFiles.length) return;
    const owned = recoveryOwner(user?.id), scope = draftScope;
    const current = () => owned() && draftScopeRef.current === scope;
    void composingAttachments.select(user?.id, scope, JSON.parse(composingTargetKey), composerFiles.map(draft => draft.file), (file, code) => {
      if (!current()) return;
      setComposerFiles(old => { const removed = old.filter(item => item.file === file); removed.forEach(revokeComposerDraft); return old.filter(item => item.file !== file); });
      setAttachmentsNotice(unusableFileMessage(code));
    }).catch(() => { if (current()) setAttachmentsNotice('The file upload is not confirmed. Send checks its status; you can also remove the file.'); });
  }, [composerFiles, composingTargetKey, draftScope, user?.id]);

  const composingHubTarget = activeMode === 'lookInto' && lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL
    ? { verseId: Number(lookIntoThread.verseId), roomId: Number(lookIntoThread.roomId), channelId: Number(lookIntoThread.channelId) } : null;
  const composingHubTargetKey = JSON.stringify(composingHubTarget);
  useEffect(() => {
    if (composingHubTargetKey === 'null' || (!composerFiles.length && !selectedGif)) return;
    void Promise.resolve().then(() => composingHubAttachments.select(user?.id, draftScope, JSON.parse(composingHubTargetKey),
      composerFiles.length ? composerFiles.map(draft => draft.file) : [providerGifAttachment(selectedGif)]))
      .catch(error => {
        if (draftScopeRef.current !== draftScope || String(nativeSessionBoundary.account()) !== String(user?.id)) return;
        if (error.file && unusableFileCode(error.category)) {
          setComposerFiles(old => old.filter(draft => { if (draft.file !== error.file) return true; revokeComposerDraft(draft); return false; }));
          setAttachmentsNotice(unusableFileMessage(error.category));
        }
      });
  }, [composerFiles, selectedGif, composingHubTargetKey, draftScope, user?.id]);

  const reorderComposerFiles = useCallback((fromId, toId) => {
    const next = reorderAttachments(composerFiles, fromId, toId);
    if (next === composerFiles) return;
    setComposerFiles(next);
    setSavedDraft(old => ({ ...old, files: next.map(draft => ({ name: draft.name, size: draft.size })) }));
  }, [composerFiles, setSavedDraft]);

  const removeComposerFile = useCallback((draftId) => {
    const target = composerFiles.find(row => row.id === draftId);
    if (target) revokeComposerDraft(target);
    const next = composerFiles.filter(row => row.id !== draftId);
    // The note was about the files left out when these were picked; once the
    // selection changes it no longer describes it.
    setAttachmentsNotice("");
    setComposerFiles(next);
    setSavedDraft(old => ({ ...old, files: next.map(file => ({ name: file.name, size: file.size })) }));
  }, [composerFiles, setSavedDraft]);

  const selectGif = useCallback((gif) => {
    if (lookIntoFileRefusal) return;
    if (!composerCanSendMedia) {
      toast.error("Media sharing is disabled for this verse.");
      return;
    }
    const payload = normalizeGifPayload(gif);
    if (!payload) {
      toast.error("That GIF couldn’t be selected.");
      return;
    }
    if (composerUsesSingleNativeMedia) {
      setComposerFiles((prev) => {
        prev.forEach(revokeComposerDraft);
        return [];
      });
    }
    setSavedDraft(old => ({ ...old, gifHint: true, ...(composerUsesSingleNativeMedia ? { files: [] } : {}) }));
    setSelectedGif(payload);
    setGifPickerOpen(false);
  }, [composerCanSendMedia, composerUsesSingleNativeMedia, setSavedDraft, lookIntoFileRefusal]);

  const removeSelectedGif = useCallback(() => { setSelectedGif(null); setSavedDraft(old => ({ ...old, gifHint: false })); }, [setSavedDraft]);

  const clearComposerReply = useCallback(() => {
    setComposerReply(null);
  }, [setComposerReply]);

  const startReplyToMainMessage = useCallback((message) => {
    if (!message?.id) return;
    const mine = String(message.senderId) === String(user?.id);
    const media = messageMedia(message);
    // The reply box names the person, ourselves included: never "You" (list
    // 01 item 7). In a group, the sender, not the group.
    const sender = mine ? null : selectedParticipantProfiles.get(String(message.senderId)) || null;
    const authorName = mine ? viewerDisplayName : (sender?.name || sender?.username || selectedMainThreadName);
    const authorHandle = mine ? selfHandle : (sender?.username ? `@${sender.username}` : selectedMainThreadHandle);
    // A shared post: its title or caption, not "Shared a post with you."
    // (Its picture and title show once its read says it is still there.)
    const shared = sharedPostReplyPreview(normalizeMessageMeta(message.meta));
    setComposerReply({
      mode: "main",
      messageId: String(message.id),
      authorName,
      authorHandle,
      snippet: shared ? "Shared post" : messageSnippet(message.body, media.length > 0),
    });
  }, [selectedMainThreadHandle, selectedMainThreadName, selectedParticipantProfiles, selfHandle, setComposerReply, user?.id, viewerDisplayName]);

  const startEditingMainMessage = useCallback((message) => {
    if (!message?.id || message.pending) return;
    setDeleteConfirmMessageId(null);
    setEditingMessageId(String(message.id));
    setMessageEditDraft(String(message.body || ""));
  }, []);

  const cancelEditingMainMessage = useCallback(() => {
    setEditingMessageId(null);
    setMessageEditDraft("");
  }, []);

  const saveMainMessageEdit = useCallback(async (message) => {
    const body = String(messageEditDraft || "").trim();
    if (!message?.id || !selectedThreadId || !body || mutatingMessageId) return;
    const generation = nativeSessionBoundary.capture();
    const current = () => nativeSessionBoundary.current(generation) && String(selectedThreadIdRef.current) === String(selectedThreadId);
    setMutatingMessageId(String(message.id));
    try {
      const res = await axios.patch(`/rora/main/messages/${message.id}`, {
        threadId: selectedThreadId,
        body,
      });
      if (!current()) return;
      const held = mainMessageHeldReceipt(res, { threadId: selectedThreadId, messageId: message.id, payload: { text: body } }, { kind: 'edit' });
      if (held) {
        heldMessagesRef.current.accept(held);
        if (String(messageEditRef.current.id) === String(message.id) && messageEditRef.current.text.trim() === body) {
          setEditingMessageId(null);
          setMessageEditDraft('');
        }
        return;
      }
      const updated = toMainMessage(res.data?.payload || {});
      setMessages((prev) => prev.map((row) => (
        String(row.id) === String(message.id) ? { ...row, ...updated } : row
      )));
      setThreads((prev) => prev.map((row) => (
        String(row.id) === String(selectedThreadId) && String(row.lastMessage?.id) === String(message.id)
          ? { ...row, lastMessage: { ...row.lastMessage, body: updated.body, editedAt: updated.editedAt } }
          : row
      )));
      if (String(messageEditRef.current.id) === String(message.id) && messageEditRef.current.text.trim() === body) {
        setEditingMessageId(null);
        setMessageEditDraft("");
      }
    } catch (error) {
      if (current()) toast.error(error?.response?.data?.message || error?.message || "Could not edit this message.");
    } finally {
      if (current()) setMutatingMessageId(null);
    }
  }, [messageEditDraft, selectedThreadId, mutatingMessageId]);

  const unsendMainMessage = useCallback(async (message) => {
    if (!message?.id || !selectedThreadId) return;
    setMutatingMessageId(String(message.id));
    try {
      await axios.delete(`/rora/main/messages/${message.id}`, {
        data: { threadId: selectedThreadId },
      });
      setMessages((prev) => prev.filter((row) => String(row.id) !== String(message.id)));
      setComposerReply((prev) => (
        prev?.mode === "main" && String(prev.messageId) === String(message.id) ? null : prev
      ));
      setDeleteConfirmMessageId(null);
      if (String(editingMessageId) === String(message.id)) cancelEditingMainMessage();
      await Promise.all([
        loadThread(selectedThreadId, { silent: true }),
        refreshThreads({ silent: true }),
      ]);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not unsend this message.");
    } finally {
      setMutatingMessageId(null);
    }
  }, [cancelEditingMainMessage, editingMessageId, loadThread, refreshThreads, selectedThreadId, setComposerReply]);

  const startReplyToLookIntoMessage = useCallback((message) => {
    const messageId = message?.id || message?.messageId;
    if (!messageId) return;
    const mine = String(message.senderSubaccountId) === String(lookIntoSelfSubaccountId);
    if (mine && (senderMediaView(message).removed || senderMediaView(message).failed)) return;
    // Our own name in this Verse, never "You" (list 01 item 7).
    const authorName = message?.senderDisplayName || (mine ? viewerDisplayName : "Unknown");
    const authorHandle = message?.senderHandle ? `@${message.senderHandle}` : "";
    const media = messageMedia(message, "lookInto");
    setComposerReply({
      mode: "lookInto",
      messageId: String(messageId),
      authorName,
      authorHandle,
      snippet: messageSnippet(message.text, media.length > 0),
      senderSubaccountId: message?.senderSubaccountId ?? null,
      rootId: message?.rootId || null,
    });
    if (!mine && message?.senderSubaccountId != null) {
      setLookIntoReplyTargetSubaccountId(String(message.senderSubaccountId));
    }
  }, [lookIntoSelfSubaccountId, setComposerReply, viewerDisplayName]);

  const saveLookIntoMessageEdit = useCallback(async (message) => {
    const target = lookIntoThreadRef.current;
    if (target?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) return;
    const text = String(messageEditDraft || "").trim();
    if (lookIntoReturnPending || !target || !message?.id || !text || lookIntoEditFlight.current) return;
    const owned = recoveryOwner(user?.id), startedScope = draftScope;
    const current = () => owned() && draftScopeRef.current === startedScope && sameLookIntoThread(lookIntoThreadRef.current, target);
    lookIntoEditFlight.current = true;
    setMutatingMessageId(String(message.id));
    try {
      const response = await editLookIntoMessage(axios, target, message, text);
      if (!current()) return;
      const held = lookIntoHeldReceipt(response, target, { text, messageId: message.id });
      if (held) heldLookInto.accept(held);
      if (String(messageEditRef.current.id) === String(message.id) && messageEditRef.current.text.trim() === text) {
        setEditingMessageId(null);
        setMessageEditDraft("");
      }
      if (held) return;
      await loadLookIntoThread(target, { silent: true });
      if (current()) loadLookInto({ silent: true });
    } catch (error) {
      if (!current()) return;
      const screening = lookIntoScreeningOutcome(error);
      if (screening) showTextScreeningNotice(screening);
      else toast.error(error?.response?.data?.error || "The edit outcome is unknown. Check the conversation before trying again.");
    } finally {
      lookIntoEditFlight.current = false;
      if (current()) setMutatingMessageId(null);
    }
  }, [loadLookInto, loadLookIntoThread, lookIntoReturnPending, messageEditDraft, user?.id, draftScope, heldLookInto]);

  const deleteActiveLookIntoMessage = useCallback(async (message) => {
    const target = lookIntoThreadRef.current;
    if (target?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) return;
    if (lookIntoReturnPending || !target || !message?.id) return;
    setMutatingMessageId(String(message.id));
    try {
      await deleteLookIntoMessage(axios, target, message);
      setDeleteConfirmMessageId(null);
      setEditingMessageId(null);
      setMessageEditDraft("");
      setComposerReply((prev) => (
        prev?.mode === "lookInto" && String(prev.messageId) === String(message.id) ? null : prev
      ));
      await loadLookIntoThread(target, { silent: true });
      loadLookInto({ silent: true });
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not delete this message.");
    } finally {
      setMutatingMessageId(null);
    }
  }, [loadLookInto, loadLookIntoThread, lookIntoReturnPending, setComposerReply]);

  const settleNativeSubmission = useCallback(async (target, handle, result, owned, current) => {
    const sourceId = nativeRetrySource(handle.scope);
    const local = nativeLocalRef.current[handle.scope];
    if (owned()) rememberNativeFiles(target, result?.data?.operation?.resultId, local?.files);
    if (sourceId) {
      if (!await finishNativeDmRetry({ http: axios, store: recoveryStore, account: user?.id, target, sourceId, handle, result, owned, current })) return;
      nativeSentFiles.current.delete(nativeRetryKey(target, sourceId));
    } else if (owned()) handle.clear();
    if (!owned()) return;
    dropNativeLocal(handle.scope);
    if (current()) await loadLookIntoThread(target, { silent: true, markReadOnLoad: false });
  }, [user?.id, rememberNativeFiles, dropNativeLocal, loadLookIntoThread]);

  const recoverFailedLookInto = useCallback(async (message, remove = false) => {
    const target = lookIntoThreadRef.current, sourceId = String(message.id || message.messageId);
    const owned = recoveryOwner(user?.id), startedScope = draftScope;
    const current = () => owned() && nativeRecoveryActive.current && draftScopeRef.current === startedScope && sameLookIntoThread(lookIntoThreadRef.current, target);
    if (!current() || isNativeLookIntoTarget(target) || lookIntoReturnPending || !senderMediaView(message).failed
      || String(message.senderSubaccountId) !== String(lookIntoSelfSubaccountId)) return;
    const handle = nativeSubmissions.forSubmission(nativeRetrySubmission(sourceId));
    if (nativeFlights.current.has(handle.scope)) return;
    nativeFlights.current.add(handle.scope); setMutatingMessageId(sourceId);
    try {
      const key = nativeRetryKey(target, sourceId);
      if (recoveryStore.get(user?.id, key)) {
        await settleNativeSubmission(target, handle, null, owned, current);
        return;
      }
      if (handle.get()) { toast('A replacement is already saved. Use its message controls to continue.'); return; }
      const latest = toLookIntoMessage(await readFailedNativeDm({ http: axios, target, sourceId, self: lookIntoSelfSubaccountId, current }));
      if (!current()) return;
      if (remove) {
        await deleteNativeFailedCopy(axios, target, sourceId);
        if (!owned()) return;
        nativeSentFiles.current.delete(key);
        if (current()) await loadLookIntoThread(target, { silent: true, markReadOnLoad: false });
        return;
      }
      const media = messageMedia(latest, 'lookInto');
      let files = nativeSentFiles.current.get(key);
      if (!files?.length) {
        if (nativeRetryPicker.current) { toast('Finish selecting the previous attachments first.'); return; }
        files = await new Promise(resolve => {
          const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
          input.accept = attachmentAccept('chat'); input.hidden = true; input.dataset.nativeScanRetryPicker = sourceId;
          let finished = false;
          const finish = value => { if (finished) return; finished = true; input.remove(); nativeRetryPicker.current = null; resolve(value); };
          nativeRetryPicker.current = () => finish([]);
          input.addEventListener('cancel', () => finish([]), { once: true });
          input.onchange = () => finish([...input.files || []]); document.body.appendChild(input); input.click();
        });
      }
      if (!current() || !files?.length) return;
      if (!media.length || files.length !== media.length || files.some((file, index) => file.name !== media[index].name
        || media[index].type && file.type !== media[index].type || media[index].size && file.size !== media[index].size)) {
        toast.error('Select the original attachments to retry this message.'); return;
      }
      // A picker can remain open while an account or moderation state changes.
      await readFailedNativeDm({ http: axios, target, sourceId, self: lookIntoSelfSubaccountId, current });
      if (!current() || handle.get()) return;
      const prepared = await handle.prepare({ verseKey: target.verseKey, verseId: target.verseId == null ? null : Number(target.verseId),
        threadId: target.threadId, ...(latest.text && latest.text !== '[attachment]' ? { text: latest.text } : {}),
        ...(latest.replyToMessageId ? { replyToMessageId: latest.replyToMessageId } : {}), files });
      if (!current()) return; // exact saved operation remains recoverable
      const local = { files: files.map(makeComposerDraft), preparing: false, row: prepared.row };
      nativeLocalRef.current[handle.scope] = local;
      setNativeLocal(old => ({ ...old, [handle.scope]: local }));
      const result = await handle.send(prepared.liveFiles);
      await settleNativeSubmission(target, handle, result, owned, current);
    } catch (error) {
      const refused = nativeAttachmentRefusal(handle.get());
      if (owned() && refused) {
        nativeLocalRef.current[handle.scope]?.files.forEach(revokeComposerDraft);
        setNativeLocal(old => old[handle.scope] ? { ...old, [handle.scope]: { ...old[handle.scope], files: [] } } : old);
      }
      if (current() && !refused) {
        const screening = lookIntoScreeningOutcome(error);
        if (screening) showTextScreeningNotice(screening);
        else toast.error(error?.message || 'The outcome is unknown. Your saved submission is kept.');
      }
    } finally {
      nativeFlights.current.delete(handle.scope);
      if (current()) setMutatingMessageId(null);
    }
  }, [user?.id, draftScope, lookIntoReturnPending, lookIntoSelfSubaccountId, nativeSubmissions, settleNativeSubmission, loadLookIntoThread]);

  // Sending a DM (owner, 8B): the message shows at once, greyed, and turns
  // normal when the server has it; no panel and no spinner. Each submission is
  // saved in the durable journal before the composer clears, under its own
  // operation (useReliableSubmissions), and each conversation has its own queue
  // (lib/sendQueues.js): a message waiting out a retry lets the ones behind it
  // go on. An unknown
  // outcome (a slow or dropped connection) is checked and retried in the
  // background under the same idempotency key, so a message can never arrive
  // twice. Only a definite refusal, or running out of retries, leaves it
  // marked "Not sent", with a tap to try again.
  const settleSentMessage = useCallback((optimisticId, payload) => {
    // Settled by its operation: this copy is that send's, so no other pending
    // send of the conversation may stand for it (sendCopies.js).
    if (payload?.id != null) settledSendIdsRef.current.add(String(payload.id));
    if (payload?.id != null) {
      // The row stays the same row on screen, and its media cross from what it
      // showed while sending to the server's copy (list 01 item 4).
      const serverId = String(payload.id);
      rowKeyRef.current.set(serverId, rowKeyRef.current.get(String(optimisticId)) || String(optimisticId));
      const sending = (shownRowsRef.current || []).find((row) => String(row.id) === String(optimisticId));
      const urls = sending ? messageMedia(sending).map((item) => item?.url || null) : [];
      if (urls.some(Boolean)) {
        settledPreviewRef.current.set(serverId, urls);
        window.setTimeout(() => settledPreviewRef.current.delete(serverId), 5000);
      }
    }
    setMessages((prev) => (
      prev.some((row) => String(row.id) === String(payload.id))
        ? prev.filter((row) => String(row.id) !== String(optimisticId))
        : prev.map((row) => (String(row.id) === String(optimisticId) ? { ...payload, pending: false } : row))
    ));
  }, []);

  const finishScanRetry = useCallback(async (job, payload) => {
    const sourceId = scanRetrySource(job.actions?.scope);
    if (!sourceId) return true;
    if (!await rememberScanRetry({ store: recoveryStore, account: user?.id, threadId: job.threadId,
      sourceId, replacementId: payload?.id, owned: job.owned })) return false;
    // The replacement receipt is saved before deleting the failed copy. A
    // lost DELETE response can only leave cleanup to retry, never a new send.
    try {
      await axios.delete(`/rora/main/messages/${sourceId}`, { data: { threadId: job.threadId } });
      if (!job.owned()) return false;
      await recoveryStore.removeAndFlush(user?.id, scanRetryKey(job.threadId, sourceId));
      const local = sentMediaRef.current.get(sourceId);
      local?.files.forEach(revokeComposerDraft); sentMediaRef.current.delete(sourceId);
      if (String(job.threadId) === String(selectedThreadIdRef.current)) {
        setMessages(prev => prev.filter(row => String(row.id) !== sourceId));
      }
    } catch {
      if (job.owned()) toast.error('The replacement was sent. Remove the earlier failed copy to finish.');
    }
    return true;
  }, [user?.id]);

  // One delivery pass for a queued DM (see lib/sendQueues.js). Every try reuses
  // the submission's own operation: the journal saved it before the composer
  // was cleared, and a try that follows an earlier POST asks the server first,
  // so a message can never arrive twice. A message that must wait before its
  // next try leaves its conversation's queue on a timer, so the messages
  // behind it (a text after a failing video, say) go on meanwhile.
  const deliverQueuedMessage = useCallback(async (job) => {
    const sameThread = () => String(job.threadId) === String(selectedThreadIdRef.current);
    // A new submission about to be posted: nothing its conversation shows now
    // can be its server copy, so its row may stand for a newer one until it
    // settles (sendCopies.js). Not while that conversation has not loaded here.
    const markPosted = () => {
      if (loadedThreadRef.current !== String(job.threadId)) return;
      setMessages((prev) => (prev.some((row) => String(row.id) === String(job.optimisticId))
        ? prev.map((row) => (String(row.id) === String(job.optimisticId) ? { ...row, postedAfter: newestShown(prev, job.threadId) } : row))
        : prev));
    };
    // From here a load showing one of ours may be this message (reconcileSends);
    // nothing carries over from an earlier run of a retried message.
    if (!job.started) Object.assign(job, { started: true, peeking: false, arrivalSeen: false, confirmed: false });
    if (!Number.isInteger(job.attempt)) job.attempt = 0;
    let result = null;
    let stopped = null;
    let held = null;
    for (;;) {
      if (!job.owned()) return undefined;
      // Its first POST: a later try of the same operation keeps that mark.
      if (!job.recovering && job.attempt === 0) markPosted();
      try {
        result = job.actions.get?.()?.state === 'confirmed'
          ? await job.actions.check()
          : await job.actions.retry(job.files.map((draft) => draft.file));
        if (!job.owned()) return undefined;
        if (!result) stopped = { outcome: 'unknown', reason: 'The submission receipt is unavailable. Your saved text is kept.' };
        try { held = mainMessageHeldReceipt(result, job); }
        catch (error) {
          // Keep the original journal. A malformed 202 cannot prove delivery,
          // refusal or a safe new send. The next explicit try checks its ID.
          stopped = { outcome: 'unknown', reason: error.message };
        }
        break;
      } catch (error) {
        if (!job.owned()) return undefined;
        // A rejected replacement still needs the original files. Keep Retry
        // opening the picker instead of retrying the same rejected bytes.
        if (error?.code === "attachment_reselect") job.needsFiles = true;
        const decision = sendFailureDecision(error, job.attempt, { operationState: job.actions.get?.()?.state });
        job.attempt += 1;
        if (decision.action === "abandon") return undefined;
        if (decision.action === "gone") {
          // Another run of this operation (Messages left mid-send) settled or
          // released it: the server's copy, or that run's kept "Not sent" row,
          // shows what happened. This row stood for nothing more.
          setMessages((prev) => prev.filter((row) => String(row.id) !== String(job.optimisticId)));
          if (sameThread()) {
            adoptUnsentSendsRef.current?.(job.threadId);
            void loadThread(job.threadId, { before: null, appendOlder: false, since: null, silent: true });
          }
          return undefined;
        }
        if (decision.action === "committed") {
          // It went through but is no longer visible to its sender: the
          // thread reload shows what is.
          result = { data: {} };
          break;
        }
        // A submission has its own journal entry, so no earlier message holds
        // it back; a slot still taken is this one's own request in flight.
        if (decision.action === "stop" || decision.action === "slot-taken") {
          stopped = decision.action === "stop" ? decision : { outcome: "unknown", reason: null };
          break;
        }
        // Found committed while this try waited for its answer: try again at
        // once (the try checks first and finds it). Otherwise, if a load showed
        // one of ours meanwhile, ask now rather than after the wait.
        if (job.confirmed) {
          job.confirmed = false;
          continue;
        }
        if (job.arrivalSeen) reconcileSendsRef.current?.(job.threadId);
        return { retryInMs: decision.delayMs };
      }
    }
    if (result?.cancelled || stopped?.outcome === "cancelled") {
      // Cancelled on the server before it was ever committed (removed from
      // this or another phone): it can never arrive, and is never sent again.
      if (stopped) job.actions.clear();
      failedSendsRef.current.delete(String(job.optimisticId));
      setMessages((prev) => prev.filter((row) => String(row.id) !== String(job.optimisticId)));
      return undefined;
    }
    if (held) {
      if (scanRetrySource(job.actions?.scope) && !await finishScanRetry(job, { id: `held:${held.heldId}` })) {
        if (job.owned()) toast.error('The replacement receipt could not be saved. The saved send is kept.');
        return undefined;
      }
      if (sameThread()) {
        try { heldMessagesRef.current.accept(held); }
        catch { /* The next authorized view reads the acknowledged hold. */ }
      }
      job.actions.clear();
      failedSendsRef.current.delete(String(job.optimisticId));
      unsentSends.drop(user?.id, job.threadId, job.optimisticId);
      job.files.forEach(revokeComposerDraft);
      setMessages(prev => prev.filter(row => String(row.id) !== String(job.optimisticId)));
      return undefined;
    }
    if (!stopped && scanRetrySource(job.actions?.scope)) {
      const payload = toMainMessage(result?.data?.payload || {});
      if (!await finishScanRetry(job, payload)) {
        if (!job.owned()) return undefined;
        // Leave the confirmed operation in its journal. Never replace it.
        stopped = { outcome: 'unknown', reason: 'The replacement receipt could not be saved. Check the saved send.', retry: false };
      }
    }
    // The journal's row for this message, read before it may be released.
    const saved = stopped ? job.actions.get?.() : null;
    // Failed submissions retain the operation even after an explicit refusal.
    const released = stopped ? false : job.actions.clear();
    if (stopped) {
      // Released, the server holds nothing of it: it stands for no copy.
      const stop = {
        // "Not confirmed": the menu offers "Remove from this phone" (the server is asked to cancel it).
        pending: false, failed: true, failUnknown: stopped.outcome === "unknown",
        failLabel: stoppedSendLabel(stopped.outcome, stopped.reason, { retry: stopped.retry !== false }),
        ...(stopped.retry === false ? { failRetry: false } : {}),
        ...(stopped.mediaRemoved ? { mediaRemoved: true } : {}),
        ...(released ? { postedAfter: null } : {}),
      };
      // "Not sent": never posted again by itself, and kept past this screen
      // and a restart until its sender retries or deletes it (owner, 6 Oct;
      // unsentSends.js).
      const refused = stopped.outcome === "refused";
      const op = released ? null : saved?.id || null;
      // Every later try reuses the original operation and exact snapshot.
      const failed = { ...job, started: false, recovering: !released, refused, op, outcome: stopped.outcome, row: job.row && { ...job.row, ...stop } };
      failedSendsRef.current.set(String(job.optimisticId), failed);
      if (refused && job.owned()) unsentSends.keep(user?.id, job.threadId, unsentEntry(failed, { outcome: stopped.outcome, reason: stopped.reason, op }));
      setMessages((prev) => prev.map((row) => (
        String(row.id) === String(job.optimisticId)
          ? { ...row, ...stop }
          : row
      )));
      // The reason is on the row itself; the website also says it in a toast.
      if (stopped.outcome === "refused" && stopped.reason && !isNativeTrial() && (import.meta.env.VITE_MOBILE_BUNDLED === '1' || !isWebPhone())) toast.error(stopped.reason);
      return undefined;
    }
    unsentSends.drop(user?.id, job.threadId, job.optimisticId);
    const payload = toMainMessage(result?.data?.payload || {});
    const mediaView = senderMediaView(payload);
    if (payload.id && job.files.length && (mediaView.loadingOnError || mediaView.failed)) {
      sentMediaRef.current.set(String(payload.id), { files: job.files, payload: job.payload, owned: job.owned, threadId: job.threadId });
      // Limit local preview retention; evicted media keeps its ordinary loading box.
      while (sentMediaRef.current.size > 8 || [...sentMediaRef.current.values()].reduce((total, value) =>
        total + value.files.reduce((bytes, file) => bytes + (file.file?.size || 0), 0), 0) > 64 * 1024 * 1024) {
        const [key, value] = sentMediaRef.current.entries().next().value;
        value.files.forEach(revokeComposerDraft); sentMediaRef.current.delete(key);
      }
    } else {
      // Released a little later: the row's box shows them until the server's
      // copy has crossed in (list 01 item 4).
      const files = job.files;
      window.setTimeout(() => files.forEach(revokeComposerDraft), 5000);
    }
    if (payload?.id) {
      // The since cursor stays where the last load left it: jumping it to our
      // own message skipped a message stamped earlier but stored later (8B
      // round 3). The next since load brings ours again, deduplicated.
      settleSentMessage(job.optimisticId, payload);
    } else {
      // Confirmed by a later check, which answers with the stored result
      // rather than the message: the thread itself shows it.
      setMessages((prev) => prev.filter((row) => String(row.id) !== String(job.optimisticId)));
      if (sameThread()) void loadThread(job.threadId, { before: null, appendOlder: false, since: null, silent: true });
    }
    void refreshThreads({ silent: true });
    return undefined;
  }, [finishScanRetry, loadThread, refreshThreads, settleSentMessage, user?.id]);
  deliverJobRef.current = deliverQueuedMessage;

  // A load showed a message of ours while a send of that conversation had no
  // answer yet (its answer lost or late, or the send stopped unconfirmed): ask
  // the server, by the send's operation ID, whether it has that send, and if
  // so settle its row at once instead of after the retry wait. By ID, never by
  // text, so two identical messages stay two. The question is read-only: it
  // does not disturb a request in flight, and the send's own next try (which
  // checks first, so nothing is posted twice) settles its journal. A request
  // still hanging for an answer the server already has is let go. (8B Main
  // closure: a lost answer showed the message twice for about 2.2 s, and a
  // hung one could for up to 30 s.)
  const reconcileSends = useCallback((threadId) => {
    const jobs = [
      ...sendQueuesRef.current.inFlight(),
      ...[...failedSendsRef.current.values()].filter((job) => job.recovering && !job.needsFiles),
    ].filter((job) => String(job.threadId) === String(threadId) && job.actions?.peek);
    for (const job of jobs) {
      if (job.peeking) {
        job.arrivalSeen = true;
        continue;
      }
      job.peeking = true;
      job.arrivalSeen = false;
      void job.actions.peek().then((committed) => {
        if (job.owned && !job.owned()) return;
        const held = mainMessageHeldReceipt(committed, job);
        const payload = toMainMessage(committed?.data?.payload || {});
        if (!held && !payload?.id) return;
        if (!held) settleSentMessage(job.optimisticId, payload);
        if (failedSendsRef.current.get(String(job.optimisticId)) === job) {
          // Stopped unconfirmed: its own try finds it now and frees the journal.
          // Its row is the server's copy now, and it is kept "Not sent" no more.
          failedSendsRef.current.delete(String(job.optimisticId));
          if (job.refused) unsentSends.drop(user?.id, job.threadId, job.optimisticId);
          sendQueuesRef.current.enqueue({ ...job, started: false, attempt: 0, owned: recoveryOwner(user?.id), row: null });
        } else if (job.wake) {
          job.wake();
        } else {
          job.confirmed = true;
          job.actions.cancel?.();
        }
      }).catch(() => {
        // Still unknown: its retries go on as planned.
      }).finally(() => {
        job.peeking = false;
      });
    }
  }, [settleSentMessage, user?.id]);
  reconcileSendsRef.current = reconcileSends;

  // The job carries its own submission's journal methods (`actions`), captured
  // when it was saved, so a message keeps going if its sender opens another
  // conversation.
  const enqueueMainMessage = useCallback((job) => {
    sendQueuesRef.current.enqueue({ ...job, owned: recoveryOwner(user?.id) });
  }, [user?.id]);

  // The text a saved submission carries, from its live payload or its journal.
  const submissionText = (job, snapshot = null) => {
    if (job?.payload instanceof FormData) return String(job.payload.get("text") || "");
    if (job?.payload && typeof job.payload === "object") return String(job.payload.text || "");
    const fields = Array.isArray(snapshot?.fields) ? Object.fromEntries(snapshot.fields) : snapshot?.fields || {};
    return String(fields.text || "");
  };
  // A cancelled submission's words go back into an empty composer of the same
  // conversation, so nothing typed is lost.
  const restoreRemovedText = useCallback((job, snapshot = null) => {
    const text = submissionText(job, snapshot).trim();
    if (!text || String(job?.threadId) !== String(selectedThreadIdRef.current)) return;
    setComposerText((old) => (String(old || "").trim() ? old : text));
  }, [setComposerText]);

  // A remembered message whose media can no longer be loaded (list 01): read
  // that one message again, once, and show what the server has for it now.
  // The read is the page just older than the next newer message shown, one row.
  const rereadMessageOnce = useCallback(async (message) => {
    const threadId = selectedThreadIdRef.current;
    const id = String(message?.id ?? "");
    if (!threadId || !/^\d+$/.test(id) || message?.pending || message?.failed) return;
    const key = `${threadId}:${id}`;
    if (mediaRereadRef.current.has(key)) return;
    mediaRereadRef.current.add(key);
    const at = (row) => Date.parse(row?.createdAt || "") || 0;
    const newer = (shownRowsRef.current || [])
      .filter((row) => !row?.pending && !row?.failed && String(row.id) !== id
        && (at(row) > at(message) || (at(row) === at(message) && Number(row.id) > Number(id))))
      .sort((a, b) => at(a) - at(b) || Number(a.id) - Number(b.id))[0];
    try {
      const res = await axios.get(`/rora/main/messages/threads/${threadId}`, {
        params: { limit: 1, ...(newer ? { before: buildCursor(newer.createdAt, newer.id) } : {}) },
      });
      if (String(threadId) !== String(selectedThreadIdRef.current)) return;
      const fresh = (res.data?.messages || []).find((row) => String(row?.id) === id);
      if (fresh) setMessages((prev) => prev.map((row) => (String(row.id) === id ? toMainMessage(fresh) : row)));
    } catch {
      // Left as it is: the picture keeps its own unavailable state.
    }
  }, []);

  const removeScannedMainMessage = useCallback(async message => {
    const owned = recoveryOwner(user?.id), threadId = selectedThreadId;
    if (!owned() || !senderMediaView(message).failed || String(message.senderId) !== String(user?.id)) return;
    if (scanRetryFlight.current.has(String(message.id))) return;
    scanRetryFlight.current.add(String(message.id));
    setMutatingMessageId(String(message.id));
    try {
      await axios.delete(`/rora/main/messages/${message.id}`, { data: { threadId } });
      if (!owned()) return;
      await recoveryStore.removeAndFlush(user?.id, scanRetryKey(threadId, message.id));
      const local = sentMediaRef.current.get(String(message.id));
      local?.files.forEach(revokeComposerDraft); sentMediaRef.current.delete(String(message.id));
      if (String(threadId) === String(selectedThreadIdRef.current)) setMessages(prev => prev.filter(row => String(row.id) !== String(message.id)));
    } catch {
      if (owned()) toast.error('Could not remove this message. Try Remove again.');
    } finally {
      scanRetryFlight.current.delete(String(message.id));
      if (owned() && String(threadId) === String(selectedThreadIdRef.current)) setMutatingMessageId(null);
    }
  }, [selectedThreadId, user?.id]);

  const retryScannedMainMessage = useCallback(async message => {
    const owned = recoveryOwner(user?.id), threadId = selectedThreadId, id = String(message.id);
    const current = () => owned() && String(threadId) === String(selectedThreadIdRef.current);
    if (!current() || !senderMediaView(message).failed || String(message.senderId) !== String(user?.id)
      || scanRetryFlight.current.has(id)) return;
    // A saved replacement owns this retry through transport failures/reloads.
    // Its own pending row is the only place from which to recover it.
    const actions = mainSubmissions.forSubmission(scanRetrySubmission(id));
    if (actions.get() || recoveryStore.get(user?.id, scanRetryKey(threadId, id))) {
      toast('A replacement is already saved. Use its message controls to continue.'); return;
    }
    scanRetryFlight.current.add(id);
    setMutatingMessageId(id);
    let retryFiles = [], queued = false;
    try {
      const fresh = await readRetryMessage({ http: axios, threadId, message, history: shownRowsRef.current, current });
      if (!current()) return;
      const latest = fresh ? toMainMessage(fresh) : null;
      if (!latest || !senderMediaView(latest).failed || String(latest.senderId) !== String(user?.id)) {
        toast(latest ? 'This message has changed. Check the conversation.' : "This message couldn't be checked. Refresh the conversation before retrying.");
        void loadThread(threadId, { silent: true }); return;
      }
      const media = messageMedia(latest);
      const local = sentMediaRef.current.get(id);
      // Each visible copy owns its own object URLs. Removing the old copy
      // must not revoke the replacement's preview.
      let files = local?.owned() ? local.files.map(file => makeComposerDraft(file.file)) : [];
      retryFiles = files;
      if (media.length && !files.length) {
        // Files are not persisted. A NEW operation may use an explicitly
        // reselected set; the saved new operation pins their exact bytes.
        const picked = await new Promise(resolve => {
          const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
          input.accept = attachmentAccept('chat'); input.hidden = true;
          input.dataset.scanRetryPicker = id;
          const finish = value => { input.remove(); resolve(value); };
          input.addEventListener('cancel', () => finish([]), { once: true });
          input.onchange = () => finish([...(input.files || [])]);
          document.body.appendChild(input); input.click();
        });
        if (!current() || !picked.length) return;
        if (picked.length !== media.length || picked.some((file, i) =>
          file.name !== media[i].name || media[i].type && file.type !== media[i].type
          || media[i].size && file.size !== media[i].size)) {
          toast.error('Select the original attachments to retry this message.'); return;
        }
        files = picked.map(makeComposerDraft);
        retryFiles = files;
      }
      if (!current() || actions.get()) return;
      const body = latest.body === '[attachment]' ? '' : latest.body;
      const reply = normalizeMessageMeta(latest.meta).replyToMessageId;
      let payload = { threadId, text: body, ...(reply ? { replyToMessageId: reply } : {}) };
      if (files.length) {
        payload = new FormData(); payload.append('threadId', String(threadId));
        if (body) payload.append('text', body);
        if (reply) payload.append('replyToMessageId', String(reply));
        files.forEach(file => payload.append('attachments', file.file, file.name));
      }
      preparingScopesRef.current.add(actions.scope);
      await actions.prepare(payload);
      if (!current()) return; // durable recovery retains the new operation
      const optimisticId = `tmp_${scanRetrySubmission(id)}`;
      const row = { ...latest, id: optimisticId, pending: true, _moderation: undefined, createdAt: new Date().toISOString() };
      setMessages(prev => [...prev, row]);
      enqueueMainMessage({ optimisticId, threadId, payload, files, row, actions });
      queued = true;
    } catch (error) {
      if (current()) toast.error(error?.message || 'The retry could not be saved. Your message is kept.');
    } finally {
      if (!queued) retryFiles.forEach(revokeComposerDraft);
      preparingScopesRef.current.delete(actions.scope);
      scanRetryFlight.current.delete(id);
      if (current()) setMutatingMessageId(null);
    }
  }, [enqueueMainMessage, loadThread, mainSubmissions, selectedThreadId, user?.id]);

  const preparingSendRef = useRef(false);

  const sendMainMessage = useCallback(async () => {
    const activeReply = composerReply?.mode === "main" ? composerReply : null;
    const replyToMessageId = activeReply?.messageId || null;
    const body = composerText.trim();
    const pendingFiles = composerCanSendMedia ? composerFiles : [];
    const gif = composerCanSendMedia ? normalizeGifPayload(selectedGif) : null;
    if (!selectedThreadId || (!body && pendingFiles.length === 0 && !gif) || !user?.id) return;
    // A send is being saved: a second tap must not send the same draft twice.
    if (preparingSendRef.current) return;
    setUploadPercent(0);
    setAttachmentsNotice("");

    const optimisticId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const optimisticAttachments = [
      ...pendingFiles.map((row) => ({
        name: row.name,
        type: row.type,
        url: row.previewUrl,
        size: row.size,
      })),
      ...(gif ? [{
        name: "GIF",
        type: "gif",
        url: gif.url,
        provider: gif.provider,
        providerId: gif.providerId,
        previewUrl: gif.previewUrl || null,
        // The picker's size: the bubble is its final size from its first frame (list 02 A8b).
        width: gif.width,
        height: gif.height,
      }] : []),
    ];
    const row = {
      id: optimisticId,
      threadId: selectedThreadId,
      senderId: user.id,
      body: body || "[attachment]",
      createdAt: new Date().toISOString(),
      pending: true,
      meta: {
        ...(optimisticAttachments.length > 0 ? { attachments: optimisticAttachments } : {}),
        ...(replyToMessageId ? {
          replyToMessageId,
          replyToName: activeReply?.authorName || null,
          replyToSnippet: activeReply?.snippet || null,
        } : {}),
      },
    };
    jumpToBottom();
    markEntering(optimisticId);
    setMessages((prev) => [...prev, row]);

    let payload;
    if (pendingFiles.length > 0 || gif) {
      payload = new FormData();
      payload.append("threadId", String(selectedThreadId));
      if (body) payload.append("text", body);
      if (replyToMessageId) payload.append("replyToMessageId", String(replyToMessageId));
      if (gif) payload.append("gif", JSON.stringify(gif));
      pendingFiles.forEach((draft) => payload.append("attachments", draft.file, draft.name));
    } else {
      payload = { threadId: selectedThreadId, text: body, ...(replyToMessageId ? { replyToMessageId } : {}) };
    }

    // The submission is saved before anything else: it gets its own journal
    // entry (and operation), so it never waits for another message's slot.
    // Only once it is saved is the composer cleared; a submission that cannot
    // be saved leaves the draft exactly as it was.
    const actions = mainSubmissions.forSubmission(optimisticId);
    preparingSendRef.current = true;
    preparingScopesRef.current.add(actions.scope);
    try {
      const composing = pendingFiles.length ? await composingAttachments.snapshot(user.id, draftScope,
        { threadId: String(selectedThreadId) }, pendingFiles.map(draft => draft.file)) : null;
      await actions.prepare(payload, composing);
      if (composing) await composingAttachments.consumed(user.id, draftScope, composing.id);
    } catch (error) {
      setMessages((prev) => prev.filter((shown) => String(shown.id) !== String(optimisticId)));
      toast.error(error?.message || "This message couldn’t be saved to send. Your draft is kept.");
      preparingScopesRef.current.delete(actions.scope);
      return;
    } finally {
      preparingSendRef.current = false;
    }
    setSavedDraft((old) => (old.text.trim() === body ? { text: "", reply: null, files: [], selection: 0, gifHint: false } : old));
    setComposerFiles((old) => (old === pendingFiles ? [] : old));
    setSelectedGif((old) => (old === selectedGif ? null : old));
    enqueueMainMessage({ optimisticId, threadId: selectedThreadId, payload, files: pendingFiles, row, actions });
    preparingScopesRef.current.delete(actions.scope);
  }, [jumpToBottom, markEntering, enqueueMainMessage, mainSubmissions, setSavedDraft, draftScope, composerCanSendMedia, composerFiles, composerReply, composerText, selectedGif, selectedThreadId, user?.id]);

  // After a restart the journal still has a message's words, but not its files
  // (they are never stored): the same files are picked again and verified
  // against what was saved (type, size and SHA-256) before the saved
  // submission is resumed. A different file is refused, never swapped in.
  const repickFilesFor = useCallback((job, optimisticId) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = attachmentAccept("chat");
    // In the document until the picker answers. iOS WebKit collected a detached
    // input that nothing else held while the picker prepared a video, and the
    // pick never arrived (8B C6, iPhone: 3 of 3 lost detached, 2 of 2 kept).
    input.hidden = true;
    document.body.appendChild(input);
    input.addEventListener("cancel", () => input.remove(), { once: true });
    input.onchange = () => {
      input.remove();
      const picked = [...(input.files || [])];
      if (!picked.length) return;
      failedSendsRef.current.delete(String(optimisticId));
      const resumed = { pending: true, failed: false, failUnknown: false, failLabel: null };
      setMessages((prev) => prev.map((row) => (String(row.id) === String(optimisticId) ? { ...row, ...resumed } : row)));
      sendQueuesRef.current.enqueue({
        ...job,
        files: picked.map((file) => ({ file, name: file.name, type: file.type, size: file.size })),
        needsFiles: false, started: false, attempt: 0, owned: recoveryOwner(user?.id),
        row: job.row && { ...job.row, ...resumed },
      });
    };
    input.click();
  }, [user?.id]);

  // Retry always uses the retained operation. An older unsent row without its
  // original operation cannot safely be resent. Missing files are reselected.
  const retryFailedMainMessage = useCallback(async (message) => {
    if (message.failRetry === false) return;
    const job = failedSendsRef.current.get(String(message.id));
    if (!job || job.final) return;
    if (job.actions?.get()?.removal || job.actions?.get()?.state === "remove_pending") {
      toast.error("Removal is pending. Use Remove from this phone to finish cleanup.");
      return;
    }
    if (job.needsFiles) {
      repickFilesFor(job, message.id);
      return;
    }
    const actions = job.actions;
    if (!actions?.get()) {
      toast.error('The original delivery record is unavailable. This message cannot be retried safely.');
      return;
    }
    failedSendsRef.current.delete(String(message.id));
    if (job.refused) unsentSends.drop(user?.id, job.threadId, message.id);
    const retried = { pending: true, failed: false, failUnknown: false, failLabel: null, createdAt: new Date().toISOString() };
    setMessages((prev) => prev.map((row) => (
      String(row.id) === String(message.id) ? { ...row, ...retried } : row
    )));
    sendQueuesRef.current.enqueue({
      ...job, actions, recovering: true, started: false, attempt: 0,
      owned: recoveryOwner(user?.id), row: job.row && { ...job.row, ...retried },
    });
    preparingScopesRef.current.delete(actions.scope);
  }, [repickFilesFor, user?.id]);

  // Deleting a stopped message: the one action for a message that did not go
  // (owner, 6 Oct: it stays until its sender retries or deletes it; the
  // media-safety "Remove from this phone"). One the server refused, or one
  // never posted, is dropped and nothing is sent. One whose operation the
  // journal still holds (its outcome unknown) is cancelled on the server
  // first, so it can never arrive later: cancelled, its words go back to an
  // empty composer; already committed, its row becomes the real message (never
  // "recalled"); no answer or failed local cleanup, it stays removable with
  // its original snapshot and Send disabled until cleanup can be resolved.
  const deleteFailedMainMessage = useCallback(async (message) => {
    const id = String(message.id);
    const job = failedSendsRef.current.get(id);
    const owned = job?.owned || recoveryOwner(user?.id);
    if (!owned()) return;
    setDeleteConfirmMessageId(null);
    const forget = () => {
      failedSendsRef.current.delete(id);
      unsentSends.drop(user?.id, job?.threadId ?? message.threadId, id);
      (job?.files || []).forEach(revokeComposerDraft);
    };
    const dropRow = () => setMessages((prev) => prev.filter((row) => String(row.id) !== id));
    const retainRemoval = feedback => {
      const kept = { ...message, pending: false, failed: true, failUnknown: true, failRetry: false, failLabel: feedback };
      Object.assign(job, { final: true, needsFiles: false, row: kept });
      setMessages(prev => prev.map(row => String(row.id) === id ? kept : row));
    };
    if (!job?.recovering || typeof job.actions?.remove !== "function") {
      forget();
      dropRow();
      return;
    }
    let outcome;
    let heldOutcome = null;
    try {
      outcome = await job.actions.remove({ validateResult: result => {
        heldOutcome = mainMessageHeldReceipt({ data: result, reconciled: true }, { ...job, row: message });
      } });
    } catch (error) {
      if (!owned()) return;
      const feedback = error?.message || "Could not finish removing this message. Its saved information is still available here.";
      if (error?.removalState === "committed" && error?.result) {
        if (error.result.code === 'content_held') {
          retainRemoval(feedback);
          if (heldOutcome && String(job.threadId) === String(selectedThreadIdRef.current)) {
            try { heldMessagesRef.current.accept(heldOutcome); } catch { /* retired view; journal kept */ }
          }
        } else {
          const payload = toMainMessage(error.result?.payload || error.result || {});
          if (payload?.id) { forget(); settleSentMessage(id, payload); }
        }
      } else {
        // Keep the same action and snapshot, with removal still available.
        // A failed cleanup must never turn its row into a Send retry.
        retainRemoval(feedback);
      }
      toast.error(feedback);
      return;
    }
    if (!owned()) return;
    if (outcome?.state === "remove_pending") {
      const feedback = "Rora has not confirmed removal yet. Sending stays stopped; use Remove from this phone to try again.";
      retainRemoval(feedback);
      toast.error(feedback);
      return;
    }
    forget();
    if (outcome?.state === "committed") {
      if (heldOutcome) {
        if (String(job.threadId) === String(selectedThreadIdRef.current)) {
          try { heldMessagesRef.current.accept(heldOutcome); } catch { /* later authorized read restores it */ }
        }
        dropRow();
        toast('This message is waiting for review. Removing its local copy did not cancel the review.');
      } else {
        const payload = toMainMessage(outcome.result?.payload || outcome.result || {});
        if (payload?.id) settleSentMessage(id, payload);
        else dropRow();
        toast("This message had already been sent.");
      }
    } else {
      dropRow();
      if (outcome?.state === "cancelled") restoreRemovedText(job, outcome.snapshot);
      else if (outcome?.state !== "none") toast("Removed from this phone. If Rora already received it, it will still appear.");
    }
    if (String(job.threadId) === String(selectedThreadIdRef.current)) {
      void loadThread(job.threadId, { before: null, appendOlder: false, since: null, silent: true });
    }
  }, [loadThread, restoreRemovedText, settleSentMessage, user?.id]);

  // Messages of the open conversation kept "Not sent" from an earlier visit or
  // session (unsentSends.js): each gets its row back and a job for its tap or
  // delete, once. One whose operation the journal still holds is recovering,
  // so the saved-submission recovery below leaves it alone and a tap retries
  // it under that operation. One whose operation is gone, or whose files did
  // not survive, is final: it can be read and deleted, never sent as it stands.
  adoptUnsentSendsRef.current = (threadId) => {
    if (!user?.id || threadId == null || String(threadId) !== String(selectedThreadId)) return;
    const live = liveSendJobs();
    // This conversation's saved submissions, by operation.
    const savedScopes = new Map(mainSubmissions.saved.map(({ scope, row }) => [String(row.id), scope]));
    for (const entry of unsentSends.list(user.id, threadId)) {
      if (live.some((job) => String(job.optimisticId) === entry.id || (entry.op && job.op === entry.op))) continue;
      const scope = entry.op ? savedScopes.get(String(entry.op)) : null;
      const recovering = Boolean(scope);
      const actions = recovering ? mainSubmissions.forScope(scope) : null;
      const saved = actions?.get();
      const removing = saved?.removal || saved?.state === "remove_pending";
      const decided = saved?.operationDecided === true;
      const shown = unsentRow(entry, user.id, { retry: recovering && !removing && !decided });
      if (decided) Object.assign(shown, { failRetry: false, failLabel: "Not sent · Your saved text is kept. Use a new message to send again." });
      if (recovering && !removing && !decided && entry.files.length && !isUnusableFileMessage(entry.reason) && entry.reason !== MEDIA_REMOVED_MESSAGE) Object.assign(shown, { failRetry: true, failLabel: 'Reselect the same files to retry. The original message is kept.' });
      if (removing) Object.assign(shown, { failRetry: false, failUnknown: true, failLabel: saved.message || "Removal is pending. Sending stays stopped." });
      failedSendsRef.current.set(entry.id, {
        optimisticId: entry.id, threadId, payload: unsentPayload(entry), files: [],
        recovering, refused: true, op: entry.op, final: Boolean(removing) || !recovering || decided,
        needsFiles: recovering && !decided && entry.files.length > 0,
        owned: recoveryOwner(user.id),
        actions,
        row: shown,
      });
    }
  };

  // Submissions left in this conversation's journal by an earlier session (the
  // app closed mid-send, or Messages was left), including C5's one slot per
  // conversation: shown pending and finished in the background, kept "Not
  // sent" if the server had refused them, or asking for their files again when
  // they had any. A message kept "Not sent" is never posted by itself.
  const savedSubmissions = activeMode === "main" ? mainSubmissions.saved : [];
  const savedSubmissionsKey = savedSubmissions.map(({ scope, row }) => `${scope}=${row.state}`).join("|");
  useEffect(() => {
    if (!selectedThreadId || !user?.id || activeMode !== "main") return;
    adoptUnsentSendsRef.current?.(selectedThreadId);
    const keptOps = new Set(unsentSends.list(user.id, selectedThreadId).map((entry) => entry.op).filter(Boolean));
    for (const { scope, row: seen } of savedSubmissions) {
      // The journal as it is now, not as this render saw it: a send that was
      // answered or moved on since (its job already gone from the queue) must
      // not come back as a leftover (8B C6: a re-picked send was answered
      // before this ran, and its stopped row returned beside the message).
      const row = mainSubmissions.forScope(scope).get();
      if (!row || row.state !== seen.state || row.attempts !== seen.attempts) continue;
      // A job of this session owns it already (or is being saved), or it is
      // kept "Not sent".
      const owned = (job) => job.actions?.scope === scope;
      if (keptOps.has(String(row.id)) || preparingScopesRef.current.has(scope) || sendQueuesRef.current.has(owned) || [...failedSendsRef.current.values()].some(owned)) continue;
      const actions = mainSubmissions.forScope(scope);
      const fields = Array.isArray(row.snapshot?.fields)
        ? Object.fromEntries(row.snapshot.fields)
        : row.snapshot?.fields || {};
      const optimisticId = `tmp_saved_${row.id}`;
      const entry = unsentEntry(
        { optimisticId, threadId: selectedThreadId, payload: fields, files: row.snapshot?.files },
        { reason: row.message || null },
      );
      if (row.removal || row.state === "remove_pending") {
        const shown = { id: optimisticId, threadId: selectedThreadId, senderId: user.id,
          body: entry.text.trim() || "[attachment]", createdAt: new Date(row.at || Date.now()).toISOString(),
          pending: false, failed: true, failUnknown: true, failRetry: false,
          failLabel: row.message || "Removal is pending. Sending stays stopped.", meta: unsentMeta(entry) };
        failedSendsRef.current.set(optimisticId, { optimisticId, threadId: selectedThreadId,
          payload: unsentPayload(entry), files: [], recovering: true, final: true, op: row.id,
          row: shown, owned: recoveryOwner(user.id), actions });
        setMessages(prev => prev.some(item => String(item.id) === optimisticId) ? prev : [...prev, shown]);
        // This handler catches persistence errors and retains a visible,
        // removable row. Both existing recovery ownership guards stay above.
        void deleteFailedMainMessage(shown);
        continue;
      }
      if (row.state === "failed") {
        // Keep the original operation across restart, including a refusal.
        unsentSends.keep(user.id, selectedThreadId, { ...entry, op: row.id, createdAt: new Date(row.at || Date.now()).toISOString() });
        adoptUnsentSendsRef.current?.(selectedThreadId);
        const kept = failedSendsRef.current.get(optimisticId)?.row;
        if (kept) setMessages((prev) => (prev.some((shown) => String(shown.id) === optimisticId) ? prev : [...prev, kept]));
        continue;
      }
      const needsFiles = entry.files.length > 0 && row.state !== 'confirmed';
      const shown = {
        id: optimisticId,
        threadId: selectedThreadId,
        senderId: user.id,
        body: entry.text.trim() || "[attachment]",
        createdAt: new Date(row.at || Date.now()).toISOString(),
        pending: !needsFiles,
        failed: needsFiles,
        failUnknown: needsFiles,
        failLabel: needsFiles ? "Pick the same file again to finish sending, or remove it." : null,
        meta: unsentMeta(entry),
      };
      setMessages((prev) => (prev.some((item) => String(item.id) === optimisticId) ? prev : [...prev, shown]));
      const payload = unsentPayload(entry);
      if (needsFiles) {
        failedSendsRef.current.set(optimisticId, { optimisticId, threadId: selectedThreadId, payload, files: [], recovering: true, needsFiles: true, op: row.id, row: shown, owned: recoveryOwner(user.id), actions });
        // Sent before the restart: whether the server has it is worth one look.
        if (row.attempts > 0) {
          const ownedRecovery = recoveryOwner(user.id);
          void actions.check().then(async (settled) => {
            if (!settled?.data || !ownedRecovery()) return;
            if (scanRetrySource(actions.scope) && !await finishScanRetry({ actions, threadId: selectedThreadId, owned: ownedRecovery }, toMainMessage(settled.data.payload || {}))) return;
            failedSendsRef.current.delete(optimisticId);
            setMessages((prev) => prev.filter((item) => String(item.id) !== optimisticId));
            actions.clear();
            void loadThread(selectedThreadId, { before: null, appendOlder: false, since: null, silent: true });
          }).catch(() => { /* still unknown: the row keeps its choice */ });
        }
        continue;
      }
      sendQueuesRef.current.enqueue({
        optimisticId, threadId: selectedThreadId, payload, files: [], recovering: true, op: row.id, row: shown,
        owned: recoveryOwner(user.id),
        actions,
      }, { front: true });
    }
    // Once per saved submission state and conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedSubmissionsKey, selectedThreadId]);

  const sendLookIntoMessage = useCallback(async () => {
    if (lookIntoFileRefusal || savedDraft.sendGuard?.unknown) return;
    const target = lookIntoThread;
    if (!target?.verseKey || !target?.threadId) return;
    if (target.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION) return;
    if (!composerCanReply) return;
    const activeReply = composerReply?.mode === "lookInto" ? composerReply : null;
    const replyToMessageId = activeReply?.messageId || null;
    const recipientSubaccountId = String(lookIntoReplyTargetSubaccountId || "").trim() || null;

    const body = composerText.trim();
    const pendingFiles = composerCanSendMedia ? composerFiles : [];
    const gif = composerCanSendMedia ? normalizeGifPayload(selectedGif) : null;
    if (!body && pendingFiles.length === 0 && !gif) return;

    const owned = recoveryOwner(user?.id), startedScope = draftScope;
    const current = () => owned() && draftScopeRef.current === startedScope && sameLookIntoThread(lookIntoThreadRef.current, target);
    const submitted = () => {
      if (!current()) return false;
      setSavedDraft(old => old.text.trim() === body ? { text: '', reply: null, files: [], selection: 0, gifHint: false } : clearLookIntoSendGuard(old));
      setComposerFiles(old => old === pendingFiles ? [] : old);
      setSelectedGif(old => old === selectedGif ? null : old);
      return true;
    };
    if (nativeSendLock.current) return;
    jumpToBottom();
    if (MESSAGE_ATTACHMENT_RELEASE.enabled && pendingFiles.length && !isNativeLookIntoTarget(target)) {
      nativeSendLock.current = true; setLookIntoSending(true);
      const handle = nativeSubmissions.forSubmission(crypto.randomUUID());
      nativeSendLock.current = handle.scope;
      const local = { files: pendingFiles, preparing: true, row: { id: handle.scope.split(':').at(-1), kind: 'native_message', state: 'pending',
        snapshot: { fields: { text: body, threadId: String(target.threadId) }, files: pendingFiles.map(file => ({ name: file.name, type: file.type })) } } };
      setNativeLocal(old => ({ ...old, [handle.scope]: local }));
      nativeFlights.current.add(handle.scope);
      try {
        const composing = await composingAttachments.snapshot(user.id, draftScope,
          { verseKey: target.verseKey, verseId: target.verseId == null ? null : Number(target.verseId), threadId: String(target.threadId) }, pendingFiles.map(draft => draft.file));
        const prepared = await handle.prepare({ verseKey: target.verseKey, verseId: target.verseId == null ? null : Number(target.verseId), threadId: String(target.threadId),
          ...(body ? { text: body } : {}), ...(replyToMessageId ? { replyToMessageId: String(replyToMessageId) } : {}),
          ...(gif ? { gif } : {}), files: pendingFiles.map(draft => draft.file) }, composing);
        if (composing) await composingAttachments.consumed(user.id, draftScope, composing.id);
        submitted(); // The exact text and source descriptors are durable before dispatch.
        setNativeLocal(old => ({ ...old, [handle.scope]: { ...local, preparing: false, row: prepared.row } }));
        if (nativeSendLock.current === handle.scope) { nativeSendLock.current = false; if (current()) setLookIntoSending(false); }
        const result = await handle.send(prepared.liveFiles);
        if (owned() && result?.data) {
          rememberNativeFiles(target, result.data.operation?.resultId, pendingFiles);
          await settleNativeSubmission(target, handle, result, owned, current);
        }
      } catch (error) {
        if (owned()) {
          const row = handle.get() || { ...local.row, state: 'failed', failureCode: error.code };
          const refused = nativeAttachmentRefusal(row);
          if (refused) local.files.forEach(revokeComposerDraft);
          setNativeLocal(old => ({ ...old, [handle.scope]: { ...local, files: refused ? [] : local.files, preparing: false, row } }));
        }
        const screening = lookIntoScreeningOutcome(error);
        if (current() && screening) showTextScreeningNotice(screening);
      } finally { nativeFlights.current.delete(handle.scope); if (nativeSendLock.current === handle.scope) { nativeSendLock.current = false; if (current()) setLookIntoSending(false); } }
      return;
    }
    const sendFlight = {};
    nativeSendLock.current = sendFlight;
    setLookIntoSending(true);
    setUploadPercent(0);
    const optimisticId = `tmp_lookinto_${Date.now()}`;
    const optimisticAttachments = [
      ...pendingFiles.map((row) => ({
        name: row.name,
        type: row.type,
        url: row.previewUrl,
        size: row.size,
      })),
      ...(gif ? [{
        name: "GIF",
        type: "gif",
        url: gif.url,
        provider: gif.provider,
        providerId: gif.providerId,
        previewUrl: gif.previewUrl || null,
      }] : []),
    ];

    const optimistic = {
      id: optimisticId,
      messageId: optimisticId,
      threadId: target.threadId,
      senderSubaccountId: Number(lookIntoSelfSubaccountId || target.subaccountId || 0),
      senderDisplayName: "You",
      senderPfp: null,
      text: body || (optimisticAttachments.length > 0 ? "[attachment]" : ""),
      attachments: optimisticAttachments,
      replyToMessageId,
      ...(target.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION ? {
        depth: activeReply ? 1 : 0,
        rootId: activeReply?.rootId || activeReply?.messageId || optimisticId,
      } : {}),
      createdAt: new Date().toISOString(),
      pending: true,
    };

    setLookIntoMessages((prev) => [...prev, optimistic]);

    try {
      if (isNativeLookIntoTarget(target)) {
        const hubMedia = target.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL;
        const result = hubMedia ? await composingHubAttachments.send(user.id, draftScope,
          { verseId: Number(target.verseId), roomId: Number(target.roomId), channelId: Number(target.channelId) },
          { text: body, files: pendingFiles.length ? pendingFiles.map(draft => draft.file) : gif ? [providerGifAttachment(gif)] : [], replyToMessageId: activeReply?.messageId || null })
          : await sendNativeLookIntoReply(axios, target, {
          text: body,
          files: pendingFiles,
          gif,
          reply: activeReply,
          onUploadProgress: (event) => {
            if (!current() || !event?.total) return;
            const percent = Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100)));
            setUploadPercent(percent);
          },
        });
        if (!current()) return;
        if (result?.held) {
          if (pendingFiles.length || gif || lookIntoHeldItems({ ok: true, items: [result.held] }, target).length !== 1) throw Error('The review receipt could not be matched.');
          heldLookInto.accept(result.held);
          submitted();
          setLookIntoMessages(prev => prev.filter(row => String(row.id) !== optimisticId));
          setUploadPercent(0);
          return;
        }
        if (hubMedia) {
          await composingHubAttachments.consumed(user.id, draftScope);
          if (!current()) return;
          // Verified identity replaces the local row; media reads still use the
          // authorized attachment path, never a retained upload URL.
          setLookIntoMessages(prev => prev.map(row => String(row.id) === optimisticId ? {
            ...row, id: result.messageId, messageId: result.messageId, sendAccepted: true,
            createdAt: result.createdAt,
            attachments: (result.attachments || []).map(file => ({ attachmentId: file.id, name: file.name, type: file.mimeType })),
          } : row));
        }
        if (!submitted()) return;
        pendingFiles.forEach(revokeComposerDraft);
        await loadLookIntoThread(target, { silent: true, markReadOnLoad: true });
        await loadLookInto({ silent: true });
        setUploadPercent(0);
        return;
      }
      const form = new FormData();
      form.append("verseKey", String(target.verseKey));
      form.append("threadId", String(target.threadId));
      // Phase 5: instance identity so the sender subaccount resolves by
      // (user_id, verse_id); a self-verse send without it fails closed server-side.
      if (target.verseId) form.append("verseId", String(target.verseId));
      if (body) form.append("text", body);
      if (replyToMessageId) form.append("replyToMessageId", String(replyToMessageId));
      if (recipientSubaccountId) form.append("recipientSubaccountId", String(recipientSubaccountId));
      if (gif) {
        form.append("gif", JSON.stringify(gif));
      }
      pendingFiles.forEach((draft) => form.append("attachments", draft.file, draft.name));

      const res = await guardLookIntoSend({ draft: savedDraft, text: body, hasMedia: pendingFiles.length > 0 || Boolean(gif),
        persist: draftRecovery.persist, current,
        post: () => axios.post("/rora/main/messages/look-into/send", form, {
        onUploadProgress: (event) => {
          if (!current() || !event?.total) return;
          const percent = Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100)));
          setUploadPercent(percent);
        },
      }) });
      if (!current()) return;
      const held = lookIntoHeldReceipt(res, target, { text: body, hasAttachments: pendingFiles.length > 0 || Boolean(gif), replyToMessageId });
      if (held) {
        heldLookInto.accept(held);
        submitted();
        setLookIntoMessages(prev => prev.filter(row => String(row.id) !== optimisticId));
        setUploadPercent(0);
        return;
      }
      const payload = toLookIntoMessage(res.data?.message || {});
      if (!payload?.id) throw Error("Delivery receipt is missing.");
      if (!submitted()) return;
      if (payload?.id) {
        setLookIntoMessages((prev) => prev.map((row) => (
          String(row.id) === optimisticId
            ? { ...payload, pending: false }
            : row
        )));
        // As for Main: the since cursor is not jumped to our own message.
      } else {
        setLookIntoMessages((prev) => prev.filter((row) => String(row.id) !== optimisticId));
      }

      pendingFiles.forEach(revokeComposerDraft);
      await markLookIntoRead(target);
      await loadLookInto({ silent: true });
      setUploadPercent(0);
    } catch (error) {
      if (!current()) return;
      const errorCode = String(error?.response?.data?.code || "").trim().toLowerCase();
      const fileRefusal = unusableFileError(error) ? errorCode
        : error instanceof ReliableSendTransportError && error.status === 400 && !error.ambiguous && unusableFileCode(error.category) ? error.category : '';
      const screening = lookIntoScreeningOutcome(error);
      if (fileRefusal) {
        pendingFiles.forEach(revokeComposerDraft);
        setComposerFiles(old => old === pendingFiles ? [] : old);
        setSelectedGif(old => old === selectedGif ? null : old);
        setSavedDraft(old => clearLookIntoSendGuard({ ...old, files: [], gifHint: false, fileRefusal }));
        setAttachmentsNotice('');
      } else if (screening) {
        setSavedDraft(old => isNativeLookIntoTarget(target) ? clearLookIntoSendGuard(old) : ({ ...old, sendGuard: lookIntoSendFailure(error, body, pendingFiles.length > 0 || Boolean(gif)) }));
        showTextScreeningNotice(screening);
      } else if (!isNativeLookIntoTarget(target)) {
        setSavedDraft(old => ({ ...old, sendGuard: lookIntoSendFailure(error, body, pendingFiles.length > 0 || Boolean(gif)) }));
      } else {
        setAttachmentsNotice('This message could not be confirmed. Your draft is kept.');
      }
      setLookIntoMessages((prev) => prev.filter((row) => String(row.id) !== optimisticId));
      setUploadPercent(0);
    } finally {
      if (nativeSendLock.current === sendFlight) nativeSendLock.current = false;
      if (current()) setLookIntoSending(false);
    }
  }, [jumpToBottom, composerCanReply, composerCanSendMedia, composerFiles, composerReply, composerText, loadLookInto, loadLookIntoThread, lookIntoReplyTargetSubaccountId, lookIntoSelfSubaccountId, lookIntoThread, markLookIntoRead, selectedGif, draftScope, setSavedDraft, user?.id, nativeSubmissions, rememberNativeFiles, settleNativeSubmission, heldLookInto, lookIntoFileRefusal, savedDraft, draftRecovery]);

  const recoverNativeSubmission = async (entry, retry = false) => {
    if (nativeFlights.current.has(entry.scope)) return;
    const owned = recoveryOwner(user?.id), startedScope = draftScope, target = lookIntoThread;
    const current = () => owned() && nativeRecoveryActive.current && draftScopeRef.current === startedScope && sameLookIntoThread(lookIntoThreadRef.current, target);
    nativeFlights.current.add(entry.scope);
    const handle = nativeSubmissions.forScope(entry.scope);
    try {
      if (!handle.get()) throw Error('This delivery was not saved. Your original selection is still in the composer.');
      const sourceId = nativeRetrySource(handle.scope);
      if (sourceId && recoveryStore.get(user?.id, nativeRetryKey(target, sourceId))) {
        await settleNativeSubmission(target, handle, null, owned, current); return;
      }
      const result = retry ? await handle.retry((nativeLocalRef.current[entry.scope]?.files || composerFiles).map(draft => draft.file)) : await handle.check();
      if (!owned()) return;
      if (result?.data) await settleNativeSubmission(target, handle, result, owned, current);
      else toast.error("No receipt is visible yet. The original submission is still saved.");
    } catch (error) {
      if (owned() && nativeAttachmentRefusal(handle.get())) {
        const local = nativeLocalRef.current[entry.scope];
        local?.files?.forEach(revokeComposerDraft);
        setNativeLocal(old => old[entry.scope] ? { ...old, [entry.scope]: { ...old[entry.scope], files: [] } } : old);
      }
      if (current()) {
        // A retry refusal does not disprove the original attempt. Keep its row
        // and exact operation, even when the latest attempt was screened out.
        const screening = lookIntoScreeningOutcome(error);
        if (screening) showTextScreeningNotice(screening);
        else toast.error(error?.message || "Could not reconcile the saved submission.");
      }
    }
    finally { nativeFlights.current.delete(entry.scope); }
  };

  const stopTyping = threadTyping.stopTyping;
  const sendMessage = useCallback(async () => {
    if (activeMode === "main") {
      // Sending ends our "is typing" at once (list 01 item 6).
      stopTyping();
      await sendMainMessage();
      return;
    }
    await sendLookIntoMessage();
  }, [activeMode, sendLookIntoMessage, sendMainMessage, stopTyping]);

  const activeLookIntoIsDirectMessage = activeMode === "lookInto"
    && (lookIntoThread?.surfaceKind || LOOK_INTO_MEDIUM.DIRECT_MESSAGE) === LOOK_INTO_MEDIUM.DIRECT_MESSAGE;
  const activeCallThreadId = activeMode === "main"
    ? (selectedThreadId ? String(selectedThreadId) : null)
    : (activeLookIntoIsDirectMessage && lookIntoThread?.threadId ? String(lookIntoThread.threadId) : null);

  const activeLookIntoVerseMeta = getVerseMeta(lookIntoThread?.verseKey, metaMap);
  const activeLookIntoFontClass = lookIntoVerseFontClass(
    lookIntoThread || {},
    activeLookIntoVerseMeta?.fontClass,
  );
  const activeLookIntoFontStyle = lookIntoThread?.nativeFontFamily
    ? { fontFamily: lookIntoThread.nativeFontFamily }
    : undefined;
  const activeLookIntoGroupRows = useMemo(() => {
    // Phase 5: select the active instance's group (`v:<verseId>` for self-verses)
    // so reply targets come only from THIS self-verse, not its siblings.
    const groupKey = String(lookIntoThread?.instanceKey || lookIntoThread?.verseKey || "").trim().toLowerCase();
    if (!groupKey) return [];
    return groupedLookInto.get(groupKey) || [];
  }, [groupedLookInto, lookIntoThread?.instanceKey, lookIntoThread?.verseKey]);
  const lookIntoReplyTargets = useMemo(() => {
    const entries = new Map();
    const maybePush = (idRaw, labelRaw, handleRaw = "", pfpRaw = "") => {
      if (idRaw == null) return;
      const id = String(idRaw).trim();
      if (!id) return;
      if (String(lookIntoSelfSubaccountId || "") === id) return;
      const label = String(labelRaw || "").trim() || (handleRaw ? `@${handleRaw}` : `User ${id}`);
      const handle = String(handleRaw || "").trim();
      const pfp = String(pfpRaw || "").trim();
      entries.set(id, {
        id,
        label: handle ? `${label} (@${handle})` : label,
        shortLabel: label,
        handle: handle ? `@${handle}` : "",
        pfp,
      });
    };

    for (const row of activeLookIntoGroupRows || []) {
      for (const party of row?.otherParties || []) {
        maybePush(
          party?.subaccountId ?? party?.subAccountId ?? party?.id,
          party?.displayName || party?.name || party?.username,
          party?.username,
          party?.pfp || party?.profilePicture || party?.avatar || ""
        );
      }
    }

    for (const party of lookIntoThread?.otherParties || []) {
      maybePush(
        party?.subaccountId ?? party?.subAccountId ?? party?.id,
        party?.displayName || party?.name || party?.username,
        party?.username,
        party?.pfp || party?.profilePicture || party?.avatar || ""
      );
    }

    for (const row of lookIntoMessages || []) {
      maybePush(
        row?.senderSubaccountId,
        row?.senderDisplayName,
        row?.senderHandle || "",
        row?.senderPfp || ""
      );
    }

    return [...entries.values()];
  }, [activeLookIntoGroupRows, lookIntoMessages, lookIntoSelfSubaccountId, lookIntoThread?.otherParties]);
  useEffect(() => {
    if (activeMode !== "lookInto") return;
    const activeTarget = String(lookIntoReplyTargetSubaccountId || "");
    if (activeTarget && lookIntoReplyTargets.some((row) => String(row.id) === activeTarget)) return;
    if (lookIntoReplyTargets.length === 1) {
      setLookIntoReplyTargetSubaccountId(String(lookIntoReplyTargets[0].id));
      return;
    }
  }, [activeMode, lookIntoReplyTargetSubaccountId, lookIntoReplyTargets]);
  const activeLookIntoSelectedTarget = useMemo(() => {
    const normalizeParty = (party) => {
      if (!party || typeof party !== "object") return null;
      const id = String(
        party?.subaccountId
        ?? party?.subAccountId
        ?? party?.id
        ?? ""
      ).trim();
      const shortLabel = String(
        party?.displayName
        || party?.name
        || party?.username
        || (id ? `User ${id}` : "")
      ).trim();
      return {
        id,
        shortLabel: shortLabel || "Look Into",
        handle: party?.username ? `@${party.username}` : "",
        pfp: String(party?.pfp || party?.profilePicture || party?.avatar || "").trim(),
      };
    };

    const explicit = String(lookIntoReplyTargetSubaccountId || "").trim();
    const threadParties = Array.isArray(lookIntoThread?.otherParties) ? lookIntoThread.otherParties : [];
    if (explicit) {
      const matchingThreadParty = threadParties.find((party) => (
        String(party?.subaccountId ?? party?.subAccountId ?? party?.id ?? "").trim() === explicit
      ));
      const normalizedThreadParty = normalizeParty(matchingThreadParty);
      if (normalizedThreadParty) return normalizedThreadParty;

      const matchingTarget = lookIntoReplyTargets.find((row) => String(row.id) === explicit) || null;
      if (matchingTarget) return matchingTarget;

      const matchingSender = lookIntoMessages.find((row) => String(row?.senderSubaccountId || "").trim() === explicit);
      if (matchingSender) {
        return {
          id: explicit,
          shortLabel: String(matchingSender.senderDisplayName || `User ${explicit}`).trim(),
          handle: String(matchingSender.senderHandle || "").trim(),
          pfp: String(matchingSender.senderPfp || "").trim(),
        };
      }
    }

    const normalizedFirstThreadParty = normalizeParty(threadParties[0]);
    if (normalizedFirstThreadParty) return normalizedFirstThreadParty;
    return lookIntoReplyTargets[0] || null;
  }, [lookIntoMessages, lookIntoReplyTargetSubaccountId, lookIntoReplyTargets, lookIntoThread?.otherParties]);
  const activeLookIntoNative = isNativeLookIntoTarget(lookIntoThread);
  const activeWorkDiscussion = activeMode === "lookInto" && lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION;
  const activeLookIntoHeaderAvatar = String(
    (!activeLookIntoNative ? activeLookIntoSelectedTarget?.pfp : "")
    || lookIntoThread?.otherParties?.[0]?.pfp
    || lookIntoThread?.otherParties?.[0]?.profilePicture
    || lookIntoThread?.otherParties?.[0]?.avatar
    || lookIntoThread?.iconUrl
    || ""
  ).trim();
  const activeLookIntoHeaderName = String(
    (activeLookIntoNative ? lookIntoThread?.title : activeLookIntoSelectedTarget?.shortLabel)
    || lookIntoThread?.otherParties?.[0]?.displayName
    || lookIntoThread?.title
    || lookIntoThread?.thread?.title
    || activeLookIntoVerseMeta?.displayName
    || "Look Into"
  ).trim() || "Look Into";
  const activeLookIntoVerseTitle = <NativeVerseTitle packet={verseDisplayPacket(lookIntoThread || {})}>
    {activeLookIntoVerseMeta?.displayName || 'Verse'}
  </NativeVerseTitle>;
  const activeLookIntoNativeHeader = activeLookIntoNative ? <>{activeLookIntoVerseTitle}
    {lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL
      ? ` / #${lookIntoThread?.title || "channel"}` : `.${lookIntoThread?.title || "work"}`}
  </> : "";
  const handleLookIntoReplyTargetChange = useCallback((nextTargetIdRaw) => {
    const nextTargetId = String(nextTargetIdRaw || "").trim();
    setLookIntoReplyTargetSubaccountId(nextTargetId);
    const nextRow = findLookIntoRowForTarget(lookIntoThread?.instanceKey || lookIntoThread?.verseKey, nextTargetId);
    if (!nextRow) return;
    if (
      String(nextRow.threadId || "") === String(lookIntoThread?.threadId || "")
      && String(nextRow.instanceKey || nextRow.verseKey || "") === String(lookIntoThread?.instanceKey || lookIntoThread?.verseKey || "")
    ) {
      return;
    }
    void openLookIntoThread(nextRow, {
      preserveReplyTarget: true,
      preferredReplyTargetId: nextTargetId,
    });
  }, [findLookIntoRowForTarget, lookIntoThread?.threadId, lookIntoThread?.instanceKey, lookIntoThread?.verseKey, openLookIntoThread]);
  const savedReplyContext = (
    composerReply && (
      (activeMode === "main" && composerReply.mode === "main") ||
      (activeMode === "lookInto" && composerReply.mode === "lookInto")
    )
  ) ? composerReply : null;
  const replyRemoved = activeMode === 'lookInto' && lookIntoMessages.some(message =>
    String(message.id || message.messageId) === String(savedReplyContext?.messageId)
    && String(message.senderSubaccountId) === String(lookIntoSelfSubaccountId) && senderMediaView(message).removed);
  // A reply to a Main message on screen: our own name for our own message (a
  // draft saved before list 01 may say "You"), and a shared post's thumbnail
  // and title or caption (list 01 item 7).
  const mainReplyTarget = activeMode === "main" && savedReplyContext?.messageId
    ? messages.find((row) => String(row.id) === String(savedReplyContext.messageId)) || null : null;
  const mainReplyPreview = mainReplyTarget
    ? sharedPostReplyPreview(normalizeMessageMeta(mainReplyTarget.meta), { threadId: selectedThreadId, messageId: mainReplyTarget.id }) : null;
  const mainReplyContext = mainReplyTarget ? {
    ...savedReplyContext,
    ...(String(mainReplyTarget.senderId) === String(user?.id) ? { authorName: viewerDisplayName } : {}),
    ...(mainReplyPreview ? { preview: mainReplyPreview } : {}),
  } : savedReplyContext;
  const activeReplyContext = replyRemoved ? { ...savedReplyContext, snippet: MEDIA_REMOVED_MESSAGE } : mainReplyContext;
  const showComposer = activeMode === "main" ? !!selectedThreadId : !!lookIntoThread?.threadId;
  // Release 2.2.19n (owner, 20 Nov: N16): the phone's ⋮ menu. A DM: Close DM, Block (Unblock while blocked), Mute
  // (Unmute while muted) and Report. A group: its details and Mute. A Look Into chat: Enter Verse; it has no mute of
  // its own on the server yet (the mute route is the Main threads'), so none is offered there.
  const phoneConversationMenuItems = !isPhone || !showComposer ? []
    : activeMode === "lookInto"
      ? conversationMenuItems({
        kind: "lookInto",
        canMute: false,
        enterVerse: composerCanEnterVerse ? "available" : lookIntoVerseComingSoon ? "coming_soon" : null,
      })
      : selectedThread
        ? conversationMenuItems({
          kind: selectedThread.kind === "group" ? "group" : "dm",
          blocked: Boolean(openDmRelation?.blocked),
          mutedUntil: readMutedUntil(selectedThread),
          canBlock: selectedMainThreadUserId != null,
          canReport: selectedMainThreadUserId != null,
        })
        : [];
  // The wider screens' ⋮ (ConversationMenu) offers the same Mute and Unmute, so a mute set on the phone can be lifted
  // anywhere; "" while the open conversation is not muted.
  const selectedThreadMuteDetail = activeMode === "main" ? mutedUntilText(readMutedUntil(selectedThread)) : "";
  // One path for both menus. The dialogs are the same centred ones on every screen size.
  const chooseConversationAction = (key) => {
    const threadId = selectedThreadIdRef.current;
    if (key === "enter-verse") enterVerseMessaging();
    else if (key === "group-details") setGroupManageOpen(true);
    else if (key === "close-dm") {
      setConversationDialog({ type: "close", open: true, threadId, who: selectedConversationWho });
    } else if (key === "block" || key === "unblock") void handlePhoneBlock();
    else if (key === "mute") {
      setConversationDialog({
        type: "mute", open: true, threadId, who: selectedConversationWho, group: selectedThread?.kind === "group",
      });
    } else if (key === "unmute") void unmuteConversation(threadId, selectedConversationWho);
    else if (key === "report") void handleReportCounterpart();
  };
  const closeConversationDialog = () => {
    setConversationDialog((dialog) => (dialog ? { ...dialog, open: false } : dialog));
  };
  const composerPlaceholder = activeMode === "lookInto" && activeLookIntoNative
    ? (lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.CHANNEL
      ? `Message #${lookIntoThread?.title || "channel"}`
      : "Add to this work's discussion")
    : "";
  // Phone stack screen: active-thread view is shown only when the user pushed
  // into a thread AND there is a conversation to render. Otherwise the phone
  // shows the thread list. Desktop/tablet ignore this entirely.
  const phoneThreadScreen = isPhone && phoneThreadOpen && showComposer;
  const panelConversationTitle = activeMode === "main"
    ? (selectedMainThreadName || "No thread")
    : (() => {
      const base = (activeLookIntoNative ? lookIntoThread?.title : activeLookIntoSelectedTarget?.shortLabel)
        || lookIntoThread?.title || lookIntoThread?.thread?.title || "Look Into";
      const aestheticVerse = isAestheticVerseLabel(lookIntoThread?.verseKey || lookIntoThread?.verseName || activeLookIntoVerseMeta?.displayName);
      return aestheticVerse && isAestheticVerseLabel(base)
        ? decorateVerseTitle(base)
        : base;
    })();
  const panelConversationMeta = activeMode === "main"
    ? (selectedThread?.counterpart?.username ? `@${selectedThread.counterpart.username}` : "")
    : activeLookIntoVerseTitle;
  const panelRealtimeStatus = activeLookIntoNative
    ? "Recipe polling"
    : (!realtimeEnabled
      ? "Disabled"
      : (realtimeState === "on"
        ? "Connected"
        : (realtimeState === "connecting"
          ? "Connecting"
          : (realtimeFallback ? "Polling fallback" : "Offline"))));
  const panelRealtimeTone = panelRealtimeStatus === "Connected"
    ? "is-good"
    : (panelRealtimeStatus === "Connecting" ? "is-warn" : "is-muted");
  const panelCallStatus = roomStatus === "connected"
    ? "connected"
    : (activeCall?.status || "No active call");
  const panelParticipants = roomParticipants.length > 0
    ? `${roomParticipants.length} in call`
    : (activeCall?.participantCount ? `${activeCall.participantCount} in call` : "0 participants");
  const panelRoomName = lkSession.roomName || activeCall?.provider_room_id || "n/a";
  const panelRailLabel = leftRailTab === "dms" ? "DM rail active" : "Look Into rail active";
  const hostUserId = activeCall?.creator_user_id ?? callSession?.creator_user_id;
  const hostSubaccountId = activeCall?.creator_subaccount_id ?? callSession?.creator_subaccount_id;
  // Two missing ids are not a match: a Main call has no sub-account on either
  // side, so the person being called was treated as its creator and saw End
  // call in the header for a call they never joined (owner, 6 Nov).
  const sameId = (left, right) => String(left ?? "").trim() !== "" && String(left).trim() === String(right ?? "").trim();
  const callCreatedByMe = !!(activeCall?.id || callSession?.id) && (
    sameId(hostUserId, user?.id) || sameId(hostSubaccountId, lookIntoSelfSubaccountId)
  );
  const hasRoomHandle = (roomStatus === "connected" || roomStatus === "connecting" || roomStatus === "error") && !!callSession?.id;
  const vcProfilesByIdentity = useMemo(() => {
    const profiles = {};
    const add = (kind, idRaw, profile) => {
      const id = String(idRaw || "").trim();
      if (!id || !profile) return;
      profiles[`${kind}:${id}`] = profile;
      profiles[id] = profile;
    };

    if (activeMode === "main") {
      add("user", user?.id, {
        ...user,
        displayName: viewerDisplayName,
      });
      for (const profile of selectedThread?.participantProfiles || []) {
        add("user", profile?.id ?? profile?.userId, profile);
      }
      add(
        "user",
        selectedThread?.counterpart?.id ?? selectedThread?.counterpart?.userId,
        selectedThread?.counterpart,
      );
      return profiles;
    }

    add("sub", lookIntoSelfSubaccountId, {
      ...user,
      displayName: viewerDisplayName,
    });
    for (const row of activeLookIntoGroupRows || []) {
      for (const party of row?.otherParties || []) {
        add("sub", party?.subaccountId ?? party?.subAccountId ?? party?.id, party);
      }
    }
    for (const party of lookIntoThread?.otherParties || []) {
      add("sub", party?.subaccountId ?? party?.subAccountId ?? party?.id, party);
    }
    return profiles;
  }, [
    activeLookIntoGroupRows,
    activeMode,
    lookIntoSelfSubaccountId,
    lookIntoThread?.otherParties,
    selectedThread?.counterpart,
    selectedThread?.participantProfiles,
    user,
    viewerDisplayName,
  ]);
  useEffect(() => {
    if (isPhone && !phoneThreadOpen) { configureCall(null); return; }
    const scope = activeMode === 'main' ? { scope: 'main' } : lookIntoThread?.verseKey ? { scope: 'verse', verseKey: lookIntoThread.verseKey } : null;
    configureCall({ key: JSON.stringify([user?.id, scope, activeCallThreadId]), threadId: activeCallThreadId, scope,
      account: user?.id, selfSubaccountId: lookIntoSelfSubaccountId, profiles: vcProfilesByIdentity,
      title: selectedMainThreadName || lookIntoThread?.title || 'Rora', kind: activeMode === 'main' ? selectedThread?.kind : 'group',
      username: user?.username, captureReturn: rememberConversationReturn, returnTo: { path: location.pathname + location.search + location.hash, state: location.state } });
  }, [configureCall, activeMode, activeCallThreadId, lookIntoThread?.verseKey, lookIntoThread?.title,
    user?.id, user?.username, lookIntoSelfSubaccountId, vcProfilesByIdentity, selectedMainThreadName, selectedThread?.kind,
    location.pathname, location.search, location.hash, location.state, rememberConversationReturn, isPhone, phoneThreadOpen]);
  // The provider outlives this route; an unmounted conversation has no idle
  // call UI to refresh. configure preserves any admitted/in-flight session.
  useEffect(() => () => configureCall(null), [configureCall]);

  const historyTarget = activeCallThreadId ? { scope: activeMode === 'main' ? 'main' : 'verse', threadId: activeCallThreadId,
    ...(activeMode === 'main' ? {} : { verseKey: lookIntoThread?.verseKey }) } : null;
  const callHistory = useCallHistory(historyTarget, !!activeCallThreadId && (!isPhone || phoneThreadOpen), call.historyRevision, user?.id);
  const renderCall = card => <CallTimelineCard key={`call-${card.sessionId}`} startedAt={card.startedAt} endedAt={card.endedAt}
    durationSeconds={card.durationSeconds} active={card.status === 'active'} canJoin={card.canJoin && !call.callBusy}
    callerUsername={vcProfilesByIdentity[`${card.caller?.kind === 'user' ? 'user' : 'sub'}:${card.caller?.id}`]?.username}
    lifecycle={card.lifecycle}
    viewerIsCaller={card.caller?.id != null && String(card.caller.id) === String(card.caller?.kind === 'user' ? user?.id : lookIntoSelfSubaccountId)}
    onCallBack={handleVoiceCallClick} callBackDisabled={callBusy || callRefused || !activeCallThreadId}
    onJoin={() => call.joinCall({ card })} />;

  // Navigation (including old joinCallSession state) is never consent to answer.
  // The island and timeline invoke the global controller from explicit taps.

  const tabletCollapsedRailTitle = tabletCollapsedRailMode === "lookInto" ? "LI" : "DM's";
  const tabletCollapsedTargets = tabletCollapsedRailMode === "lookInto" ? collapsedLookIntoRows : collapsedDmTargets;

  const toggleTabletCollapsedMode = useCallback(() => {
    if (tabletCollapsedRailMode === "lookInto") {
      switchToDmRail();
      return;
    }
    switchToLookIntoRail();
  }, [switchToDmRail, switchToLookIntoRail, tabletCollapsedRailMode]);

  const selectTabletCollapsedTarget = useCallback((target) => {
    if (tabletCollapsedRailMode === "lookInto") {
      if (!target?.threadId || target?.capabilities?.canPreview === false) return;
      void openLookIntoThread(target);
      return;
    }
    if (!target?.threadId) return;
    openMainThread(target.threadId);
  }, [openLookIntoThread, openMainThread, tabletCollapsedRailMode]);

  const cycleTabletLookIntoVerse = useCallback((direction) => {
    setTabletLookIntoVerseIndex((current) => {
      const total = collapsedLookIntoVerseKeys.length;
      if (total <= 1) return current;
      return (current + direction + total) % total;
    });
  }, [collapsedLookIntoVerseKeys.length]);

  const onTabletRailTouchStart = useCallback((event) => {
    if (tabletCollapsedRailMode !== "lookInto") return;
    const touch = event.touches?.[0];
    if (!touch) return;
    tabletCollapsedRailSwipeRef.current = {
      x: touch.clientX,
      y: touch.clientY,
    };
  }, [tabletCollapsedRailMode]);

  const onTabletRailTouchEnd = useCallback((event) => {
    if (tabletCollapsedRailMode !== "lookInto") return;
    const start = tabletCollapsedRailSwipeRef.current;
    tabletCollapsedRailSwipeRef.current = null;
    const touch = event.changedTouches?.[0];
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 36 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    cycleTabletLookIntoVerse(deltaX < 0 ? 1 : -1);
  }, [cycleTabletLookIntoVerse, tabletCollapsedRailMode]);

  const phoneListRef = useRef(null);
  usePhoneListNavigation({
    enabled: isPhone && !phoneThreadScreen,
    surfaceRef: phoneListRef,
    tab: leftRailTab,
    onDms: switchToDmRail,
    onLookInto: switchToLookIntoRail,
    onBack: returnToPreviousMainPage,
  });
  // Chat screen: a swipe right from the left edge of the chat (the first
  // 32px, BACK_EDGE_PX in swipeGestures.js) goes back to whichever list it
  // came from (the app-wide swipe back). Elsewhere in the chat a sideways
  // swipe on a message is swipe-to-reply (useMessageGestures).
  const phoneThreadPaneRef = useRef(null);
  // The back button slides the chat away as a finished swipe does; a swipe
  // has already moved it off, so it only closes.
  const goBackFromPhoneThread = useSwipeBack({
    enabled: phoneThreadScreen,
    element: phoneThreadPaneRef,
    onBack: closePhoneThread,
    ignore: PHONE_THREAD_SWIPE_IGNORE,
  });
  // Android's system Back does the same: an open DM closes to its list. Opening
  // a conversation adds no history entry, so without this Back left Messages
  // altogether (Feed -> Messages -> a DM -> Back landed on Feed; from a
  // notification tap it minimised the app). A no-op on the web and on iOS,
  // which have no hardware back (useDismissLayer).
  useDismissLayer(phoneThreadScreen, goBackFromPhoneThread);

  return (
    <section className={`main-section main-messages-section${isPhone ? " is-phone-messages" : ""}`} data-phone-view={isPhone ? (phoneThreadScreen ? "thread" : "list") : undefined}>
      <div className="main-messages-layout">
        <div
          className={`main-messaging-core${isTabletMessagesLayout ? " is-tablet-layout" : ""}${isTabletMessagesLayout && tabletRailExpanded ? " is-tablet-rail-expanded" : ""}${isTabletMessagesLayout && !tabletRailExpanded ? " is-tablet-rail-collapsed" : ""}`}
          data-phone-view={isPhone ? (phoneThreadScreen ? "thread" : "list") : undefined}
        >
          <aside
            ref={phoneListRef}
            data-swipe-ignore={isPhone ? "true" : undefined}
            className={`main-messages-left${isTabletMessagesLayout ? " is-tablet-rail" : ""}${isTabletMessagesLayout && !tabletRailExpanded ? " is-tablet-collapsed" : ""}${isTabletMessagesLayout && tabletRailExpanded ? " is-tablet-expanded" : ""}`}
            data-tutorial-anchor="messages-list"
            data-collapsed-mode={tabletCollapsedRailMode}
            data-verse-key={tabletCollapsedRailMode === "lookInto" ? activeCollapsedLookIntoVerseKey : ""}
          >
            {isTabletMessagesLayout && !tabletRailExpanded ? (
              <div
                className="main-messages-tablet-rail"
                onTouchStart={onTabletRailTouchStart}
                onTouchEnd={onTabletRailTouchEnd}
              >
                {tabletCollapsedRailMode === "lookInto" && collapsedLookIntoBackground ? (
                  <span
                    className="main-messages-tablet-rail-bg"
                    aria-hidden="true"
                    style={{ backgroundImage: `url("${collapsedLookIntoBackground}")` }}
                  />
                ) : null}
                <button
                  type="button"
                  className="main-messages-tablet-mode-toggle"
                  onClick={toggleTabletCollapsedMode}
                >
                  {tabletCollapsedRailTitle}
                </button>
                <div className="main-messages-tablet-avatar-stack">
                  {tabletCollapsedTargets.length > 0 ? tabletCollapsedTargets.map((target, index) => {
                    const avatar = tabletCollapsedRailMode === "lookInto"
                      ? (target?.otherParties?.[0]?.pfp || target?.otherParties?.[0]?.profilePicture || target?.otherParties?.[0]?.avatar || target?.iconUrl || "")
                      : target?.avatar;
                    const label = tabletCollapsedRailMode === "lookInto"
                      ? (target?.otherParties?.[0]?.displayName || target?.title || target?.verseName || `Thread ${index + 1}`)
                      : target?.label;
                    const selected = tabletCollapsedRailMode === "lookInto"
                      ? (activeMode === "lookInto" && String(lookIntoThread?.threadId || "") === String(target?.threadId || "") && String(lookIntoThread?.verseKey || "") === String(target?.verseKey || ""))
                      : (activeMode === "main" && String(selectedThreadId || "") === String(target?.threadId || ""));
                    return (
                      <button
                        key={`tablet-target-${tabletCollapsedRailMode}-${target?.threadId || target?.id || index}`}
                        type="button"
                        className={`main-messages-tablet-avatar-btn${selected ? " is-selected" : ""}`}
                        onClick={() => selectTabletCollapsedTarget(target)}
                        aria-label={label}
                        title={label}
                      >
                        {avatar ? (
                          <img src={avatar} alt={label} className="main-thread-avatar" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="main-thread-avatar is-fallback">
                            {String((label || "U").charAt(0)).toUpperCase()}
                          </span>
                        )}
                      </button>
                    );
                  }) : (
                    <span className="main-messages-tablet-empty">
                      {tabletCollapsedRailMode === "lookInto" ? "No verse chats" : "No DMs"}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="main-messages-tablet-rail-toggle"
                  onClick={() => setTabletRailExpanded(true)}
                  aria-label="Expand messages rail"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            ) : (
              <>
                {isTabletMessagesLayout ? (
                  <button
                    type="button"
                    className="main-messages-tablet-rail-toggle is-expanded"
                    onClick={() => setTabletRailExpanded(false)}
                    aria-label="Collapse messages rail"
                  >
                    <ChevronLeft size={16} />
                  </button>
                ) : null}
                {/* Which list is showing was carried by the class alone; the
                    pressed state says it to VoiceOver and TalkBack. */}
                <div className="main-message-rail-tabs" data-active-tab={leftRailTab} data-tutorial-anchor="messages-tabs">
                  <button
                    type="button"
                    className={leftRailTab === "dms" ? "is-active" : ""}
                    onClick={switchToDmRail}
                    aria-pressed={leftRailTab === "dms"}
                  >
                    {/* New messages across all DMs, in red, and nothing when
                        there are none (owner, 7 Nov; was the number of rows). */}
                    <span>Direct messages</span><UnreadBadge count={unreadCounts.direct} />
                  </button>
                  <button
                    type="button"
                    className={leftRailTab === "lookInto" ? "is-active" : ""}
                    onClick={switchToLookIntoRail}
                    aria-pressed={leftRailTab === "lookInto"}
                  >
                    <span>Look Into</span><UnreadBadge count={unreadCounts.lookInto} />
                  </button>
                </div>

                {leftRailTab === "dms" ? (
                  <ThreadList
                    accountId={user?.id}
                    visible={!isPhone || !phoneThreadOpen}
                    loadingThreads={loadingThreads}
                    threads={threads}
                    viewerDisplayName={viewerDisplayName}
                    selectedThreadId={isPhone || activeMode === "main" ? selectedThreadId : null}
                    onSelectThread={openMainThread}
                    onOpenProfile={(profile) => {
                      const profileUserId = firstNumberId(profile?.id, profile?.userId);
                      if (profileUserId) void openProfileForUser(profileUserId);
                    }}
                    contactQuery={contactQuery}
                    onChangeContactQuery={setContactQuery}
                    contacts={contacts}
                    onStartDm={startDm}
                    startingDmId={startingDmId}
                    onCreateGroup={() => setGroupCreateOpen(true)}
                  />
                ) : (
                  <LookIntoRail
                    accountId={user?.id}
                    visible={!isPhone || !phoneThreadOpen}
                    loading={loadingLookInto}
                    groupedRows={groupedLookInto}
                    activeKey={isPhone || activeMode === "lookInto" ? `${lookIntoThread?.instanceKey || lookIntoThread?.verseKey || ""}:${lookIntoThread?.threadId || ""}` : ""}
                    activeThread={isPhone || activeMode === "lookInto" ? lookIntoThread : null}
                    onOpenThread={openLookIntoThreadFromList}
                    onOpenForTarget={openLookIntoThreadForTarget}
                    onEnterVerse={enterVerseMessaging}
                    replyTargets={activeMode === "lookInto" ? lookIntoReplyTargets : []}
                    activeSelectedTarget={activeMode === "lookInto" ? activeLookIntoSelectedTarget : null}
                    replyTargetSubaccountId={lookIntoReplyTargetSubaccountId}
                    onChangeReplyTarget={handleLookIntoReplyTargetChange}
                    requireTargetSelection={isPhone}
                  />
                )}
              </>
            )}
          </aside>

          <div ref={phoneThreadPaneRef} className="main-messages-center">
            {!showComposer ? (
              <div className="main-empty-state">
                <p>Select a conversation to start chatting or make some friends :)</p>
              </div>
            ) : (
              <>
                <header className={`main-chat-head${activeMode === "lookInto" ? " is-look-into-chat" : ""}`}>
                  {isPhone ? (
                    <button
                      type="button"
                      className="main-messages-mobile-back"
                      onClick={goBackFromPhoneThread}
                      aria-label="Back to conversations"
                    >
                      <ChevronLeft size={26} />
                    </button>
                  ) : null}
                  <div className="main-chat-head-main">
                    {activeMode === "main" ? (
                      <>
                        {/* A group (or anyone) without a picture shows Rora's
                            default picture, as the conversation list does (owner, 6 Nov). */}
                        <ProtectedImage src={selectedMainThreadAvatar || DEFAULT_PFP_URL} alt="" className="main-thread-avatar main-chat-head-avatar" referrerPolicy="no-referrer" />
                        {selectedMainThreadUserId ? (
                          <button
                            type="button"
                            className={`main-chat-head-profile-link${chatHeadNameSize(selectedMainThreadName)}`}
                            onClick={() => void openProfileFromConversation(selectedMainThreadUserId, selectedThread?.counterpart?.username)}
                          >
                            {selectedMainThreadName}
                          </button>
                        ) : (
                          <h3 className={chatHeadNameSize(selectedMainThreadName).trim() || undefined}>{selectedMainThreadName}</h3>
                        )}
                      </>
                    ) : (
                      <div className={`main-look-into-head-copy${activeLookIntoNative ? " is-native-medium" : ""}`}>
                        {activeLookIntoNative ? (
                          <div className="main-chat-head-meta-copy is-native-medium">
                            <h3 className={activeLookIntoFontClass} style={activeLookIntoFontStyle}>{activeLookIntoNativeHeader}</h3>
                          </div>
                        ) : (
                          <>
                        {activeLookIntoHeaderAvatar ? (
                          <img
                            src={activeLookIntoHeaderAvatar}
                            alt={activeLookIntoHeaderName}
                            className="main-thread-avatar main-chat-head-avatar"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="main-thread-avatar main-chat-head-avatar is-fallback">
                            {String((activeLookIntoHeaderName || "U").charAt(0)).toUpperCase()}
                          </span>
                        )}
                        <div className="main-chat-head-meta-copy">
                          <h3>{activeLookIntoHeaderName}</h3>
                          <p className={activeLookIntoFontClass} style={activeLookIntoFontStyle}>
                            {activeLookIntoVerseTitle}
                          </p>
                        </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={`main-chat-head-right${activeMode === "lookInto" ? " is-look-into-only" : ""}`}>
                    {activeMode === "lookInto" && (composerCanEnterVerse || lookIntoVerseComingSoon) ? (
                      <button
                        type="button"
                        className="main-inline-btn main-enter-verse-btn"
                        onClick={() => enterVerseMessaging()}
                      >
                        {lookIntoVerseComingSoon ? "Coming soon" : <>Enter Verse <ArrowUpRight size={13} /></>}
                      </button>
                    ) : null}
                    {activeMode === "main" ? (
                      <div className="main-vc-ready main-vc-ready-inline">
                        {(roomParticipants.length > 0 || activeCall?.participantCount) ? (
                          <p>{roomParticipants.length > 0 ? `${roomParticipants.length} in call` : `${activeCall.participantCount} in call`}</p>
                        ) : null}
                        <div className="main-vc-actions">
                          {!isPhone ? (
                            <ConversationMenu
                              kind={selectedThread?.kind === "group" ? "group" : "dm"}
                              displayName={selectedMainThreadName}
                              disabled={conversationActionBusy}
                              onCloseDm={() => setCloseDmConfirmOpen(true)}
                              onOpenGroup={() => setGroupManageOpen(true)}
                              onLeaveGroup={() => setGroupManageOpen(true)}
                              onBlock={() => void handleBlockCounterpart()}
                              onReport={() => void handleReportCounterpart()}
                              mutedDetail={selectedThreadMuteDetail}
                              onMute={() => chooseConversationAction("mute")}
                              onUnmute={() => chooseConversationAction("unmute")}
                            />
                          ) : null}
                          <div className="main-vc-call-pill">
                          <button
                            type="button"
                            className="main-vc-icon-btn"
                            onClick={handleVoiceCallClick}
                            disabled={callBusy || callRefused || !activeCallThreadId}
                            aria-label={activeCall?.id || hasRoomHandle ? "Join voice call" : "Start voice call"}
                            title={activeCall?.id || hasRoomHandle ? "Join voice call" : "Start voice call"}
                          >
                            <Phone size={16} />
                          </button>
                          <button
                            type="button"
                            className="main-vc-icon-btn"
                            onClick={handleVideoCallClick}
                            disabled={callBusy || callRefused || !activeCallThreadId}
                            aria-label={activeCall?.id || hasRoomHandle ? "Join video call" : "Start video call"}
                            title={activeCall?.id || hasRoomHandle ? "Join video call" : "Start video call"}
                          >
                            <Video size={16} />
                          </button>
                          </div>
                          {callCreatedByMe ? (
                            <button
                              type="button"
                              className="main-vc-icon-btn is-danger"
                              onClick={cancelCall}
                              disabled={callBusy || (!activeCall?.id && !callSession?.id)}
                              aria-label="End call"
                              title="End call"
                            >
                              <PhoneOff size={16} />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    {/* Release 2.2.19n (owner, 20 Nov: N16): the ⋮ sits furthest right and opens a small menu
                        beside itself (the half sheet it replaced is gone). */}
                    {isPhone && phoneConversationMenuItems.length > 0 ? (
                      <ConversationOptionsMenu
                        items={phoneConversationMenuItems}
                        onSelect={chooseConversationAction}
                        triggerClassName="main-messages-mobile-detail-btn"
                      />
                    ) : null}
                  </div>
                </header>

                <CallBanner
                  callNotice={null}
                  realtimeState={realtimeState}
                  realtimeEnabled={realtimeEnabled}
                  realtimeFallback={realtimeFallback}
                  realtimeDetail={realtimeDetail}
                  showDevRealtimeLabel={showDevRealtimeLabel}
                />

                <div
                  ref={chatBodyRef}
                  className={`main-chat-body${activeMode === "lookInto" && activeLookIntoNative ? " is-native-look-into" : ""}`}
                  onClick={(event) => {
                    if (!isPhone) return;
                    const target = event.target instanceof Element ? event.target : null;
                    if (target?.closest(".main-chat-row, .main-native-message")) return;
                    setSelectedActionMessageId(null);
                  }}
                >
                  {activeMode === "main" && (pagination?.hasMore || olderError) ? (
                    <div className="main-chat-older" role="status" aria-live="polite" data-older={olderError ? "failed" : loadingOlder ? "loading" : "more"}>
                      {loadingOlder ? (
                        <span className="main-chat-older-note">Loading older messages…</span>
                      ) : olderError ? (
                        <span className="main-chat-older-note is-error">
                          Couldn’t load older messages.
                          <button
                            type="button"
                            className="main-inline-btn"
                            onClick={() => {
                              setOlderError(false);
                              askForOlderPage();
                            }}
                          >
                            Try again
                          </button>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {callHistory.error ? <p role="status">{callHistory.error}</p> : null}
                  {callHistory.more ? <button type="button" className="main-inline-btn" style={{ minHeight: 48 }} onClick={callHistory.loadMore}>Older calls</button> : null}
                  {lookIntoThread?.surfaceKind === LOOK_INTO_MEDIUM.WORK_DISCUSSION ? (
                    <div hidden={!activeWorkDiscussion} className="main-look-work-container">
                      <LookIntoWorkDiscussion key={user?.id} target={lookIntoThread} accountId={user?.id} isPhone={isPhone}
                        open={activeWorkDiscussion && (!isPhone || phoneThreadOpen)} composerTarget={workComposerTarget}
                        onSnapshot={receiveWorkDiscussion} readerRef={workDiscussionReader} />
                    </div>
                  ) : null}
                  {activeWorkDiscussion ? null : (activeMode === "main" ? loadingThread : loadingLookIntoThread) ? (
                    <div className="main-empty-state">
                      <LoadingState />
                    </div>
                  ) : (activeMode === "main" ? threadError : lookIntoThreadError) ? (
                    <div className="main-empty-state is-error">
                      <p>{activeMode === "main" ? threadError : lookIntoThreadError}</p>
                    </div>
                  ) : activeMode === "lookInto" && activeLookIntoNative ? (
                    <LookIntoNativeConversation
                      target={lookIntoThread}
                      messages={lookIntoMessages}
                      failureControls={channelFailure.controls}
                      recoveryRows={channelFailure.recoveryRows}
                      isPhone={isPhone}
                      selectedActionMessageId={selectedActionMessageId}
                      onSelectedActionMessageChange={setSelectedActionMessageId}
                      selfSubaccountId={lookIntoSelfSubaccountId}
                      onReply={startReplyToLookIntoMessage}
                      onOpenImage={item => openImageAttachmentViewer({ ...item, lookInto: true })}
                      attachmentAccess={lookIntoAttachmentAccess}
                      renderText={linkifyMessage}
                      editingMessageId={editingMessageId}
                      editDraft={messageEditDraft}
                      deleteConfirmMessageId={deleteConfirmMessageId}
                      mutatingMessageId={mutatingMessageId}
                      onStartEdit={(message) => {
                        setDeleteConfirmMessageId(null);
                        setEditingMessageId(String(message.id));
                        setMessageEditDraft(String(message.text || ""));
                      }}
                      onEditDraftChange={setMessageEditDraft}
                      onCancelEdit={cancelEditingMainMessage}
                      onSaveEdit={saveLookIntoMessageEdit}
                      onRequestDelete={(message) => {
                        cancelEditingMainMessage();
                        setDeleteConfirmMessageId(String(message.id));
                      }}
                      onCancelDelete={() => setDeleteConfirmMessageId(null)}
                      onConfirmDelete={deleteActiveLookIntoMessage}
                    />
                  ) : (activeMode === "main" ? messages.length === 0 : lookIntoMessages.length === 0) && callHistory.cards.length === 0 ? (
                    <div className="main-chat-empty-center">
                      <p>No messages yet.</p>
                    </div>
                  ) : (
                    activeMode === "main"
                      ? (() => {
                        let prevDateKey = "";
                        let previousMessage = null;
                        const enterReduced = prefersReducedMotion();
                        return mergeCallTimeline(shownMessages, callHistory.cards).map(({ message, call: card }) => {
                          if (card) { previousMessage = null; return renderCall(card); }
                          const mine = String(message.senderId) === String(user?.id);
                          const senderProfile = selectedParticipantProfiles.get(String(message.senderId)) || null;
                          const mediaView = mine ? senderMediaView(message) : { removed: false, failed: false, loadingOnError: false };
                          const localMedia = sentMediaRef.current.get(String(message.id));
                          const rawMedia = messageMedia(message);
                          // One key for a send's row from its first frame to the server's copy (list 01).
                          const rowKey = rowKeyRef.current.get(String(message.id)) || String(message.id);
                          const settledPreview = settledPreviewRef.current.get(String(message.id));
                          const media = mediaView.removed ? [] : rawMedia.map((item, index) => {
                            const checkingPreview = mediaView.loadingOnError && localMedia?.owned() && localMedia.files[index]?.previewUrl
                              ? localMedia.files[index].previewUrl : null;
                            // What the bubble showed while sending: the preview it keeps
                            // until the server's copy crosses in (list 01 item 4).
                            const preview = message.pending || message.failed ? item?.url || null
                              : checkingPreview || settledPreview?.[index] || null;
                            return { ...item, ...(checkingPreview ? { url: checkingPreview } : {}), preview };
                          });
                          const messageMeta = normalizeMessageMeta(message?.meta);
                          const replyId = messageMeta.replyToMessageId || messageMeta.replyToId || null;
                          const replyTarget = replyId
                            ? messages.find((row) => String(row.id) === String(replyId))
                            : null;
                          const replySenderProfile = replyTarget
                            ? selectedParticipantProfiles.get(String(replyTarget.senderId)) || null
                            : null;
                          const replyName = (replyTarget
                            ? (String(replyTarget.senderId) === String(user?.id)
                              ? viewerDisplayName
                              : (replySenderProfile?.name || replySenderProfile?.username || selectedMainThreadName))
                            : (messageMeta.replyToName === "You" ? viewerDisplayName : messageMeta.replyToName)) || "Message";
                          // A reply to a shared post quotes its thumbnail and title or caption (list 01 item 7).
                          const replyPreview = replyTarget
                            ? sharedPostReplyPreview(normalizeMessageMeta(replyTarget.meta), { threadId: selectedThreadId, messageId: replyTarget.id }) : null;
                          const replySnippetRaw = messageMeta.replyToSnippet || replyTarget?.body || "";
                          const replySnippet = String(replySnippetRaw || "").trim() || "Reply";
                          const hideBody = String(message.body || "").trim() === "[attachment]" && media.length > 0;
                          const editableText = !mediaView.removed && !mediaView.failed && mine
                            && !message.pending
                            && !message.failed
                            && media.length === 0
                            && String(messageMeta.type || "").toLowerCase() !== "shared_content"
                            && String(message.body || "").trim()
                            && String(message.body || "").trim() !== "[attachment]";
                          const isEditing = String(editingMessageId || "") === String(message.id);
                          const isDeleteConfirming = String(deleteConfirmMessageId || "") === String(message.id);
                          const isMutating = String(mutatingMessageId || "") === String(message.id);
                          const displayName = mine ? "You" : (senderProfile?.name || senderProfile?.username || selectedMainThreadName);
                          const displayHandle = mine ? selfHandle : (senderProfile?.username ? `@${senderProfile.username}` : selectedMainThreadHandle);
                          const senderUsername = mine ? "" : (senderProfile?.username || (selectedThread?.kind !== "group" ? selectedThread?.counterpart?.username : "") || "");
                          const displayAvatar = mine
                            ? swapOwnUrl(user?.pfp || user?.profilePicture || user?.avatar || "")
                            : (senderProfile?.pfp || selectedMainThreadAvatar);

                          const dateKey = dateKeyFromIso(message.createdAt);
                          const showDate = !!dateKey && dateKey !== prevDateKey;
                          if (showDate) prevDateKey = dateKey;
                          const startsUnread = Boolean(mainUnreadMarkerMessageId && String(mainUnreadMarkerMessageId) === String(message.id));
                          const grouped = isPhone && continuesMessageGroup(previousMessage, message, {
                            sender: (row) => row.senderId,
                            replyTo: (row) => {
                              const rowMeta = normalizeMessageMeta(row?.meta);
                              return rowMeta.replyToMessageId || rowMeta.replyToId || null;
                            },
                            startsUnread,
                          });
                          previousMessage = message;
                          const rowSelected = String(selectedActionMessageId || "") === String(message.id);
                          const entering = Date.now() - (enteringRef.current.get(rowKey) || 0) < 700;

                          return (
                            // The server's rows carry their id, for the reading
                            // anchor (readingAnchor.js); a send's temporary id
                            // does not outlive this screen.
                            <div key={`wrap-${rowKey}`} data-message-id={message.pending || message.failed ? undefined : String(message.id)}
                              // A new row grows in once, by its row key (list 02 A4, rowEntry.js):
                              // its server copy taking over is the same row and never enters again.
                              ref={entering ? enterRowRef : undefined} data-enter-key={entering ? rowKey : undefined}
                              className={[
                                // Consecutive shared posts never touch (list 01 item 5, main.css).
                                messageMeta.type === "shared_content" && messageMeta.sharedContent && !mediaView.removed ? "main-chat-shared-wrap" : "",
                                entering ? `main-chat-enter${enterReduced ? " is-reduced" : ""}` : "",
                              ].filter(Boolean).join(" ") || undefined}>
                              {showDate ? <DateSeparator label={formatDateHeading(message.createdAt)} /> : null}
                              {startsUnread ? <UnreadMarker /> : null}
                              <MessageRow
                                as="article"
                                className={`main-chat-row${mine ? " is-self" : ""}${grouped ? " is-grouped" : ""}${message.pending ? " is-pending" : ""}${message.failed ? " is-failed" : ""}`}
                                selectable={isPhone}
                                replySwipe={isPhone ? PHONE_REPLY_SWIPE : "right"}
                                triggerIcon={isPhone ? "vertical" : undefined}
                                selected={rowSelected}
                                onSelectedChange={(next) => setSelectedActionMessageId(next ? String(message.id) : null)}
                                canReply={!message.pending && !message.failed && !mediaView.removed && !mediaView.failed}
                                canForward={!message.pending && !message.failed && !mediaView.removed && !mediaView.failed}
                                canEdit={Boolean(editableText && !isEditing)}
                                // A stopped message can be deleted from here (it was never
                                // sent, or its outcome is unknown); a sent one is unsent.
                                canDelete={mine && !message.pending}
                                messageText={hideBody || mediaView.removed ? "" : message.body}
                                attachments={media}
                                imageSaveVerseId={null}
                                reportSubject={mine || message.pending || message.failed ? null : {
                                  subjectType: REPORT_SUBJECT_TYPES.MAIN_DM_MESSAGE,
                                  subjectId: message.id,
                                  originArchitecture: "main",
                                  displayName,
                                }}
                                onReport={openReportSubject}
                                confirmingDelete={isDeleteConfirming}
                                busy={isMutating}
                                // One action for a message that did not go: "Remove from this phone"
                                // when its outcome is unknown (the server is asked to cancel it first).
                                deleteLabel={message.failed ? (message.failUnknown ? "Remove from this phone" : "Delete message") : "Unsend for everyone"}
                                onForward={() => openForwardMainMessage(message)}
                                onReply={() => startReplyToMainMessage(message)}
                                onEdit={() => startEditingMainMessage(message)}
                                onSave={reportAttachmentSave}
                                onCopy={reportTextCopy}
                                onRequestDelete={() => {
                                  cancelEditingMainMessage();
                                  setDeleteConfirmMessageId(String(message.id));
                                }}
                                onConfirmDelete={() => (message.failed ? void deleteFailedMainMessage(message) : void unsendMainMessage(message))}
                                onCancelDelete={() => setDeleteConfirmMessageId(null)}
                              >
                                {grouped ? (
                                  <span className="main-chat-row-gutter" aria-hidden={rowSelected ? undefined : "true"}>
                                    {rowSelected ? formatMessageTime(message.createdAt) : null}
                                  </span>
                                ) : mine ? (
                                  displayAvatar ? (
                                    <img src={displayAvatar} alt={displayName} className="main-chat-row-avatar" referrerPolicy="no-referrer" />
                                  ) : (
                                    <span className="main-chat-row-avatar is-fallback">
                                      {String((displayName || "U").charAt(0)).toUpperCase()}
                                    </span>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    className="main-chat-row-avatar-link"
                                    onClick={() => void openProfileFromConversation(message.senderId, senderUsername)}
                                    aria-label={`Open ${displayName}'s profile`}
                                  >
                                    {displayAvatar ? (
                                      <img src={displayAvatar} alt="" className="main-chat-row-avatar" referrerPolicy="no-referrer" />
                                    ) : (
                                      <span className="main-chat-row-avatar is-fallback">
                                        {String((displayName || "U").charAt(0)).toUpperCase()}
                                      </span>
                                    )}
                                  </button>
                                )}
                                <div className="main-chat-row-body">
                                  {grouped ? (
                                    messageMeta.forwarded ? (
                                      <div className="main-chat-row-meta is-grouped">
                                        <span className="main-chat-row-edited">Forwarded</span>
                                      </div>
                                    ) : null
                                  ) : (
                                  <div className="main-chat-row-meta">
                                    {mine ? (
                                      <>
                                        <span className="main-chat-row-name">{displayName}</span>
                                        {displayHandle ? <span className="main-chat-row-handle">{displayHandle}</span> : null}
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        className="main-chat-row-profile-link"
                                        onClick={() => void openProfileFromConversation(message.senderId, senderUsername)}
                                      >
                                        <span className="main-chat-row-name">{displayName}</span>
                                        {displayHandle ? <span className="main-chat-row-handle">{displayHandle}</span> : null}
                                      </button>
                                    )}
                                    <span className="main-chat-row-time">{formatMessageTime(message.createdAt)}</span>
                                    {messageMeta.forwarded ? <span className="main-chat-row-edited">Forwarded</span> : null}
                                  </div>
                                  )}
                                {replyId && !mediaView.removed ? (
                                  <div className="main-chat-reply-preview">
                                    <div className="main-chat-reply-preview-line" />
                                    <div className="main-chat-reply-preview-copy">
                                      <strong>{replyName}</strong>
                                      {/* A reply to a post shows the post itself, at half size and still (list 02 A5). */}
                                      {replyPreview ? <SharedReplyPost preview={replyPreview} sharedContent={normalizeMessageMeta(replyTarget.meta).sharedContent}
                                        threadId={selectedThreadId} messageId={replyTarget.id} /> : <span>{replySnippet.slice(0, 120)}</span>}
                                    </div>
                                  </div>
                                ) : null}
                                {mediaView.removed ? <MediaRemoval guidelines={mediaView.guidelines} /> : isEditing ? (
                                  <form
                                    className="main-chat-inline-edit"
                                    onSubmit={(event) => {
                                      event.preventDefault();
                                      void saveMainMessageEdit(message);
                                    }}
                                  >
                                    <textarea
                                      value={messageEditDraft}
                                      onChange={(event) => setMessageEditDraft(event.target.value)}
                                      rows={2}
                                      maxLength={4000}
                                      autoFocus
                                      aria-label="Edit message"
                                    />
                                    <div className="main-chat-inline-edit-actions">
                                      <button type="submit" className="main-chat-inline-edit-save" disabled={isMutating || !String(messageEditDraft || "").trim()}>
                                        {isMutating ? "Saving..." : "Save edit"}
                                      </button>
                                      <button type="button" className="main-chat-inline-edit-cancel" onClick={cancelEditingMainMessage} disabled={isMutating}>Cancel</button>
                                    </div>
                                  </form>
                                ) : messageMeta.type === "shared_content" && messageMeta.sharedContent ? (
                                  String(messageMeta.sharedContent.contentType || "").toLowerCase() === "tracker" ? (
                                    /* Release 2.2.19 (owner items 7 and 8): the sender's core aesthetic card, the same card their
                                       tracker shows (TrackerCoreCard), read through the tracker's own display model. */
                                    <div className="main-chat-shared-tracker" data-role="shared-tracker-card">
                                      <TrackerCoreCard
                                        variant="shared"
                                        display={sharedTrackerDisplay(messageMeta.sharedContent, message.body)}
                                        owner={{
                                          self: mine,
                                          name: mine ? "" : (messageMeta.sharedContent.ownerName || selectedMainThreadName || ""),
                                          pfp: /^(https?:|data:|blob:)/i.test(String(messageMeta.sharedContent.ownerPfp || "")) ? messageMeta.sharedContent.ownerPfp : "",
                                        }}
                                      />
                                    </div>
                                  ) : String(messageMeta.sharedContent.contentType || "").toLowerCase() === "board" ? (
                                    <SharedBoardCard
                                      sharedContent={messageMeta.sharedContent}
                                      senderDisplayName={mine ? "your" : selectedMainThreadName}
                                      isInVerse={isUserInVerse(
                                        messageMeta.sharedContent?.navTarget?.verseType || messageMeta.sharedContent?.verseType
                                      )}
                                      onRequestJoinVerse={() => handleBoardCardClick(messageMeta.sharedContent, false)}
                                      onDeepLinkToBoard={() => handleBoardCardClick(messageMeta.sharedContent, true)}
                                    />
                                  ) : (
                                    <SharedPostCard
                                      sharedContent={messageMeta.sharedContent}
                                      threadId={selectedThreadId}
                                      messageId={message.id}
                                      onOpenAuthor={() => { const author = messageMeta.sharedContent?.card?.author; if (author?.tappable && author.profilePath) navigate(author.profilePath); }}
                                      messageBody={message.body}
                                      createdAt={message.createdAt}
                                      pending={message.pending}
                                      onOpenPost={() => handleSharedPostOpen({ ...messageMeta.sharedContent, threadId: selectedThreadId, messageId: message.id })}
                                      conversationReturn={rememberConversationReturn}
                                    />
                                  )
                                ) : (
                                  <>
                                    {media.length > 0 ? (
                                      <div className={`main-chat-media${media.length > 1 ? " is-grouped-media" : ""}${media.some((item) => item.preview) ? " has-media-swap" : ""}`} data-media-count={media.length}>
                                        {media.map((item, idx) => {
                                          const imageLike = isGifAttachment(item) || isImageMime(item?.type) || isImageUrl(item?.url);
                                          const key = `${rowKey}-m-${idx}`;
                                          // Held owner media uses its local copy first. A denied
                                          // read keeps the normal media box loading until G1.
                                          // Drawn at its size before its bytes arrive (list 02 A2).
                                          const size = media.length === 1 ? sizeOf(item) : null;
                                          if (imageLike && item?.url) {
                                            return (
                                              <button key={key} type="button" className="main-chat-attachment-link is-image" style={sizedFrameStyle(size)} onClick={() => openImageAttachmentViewer({ ...item, messageId: message.id, loadingOnError: mediaView.loadingOnError })}>
                                                <MessageMediaSwap src={item.url} preview={item.preview} size={size} quiet={isGifAttachment(item)} alt={item?.name || "attachment"}
                                                  // A GIPHY GIF is shown undimmed at once (list 02 A8c): its
                                                  // bytes are GIPHY's, there is nothing to wait for; a failed
                                                  // send still shows its failed state.
                                                  sending={(Boolean(message.pending) && !isGifAttachment(item)) || mediaView.loadingOnError}
                                                  failed={Boolean(message.failed)} loadingOnError={mediaView.loadingOnError}
                                                  onUnavailable={() => void rereadMessageOnce(message)} />
                                              </button>
                                            );
                                          }
                                          if (item?.url && (isVideoMime(item?.type) || isVideoUrl(item?.url))) {
                                            return (
                                              <div key={key} className="main-chat-attachment-video">
                                                <MessageMediaSwap kind="video" src={item.url} preview={item.preview} size={size} videoLabel={item?.name || "video"}
                                                  sending={Boolean(message.pending) || mediaView.loadingOnError}
                                                  failed={Boolean(message.failed)} loadingOnError={mediaView.loadingOnError}
                                                  onUnavailable={() => void rereadMessageOnce(message)} />
                                              </div>
                                            );
                                          }
                                          if (item?.url) {
                                            return (
                                              <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="main-chat-attachment-link is-file">
                                                <FileText size={14} />
                                                <span>{item?.name || "attachment"}</span>
                                              </a>
                                            );
                                          }
                                          return (
                                            <span key={key} className="main-chat-attachment-link is-file">
                                              <FileText size={14} />
                                              <span>{item?.name || "attachment"}</span>
                                            </span>
                                          );
                                        })}
                                      </div>
                                    ) : null}
                                    {message.body && !hideBody && !mediaView.removed ? (
                                      <p className={`main-chat-text${isEmojiOnlyMessage(message.body) ? " is-emoji-only" : ""}`}>
                                        {linkifyMessage(message.body)}
                                        {/* At the end of the words, not on a line of its own above them (owner, W-A). */}
                                        {message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                                      </p>
                                    ) : message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                                    {message.failed && !mediaView.removed ? <MessageDelivery
                                      message={message.failLabel || 'Not sent'}
                                      unknown={message.failUnknown === true}
                                      check={message.failRetry === false ? undefined : () => retryFailedMainMessage(message)}
                                      retry={message.failRetry === false ? undefined : () => retryFailedMainMessage(message)}
                                      report={() => reportCommentFailure(failedSendsRef.current.get(String(message.id))?.actions?.get(), 'messages.thread')}
                                    /> : null}
                                    {mediaView.failed && <div className="main-chat-row-status" role="status">
                                      {!recoveryStore.get(user?.id, scanRetryKey(selectedThreadId, message.id)) ? <button type="button"
                                        disabled={isMutating} onClick={() => void retryScannedMainMessage(message)}>Not sent · Tap to try again</button> : <span>Not sent</span>}
                                      <button type="button" disabled={isMutating} onClick={() => void removeScannedMainMessage(message)}>Remove</button>
                                    </div>}
                                  </>
                                )}
                                </div>
                              </MessageRow>
                            </div>
                          );
                        });
                      })()
                      : (() => {
                        let prevDateKey = "";
                        let previousMessage = null;
                        return mergeCallTimeline(lookIntoMessages, callHistory.cards).map(({ message, call: card }) => {
                          if (card) return renderCall(card);
                          const mine = String(message.senderSubaccountId) === String(lookIntoSelfSubaccountId);
                          const mediaView = mine ? senderMediaView(message) : { removed: false, loadingOnError: false };
                          const media = mediaView.removed || mediaView.failed ? [] : messageMedia(message, "lookInto");
                          const hideBody = String(message.text || "").trim() === "[attachment]" && media.length > 0;
                          const messageId = message.id || message.messageId;
                          const canEdit = !mediaView.removed && !mediaView.failed && mine && !message.pending && media.length === 0 && String(message.text || "").trim();
                          const isEditing = String(editingMessageId || "") === String(messageId);
                          const isDeleteConfirming = String(deleteConfirmMessageId || "") === String(messageId);
                          const isMutating = String(mutatingMessageId || "") === String(messageId);
                          const replyId = message.replyToMessageId || null;
                          const replyTarget = replyId
                            ? lookIntoMessages.find((row) => String(row.id || row.messageId) === String(replyId))
                            : null;
                          const replyName = replyTarget
                            ? (replyTarget.senderDisplayName || (String(replyTarget.senderSubaccountId) === String(lookIntoSelfSubaccountId) ? viewerDisplayName : "Unknown"))
                            : "Message";
                          const replySnippet = replyTarget && String(replyTarget.senderSubaccountId) === String(lookIntoSelfSubaccountId) && senderMediaView(replyTarget).removed
                            ? MEDIA_REMOVED_MESSAGE : messageSnippet(replyTarget?.text, !!(replyTarget && messageMedia(replyTarget, "lookInto").length > 0));
                          const displayName = mine ? "You" : (message.senderDisplayName || "Unknown");
                          const displayHandle = mine ? selfHandle : "";
                          const displayAvatar = message.senderPfp || (mine ? (user?.pfp || user?.profilePicture || user?.avatar || "") : "");

                          const dateKey = dateKeyFromIso(message.createdAt);
                          const showDate = !!dateKey && dateKey !== prevDateKey;
                          if (showDate) prevDateKey = dateKey;

                          const grouped = isPhone && continuesMessageGroup(previousMessage, message, {
                            sender: (row) => row.senderSubaccountId,
                            replyTo: (row) => row.replyToMessageId || null,
                          });
                          previousMessage = message;
                          const rowSelected = String(selectedActionMessageId || "") === String(messageId);

                          return (
                            <div key={`wrap-${message.id || message.messageId}`} data-message-id={message.pending ? undefined : String(messageId)}>
                              {showDate ? <DateSeparator label={formatDateHeading(message.createdAt)} /> : null}
                              <MessageRow
                                as="article"
                                className={`main-chat-row${mine ? " is-self" : ""}${grouped ? " is-grouped" : ""}${message.pending ? " is-pending" : ""}`}
                                selectable={isPhone}
                                replySwipe={isPhone ? PHONE_REPLY_SWIPE : "right"}
                                triggerIcon={isPhone ? "vertical" : undefined}
                                selected={rowSelected}
                                onSelectedChange={(next) => setSelectedActionMessageId(next ? String(messageId) : null)}
                                canReply={!mediaView.removed && !mediaView.failed && !message.pending && !message.failed}
                                canEdit={Boolean(canEdit && !isEditing)}
                                canDelete={!mediaView.removed && !mediaView.failed && mine && !message.pending && !message.failed}
                                messageText={hideBody || mediaView.removed || mediaView.failed ? "" : message.text}
                                attachments={media}
                                imageSaveVerseId={lookIntoThread?.verseId || 0}
                                reportSubject={mine || message.pending || message.failed ? null : {
                                  subjectType: REPORT_SUBJECT_TYPES.VERSE_DM_MESSAGE,
                                  subjectId: messageId,
                                  originArchitecture: "verse",
                                  verseType: lookIntoThread?.verseKey || null,
                                  displayName,
                                }}
                                onReport={openReportSubject}
                                confirmingDelete={isDeleteConfirming}
                                busy={isMutating}
                                deleteLabel="Delete message"
                                onReply={() => startReplyToLookIntoMessage(message)}
                                onSave={reportAttachmentSave}
                                onCopy={reportTextCopy}
                                onEdit={() => {
                                  setDeleteConfirmMessageId(null);
                                  setEditingMessageId(String(messageId));
                                  setMessageEditDraft(String(message.text || ""));
                                }}
                                onRequestDelete={() => {
                                  cancelEditingMainMessage();
                                  setDeleteConfirmMessageId(String(messageId));
                                }}
                                onConfirmDelete={() => void deleteActiveLookIntoMessage(message)}
                                onCancelDelete={() => setDeleteConfirmMessageId(null)}
                              >
                                {grouped ? (
                                  <span className="main-chat-row-gutter" aria-hidden={rowSelected ? undefined : "true"}>
                                    {rowSelected ? formatMessageTime(message.createdAt) : null}
                                  </span>
                                ) : displayAvatar ? (
                                  <img src={displayAvatar} alt={displayName} className="main-chat-row-avatar" referrerPolicy="no-referrer" />
                                ) : (
                                  <span className="main-chat-row-avatar is-fallback">
                                    {String((displayName || "U").charAt(0)).toUpperCase()}
                                  </span>
                                )}
                                <div className="main-chat-row-body">
                                  {grouped ? null : (
                                  <div className="main-chat-row-meta">
                                    <span className="main-chat-row-name">{displayName}</span>
                                    {displayHandle ? <span className="main-chat-row-handle">{displayHandle}</span> : null}
                                    <span className="main-chat-row-time">{formatMessageTime(message.createdAt)}</span>
                                  </div>
                                  )}
                                {replyId && !mediaView.removed ? (
                                  <div className="main-chat-reply-preview">
                                    <div className="main-chat-reply-preview-line" />
                                    <div className="main-chat-reply-preview-copy">
                                      <strong>{replyName}</strong>
                                      <span>{replySnippet}</span>
                                    </div>
                                  </div>
                                ) : null}
                                {mediaView.removed ? <MediaRemoval guidelines={mediaView.guidelines} /> : mediaView.failed ? <div role="status" className="rora-comment-delivery">
                                  <small>Not sent</small>
                                  {message.text && message.text !== '[attachment]' ? <p className="main-chat-text">{linkifyMessage(message.text)}</p> : null}
                                  <div>
                                    <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={isMutating} onClick={() => void recoverFailedLookInto(message)}>{recoveryStore.get(user?.id, nativeRetryKey(lookIntoThread, String(messageId))) ? 'Finish removal' : 'Not sent · Tap to try again'}</button>
                                    <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={isMutating} onClick={() => void recoverFailedLookInto(message, true)}>Remove</button>
                                  </div>
                                </div> : isEditing ? (
                                  <form className="main-chat-inline-edit" onSubmit={(event) => { event.preventDefault(); void saveLookIntoMessageEdit(message); }}>
                                    <textarea aria-label="Edit message" value={messageEditDraft} onChange={(event) => setMessageEditDraft(event.target.value)} rows={2} maxLength={5000} autoFocus />
                                    <div className="main-chat-inline-edit-actions"><button type="submit" className="main-chat-inline-edit-save" disabled={isMutating || !messageEditDraft.trim()}>{isMutating ? "Saving..." : "Save edit"}</button><button type="button" className="main-chat-inline-edit-cancel" onClick={cancelEditingMainMessage}>Cancel</button></div>
                                  </form>
                                ) : <>
                                {media.length > 0 ? (
                                  <div className={`main-chat-media${media.length > 1 ? " is-grouped-media" : ""}`} data-media-count={media.length}>
                                    {media.map((item, idx) => {
                                      const imageLike = isGifAttachment(item) || isImageMime(item?.type) || isImageUrl(item?.url);
                                      const key = `${message.id || message.messageId}-m-${idx}`;
                                      if (imageLike && item?.url) {
                                        return (
                                          <button key={key} type="button" className="main-chat-attachment-link is-image" onClick={() => openImageAttachmentViewer({ ...item, messageId, lookInto: true, loadingOnError: mediaView.loadingOnError })}>
                                            <ProtectedImage key={`${item.url}:${mediaView.loadingOnError}`} src={item.url} loadingOnError={mediaView.loadingOnError} alt={item?.name || "attachment"} referrerPolicy="no-referrer" />
                                          </button>
                                        );
                                      }
                                      if (item?.url && (isVideoMime(item?.type) || isVideoUrl(item?.url))) {
                                        return (
                                          <div key={key} className="main-chat-attachment-video">
                                            <ProtectedVideo key={`${item.url}:${mediaView.loadingOnError}`} src={item.url} loadingOnError={mediaView.loadingOnError} controls playsInline preload="metadata" aria-label={item?.name || "video"} keepWhenShown />
                                          </div>
                                        );
                                      }
                                      if (item?.url) {
                                        return (
                                          <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="main-chat-attachment-link is-file">
                                            <FileText size={14} />
                                            <span>{item?.name || "attachment"}</span>
                                          </a>
                                        );
                                      }
                                      return (
                                        <span key={key} className="main-chat-attachment-link is-file">
                                          <FileText size={14} />
                                          <span>{item?.name || "attachment"}</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : null}
                                {message.text && !hideBody ? (
                                  <p className={`main-chat-text${isEmojiOnlyMessage(message.text) ? " is-emoji-only" : ""}`}>
                                    {linkifyMessage(message.text)}
                                    {message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                                  </p>
                                ) : message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                                </>}
                                </div>
                              </MessageRow>
                            </div>
                          );
                        });
                      })()
                  )}
                  <HeldMessages model={activeMode === 'main' ? heldMessages : heldLookInto} />
                  {activeMode === 'lookInto' ? <NativeSubmissionRows entries={nativeSubmissions.saved}
                    live={Object.fromEntries(Object.entries(nativeLocal).filter(([, local]) => String(local.row.snapshot?.fields?.threadId) === String(lookIntoThread?.threadId)))}
                    onRetry={entry => recoverNativeSubmission(entry, true)} onCheck={entry => recoverNativeSubmission(entry)} /> : null}
                  {composingHubTarget && (!isPhone || phoneThreadOpen) && !lookIntoReturnPending && !loadingLookIntoThread && !lookIntoThreadError
                    && <HubComposerRecovery account={user?.id} scope={draftScope} target={composingHubTarget}
                    sending={lookIntoSending} restoreDraft={restoreHubDraft}
                    refresh={() => loadLookIntoThread(lookIntoThread, { silent: true, markReadOnLoad: false })} />}
                  {activeMode === 'lookInto' && !lookIntoReturnPending && !loadingLookIntoThread && !lookIntoThreadError && <LookIntoSendRecovery
                    guard={savedDraft.sendGuard} sending={lookIntoSending}
                    check={() => loadLookIntoThread(lookIntoThread, { silent: true, markReadOnLoad: false })}
                    retry={!lookIntoFileRefusal && composerCanReply && !savedDraft.sendGuard?.hasMedia && composerText.trim() === savedDraft.sendGuard?.text ? () => sendLookIntoMessage() : undefined}
                    discard={async () => {
                      const owned = recoveryOwner(user?.id), scope = draftScope;
                      const restored = restoreLookIntoGuardDraft(savedDraft);
                      if (restored && await draftRecovery.persist(restored) && owned() && draftScopeRef.current === scope) {
                        setComposerFiles(old => { old.forEach(revokeComposerDraft); return []; }); setSelectedGif(null); return true;
                      }
                      return false;
                    }} />}
                  {/* The list's last line, under the last message (list 02 A3). */}
                  {activeMode === "main" && !editingMessageId ? <TypingIndicator key={String(selectedThreadId || "")} typers={threadTyping.typers}
                    avatarFor={typingAvatarFor} scrollerRef={chatBodyRef} /> : null}
                  <div ref={bottomRef} />
                </div>
                {/* Over the bottom of the list, centred on the whole conversation:
                    outside the list, whose scrollbar takes width on Android. */}
                {awayFromBottom && !editingMessageId ? (
                  <ChatJump main awayFromBottom={awayFromBottom} newMessageCount={newMessageCount} jumpToBottom={jumpToBottom} />
                ) : null}

                {/* Release 2.2.19n (N18): a blocked DM says so where the composer was; every send there would be
                    refused (403 blocked_user) and end as "Not sent". */}
                {activeWorkDiscussion ? <div className="main-look-work-compose" ref={setWorkComposerTarget} /> : composerBlockNotice ? (
                  <footer className="main-chat-compose main-chat-blocked-notice" role="status">
                    <Ban size={15} aria-hidden="true" />
                    <span>{composerBlockNotice}</span>
                  </footer>
                ) : <MessageComposer
                  activeMode={activeMode}
                  composerCanReply={composerCanReply}
                  composerCanSendMedia={composerCanSendMedia}
                  activeSending={activeSending}
                  canSendNow={canSendNow}
                  replyContext={activeReplyContext}
                  onClearReply={clearComposerReply}
                  composerText={composerText}
                  onChangeComposerText={setComposerText}
                  onSelectionChange={selection => setSavedDraft(old => ({ ...old, selection }))}
                  onSend={sendMessage}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  fileInputRef={fileInputRef}
                  composerInputRef={composerInputRef}
                  onPickComposerFiles={onPickComposerFiles}
                  cameraReturn={cameraReturn}
                  attachmentAccept={attachmentAccept(composerUsesSingleNativeMedia ? "channelHub" : "chat")}
                  onRemoveComposerFile={removeComposerFile}
                  onReorderComposerFiles={reorderComposerFiles}
                  composerFiles={composerFiles}
                  gifEnabled={gifEnabled}
                  selectedGif={selectedGif}
                  onRemoveSelectedGif={removeSelectedGif}
                  onToggleGifPicker={() => setGifPickerOpen((prev) => !prev)}
                  attachmentsNotice={draftRecovery.notice || attachmentsNotice || (savedDraft.files?.length && !composerFiles.length ? "Reselect your attachments. Their files did not survive this session." : savedDraft.gifHint && !selectedGif ? "Choose your GIF again. Your text was restored." : "")}
                  fileRefusal={lookIntoFileRefusal}
                  onRemoveRefusedFiles={() => setSavedDraft(old => ({ ...old, fileRefusal: '' }))}
                  gifStatusMessage={gifStatusMessage}
                  placeholder={composerPlaceholder}
                />}
              </>
            )}
          </div>
        </div>

        {!isTabletMessagesLayout ? (
          <aside className="main-look-into main-messages-side-panel">
            <div className="main-section-head main-thread-inspector-head">
              <h3>Messages Meta</h3>
              <p>Useful metadata for this conversation</p>
            </div>

            <div className="main-thread-detail-card">
              <p className="main-thread-detail-title">Conversation</p>
              <h4
                className={activeMode === "lookInto" ? activeLookIntoFontClass : ""}
                style={activeMode === "lookInto" ? activeLookIntoFontStyle : undefined}
              >
                {panelConversationTitle}
              </h4>
              <small>{panelConversationMeta}</small>
            </div>

            <div className="main-thread-detail-card">
              <p className="main-thread-detail-title">Messaging Status</p>
              <div className="main-thread-detail-stat">
                <span>Replies</span>
                <strong className={composerCanReply ? "is-good" : "is-muted"}>
                  {composerCanReply ? "Enabled" : "Blocked"}
                </strong>
              </div>
              <div className="main-thread-detail-stat">
                <span>Media Uploads</span>
                <strong className={composerCanSendMedia ? "is-good" : "is-muted"}>
                  {composerCanSendMedia ? "Enabled" : "Blocked"}
                </strong>
              </div>
              <div className="main-thread-detail-stat">
                <span>Realtime</span>
                <strong className={panelRealtimeTone}>{panelRealtimeStatus}</strong>
              </div>
            </div>

            {!activeLookIntoNative ? (
              <div className="main-thread-detail-card">
                <p className="main-thread-detail-title">Call State</p>
                <div className="main-thread-detail-stat">
                  <span>Status</span>
                  <strong>{panelCallStatus}</strong>
                </div>
                <div className="main-thread-detail-stat">
                  <span>Participants</span>
                  <strong>{panelParticipants}</strong>
                </div>
                <div className="main-thread-detail-stat">
                  <span>Room</span>
                  <strong className="is-muted">{panelRoomName}</strong>
                </div>
              </div>
            ) : null}

            <div className="main-thread-detail-card">
              <p className="main-thread-detail-title">Rail Mode</p>
              <p className="main-thread-detail-muted">{panelRailLabel}</p>
              <div className="main-thread-rail-switch">
                <button
                  type="button"
                  className={leftRailTab === "dms" ? "is-active" : ""}
                  onClick={switchToDmRail}
                >
                  DM Rail
                </button>
                <button
                  type="button"
                  className={leftRailTab === "lookInto" ? "is-active" : ""}
                  onClick={switchToLookIntoRail}
                >
                  Look Into Rail
                </button>
              </div>
            </div>
          </aside>
        ) : null}
      </div>

      {isTabletMessagesLayout ? (
        <div
          ref={tabletActionPillRef}
          className={`main-messages-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
        >
          <div className={`main-messages-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
            <>
              <button
                type="button"
                className="main-messages-tablet-actions-close"
                onClick={() => setTabletActionsOpen(false)}
                aria-label="Close messages actions"
              >
                <ChevronRight size={16} />
              </button>
              <div className="main-messages-tablet-actions-pill" role="menu" aria-label="Messages tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((value) => !value);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Verse settings"
                  title="Verse settings"
                >
                  <Settings2 size={16} />
                </button>
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    navigate("/settings");
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Main settings"
                  title="Main settings"
                >
                  <Settings size={16} />
                </button>
                <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
              </div>
            </>
          </div>
          <button
            type="button"
            className={`main-messages-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
            onClick={() => setTabletActionsOpen(true)}
            aria-label="Open messages actions"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      ) : null}

      <GifPickerModal
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        enabled={gifEnabled}
        unavailableMessage={gifAvailability.message}
        cooldownUntil={gifAvailability.cooldownUntil}
        onSelect={selectGif}
      />

      <ShareSheetModal
        open={!!forwardShareTarget}
        target={forwardShareTarget}
        onClose={() => setForwardShareTarget(null)}
      />

      <SharedPostDeepLinkPrompt
        open={!!sharedPostDeepLinkPrompt}
        verseType={sharedPostDeepLinkPrompt?.verseType || ""}
        isMember={isUserInSharedVerse(sharedPostDeepLinkPrompt?.sharedContent)}
        canAutoJoin={!sharedPostDeepLinkPrompt?.verseId}
        busy={sharedPostDeepLinkBusy}
        onConfirm={() => confirmSharedPostDeepLink()}
        onJoinAndOpen={() => confirmSharedPostDeepLink({ joinFirst: true })}
        onClose={() => {
          if (!sharedPostDeepLinkBusy) setSharedPostDeepLinkPrompt(null);
        }}
      />

      {imageViewer ? <ImageViewer key={`${imageViewer.verseId}:${imageViewer.messageId}:${imageViewer.url}`}
        src={imageViewer.url} saveSrc={imageViewer.saveSrc} name={imageViewer.name} type={imageViewer.type} loadingOnError={imageViewer.loadingOnError}
        verseId={imageViewer.verseId} onClose={closeImageAttachmentViewer} /> : null}

      <JoinVerseModal
        open={!!joinVerseModal}
        verseType={joinVerseModal?.verseType || ""}
        onJoin={handleJoinVerseFromBoard}
        onClose={() => setJoinVerseModal(null)}
      />

      <GroupCreateModal
        open={groupCreateOpen}
        mobileMode={isPhone}
        contacts={contacts}
        onClose={() => setGroupCreateOpen(false)}
        onCreated={handleGroupCreated}
      />

      <GroupManageModal
        open={groupManageOpen && selectedThread?.kind === "group"}
        mobileMode={isPhone}
        threadId={selectedThreadId}
        viewerId={user?.id}
        onClose={() => setGroupManageOpen(false)}
        onLeft={handleLeftGroup}
        onChanged={() => void refreshThreads({ silent: true })}
      />

      {/* Wider screens keep their Close DM confirmation; the phone's ⋮ opens the centred dialog below. */}
      <CloseDmConfirm
        open={closeDmConfirmOpen && !isPhone}
        displayName={selectedMainThreadName}
        busy={conversationActionBusy}
        onCancel={() => setCloseDmConfirmOpen(false)}
        onConfirm={() => void closeSelectedDm(selectedConversationWho)}
      />

      {/* Release 2.2.19n (owner, 20 Nov: N17, N19): the ⋮'s centred dialogs. Block and Report are the moderation
          provider's (BlockConfirmDialog, ReportUserModal), already centred. */}
      <CloseDmDialog
        open={conversationDialog?.type === "close" && conversationDialog.open}
        who={conversationDialog?.type === "close" ? conversationDialog.who : ""}
        busy={conversationActionBusy}
        onClose={closeConversationDialog}
        onConfirm={() => void closeSelectedDm(conversationDialog?.who)}
      />
      <MuteDialog
        open={conversationDialog?.type === "mute" && conversationDialog.open}
        who={conversationDialog?.type === "mute" ? conversationDialog.who : ""}
        group={conversationDialog?.type === "mute" && conversationDialog.group === true}
        busyDuration={muteBusyDuration}
        onClose={closeConversationDialog}
        onMute={(duration) => void muteConversation(duration)}
      />
    </section>
  );
}

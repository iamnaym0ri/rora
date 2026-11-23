import { acknowledgedLikeCount, hasPostCounts, validatedPostCounts, packetCountPostId, packetStatsVerseId, prepareCountUpdates, applyCountUpdates, countUpdateCurrent } from '../feed/postCounts.js';
import useVisiblePostCounts from '../feed/useVisiblePostCounts.js';
import { applyPostStatsPatchToPacket, publishPostStats, subscribePostStats } from '../feed/postStatsLink.js';
import { recordPostView } from '../feed/postViews.js';
import { packetRecipeStats as feedPacketStats, viewerViewed as feedViewerViewed } from '../feed/recipeStats.js';
import PostOpenView, { postOpenState } from '../feed/PostOpenView.jsx';
import { isAutomaticPostHold } from '../contracts/postAdmission.js';
import JoinedFeedPost from '../feed/JoinedFeedPost.jsx';
import { getPacketAction, normalizeMediaItem, normalizeVerseKey } from '../feed/packetMedia.js';
import JoinedPostChrome from '../feed/JoinedPostChrome.jsx';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import CommentTime, { EditedMark } from '../../components/discussion/CommentTime.jsx';
import useServiceReadRecovery from "../../platform/useServiceReadRecovery.js";
import RecoveryActions from '../../platform/RecoveryActions.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { resourceCache } from '../../platform/resourceCache.js';
import { forgetFeedFirstPage, keepFeedFirstPage, readFeedFirstPage } from './feedFirstPage.js';
import { OWN_IDENTITY_CHANGED, replaceUrls } from '../profileLibrary/ownIdentityFreshness.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import ErrorToast from '../../platform/ErrorToast.jsx';
import { createPacketActionVersions, preserveNewerPacketActions, reconcilePacketAction } from "../feed/packetReconciliation.js";
import { joinedFeedParams, newFeedSeed } from "../feed/feedShuffleSeed.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Settings,
  Settings2,
  Share2,
  Sparkle,
  UsersRound,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { confirmRora, failRora } from "../../platform/confirmRora.js";
import MainCommentsSheet from "../feed/MainCommentsSheet.jsx";
import { readFriendsReturn, rememberFriendsReturn, forgetFriendsReturn } from "../feed/friendsReturn.js";
import { createFriendsScrollRestore } from "../feed/friendsScrollRestore.js";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import MentionRichText from "../components/MentionRichText.jsx";
import { REPORT_SUBJECT_TYPES } from "../moderation/reportCatalog.js";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import PostMoreMenu from "../components/PostMoreMenu.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import { buildSavePayload } from "../contracts/contentPacket.js";
import { RENDERER_COMPONENTS } from "../contracts/rendererRegistry.js";
import {
  buildJoinedVerseBundles,
  getPacketFeedPresentation,
  getPacketVerseIdentity,
  keptJoinedVerseBundles,
} from "../feed/joinedVerseBundles.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import useProfilePullRefresh from "../mobile/useProfilePullRefresh.js";
import { MobileBottomSheet, MobileOverlayLayer } from "../mobile/MobileOverlayPrimitives.jsx";
import useMobileViewport from "../mobile/useMobileViewport.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import { formatShortDate, getVerseMeta, mergeVerseMetadata } from "../utils/verseVisuals.js";
import { getSafeNavigationTarget, toClientPath } from "../utils/safeNavigation.js";
import { useMain } from "../useMain.js";
import { emitVerseEnter } from "../verses/verseEvents.js";
import {
  buildDeepLinkOrigin,
  deepLinkDestinationState,
  DEEP_LINK_RESTORE_STATE_KEY,
  rememberDeepLinkOrigin,
} from "../utils/deepLinkReturn.js";
import { postShareUrl } from "../../platform/shareLinks.js";

const FEED_LIMIT = 30;
const packetActionFlights = new Set();
nativeSessionBoundary.onReset(() => packetActionFlights.clear());
const TRAPDOOR_CLOSE_MS = 340;
const FEED_AUTO_LOAD_END_THRESHOLD = 280;
const APPEALABLE_MODERATION_STATES = new Set(["soft_hidden", "quarantined", "removed"]);


function logFriendsCornerDebug(method, ...args) {
  if (!import.meta.env.DEV) return;
  console[method](...args);
}

function dedupePackets(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = String(row?.packetId || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

function feedAnchorId(kind, value) {
  const key = String(value || "").trim().replace(/[^a-zA-Z0-9_-]+/g, "-");
  return key ? `main-feed-${kind}-${key}` : "";
}

function dedupeFriendVerses(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = String(row?.verseId || row?.versePostId || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

function dedupeUsersById(rows = []) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const id = Number(row?.userId);
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    result.push(row);
  }
  return result;
}

function patchPacketLiked(packet, liked, likeCount) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return {
    ...packet,
    payload: {
      ...(packet.payload || {}),
      stats: { ...(packet.payload?.stats || {}), likeCount },
      actions: actions.map((action) => (
        action.key === "like" ? { ...action, active: !!liked } : action
      )),
    },
  };
}

function patchPacketSaved(packet, saved) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return {
    ...packet,
    meta: { ...(packet.meta || {}), isSaved: !!saved },
    payload: {
      ...(packet.payload || {}),
      actions: actions.map((action) => (
        action.key === "save"
          ? { ...action, active: !!saved, label: saved ? "Unsave" : "Save" }
          : action
      )),
    },
  };
}

function resolvePacketVerseKey(packet) {
  return normalizeVerseKey(packet?.nav?.verseKey || packet?.verse?.verseKey || packet?.verseKey || packet?.verse_type);
}

function resolveAppealMeta(packet, viewerUserId) {
  const moderation = packet?.moderation;
  if (isAutomaticPostHold(moderation)) return null;
  const moderationState = String(moderation?.moderationState || "").toLowerCase();
  const ownerUserId = Number(packet?.meta?.authorUserId ?? packet?.content?.authorUserId ?? 0);
  const viewerId = Number(viewerUserId || 0);

  if (!APPEALABLE_MODERATION_STATES.has(moderationState)) return null;
  if (!viewerId || !ownerUserId || viewerId !== ownerUserId) return null;

  const target = moderation?.reportTarget && typeof moderation.reportTarget === "object" ? moderation.reportTarget : {};
  const subjectType = String(target.subject_type || packet?.content?.contentType || "").trim();
  const subjectId = String(target.subject_id || packet?.content?.contentId || "").trim();
  if (!subjectType || !subjectId) return null;

  return {
    key: `${subjectType}:${subjectId}`,
    subjectType,
    subjectId,
    moderationState,
    reasonCodes: moderation?.removalReasonCode ? [moderation.removalReasonCode] : [],
    subaccountId: null,
  };
}

function PacketModerationNotice({ appealMeta, onAppeal }) {
  const stateLabel = String(appealMeta?.moderationState || "").replace(/_/g, " ");
  return (
    <div className="main-feed-moderation-notice">
      <div>
        <strong>Moderated content</strong>
        <p>This post is currently {stateLabel}. You can submit one appeal for review.</p>
      </div>
      <button type="button" onClick={onAppeal}>Appeal this decision</button>
    </div>
  );
}

function normalizeFriendRow(row = {}) {
  const userId = Number(row?.userId ?? row?.friend_id ?? row?.friendId ?? row?.id ?? 0);
  if (!Number.isFinite(userId) || userId <= 0) return null;

  const username = String(row?.username || row?.handle || "").replace(/^@/, "").trim();
  const displayName = String(
    row?.displayName
    || row?.name
    || row?.display_name
    || username
    || `User ${userId}`
  ).trim();

  return {
    userId,
    username,
    displayName,
    profilePicture: String(row?.profilePicture || row?.pfp || row?.avatar || ""),
    presenceStatus: String(row?.presenceStatus || row?.status || "offline").toLowerCase(),
    unseenCount: Number(row?.unseenCount || 0) || 0,
    latestActivity: row?.latestActivity || null,
    recentVerses: Array.isArray(row?.recentVerses) ? dedupeFriendVerses(row.recentVerses).slice(0, 2) : [],
    hasVersePosts: row?.hasVersePosts === true,
  };
}

function buildShareTargetsFromFriendsCorner(rows = []) {
  return dedupeUsersById(
    (rows || []).map((row) => {
      const normalized = normalizeFriendRow(row);
      if (!normalized) return null;
      return {
        userId: normalized.userId,
        username: normalized.username,
        displayName: normalized.displayName,
        profilePicture: normalized.profilePicture,
      };
    }).filter(Boolean)
  );
}

function FeedShareModal({
  open,
  packet,
  friends,
  loading,
  error,
  sharingFriendId,
  onClose,
  onShare,
}) {
  if (!open || !packet) return null;

  return (
    <div className="main-feed-share-overlay" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <div className="main-feed-share-card" onMouseDown={(event) => event.stopPropagation()}>
        <header className="main-feed-share-head">
          <div>
            <h3>Share To Friend</h3>
            <p>Select a friend to deliver this post in Rora Main.</p>
          </div>
          <button type="button" className="main-feed-share-close" onClick={onClose} aria-label="Close share modal">
            x
          </button>
        </header>

        {loading ? (
          <div className="main-empty-state">
            <LoadingState />
          </div>
        ) : error ? (
          <div className="main-empty-state is-error">
            <p>{error}</p>
          </div>
        ) : friends.length === 0 ? (
          <div className="main-empty-state">
            <p>No friends available to share with.</p>
          </div>
        ) : (
          <div className="main-feed-share-list">
            {friends.map((friend) => (
              <button
                key={`share-friend-${friend.userId}`}
                type="button"
                className="main-feed-share-row"
                onClick={() => onShare(friend.userId)}
                disabled={sharingFriendId === friend.userId}
              >
                <span className="main-feed-share-row-left">
                  {friend.profilePicture ? (
                    <img src={friend.profilePicture} alt={friend.username || "friend"} />
                  ) : (
                    <span className="main-feed-share-avatar-fallback">
                      {String(friend.displayName || friend.username || "F").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span>
                    <strong>{friend.displayName || friend.username || "Friend"}</strong>
                    <small>@{friend.username || "user"}</small>
                  </span>
                </span>
                {sharingFriendId === friend.userId ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Send size={14} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function FeedSection({ versePriorityContext = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    openProfileByUsername,
    openProfileForUser,
    pushInboxFocusIntent,
    setVerseSettingsOpen,
  } = useMain();
  const defaultPriorityVerse = normalizeVerseKey(versePriorityContext?.defaultVerse);
  const defaultPriorityVerseId = useMemo(() => {
    const row = (versePriorityContext?.joinedVerses || []).find((candidate) => candidate?.isDefault === true);
    const verseId = Number(row?.verseId);
    return Number.isFinite(verseId) && verseId > 0 ? verseId : null;
  }, [versePriorityContext?.joinedVerses]);

  // Refinement list 03 A4: a cold start shows the first page this account last
  // saw (feedFirstPage.js) on the first frame; the read below replaces it.
  const [keptFeed] = useState(() => readFeedFirstPage(user?.id));
  const [metaMap, setMetaMap] = useState(() => mergeVerseMetadata((user?.id != null && resourceCache.data(String(user.id), "verses.metadata")) || {}));
  const [packets, setPackets] = useState(() => keptFeed?.packets || []);
  const [nextCursor, setNextCursor] = useState(() => keptFeed?.nextCursor || null);
  const nextCursorRef = useRef(keptFeed?.nextCursor || null);
  const [hasMorePackets, setHasMorePackets] = useState(() => Boolean(keptFeed?.hasMore && keptFeed?.nextCursor));
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [feedFeedback, setFeedFeedback] = useState(false);
  const [feedDenial, setFeedDenial] = useState(null);
  const feedReadSequence = useRef(0);
  const feedMounted = useRef(true);
  const denyFeedRead = useRef(null);

  const friendsEntryKey = `friends:${user?.id}:${location.key}`;
  const friendsReturnKey = useRef(location.state?.feedFriendsReturn || friendsEntryKey);
  const friendsSnapshot = useRef(readFriendsReturn(friendsEntryKey) || readFriendsReturn(friendsReturnKey.current)).current;
  const mobileFriendsRef = useRef(null);
  const friendsTriggerRef = useRef(null);
  const friendsOwner = useMemo(() => recoveryOwner(user?.id), [user?.id]);
  const [mobileFriendsNode, setMobileFriendsNode] = useState(null);
  const attachMobileFriends = useCallback((node) => { mobileFriendsRef.current = node; setMobileFriendsNode(node); }, []);
  const friendsScrollRestore = useRef(createFriendsScrollRestore(friendsSnapshot));
  const [friends, setFriends] = useState(friendsSnapshot?.friends || []);
  const [loadingFriends, setLoadingFriends] = useState(!friendsSnapshot);
  const [friendsError, setFriendsError] = useState("");
  const [expandedFriendId, setExpandedFriendId] = useState(friendsSnapshot?.expandedFriendId || null);
  const [closingFriendId, setClosingFriendId] = useState(null);
  const trapdoorTimerRef = useRef(null);

  const [friendVerseState, setFriendVerseState] = useState(friendsSnapshot?.friendVerseState || {});
  const friendVerseStateRef = useRef({});

  const [shareModalState, setShareModalState] = useState({ open: false, packet: null, target: null });
  const [shareTargets, setShareTargets] = useState([]);
  const [shareTargetsLoading, setShareTargetsLoading] = useState(false);
  const [_shareTargetsError, setShareTargetsError] = useState("");
  const [_sharingFriendId, setSharingFriendId] = useState(null);
  const [shareIncrementsByPacketId, setShareIncrementsByPacketId] = useState({});
  const shareIncrementsRef = useRef(shareIncrementsByPacketId);
  shareIncrementsRef.current = shareIncrementsByPacketId;
  const [appealModalState, setAppealModalState] = useState({ open: false, appealMeta: null });
  const [appealDraft, setAppealDraft] = useState("");
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [hiddenAppeals, setHiddenAppeals] = useState({});
  const [commentsSelection, setCommentsSelection] = useState(null);
  const packetVersions = useRef(createPacketActionVersions());
  // Release 2.2.18 (owner item 22): the mix this list was read with (feed/feedShuffleSeed.js). None on a cold open.
  const feedSeedRef = useRef(null);
  const bundleKeepRef = useRef({ generation: 0, bundles: [], builtFor: -1 });
  const advancePacket = useCallback((packet, action) => packetVersions.current.advance(packet, action), []);
  const reconcilePacket = useCallback(async (packet, action) => {
    const current = recoveryOwner(user?.id);
    const readSequence = feedReadSequence.current;
    const version = advancePacket(packet, action);
    const ownsRead = () => current() && packetVersions.current.current(packet, action, version);
    try {
      // Existing authorized feed projection; do not borrow Main-only reads for Verse works.
      const response = await axios.get("/rora/main/feed/joined-verses", { params: joinedFeedParams({ limit: FEED_LIMIT, seed: feedSeedRef.current }) });
      if (!ownsRead()) return false;
      const fresh = response.data?.packets?.find(row => String(row.packetId) === String(packet.packetId));
      if (!fresh || !reconcilePacketAction(packet, fresh, action)) return false;
      setPackets(previous => !ownsRead() ? previous : previous.map(row => row.packetId === packet.packetId
        ? reconcilePacketAction(row, fresh, action) || row : row));
      return true;
    } catch (error) {
      if (ownsRead() && readSequence === feedReadSequence.current) denyFeedRead.current?.(error);
      return false;
    }
  }, [advancePacket, user?.id]);
  // Release 2.2.19n (owner, 20 Nov: N2, N3). A post is the same post on every surface: opening a work or touching it
  // (star or like, comment, share, save) counts as a view, at once (postViews.js); what the feed changes is published
  // for the other surfaces, and what they change (a star in the Verse, an outside share) moves the feed's copy.
  const feedPostId = useCallback(packet => packetCountPostId(packet)
    || (/^[1-9]\d*$/.test(String(packet?.content?.contentId ?? "")) ? String(packet.content.contentId) : null), []);
  const viewPacket = useCallback(packet => {
    const postId = feedPostId(packet);
    if (!postId || !user?.id) return;
    void recordPostView({ accountId: String(user.id), postId, viewCount: feedPacketStats(packet).viewCount,
      viewerViewed: feedViewerViewed(packet?.payload?.engagement) });
  }, [feedPostId, user?.id]);
  const publishFeedStats = useCallback((packet, patch) => {
    const postId = feedPostId(packet);
    if (postId && user?.id) publishPostStats(String(user.id), postId, patch, { source: "feed" });
  }, [feedPostId, user?.id]);
  useEffect(() => subscribePostStats(event => {
    if (event.source === "feed" || !user?.id || event.key !== `${user.id}:${event.postId}`) return;
    setPackets(previous => previous.map(row => (feedPostId(row) === event.postId ? applyPostStatsPatchToPacket(row, event.patch) : row)));
  }), [feedPostId, user?.id]);
  const openComments = useCallback(packet => { viewPacket(packet); setCommentsSelection({ packet, open: true }); }, [viewPacket]);
  const changeCommentCount = useCallback((packet, delta, acknowledgment) => {
    advancePacket(packet, "comments");
    if (hasPostCounts(acknowledgment)) {
      const counts = validatedPostCounts(acknowledgment.counts, packetCountPostId(packet));
      if (counts) setPackets(previous => previous.map(row => row.packetId === packet.packetId ? {
        ...row, payload: { ...row.payload, stats: { ...row.payload?.stats, commentCount: counts.commentCount } },
      } : row));
      if (counts) publishFeedStats(packet, { commentCount: counts.commentCount });
      return; // The write succeeded even if its count read was unavailable.
    }
    if (delta) setPackets(previous => previous.map(row => row.packetId === packet.packetId ? {
      ...row, payload: { ...row.payload, stats: { ...row.payload?.stats, commentCount: Math.max(0, Number(row.payload?.stats?.commentCount || 0) + delta) } },
    } : row));
    if (delta) publishFeedStats(packet, { commentCount: Math.max(0, Number(packet?.payload?.stats?.commentCount || 0) + delta) });
    void reconcilePacket(packet, "comments");
  }, [advancePacket, publishFeedStats, reconcilePacket]);
  const [postOverlayState, setPostOverlayState] = useState(null);

  const tabletActionPillRef = useRef(null);
  const [tabletFriendsOpen, setTabletFriendsOpen] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const [isTabletFeedLayout, setIsTabletFeedLayout] = useState(false);
  const [mobileFriendsOpen, setMobileFriendsOpen] = useState(Boolean(friendsSnapshot));
  const packetListRef = useRef(null);
  const applyVisibleCounts = useCallback((items, snapshot) => {
    const updates = prepareCountUpdates(packets, items, packetVersions.current, snapshot);
    setPackets(previous => previous.map(packet => applyCountUpdates(packet, updates, packetVersions.current, snapshot)));
    // The authoritative share total already includes earlier local increments.
    setShareIncrementsByPacketId(previous => {
      const next = { ...previous };
      for (const packet of packets) {
        const update = updates.get(String(packet.packetId))?.shareCount;
        if (countUpdateCurrent(packet, 'shareCount', update, packetVersions.current, snapshot)) delete next[String(packet.packetId)];
      }
      return next;
    });
  }, [packets]);
  useVisiblePostCounts({ rootRef: packetListRef, accountId: user?.id,
    capture: () => packetVersions.current.snapshot(), apply: applyVisibleCounts });
  const restoredOriginRef = useRef("");
  const feedAutoLoadLockRef = useRef(false);
  const { isPhone: isPhoneFeedLayout } = useMobileViewport();
  useBodyScrollLock(isPhoneFeedLayout && mobileFriendsOpen);
  const cancelFriendsReturn = useCallback(() => {
    friendsScrollRestore.current.cancel();
    forgetFriendsReturn(friendsEntryKey, friendsReturnKey.current);
  }, [friendsEntryKey]);
  const closeFriends = useCallback(() => {
    cancelFriendsReturn();
    setMobileFriendsOpen(false);
  }, [cancelFriendsReturn]);
  const openFriendProfile = useCallback((friendId) => {
    if (!isPhoneFeedLayout) return openProfileForUser(friendId);
    const list = mobileFriendsRef.current?.querySelector(".main-friends-list");
    const snapshot = { friends, expandedFriendId, friendVerseState, scrollTop: list?.scrollTop || 0, current: recoveryOwner(user?.id) };
    friendsScrollRestore.current = createFriendsScrollRestore(snapshot);
    rememberFriendsReturn(friendsEntryKey, snapshot);
    rememberFriendsReturn(friendsReturnKey.current, snapshot);
    return openProfileForUser(friendId, { returnTo: {
      section: "feed", path: `${location.pathname}${location.search}${location.hash}`,
      state: { ...location.state, feedFriendsReturn: friendsReturnKey.current },
      historyIndex: window.history.state?.idx,
    } });
  }, [expandedFriendId, friendVerseState, friends, friendsEntryKey, isPhoneFeedLayout, location, openProfileForUser, user?.id]);
  useLayoutEffect(() => {
    const wrapper = mobileFriendsRef.current;
    const list = wrapper?.querySelector(".main-friends-list");
    if (!mobileFriendsOpen || !list) return undefined;
    let stopped = false;
    let frame = 0;
    const getList = () => mobileFriendsRef.current?.querySelector(".main-friends-list");
    const measure = () => {
      // Resize callbacks can outlive the portal/ref they observed. Never
      // measure or restore its detached predecessor.
      if (stopped || wrapper !== mobileFriendsRef.current || list !== getList()
        || !list.isConnected || !list.clientHeight || !list.clientWidth) return;
      const rows = Array.from(list.children);
      const last = rows[Math.min(rows.length, 5) - 1];
      // Measure border boxes and gaps at their actual fractional size. With
      // <=5 rows natural content sizing needs no cap (or trailing margin).
      // Only the available-height flex constraint may then enable scrolling.
      if (last && rows.length > 5) {
        const style = getComputedStyle(list);
        const edges = [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth]
          .reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
        const height = last.getBoundingClientRect().bottom - rows[0].getBoundingClientRect().top + edges;
        wrapper.style.setProperty("--friends-five-rows", `${Math.ceil(height * (window.devicePixelRatio || 1)) / (window.devicePixelRatio || 1)}px`);
      } else wrapper.style.setProperty("--friends-five-rows", "none");
      friendsScrollRestore.current.restore(getList);
    };
    measure();
    frame = window.requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    Array.from(list.children).slice(0, 5).forEach((row) => observer.observe(row));
    const userIntent = () => friendsScrollRestore.current.cancel();
    const scrollKey = event => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) userIntent(); };
    list.addEventListener("pointerdown", userIntent, { passive: true });
    list.addEventListener("touchstart", userIntent, { passive: true });
    list.addEventListener("wheel", userIntent, { passive: true });
    list.addEventListener("keydown", scrollKey);
    const stop = () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
    const unsubscribe = nativeSessionBoundary.onReset(() => { friendsScrollRestore.current.cancel(); stop(); });
    return () => {
      stop(); unsubscribe();
      list.removeEventListener("pointerdown", userIntent);
      list.removeEventListener("touchstart", userIntent);
      list.removeEventListener("wheel", userIntent);
      list.removeEventListener("keydown", scrollKey);
    };
  }, [friends, loadingFriends, mobileFriendsNode, mobileFriendsOpen]);
  // On a phone Friends Corner opens from the top bar, between search and the
  // inbox, and the Feed's own heading row is gone, so the feed starts right
  // under the bar (owner). The slot is MainShell's (the Verse Library filter
  // uses it the same way).
  const [phoneTopbarSlot, setPhoneTopbarSlot] = useState(null);
  useEffect(() => {
    setPhoneTopbarSlot(isPhoneFeedLayout ? document.getElementById("main-mobile-topbar-slot") : null);
  }, [isPhoneFeedLayout]);
  const viewerFriendIdSet = useMemo(
    () => new Set(
      (friends || [])
        .map((row) => Number(row?.userId))
        .filter((id) => Number.isFinite(id) && id > 0)
    ),
    [friends]
  );

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const shellRoot = document.querySelector(".main-shell-root");
    const shouldFlagOpen = isTabletFeedLayout && tabletFriendsOpen;
    shellRoot?.classList.toggle("is-feed-friends-open", shouldFlagOpen);
    document.body.classList.toggle("is-feed-friends-open", shouldFlagOpen);
    return () => {
      shellRoot?.classList.remove("is-feed-friends-open");
      document.body.classList.remove("is-feed-friends-open");
    };
  }, [isTabletFeedLayout, tabletFriendsOpen]);

  useEffect(() => {
    friendVerseStateRef.current = friendVerseState;
  }, [friendVerseState]);

  useEffect(() => {
    nextCursorRef.current = nextCursor;
  }, [nextCursor]);

  useEffect(() => {
    if (isTabletFeedLayout) return;
    setTabletActionsOpen(false);
  }, [isTabletFeedLayout]);

  useEffect(() => {
    if (!isPhoneFeedLayout) {
      setMobileFriendsOpen(false);
    }
  }, [isPhoneFeedLayout]);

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

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
    const syncLayout = () => {
      setIsTabletFeedLayout(mediaQueryList.matches);
    };

    syncLayout();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }

    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => () => {
    if (trapdoorTimerRef.current) {
      window.clearTimeout(trapdoorTimerRef.current);
      trapdoorTimerRef.current = null;
    }

  }, []);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
      if (user?.id != null) resourceCache.put(String(user.id), "verses.metadata", res.data?.metadata || {});
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, [user?.id]);

  // Ref keeps all same-endpoint read consumers on the current view boundary.
  // A denial removes protected projections/overlays, never durable work.
  denyFeedRead.current = error => {
    if (!feedMounted.current || ![401, 403].includes(Number(error?.response?.status))) return false;
    setFeedDenial(error.response.data?.message || error.response.data?.error || "You do not have access to this Feed.");
    setPackets([]); setNextCursor(null); nextCursorRef.current = null; setHasMorePackets(false);
    forgetFeedFirstPage(user?.id);
    setCommentsSelection(null); setPostOverlayState(null);
    setShareModalState({ open: false, packet: null, target: null });
    setMobileFriendsOpen(false); cancelFriendsReturn();
    setTabletFriendsOpen(false); setTabletActionsOpen(false);
    setAppealModalState({ open: false, appealMeta: null });
    return true;
  };
  const failedFeedAppend = useRef(false);
  useEffect(() => { feedMounted.current = true; return () => { feedMounted.current = false; }; }, []);
  const loadFeed = useCallback(async ({ append = false, throwOnError = false, reshuffle = false } = {}) => {
    const owner = recoveryOwner(user?.id);
    const sequence = ++feedReadSequence.current;
    const actionSnapshot = packetVersions.current.snapshot();
    const current = () => feedMounted.current && owner() && sequence === feedReadSequence.current;
    const before = append ? nextCursorRef.current : null;
    // A pull to refresh asks for a new mix; it becomes this list's mix only once that page has arrived.
    const seed = reshuffle && !append ? newFeedSeed(Math.random, feedSeedRef.current) : feedSeedRef.current;
    if (append) {
      if (!before) return;
      setLoadingMore(true);
    } else {
      setLoadingFeed(true);
      setFeedError("");
      setFeedFeedback(false);
    }

    try {
      const res = await axios.get("/rora/main/feed/joined-verses", {
        params: joinedFeedParams({ limit: FEED_LIMIT, before, seed }),
      });
      if (!current()) return;
      feedSeedRef.current = seed;
      // Release 2.2.19k: a fresh read (not "load more") lays the bundles out anew; loading more keeps them.
      if (!append) bundleKeepRef.current = { generation: bundleKeepRef.current.generation + 1, bundles: [], builtFor: -1 };
      setFeedDenial(null); setFeedError(""); setFeedFeedback(false);
      const nextPackets = Array.isArray(res.data?.packets) ? res.data.packets : [];
      setPackets(previous => {
        const fresh = nextPackets.map(row => preserveNewerPacketActions(row, previous.find(old => old.packetId === row.packetId), packetVersions.current, actionSnapshot));
        return append ? dedupePackets([...previous, ...fresh]) : dedupePackets(fresh);
      });
      const next = res.data?.nextCursor || null;
      nextCursorRef.current = next;
      setNextCursor(next);
      setHasMorePackets(!!res.data?.hasMore && !!next);
      // The first page as the server gave it now: what the next cold start shows first (list 03 A4).
      if (!append) keepFeedFirstPage(user?.id, { packets: nextPackets, nextCursor: next, hasMore: !!res.data?.hasMore });
    } catch (error) {
      if (!current()) return;
      failedFeedAppend.current = append;
      if (denyFeedRead.current(error)) failedFeedAppend.current = false;
      const message = error?.response?.data?.message || error?.response?.data?.error || error?.message || "Failed to load joined-verse feed.";
      setFeedError(message);
      // A definitive non-access refusal (for example429/422) must remain
      // visible even when cached cards survive. Infrastructure stays in the
      // service notice; it does not turn into an access decision.
      setFeedFeedback(Boolean(error?.response) && !error?.roraServiceError?.infrastructure);
      if (throwOnError) throw error;
    } finally {
      if (current()) {
        if (append) setLoadingMore(false);
        else setLoadingFeed(false);
      }
    }
  }, [user?.id]);
  useServiceReadRecovery("/rora/main/feed/joined-verses", () => loadFeed({ append: failedFeedAppend.current }));
  const refreshFeedRead = useCallback(() => loadFeed({ throwOnError: true, reshuffle: true }), [loadFeed]);
  const pullRefreshState = useProfilePullRefresh(packetListRef, {
    enabled: isPhoneFeedLayout && !feedDenial,
    canStart: !loadingFeed && !loadingMore && !mobileFriendsOpen && !postOverlayState && !commentsSelection?.open && !shareModalState.open && !appealModalState.open,
    refresh: refreshFeedRead, scope: user?.id,
  });

  const friendLoadSeq = useRef(0);
  const loadFriends = useCallback(async () => {
    const current = recoveryOwner(user?.id);
    const sequence = ++friendLoadSeq.current;
    if (!friendsSnapshot) setLoadingFriends(true);
    setFriendsError("");
    try {
      const res = await axios.get("/rora/main/friends-corner");
      if (!current() || sequence !== friendLoadSeq.current) return;
      const rows = Array.isArray(res.data?.friends) ? res.data.friends : [];
      setFriends(rows.map(normalizeFriendRow).filter(Boolean));
    } catch (error) {
      if (current() && sequence === friendLoadSeq.current) setFriendsError(error?.response?.data?.error || "Failed to load friends corner.");
    } finally {
      if (current() && sequence === friendLoadSeq.current) setLoadingFriends(false);
    }
  }, [friendsSnapshot, user?.id]);

  useServiceReadRecovery("/rora/main/friends-corner", loadFriends);
  useServiceReadRecovery("/rora/main/verses/metadata", loadMetadata);

  // Another account starts from the newest posts again.
  useEffect(() => { feedSeedRef.current = null; }, [user?.id]);
  // Our own new picture or banner shows on our posts here at once (list 03 A4).
  useEffect(() => {
    const onOwnChange = (event) => {
      const { account, pairs } = event?.detail || {};
      if (!pairs?.length || String(account) !== String(user?.id)) return;
      setPackets((previous) => replaceUrls(previous, pairs));
    };
    window.addEventListener(OWN_IDENTITY_CHANGED, onOwnChange);
    return () => window.removeEventListener(OWN_IDENTITY_CHANGED, onOwnChange);
  }, [user?.id]);
  useEffect(() => {
    loadMetadata();
    loadFeed({ append: false });
    loadFriends();
  }, [loadFeed, loadFriends, loadMetadata]);

  useEffect(() => {
    const restore = location.state?.[DEEP_LINK_RESTORE_STATE_KEY];
    if (!restore || loadingFeed || packets.length === 0) return undefined;
    const restoreKey = `${restore.createdAt || ""}:${restore.focusId || ""}`;
    if (restoredOriginRef.current === restoreKey) return undefined;
    restoredOriginRef.current = restoreKey;

    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        const focusNode = restore.focusId ? document.getElementById(String(restore.focusId)) : null;
        if (focusNode) {
          focusNode.scrollIntoView({ block: "center", behavior: "auto" });
          focusNode.focus?.({ preventScroll: true });
        } else if (Number.isFinite(Number(restore.scrollY))) {
          window.scrollTo({ top: Math.max(0, Number(restore.scrollY)), behavior: "auto" });
        }

        const nextState = { ...(location.state || {}) };
        delete nextState[DEEP_LINK_RESTORE_STATE_KEY];
        navigate(
          { pathname: location.pathname, search: location.search, hash: location.hash },
          { replace: true, state: nextState },
        );
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [loadingFeed, location.hash, location.pathname, location.search, location.state, navigate, packets.length]);

  const handleLikeChanged = useCallback((packet, liked, likeCount) => {
    setPackets((prev) => prev.map((p) => (
      p.packetId === packet.packetId ? patchPacketLiked(p, liked, likeCount) : p
    )));
    publishFeedStats(packet, { reactionCount: Math.max(0, Number(likeCount) || 0), reacted: liked === true });
  }, [publishFeedStats]);

  const packetActionsRef = useRef(packetActionFlights);
  const togglePacketLike = useCallback(async (packet) => {
    const endpoint = String(getPacketAction(packet, "like")?.endpoint || "").trim();
    const key = `${nativeSessionBoundary.capture()}:like:${packet.packetId}`;
    if (!endpoint || packetActionsRef.current.has(key)) return;
    const current = recoveryOwner(user?.id);
    if (!current()) return;
    // Release 2.2.19k (owner, B1): a Showcase work is starred, so its messages say star; every other post keeps like.
    const noun = String(packet?.payload?.extra?.feedPresentation?.recipeKey || packet?.verse?.recipeKey || "").toLowerCase() === "showcase_wall" ? "star" : "like";
    packetActionsRef.current.add(key);
    viewPacket(packet);
    if (packet?.meta?.likeUncertain) {
      const confirmed = await reconcilePacket(packet, "like");
      packetActionsRef.current.delete(key);
      if (current() && !confirmed) toast.error(`The ${noun} outcome is still unknown. Reopen Feed to refresh this post.`);
      return;
    }
    advancePacket(packet, "like");
    const likedBefore = getPacketAction(packet, "like")?.active === true;
    const countBefore = Number(packet?.payload?.stats?.likeCount || 0);
    handleLikeChanged(packet, !likedBefore, Math.max(0, countBefore + (likedBefore ? -1 : 1)));
    try {
      const res = await axios.post(endpoint);
      if (!current()) return;
      if (typeof res?.data?.liked !== "boolean") throw new Error("Like acknowledgment missing");
      advancePacket(packet, "like");
      const liked = res.data.liked;
      handleLikeChanged(packet, liked, acknowledgedLikeCount(res.data, packet, countBefore));
    } catch (error) {
      if (!current()) return;
      const definite = [400, 403, 404, 422, 429].includes(error?.response?.status);
      if (definite) {
        advancePacket(packet, "like");
        handleLikeChanged(packet, likedBefore, countBefore);
      }
      else {
        const confirmed = await reconcilePacket(packet, "like");
        if (!current()) return;
        if (confirmed) return;
        handleLikeChanged(packet, likedBefore, countBefore);
        setPackets(previous => previous.map(row => row.packetId === packet.packetId ? { ...row, meta: { ...row.meta, likeUncertain: true } } : row));
        toast.error(`The ${noun} outcome is unknown. Tap its button to check before trying again.`);
        return;
      }
      toast.error(error?.response?.data?.code === "VERSE_MEMBERSHIP_REQUIRED" ? "Join this verse first to interact with its content." : noun === "star" ? "Could not update the star." : "Could not update like state.");
    } finally { packetActionsRef.current.delete(key); }
  }, [advancePacket, handleLikeChanged, reconcilePacket, user?.id, viewPacket]);

  const toggleSave = useCallback(async (packet) => {
    const key = `${nativeSessionBoundary.capture()}:save:${packet.packetId}`;
    if (packetActionsRef.current.has(key)) return;
    const current = recoveryOwner(user?.id);
    if (!current()) return;
    packetActionsRef.current.add(key);
    if (packet?.meta?.saveUncertain) {
      const confirmed = await reconcilePacket(packet, "save");
      packetActionsRef.current.delete(key);
      if (current() && !confirmed) failRora("The save outcome is still unknown. Reopen Feed to refresh this post.");
      return;
    }
    advancePacket(packet, "save");
    viewPacket(packet);
    // 2.2.17 item 3 (owner): the bookmark changes at once, like the heart, and
    // returns to its last confirmed state if the server refuses or fails.
    const savedBefore = packet?.meta?.isSaved === true;
    const restoreSaved = (uncertain = false) => {
      setPackets(previous => previous.map(row => {
        if (row.packetId !== packet.packetId) return row;
        const restored = patchPacketSaved(row, savedBefore);
        return uncertain ? { ...restored, meta: { ...restored.meta, saveUncertain: true } } : restored;
      }));
      publishFeedStats(packet, { saved: savedBefore });
    };
    setPackets((prev) => prev.map((p) => p.packetId === packet.packetId ? patchPacketSaved(p, !savedBefore) : p));
    publishFeedStats(packet, { saved: !savedBefore });
    try {
      const identity = getPacketVerseIdentity(packet);
      const recipe = getPacketFeedPresentation(packet).recipeKey;
      const res = recipe === "reader" && identity.verseId
        ? await axios.put(`/verses/${encodeURIComponent(identity.verseId)}/reader/works/${encodeURIComponent(packet.content.contentId)}/save`, { saved: packet?.meta?.isSaved !== true })
        : await axios.post("/rora/main/saved/toggle", buildSavePayload(packet));
      if (!current()) return;
      if (typeof res.data?.saved !== "boolean") throw new Error("Save acknowledgment missing");
      advancePacket(packet, "save");
      const saved = res.data.saved;
      setPackets((prev) => prev.map((p) => p.packetId === packet.packetId ? patchPacketSaved(p, saved) : p));
      publishFeedStats(packet, { saved });
      confirmRora(saved ? "Saved" : "Removed from saved");
    } catch (error) {
      if (!current()) return;
      if (![400, 403, 404, 409, 422, 429].includes(error?.response?.status)) {
        const confirmed = await reconcilePacket(packet, "save");
        if (!current()) return;
        if (!confirmed) restoreSaved(true);
        failRora(confirmed ? "Save request interrupted. Its current state has been refreshed." : "The save outcome is unknown. Tap Save to check before trying again.");
      } else {
        advancePacket(packet, "save");
        restoreSaved();
        failRora("Could not update save state.");
      }
    } finally { packetActionsRef.current.delete(key); }
  }, [advancePacket, publishFeedStats, reconcilePacket, user?.id, viewPacket]);

  const startClosingAnimation = useCallback((friendId) => {
    if (!friendId) return;
    setClosingFriendId(friendId);
    if (trapdoorTimerRef.current) {
      window.clearTimeout(trapdoorTimerRef.current);
    }
    trapdoorTimerRef.current = window.setTimeout(() => {
      setClosingFriendId((prev) => (prev === friendId ? null : prev));
      trapdoorTimerRef.current = null;
    }, TRAPDOOR_CLOSE_MS);
  }, []);

  const loadFriendVerses = useCallback(async (friendId) => {
    setFriendVerseState((prev) => ({
      ...prev,
      [friendId]: {
        ...(prev[friendId] || {}),
        loading: true,
        error: "",
      },
    }));

    try {
      const res = await axios.get(`/rora/main/friends-corner/${friendId}/verses`);
      const rows = Array.isArray(res.data?.verses) ? res.data.verses : [];
      setFriendVerseState((prev) => ({
        ...prev,
        [friendId]: {
          rows: dedupeFriendVerses(rows).slice(0, 2),
          loading: false,
          error: "",
        },
      }));
    } catch (error) {
      setFriendVerseState((prev) => ({
        ...prev,
        [friendId]: {
          ...(prev[friendId] || {}),
          loading: false,
          error: error?.response?.data?.error || "Failed to load recent Verses.",
        },
      }));
    }
  }, []);

  const markFriendSeen = useCallback(async (friend, fallbackRows = []) => {
    const friendId = Number(friend?.userId);
    if (!Number.isFinite(friendId) || friendId <= 0) return;

    const unseenCount = Number(friend?.unseenCount || 0);
    if (unseenCount <= 0) return;

    const latestFromFriend = Number(friend?.latestActivity?.verseId || friend?.latestActivity?.versePostId || 0);
    const latestFromRows = Number(fallbackRows?.[0]?.verseId || fallbackRows?.[0]?.versePostId || 0);
    const lastSeenVerseId = latestFromFriend || latestFromRows;
    if (!Number.isFinite(lastSeenVerseId) || lastSeenVerseId <= 0) return;

    try {
      await axios.post(`/rora/main/friends-corner/${friendId}/seen`, {
        lastSeenVerseId,
      });
      setFriends((prev) => prev.map((row) => (
        Number(row.userId) === friendId ? { ...row, unseenCount: 0 } : row
      )));
    } catch {
      // non-blocking
    }
  }, []);

  const onFriendToggle = useCallback(async (friend) => {
    const friendId = Number(friend?.userId);
    if (!Number.isFinite(friendId) || friendId <= 0) return;

    if (expandedFriendId === friendId) {
      setExpandedFriendId(null);
      startClosingAnimation(friendId);
      return;
    }

    if (expandedFriendId && expandedFriendId !== friendId) {
      startClosingAnimation(expandedFriendId);
    }

    setExpandedFriendId(friendId);

    const state = friendVerseStateRef.current?.[friendId];
    if (!state?.rows?.length && !state?.loading) {
      if (friend?.recentVerses?.length) {
        setFriendVerseState((prev) => ({
          ...prev,
          [friendId]: { rows: friend.recentVerses.slice(0, 2), loading: false, error: "" },
        }));
      } else if (friend?.hasVersePosts) {
        loadFriendVerses(friendId);
      }
    }

    markFriendSeen(friend, state?.rows || friend?.recentVerses || []);
  }, [expandedFriendId, loadFriendVerses, markFriendSeen, startClosingAnimation]);

  const orderedFriends = useMemo(() => friends, [friends]);
  const unseenFriendUpdates = useMemo(
    () => orderedFriends.reduce((sum, friend) => sum + Number(friend.unseenCount || 0), 0),
    [orderedFriends]
  );
  // Release 2.2.19 (owner item 11): a pull to refresh shuffles the bundles too, by the same seed as the page's mix.
  // The seed is set just before the page's packets, so this runs with the seed those packets were read with.
  // Release 2.2.19k (owner, 19 Nov): no two bundles from one Verse in a row; two other Verses between, unless
  // variety runs out (joinedVerseBundles.js). Within one read (a cold open or a pull to refresh and the pages it
  // loads), the bundles already on screen are kept exactly, so loading more never moves or regroups them.
  const feedBundles = useMemo(() => {
    const kept = bundleKeepRef.current;
    return buildJoinedVerseBundles(packets, {
      preferredVerseId: defaultPriorityVerseId,
      preferredVerseKey: defaultPriorityVerse,
      seed: feedSeedRef.current,
      seedWindow: FEED_LIMIT,
      keep: kept.builtFor === kept.generation ? kept.bundles : [],
    });
  }, [defaultPriorityVerse, defaultPriorityVerseId, packets]);
  useEffect(() => {
    const kept = bundleKeepRef.current;
    bundleKeepRef.current = { generation: kept.generation, bundles: keptJoinedVerseBundles(feedBundles), builtFor: kept.generation };
  }, [feedBundles]);

  const canOpenCommentProfile = useCallback((actorUserId) => {
    const actorId = Number(actorUserId);
    if (!Number.isFinite(actorId) || actorId <= 0) return false;
    if (actorId === Number(user?.id)) return true;
    return viewerFriendIdSet.has(actorId);
  }, [user?.id, viewerFriendIdSet]);

  const openCommentProfile = useCallback((comment = {}) => {
    const actorUserId = Number(comment?.userId ?? comment);
    if (!canOpenCommentProfile(actorUserId)) return;
    const username = String(comment?.username || "").replace(/^@/, "").trim();
    if (username) {
      openProfileByUsername(username);
      return;
    }
    openProfileForUser(actorUserId);
  }, [canOpenCommentProfile, openProfileByUsername, openProfileForUser]);

  const openMentionProfile = useCallback((rawUsername) => {
    const username = String(rawUsername || "").replace(/^@/, "").trim();
    if (!username) return;
    openProfileByUsername(username);
  }, [openProfileByUsername]);

  const maybeAutoLoadFeed = useCallback(() => {
    if (loadingFeed || loadingMore || feedError || !hasMorePackets) return;
    if (feedAutoLoadLockRef.current) return;

    const scrollSurface = packetListRef.current;
    if (!scrollSurface) return;

    const remainingScroll = scrollSurface.scrollHeight - scrollSurface.scrollTop - scrollSurface.clientHeight;
    if (remainingScroll > FEED_AUTO_LOAD_END_THRESHOLD) return;

    feedAutoLoadLockRef.current = true;
    void loadFeed({ append: true }).finally(() => {
      feedAutoLoadLockRef.current = false;
    });
  }, [feedError, hasMorePackets, loadFeed, loadingFeed, loadingMore]);

  useEffect(() => {
    const scrollSurface = packetListRef.current;
    if (!scrollSurface) return undefined;

    const onScroll = () => {
      maybeAutoLoadFeed();
    };

    const onResize = () => {
      window.requestAnimationFrame(() => {
        maybeAutoLoadFeed();
      });
    };

    scrollSurface.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const frameId = window.requestAnimationFrame(() => {
      maybeAutoLoadFeed();
    });

    return () => {
      scrollSurface.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(frameId);
    };
  }, [maybeAutoLoadFeed, packets.length]);

  const _loadShareTargets = useCallback(async ({ force = false } = {}) => {
    if (!force && shareTargets.length > 0) return;
    if (shareTargetsLoading) return;

    setShareTargetsLoading(true);
    setShareTargetsError("");

    try {
      let candidates = buildShareTargetsFromFriendsCorner(friends);

      if (candidates.length === 0) {
        const res = await axios.get("/rora/main/friends");
        const rawRows = Array.isArray(res.data?.friends) ? res.data.friends : [];
        const baseRows = rawRows
          .map((row) => normalizeFriendRow(row))
          .filter(Boolean)
          .map((row) => ({
            userId: row.userId,
            username: row.username,
            displayName: row.displayName,
            profilePicture: row.profilePicture,
          }));

        const hydrated = await Promise.all(baseRows.map(async (row) => {
          if (row.username && row.displayName && row.profilePicture) return row;
          try {
            const detailRes = await axios.post("/rora/main/pullUser", { identifier: row.userId });
            const fullUser = detailRes.data?.fUser;
            if (!fullUser) return row;
            return {
              userId: row.userId,
              username: String(fullUser.username || row.username || "").replace(/^@/, ""),
              displayName: String(fullUser.name || fullUser.username || row.displayName || row.username || `User ${row.userId}`),
              profilePicture: String(fullUser.pfp || row.profilePicture || ""),
            };
          } catch {
            return row;
          }
        }));

        candidates = dedupeUsersById(hydrated);
      }

      setShareTargets(candidates);
      if (candidates.length === 0) {
        setShareTargetsError("No friends available to share with.");
      }
    } catch (error) {
      setShareTargetsError(error?.response?.data?.error || "Failed to load friends for sharing.");
    } finally {
      setShareTargetsLoading(false);
    }
  }, [friends, shareTargets.length, shareTargetsLoading]);

  const buildFeedShareTarget = useCallback((packet) => {
    const contentId = String(packet?.content?.contentId || "").trim();
    if (!contentId) return null;

    const authorUsername = String(packet?.content?.authorUsername || "").replace(/^@/, "").trim();
    const authorDisplayName = String(
      packet?.content?.authorDisplayName
        || packet?.content?.authorName
        || packet?.content?.authorUsername
        || "Rora user"
    ).trim();
    const text = String(packet?.payload?.text || "").trim();
    const mediaItems = Array.isArray(packet?.payload?.mediaPresentation?.mediaItems)
      ? packet.payload.mediaPresentation.mediaItems.map((item, index) => normalizeMediaItem(item, index))
      : [];
    const thumbnailUrl = mediaItems.find((item) => !!item?.url)?.url || "";
    const packetId = String(packet?.packetId || contentId);
    const contentType = String(packet?.content?.contentType || "post").trim() || "post";
    const previewKind = contentType.toLowerCase().includes("tweet") ? "tweet" : "post";

    // Joined-verse feed packets carry a verseKey/verse_type — those rows live in
    // rora_posts with verse_type SET, so they must resolve via the verse-post
    // share path (getVersePostForShare). Sending type:"post" for them hits the
    // Main resolver which filters verse_type IS NULL and 404s.
    const packetVerseKey = resolvePacketVerseKey(packet);
    const isVersePacket = !!packetVerseKey;
    const shareType = isVersePacket ? "verse-post" : "post";

    return {
      type: shareType,
      packet,
      packetMeta: getVerseMeta(packet?.verse?.verseKey, metaMap),
      canonicalUrl: isVersePacket ? postShareUrl(contentId) : undefined,
      id: contentId,
      slugSource: text || authorUsername || `post-${contentId}`,
      title: authorUsername ? `@${authorUsername} on Rora` : "Rora post",
      subtitle: packet?.verse?.verseName || "Rora Main",
      description: text || "Shared from Rora Main.",
      thumbnailUrl,
      preview: {
        kind: previewKind,
        text,
        mediaUrls: mediaItems.map((item) => item?.url).filter(Boolean),
        actor: {
          username: authorUsername,
          displayName: authorDisplayName,
          profilePicture: String(packet?.content?.authorPfp || packet?.content?.authorProfilePicture || "").trim(),
        },
        counts: {
          likeCount: Number(packet?.payload?.stats?.likeCount || 0) || 0,
          commentCount: Number(packet?.payload?.stats?.commentCount || 0) || 0,
          shareCount: Number(packet?.payload?.stats?.shareCount || 0) || 0,
        },
        createdAt: packet?.meta?.createdAt || packet?.content?.createdAt || null,
      },
      internalShare: {
        contentId,
        contentType: isVersePacket ? "verse_post" : contentType,
        contentPreview: text.slice(0, 100) || null,
        enterVerseUrl: packet?.enterVerseUrl || null,
        navTarget: packet?.nav || null,
      },
      onInternalShareSuccess: () => {
        advancePacket(packet, "shares");
        // 2.2.19n (N3): the other surfaces showing this post move with the feed's count.
        const nextIncrement = Number(shareIncrementsRef.current[packetId] || 0) + 1;
        publishFeedStats(packet, { shareCount: Math.max(0, Number(packet?.payload?.stats?.shareCount || 0)) + nextIncrement });
        setShareIncrementsByPacketId((prev) => ({
          ...prev,
          [packetId]: Number(prev[packetId] || 0) + 1,
        }));
      },
    };
  }, [advancePacket, metaMap, publishFeedStats]);

  const openShareModal = useCallback((packet) => {
    if (!packet) return;
    const target = buildFeedShareTarget(packet);
    if (!target) {
      toast.error("Missing packet details for share.");
      return;
    }
    viewPacket(packet);
    setShareModalState({ open: true, packet, target });
  }, [buildFeedShareTarget, viewPacket]);

  const closeShareModal = useCallback(() => {
    setShareModalState({ open: false, packet: null, target: null });
    setSharingFriendId(null);
  }, []);

  const closeAppealModal = useCallback(() => {
    if (appealSubmitting) return;
    setAppealModalState({ open: false, appealMeta: null });
    setAppealDraft("");
  }, [appealSubmitting]);

  const openPostOverlay = useCallback((packet, startIndex = 0) => {
    const state = postOpenState(packet, startIndex);
    if (!state.mediaItems.length && state.recipeKey !== 'reader') return;
    // 2.2.19n (owner: N2): opening a work is the surest sign it was seen; the view shows at once.
    viewPacket(packet);
    setPostOverlayState(state);
  }, [viewPacket]);

  const _sharePacketToFriend = useCallback(async (friendId) => {
    const packet = shareModalState.packet;
    if (!packet) return;

    const normalizedFriendId = Number(friendId);
    const contentId = String(packet?.content?.contentId || "").trim();
    const contentType = String(packet?.content?.contentType || "").trim();
    if (!normalizedFriendId || !contentId || !contentType) {
      toast.error("Missing packet details for share.");
      return;
    }

    const shareAction = getPacketAction(packet, "share");
    const endpoint = String(shareAction?.endpoint || "/rora/main/feed/share").trim();

    setSharingFriendId(normalizedFriendId);
    try {
      await axios.post(endpoint, {
        friendId: normalizedFriendId,
        contentId,
        contentType,
        contentPreview: String(packet?.payload?.text || "").trim().slice(0, 100) || null,
        navTarget: packet?.nav || null,
      });
      advancePacket(packet, "shares");
      setShareIncrementsByPacketId((prev) => ({
        ...prev,
        [String(packet.packetId)]: Number(prev[String(packet.packetId)] || 0) + 1,
      }));
      toast.success("Shared with friend.");
      closeShareModal();
    } catch (error) {
      toast.error(error?.response?.data?.error || "Failed to share post.");
      setSharingFriendId(null);
    }
  }, [advancePacket, closeShareModal, shareModalState.packet]);

  const submitAppeal = useCallback(async (event) => {
    event.preventDefault();
    const appealMeta = appealModalState.appealMeta;
    if (!appealMeta || !String(appealDraft || "").trim()) return;

    setAppealSubmitting(true);
    try {
      await axios.post("/rora/main/moderation/appeal", {
        subject_type: appealMeta.subjectType,
        subject_id: appealMeta.subjectId,
        appellant_statement: String(appealDraft || "").trim(),
        subaccount_id: appealMeta.subaccountId || undefined,
      }, { withCredentials: true });

      toast.success("Your appeal has been submitted. You'll be notified of the outcome.");
      setHiddenAppeals((prev) => ({ ...prev, [appealMeta.key]: true }));
      closeAppealModal();
    } catch (error) {
      const status = Number(error?.response?.status || 0);
      const message = String(error?.response?.data?.error || "").toLowerCase();

      if (status === 409) {
        toast.error("You've already submitted an appeal for this content.");
      } else if (status === 400 && (message.includes("24-hour") || message.includes("cooling-off"))) {
        toast.error("Appeals can be submitted 24 hours after a decision is made. Please try again later.");
      } else if (status === 400) {
        setHiddenAppeals((prev) => ({ ...prev, [appealMeta.key]: true }));
        closeAppealModal();
      } else {
        toast.error("Something went wrong. Please try again.");
      }
    } finally {
      setAppealSubmitting(false);
    }
  }, [appealDraft, appealModalState.appealMeta, closeAppealModal]);

  const enterVerseFromPacket = useCallback(async (packet, options = {}) => {
    const deepLink = String(
      packet?.enterVerseUrl
      || getPacketAction(packet, "enter_verse")?.endpoint
      || ""
    ).trim();

    const safeDeepLink = deepLink
      ? getSafeNavigationTarget(deepLink, { allowExternal: false })
      : null;
    let deepLinkVerseKey = "";
    if (safeDeepLink) {
      try {
        const match = String(safeDeepLink.pathname || "").match(/\/verse\/([^/?#]+)/i);
        deepLinkVerseKey = normalizeVerseKey(match?.[1] ? decodeURIComponent(match[1]) : "");
      } catch {
        deepLinkVerseKey = "";
      }
    }

    const verseKey = normalizeVerseKey(packet?.nav?.verseKey || packet?.verse?.verseKey || deepLinkVerseKey);
    if (verseKey) {
      try {
        await Promise.race([
          emitVerseEnter({
            verseKey,
            surface: "feed",
            context: {
              verseId: getPacketVerseIdentity(packet).verseId,
              slug: packet?.verse?.slug || packet?.nav?.params?.slug,
              isPredefined: packet?.verse?.isPredefined,
              source: "feed",
              ui: "packetCard",
              packetId: packet?.packetId || undefined,
            },
          }),
          new Promise((resolve) => setTimeout(resolve, 350)),
        ]);
      } catch {
        // Do not block deep-link navigation.
      }
    }

    const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin(location, {
      focusId: options.focusId || feedAnchorId("packet", packet?.packetId),
      scrollY: typeof window !== "undefined" ? window.scrollY : null,
    }));
    const routeState = deepLinkDestinationState(origin, {
      // Legacy predefined posts carry a template key (e.g. "aesthetics") in
      // nav.params.verseId. Only a numeric instance ID can skip slug resolution.
      verseId: getPacketVerseIdentity(packet).verseId || undefined,
    });

    if (options.bundleEntry === true) {
      const slug = String(
        packet?.verse?.slug
        || packet?.nav?.params?.slug
        || packet?.nav?.verseKey
        || packet?.verse?.verseKey
        || deepLinkVerseKey
        || ""
      ).trim();
      const surface = String(packet?.nav?.params?.defaultSurface || "feed").trim() || "feed";
      const safeBundleTarget = slug
        ? getSafeNavigationTarget(`/verse/${encodeURIComponent(slug)}/${encodeURIComponent(surface)}`, { allowExternal: false })
        : null;
      if (safeBundleTarget) {
        navigate(toClientPath(safeBundleTarget), { state: routeState });
        return;
      }
    }

    if (safeDeepLink) {
      navigate(toClientPath(safeDeepLink), { state: routeState });
      return;
    }
    if (deepLink && !safeDeepLink) {
      toast.error("Blocked an unsafe verse link.");
    }

    if (!verseKey) return;
    const safeFallback = getSafeNavigationTarget(`/verse/${encodeURIComponent(verseKey)}`, {
      allowExternal: false,
    });
    if (!safeFallback) return;
    navigate(toClientPath(safeFallback), { state: routeState });
  }, [location, navigate]);

  const openFriendVersePost = useCallback((friendId, verseId, versePost = null) => {
    const parsedFriendId = Number(friendId);
    const verseKey = String(verseId || "").trim();
    if (!Number.isFinite(parsedFriendId) || parsedFriendId <= 0 || !verseKey) {
      logFriendsCornerDebug("error", "[FriendsCornerVerseDeepLink] Invalid deep-link inputs", {
        friendId,
        parsedFriendId,
        verseId,
        verseKey,
        versePost,
      });
      return;
    }

    const intentPayload = {
      surface: "profile",
      profileUserId: parsedFriendId,
      mode: "content",
      navTarget: {
        route: "profile",
        userId: parsedFriendId,
        verseId: verseKey,
        verseSlug: versePost?.slug || null,
        view: "content",
      },
      focusTarget: {
        surface: "profile",
        entityType: "verse_post",
        entityId: verseKey,
        action: "highlight",
        view: "content",
      },
    };

    logFriendsCornerDebug("info", "[FriendsCornerVerseDeepLink] Clicked Verse post", {
      verseId: verseKey,
      source: versePost,
      intent: intentPayload,
    });

    pushInboxFocusIntent(intentPayload);
    const profileSearch = `?versePost=${encodeURIComponent(verseKey)}`;
    logFriendsCornerDebug("info", "[FriendsCornerVerseDeepLink] Opening profile Verse post", {
      userId: parsedFriendId,
      verseId: verseKey,
      profileSearch,
    });
    openProfileForUser(parsedFriendId, { search: profileSearch });
  }, [openProfileForUser, pushInboxFocusIntent]);

  const renderPacketCard = useCallback((packet) => {
    const verseKey = packet?.verse?.verseKey;
    const meta = getVerseMeta(verseKey, metaMap);
    const appealMeta = resolveAppealMeta(packet, user?.id);
    const packetKey = String(packet?.packetId || packet?.content?.contentId || Math.random().toString(16).slice(2));
    const packetAnchorId = feedAnchorId("packet", packetKey);
    const card = <JoinedFeedPost packet={packet} meta={meta}
      shareIncrement={shareIncrementsByPacketId[String(packet.packetId)] || 0}
      enableDoubleTapLike={isTabletFeedLayout || isPhoneFeedLayout}
      canOpenCommentProfile={canOpenCommentProfile} onOpenCommentProfile={openCommentProfile}
      onMentionClick={openMentionProfile} onSave={toggleSave} onComment={openComments}
      onToggleLike={togglePacketLike} onLikeChanged={handleLikeChanged} onShare={openShareModal}
      onEnterVerse={nextPacket => enterVerseFromPacket(nextPacket, { focusId: packetAnchorId })}
      onOpenOverlay={openPostOverlay} onOpenAuthorProfile={userId => openProfileForUser(userId)}
      viewerUserId={user?.id} mobileMode={isPhoneFeedLayout} />;

    return (
      <div key={packetKey} id={packetAnchorId} className="main-feed-packet-shell" data-count-post-id={packetCountPostId(packet) || undefined}
        data-count-verse-id={packetStatsVerseId(packet) || undefined} tabIndex={-1}>
        <JoinedPostChrome packet={packet} onSave={toggleSave}>{card}</JoinedPostChrome>
        {appealMeta && !hiddenAppeals[appealMeta.key] ? (
          <PacketModerationNotice
            appealMeta={appealMeta}
            onAppeal={() => setAppealModalState({ open: true, appealMeta })}
          />
        ) : null}
      </div>
    );
  }, [
    enterVerseFromPacket,
    handleLikeChanged,
    openComments,
    hiddenAppeals,
    metaMap,
    canOpenCommentProfile,
    openCommentProfile,
    openMentionProfile,
    openPostOverlay,
    openProfileForUser,
    openShareModal,
    shareIncrementsByPacketId,
    toggleSave,
    togglePacketLike,
    isTabletFeedLayout,
    isPhoneFeedLayout,
    user?.id,
  ]);

  const friendsCornerContent = (
    <>
      <div className="main-friends-corner-tablet-head">
        <div className="main-section-head main-friends-corner-head-copy">
          <h3>Friends Corner</h3>
          <p>Open a profile, or use its status bar to expand Verse activity.</p>
        </div>
      </div>
      <button
        type="button"
        className="main-friends-corner-tablet-close"
        onClick={() => {
          setTabletFriendsOpen(false);
          setMobileFriendsOpen(false);
        }}
        aria-label="Close Friends Corner"
        title="Close Friends Corner"
      >
        <ChevronLeft size={18} />
      </button>

      {loadingFriends ? (
        <div className="main-empty-state">
          <LoadingState />
        </div>
      ) : friendsError ? (
        <div className="main-empty-state is-error">
          <p>{friendsError}</p>
          <button type="button" onClick={loadFriends}>Retry</button>
        </div>
      ) : orderedFriends.length === 0 ? (
        <div className="main-empty-state">
          <p>No friends found.</p>
        </div>
      ) : (
        <div className="main-friends-list">
          {orderedFriends.map((friend) => {
            const friendId = Number(friend.userId);
            const isExpanded = expandedFriendId === friendId;
            const isClosing = closingFriendId === friendId;
            const isTrapdoorVisible = isExpanded || isClosing;
            const state = friendVerseState[friendId] || {};
            const rows = Array.isArray(state.rows)
              ? state.rows
              : (Array.isArray(friend.recentVerses) ? friend.recentVerses : []);

            return (
              <article key={`friend-row-${friendId}`} className={`main-friend-row${isExpanded ? " is-expanded" : ""}${isClosing ? " is-closing" : ""}`}>
                <div className="main-friend-sticky-shell">
                  <button
                    type="button"
                    className="main-friend-sticky"
                    onClick={() => void openFriendProfile(friendId)}
                    aria-label={`Open ${friend.displayName || friend.username || "friend"}'s profile`}
                  >
                    <span className="main-friend-main">
                      <span className="main-friend-avatar-wrap">
                        {friend.profilePicture ? (
                          <img src={friend.profilePicture} alt={friend.username || friend.displayName || "friend"} className="main-friend-avatar" />
                        ) : (
                          <span className="main-friend-avatar-fallback">
                            {String(friend.displayName || friend.username || "F").charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className={`main-presence-dot status-${friend.presenceStatus || "offline"}`} />
                      </span>

                      <span className="main-friend-row-copy">
                        <p>{friend.displayName || friend.username || `User ${friendId}`}</p>
                        <span>@{friend.username || `user-${friendId}`}</span>
                      </span>
                    </span>
                  </button>

                  <div className="main-friend-row-status-bar">
                    <button
                      type="button"
                      className={`main-friend-row-status-trigger${Number(friend.unseenCount || 0) > 0 ? " is-unseen" : ""}`}
                      onClick={() => onFriendToggle(friend)}
                      aria-expanded={isExpanded}
                      aria-label={friend.hasVersePosts ? "Toggle recent Verse posts" : "Toggle Verse activity"}
                    >
                      {Number(friend.unseenCount || 0) > 0 ? (
                        <span className="main-friend-unseen-pill">{friend.unseenCount} new</span>
                      ) : (
                        <span className="main-friend-row-status-note">{friend.hasVersePosts ? "No new Verses" : "No Verses yet"}</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className={`main-friend-trapdoor${isTrapdoorVisible ? " is-visible" : ""}${isExpanded ? " is-open" : ""}`}>
                  <div className="main-friend-trapdoor-inner">
                    {!friend.hasVersePosts ? (
                      <p className="main-muted-copy">@{friend.username || "friend"} has not published a Verse yet.</p>
                    ) : state.loading && rows.length === 0 ? (
                      <LoadingState compact className="main-muted-copy" />
                    ) : state.error ? (
                      <p className="main-muted-copy">{state.error}</p>
                    ) : rows.length === 0 ? (
                      <p className="main-muted-copy">No recent Verse posts available.</p>
                    ) : (
                      <div className="main-friend-verse-list">
                        {rows.slice(0, 2).map((versePost) => {
                          const versePostId = versePost.verseId || versePost.versePostId;
                          const visual = versePost.heroImageUrl || versePost.backgroundImageUrl || "";
                          return (
                          <button
                            key={`friend-verse-${friendId}-${versePostId}`}
                            type="button"
                            className={`main-friend-verse-entry${visual ? " has-visual" : ""}`}
                            style={visual ? {
                              backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.12), rgba(0,0,0,.86)), url(${visual})`,
                              backgroundPosition: versePost.heroImagePosition || versePost.backgroundImagePosition || "50% 50%",
                            } : undefined}
                            onClick={() => {
                              openFriendVersePost(friendId, versePostId, versePost);
                              if (isPhoneFeedLayout) setMobileFriendsOpen(false);
                            }}
                          >
                            <span className="main-friend-verse-recipe">
                              {String(versePost.recipeKey || "Verse").replace(/_/g, " ")}
                            </span>
                            <span className="main-friend-verse-copy">
                              <strong>{versePost.name || versePost.slug || "Untitled Verse"}</strong>
                              {versePost.tagline || versePost.description ? <small>{versePost.tagline || versePost.description}</small> : null}
                              <time>{formatShortDate(versePost.createdAt)}</time>
                            </span>
                          </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  if (feedDenial) return <section className={`main-section main-feed-section${isPhoneFeedLayout ? " is-phone-feed" : ""}`} data-feed-access-denied="true">
    <div className="main-empty-state is-error" role="alert">
      <p>{feedDenial}</p>
      <button type="button" disabled={loadingFeed || loadingMore} onClick={() => loadFeed({ append: false })}>Try again</button>
    </div>
  </section>;

  return (
    <section className={`main-section main-feed-section${isPhoneFeedLayout ? " is-phone-feed" : ""}`}>
      <div className={`main-feed-tablet-fab-shell${tabletFriendsOpen ? " is-hidden" : ""}`}>
        <button
          type="button"
          className="main-feed-tablet-fab"
          onClick={() => setTabletFriendsOpen(true)}
          aria-label="Open Friends Corner"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="main-feed-grid">
        <div className="main-feed-stream" data-tutorial-anchor="feed-stream">
          {isPhoneFeedLayout ? null : (
            <div className="main-section-head main-feed-head">
              <div>
                <h2>Joined Verse Feed</h2>
              </div>
            </div>
          )}
          {phoneTopbarSlot ? createPortal(
            <button
              type="button"
              className="main-mobile-icon-btn main-feed-topbar-friends"
              ref={friendsTriggerRef}
              onClick={() => setMobileFriendsOpen(true)}
              aria-label="Open Friends Corner"
              title="Friends Corner"
            >
              <UsersRound size={18} aria-hidden="true" />
              {unseenFriendUpdates > 0 ? (
                <span>{unseenFriendUpdates > 99 ? "99+" : unseenFriendUpdates}</span>
              ) : null}
            </button>,
            phoneTopbarSlot,
          ) : null}

          <div ref={packetListRef} className="main-packet-list">
            <div className={`main-profile-pull-indicator${pullRefreshState === 'refreshing' ? ' is-refreshing' : ''}`} role="status" aria-label={pullRefreshState === 'refreshing' ? 'Refreshing feed' : undefined}><span /></div>
            <div className="main-feed-pull-content">
          <ErrorToast message={pullRefreshState === 'failed' && !feedFeedback && packets.length > 0 ? 'Could not refresh this feed. Pull down to try again.' : ''} id="feed-refresh-error" />
          {feedFeedback && feedError && packets.length > 0 ? <div className="main-empty-state is-error" role="alert">
            <p>{feedError}</p>
            <button type="button" disabled={loadingFeed || loadingMore} onClick={() => loadFeed({ append: failedFeedAppend.current })}>Try again</button>
          </div> : null}
          {loadingFeed && packets.length === 0 ? (
            <div className="main-feed-loading" role="status" aria-live="polite" aria-label="Loading">
              <Sparkle className="main-feed-loading__star" aria-hidden="true" />
              <span aria-hidden="true">Loading</span>
            </div>
          ) : feedError && packets.length === 0 ? (
            <div className="main-empty-state is-error">
              <p>{feedError}</p>
              <button type="button" disabled={loadingMore} onClick={() => loadFeed({ append: failedFeedAppend.current })}>Retry</button>
            </div>
          ) : packets.length === 0 ? (
            <div className="main-empty-state">
              <p>{hasMorePackets ? 'No posts in this part of the feed.' : 'No verse packets yet.'}</p>
              {hasMorePackets ? <button type="button" disabled={loadingMore} onClick={() => loadFeed({ append: true })}>
                {loadingMore ? 'Loading more posts…' : 'Load more posts'}
              </button> : null}
            </div>
          ) : (
            <>
                <div className={`main-feed-bundle-list main-joined-grid${isTabletFeedLayout ? " is-tablet-single-column" : ""}${isPhoneFeedLayout ? " is-phone-single-column" : ""}`}>
                  {feedBundles.map((bundle) => {
                    const count = bundle.packets.length;
                    const noun = bundle.presentation.itemLabel || "item";
                    const firstPacket = bundle.packets[0] || null;
                    const bundleAnchorId = feedAnchorId("bundle", bundle.bundleId);
                    return (
                      <section
                        key={bundle.bundleId}
                        id={bundleAnchorId}
                        tabIndex={-1}
                        className={`main-feed-bundle is-${bundle.presentation.layout}${bundle.isRemainder ? " is-remainder" : ""}`}
                        aria-labelledby={`${bundle.bundleId}-title`}
                      >
                        <header className="main-feed-bundle-head">
                          <div>
                            <span>{bundle.presentation.bundleLabel}</span>
                            <NativeVerseTitle as="h3" id={`${bundle.bundleId}-title`} packet={firstPacket}>{bundle.verse.verseName}</NativeVerseTitle>
                            <p>
                              {count} {noun}{count === 1 ? "" : "s"} from this Verse
                              {bundle.isRemainder ? " · more from the same source" : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => firstPacket && enterVerseFromPacket(firstPacket, {
                              bundleEntry: true,
                              focusId: bundleAnchorId,
                            })}
                          >
                            Open Verse <ExternalLink size={13} />
                          </button>
                        </header>
                        <div className="main-feed-bundle-grid">
                          {bundle.packets.map((packet) => renderPacketCard(packet))}
                        </div>
                      </section>
                    );
                  })}
                </div>
                {loadingMore ? (
                  <div className="main-feed-infinite-loader" role="status" aria-live="polite">
                    <Loader2 size={15} className="spin" aria-hidden="true" />
                    <span>Loading more posts…</span>
                  </div>
                ) : hasMorePackets ? (
                  <div className="main-feed-infinite-sentinel" aria-hidden="true" />
                ) : null}
            </>
          )}
            </div>
          </div>
        </div>

        <aside className={`main-friends-corner${tabletFriendsOpen ? " is-tablet-open" : ""}`}>
          {friendsCornerContent}
        </aside>
      </div>

      {isPhoneFeedLayout ? (
        <MobileBottomSheet
          open={mobileFriendsOpen}
          title="Friends Corner"
          kicker="Feed"
          onClose={closeFriends}
          onDismissStart={cancelFriendsReturn}
          returnFocus={() => friendsOwner() ? friendsTriggerRef.current : null}
          className="main-friends-sheet"
          labelledBy="main-feed-mobile-friends-title"
        >
          <div className="main-feed-mobile-friends-sheet" ref={attachMobileFriends}>
            {friendsCornerContent}
          </div>
        </MobileBottomSheet>
      ) : null}

      {isTabletFeedLayout ? (
        <div
          ref={tabletActionPillRef}
          className={`main-feed-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
        >
          <div className={`main-feed-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
            <>
              <button
                type="button"
                className="main-feed-tablet-actions-close"
                onClick={() => setTabletActionsOpen(false)}
                aria-label="Close feed actions"
              >
                <ChevronRight size={16} />
              </button>
              <div className="main-feed-tablet-actions-pill" role="menu" aria-label="Feed tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((prev) => !prev);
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
            className={`main-feed-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
            onClick={() => setTabletActionsOpen(true)}
            aria-label="Open feed actions"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      ) : null}

      {commentsSelection ? <MainCommentsSheet packet={commentsSelection.packet} open={commentsSelection.open}
        onClose={() => setCommentsSelection(previous => previous ? { ...previous, open: false } : null)}
        onCountChange={changeCommentCount} canOpenProfile={canOpenCommentProfile} onProfile={openCommentProfile} onMention={openMentionProfile} /> : null}
      <ShareSheetModal
        open={shareModalState.open}
        target={shareModalState.target}
        onClose={closeShareModal}
      />
      {postOverlayState ? <PostOpenView state={postOverlayState}
        packet={packets.find(packet => packet.packetId === postOverlayState.packet.packetId) || postOverlayState.packet}
        onClose={() => setPostOverlayState(null)} onToggleLike={togglePacketLike} onComment={openComments}
        onSave={toggleSave} onShare={openShareModal} onEnterVerse={enterVerseFromPacket} onMention={openMentionProfile}
        shareIncrement={shareIncrementsByPacketId[String(postOverlayState.packet.packetId)] || 0} /> : null}

      <MainSurfaceModal
        open={appealModalState.open}
        title="Appeal this decision"
        subtitle="You can submit one appeal for this content. If approved, it will be restored."
        onClose={closeAppealModal}
      >
        <form className="main-support-form" onSubmit={submitAppeal}>
          <div className="main-feed-appeal-meta">
            <span>Content type: {appealModalState.appealMeta?.subjectType || "post"}</span>
            <span>Status: {String(appealModalState.appealMeta?.moderationState || "").replace(/_/g, " ")}</span>
          </div>

          {appealModalState.appealMeta?.reasonCodes?.length ? (
            <div className="main-feed-appeal-reasons">
              {appealModalState.appealMeta.reasonCodes.map((reasonCode) => (
                <span key={reasonCode}>{reasonCode}</span>
              ))}
            </div>
          ) : null}

          <label className="main-support-field">
            <span>Appellant statement</span>
            <textarea
              value={appealDraft}
              onChange={(event) => setAppealDraft(event.target.value)}
              placeholder="Explain why you believe this decision was made in error"
              rows={5}
              required
            />
          </label>

          <div className="main-support-actions">
            <button type="submit" className="main-settings-connected-btn" disabled={appealSubmitting}>
              {appealSubmitting ? "Submitting..." : "Submit appeal"}
            </button>
          </div>
        </form>
      </MainSurfaceModal>
    </section>
  );
}

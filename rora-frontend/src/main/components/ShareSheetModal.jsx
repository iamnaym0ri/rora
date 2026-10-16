import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  Loader2,
  Clock,
  Mail,
  MessageCircle,
  Send,
  Share2,
  Users,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { confirmRora } from "../../platform/confirmRora.js";
import { recoveryOwner } from "../../platform/browserRecovery.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { exitMs } from "../../platform/motionPreference.js";
import useSheetHandle from "../mobile/useSheetHandle.js";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { isNativeTrial, shareCanonicalLink } from '../../platform/native.js';
import useDismissLayer from '../../platform/useDismissLayer.js';
import useModalFocus from '../mobile/useModalFocus.js';
import VerseShareRecipients from './VerseShareRecipients.jsx';

// Outlives a dismissed/reopened sheet. Scope includes the session generation;
// a late completion cannot unlock a new account's request.
const shareFlights = new Set();
nativeSessionBoundary.onReset(() => shareFlights.clear());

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
    targetType: "friend",
    userId,
    username,
    displayName,
    profilePicture: String(row?.profilePicture || row?.pfp || row?.avatar || ""),
  };
}

function normalizeConversationTarget(row = {}) {
  const threadId = Number(row?.id);
  if (!Number.isInteger(threadId) || threadId <= 0 || String(row?.kind || "").toLowerCase() !== "group") return null;
  return {
    targetType: "thread",
    threadId,
    displayName: String(row?.title || "Group conversation").trim() || "Group conversation",
    username: "group",
    profilePicture: String(row?.avatar || ""),
    participantCount: Array.isArray(row?.participants) ? row.participants.length : 0,
  };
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

async function loadShareTargets() {
  let candidates = [];

  try {
    const cornerResponse = await axios.get("/rora/main/friends-corner");
    const cornerRows = Array.isArray(cornerResponse?.data?.friends) ? cornerResponse.data.friends : [];
    candidates = dedupeUsersById(cornerRows.map((row) => normalizeFriendRow(row)).filter(Boolean));
  } catch {
    candidates = [];
  }

  if (candidates.length === 0) {
    const friendsResponse = await axios.get("/rora/main/friends");
    const rawRows = Array.isArray(friendsResponse?.data?.friends) ? friendsResponse.data.friends : [];
    candidates = dedupeUsersById(rawRows.map((row) => normalizeFriendRow(row)).filter(Boolean));
  }

  try {
    const threadsResponse = await axios.get("/rora/main/messages/threads");
    const groups = (Array.isArray(threadsResponse?.data?.threads) ? threadsResponse.data.threads : [])
      .map(normalizeConversationTarget)
      .filter(Boolean);
    return [...groups, ...candidates];
  } catch {
    return candidates;
  }
}

function shareTypeLabel(type) {
  switch (String(type || "").trim().toLowerCase()) {
    case "post":
      return "Main post";
    case "verse-post":
      return "Verse post";
    case "verse":
      return "Verse";
    case "board":
      return "Board";
    case "profile":
      return "Profile";
    case "tracker":
      return "Aesthetic tracker";
    // Not a `/s/:type/:id` share type — it never reaches the share resolver
    // (the caller supplies `canonicalUrl`). It is here so the sheet has an
    // honest fallback title instead of the generic word "Share".
    case "verse-invite":
      return "Verse invite";
    // A referral is not a share-resolver type either — the caller supplies the
    // canonical URL — and it is not an invite: nothing is minted that anyone
    // can revoke, because the Verse it points at admits everyone already.
    case "verse-referral":
      return "Verse";
    default:
      return "Share";
  }
}

function buildEmailHref(title, description, canonicalUrl) {
  const subject = title || "Shared from Rora";
  const body = [description, canonicalUrl].filter(Boolean).join("\n\n");
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function buildXHref(title, canonicalUrl) {
  const text = title || "Shared from Rora";
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(canonicalUrl)}`;
}

function buildRedditHref(title, canonicalUrl) {
  return `https://www.reddit.com/submit?title=${encodeURIComponent(title || "Shared from Rora")}&url=${encodeURIComponent(canonicalUrl)}`;
}

function buildDiscordCopy(title, canonicalUrl) {
  return [title, canonicalUrl].filter(Boolean).join("\n");
}

function normalizeShareError(error, fallback = "This item can't be shared outside Rora right now.") {
  const message = String(error?.response?.data?.message || error?.response?.data?.error || "").trim();
  if (message) return message;
  return fallback;
}

function openDesktopIntent(href) {
  if (typeof window === "undefined" || !href) return;
  window.open(href, "_blank", "noopener,noreferrer");
}

function resolvePreviewImage(target, share) {
  return String(
    target?.thumbnailUrl
      || share?.previewImage
      || share?.user?.bannerPicture
      || share?.user?.profilePicture
      || share?.creator?.profilePicture
      || share?.owner?.profilePicture
      || ""
  ).trim();
}

function normalizeMediaUrls(source) {
  if (!source) return [];
  if (typeof source === "string") {
    const trimmed = source.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(source)) {
    return [...new Set(source.flatMap((entry) => normalizeMediaUrls(entry)).filter(Boolean))];
  }
  if (typeof source !== "object") return [];

  const directCandidates = [
    source.url,
    source.src,
    source.previewUrl,
    source.previewImage,
    source.poster,
    source.thumbnail,
    source.cover_image_url,
    source.coverUrl,
    source.displayImageUrl,
  ]
    .map((entry) => String(entry || "").trim())
    .filter(Boolean);

  const nestedCandidates = [
    ...normalizeMediaUrls(source.media),
    ...normalizeMediaUrls(source.visualMedia),
    ...normalizeMediaUrls(source.previewImages),
    ...normalizeMediaUrls(source.items),
  ];

  return [...new Set([...directCandidates, ...nestedCandidates])];
}

function isLikelyVideoUrl(url = "") {
  return /(\.mp4|\.webm|\.ogg|\.mov|\.m4v)(\?|#|$)/i.test(String(url || "").trim().toLowerCase());
}

function formatSharePreviewDate(value) {
  const timestamp = new Date(value || "");
  if (!Number.isFinite(timestamp.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: timestamp.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  }).format(timestamp);
}

function resolveSharePreview(target, share) {
  const localPreview = target?.preview && typeof target.preview === "object" ? target.preview : {};
  const localActor = localPreview?.actor && typeof localPreview.actor === "object" ? localPreview.actor : {};
  const fallbackActor = share?.creator || share?.owner || share?.user || {};
  const kind = String(
    localPreview?.kind
      || share?.postType
      || share?.type
      || target?.type
      || "post"
  ).trim().toLowerCase();

  const mediaUrls = [...new Set([
    ...normalizeMediaUrls(localPreview?.mediaUrls),
    ...normalizeMediaUrls(localPreview?.media),
    ...normalizeMediaUrls(share?.media),
    ...normalizeMediaUrls(share?.previewImages),
    ...normalizeMediaUrls(share?.previewImage),
    ...normalizeMediaUrls(target?.thumbnailUrl),
  ])];

  return {
    kind,
    title: String(
      localPreview?.title
        || share?.name
        || share?.title
        || target?.title
        || "Shared from Rora"
    ).trim(),
    text: String(
      localPreview?.text
        || share?.text
        || share?.boardDescription
        || ""
    ).trim(),
    actorDisplayName: String(
      localActor?.displayName
        || fallbackActor?.displayName
        || target?.displayName
        || ""
    ).trim(),
    actorUsername: String(
      localActor?.username
        || fallbackActor?.username
        || target?.username
        || ""
    ).replace(/^@/, "").trim(),
    actorAvatar: String(
      localActor?.profilePicture
        || fallbackActor?.profilePicture
        || target?.avatarUrl
        || ""
    ).trim(),
    mediaUrls,
    counts: {
      likeCount: Number(localPreview?.counts?.likeCount ?? share?.counts?.likeCount ?? 0) || 0,
      commentCount: Number(localPreview?.counts?.commentCount ?? share?.counts?.commentCount ?? 0) || 0,
      shareCount: Number(localPreview?.counts?.shareCount ?? share?.counts?.shareCount ?? 0) || 0,
      itemCount: Number(localPreview?.counts?.itemCount ?? share?.itemCount ?? 0) || 0,
    },
    createdAt: localPreview?.createdAt || share?.createdAt || share?.updatedAt || null,
  };
}

export default function ShareSheetModal({ open, target, onClose }) {
  const retained = useRef(target);
  const [rendered, setRendered] = useState(Boolean(open && target));
  if (open && target) retained.current = target;
  useEffect(() => {
    if (open && target) { setRendered(true); return undefined; }
    const timer = window.setTimeout(() => setRendered(false), exitMs(260));
    return () => window.clearTimeout(timer);
  }, [open, target]);
  if ((!rendered && !open) || !retained.current) return null;
  return <ShareSheetContent open target={retained.current} closing={!open} onClose={onClose} />;
}

function ShareSheetContent({
  open,
  target,
  onClose,
  closing,
}) {
  const [shareLoading, setShareLoading] = useState(false);
  useDismissLayer(Boolean(open && target), () => { if (!closing) onClose?.(); });
  // Keep dismissal ownership and background isolation through the exit.
  const sheetCardRef = useRef(null);
  const sheetTitleId = useId();
  const [shareError, setShareError] = useState("");
  const [resolvedShare, setResolvedShare] = useState(null);
  const [canonicalUrl, setCanonicalUrl] = useState("");
  const [completionMessage, setCompletionMessage] = useState("");

  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsError, setFriendsError] = useState("");
  const [friends, setFriends] = useState([]);
  const [sharingFriendId, setSharingFriendId] = useState(null);
  const [pendingBoardShareFriend, setPendingBoardShareFriend] = useState(null);
  const sendingRef = useRef(false);
  const copyBusy = useRef(false);
  const nativeBusy = useRef(false);
  const targetRef = useRef(target);
  targetRef.current = target;
  const liveRef = useRef(true);
  useEffect(() => { liveRef.current = true; return () => { liveRef.current = false; }; }, []);
  const handleProps = useSheetHandle({ surfaceRef: sheetCardRef, enabled: !closing, direction: "down", onDismiss: onClose });
  useEffect(() => { if (!closing && sheetCardRef.current) sheetCardRef.current.style.transform = ""; }, [closing]);
  // On phone the host section is a `contain: layout paint` + `overflow-y: auto`
  // scroll container, which traps `position: fixed` descendants (they scroll
  // with the section and clip to its box). Anchor a hidden marker at the
  // natural render spot, then portal the overlay up to the nearest app/runtime
  // root (`.main-shell-root` / `.rora-verse-runtime`) — uncontained, so
  // `position: fixed` resolves against the viewport. CSS scope is preserved
  // because those roots remain ancestors.
  const anchorRef = useRef(null);
  const [portalNode, setPortalNode] = useState(null);
  // The inline placeholder is replaced when the portal resolves. Bind focus
  // and isolation to the final dialog, never to the detached placeholder.
  useModalFocus({ active: Boolean(open && target && portalNode), containerRef: sheetCardRef, onEscape: () => { if (!closing) onClose?.(); } });

  // Real-modal contract: lock the page behind the sheet so it can't be
  // scrolled/interacted with while the share sheet is open.
  useBodyScrollLock(!!open && !!target);

  useLayoutEffect(() => {
    if (!open) {
      setPortalNode(null);
      return;
    }
    const anchor = anchorRef.current;
    if (!anchor) return;
    const root = anchor.closest(".main-shell-root, .rora-verse-runtime");
    setPortalNode(root || (typeof document !== "undefined" ? document.body : null));
  }, [open]);

  const shareTitle = String(
    resolvedShare?.title || target?.title || `${shareTypeLabel(target?.type)} on Rora`
  ).trim();
  const shareDescription = String(
    target?.description || resolvedShare?.description || "Share outside Rora or send it directly inside Rora."
  ).trim();
  const previewImage = resolvePreviewImage(target, resolvedShare);
  const sharePreview = useMemo(() => resolveSharePreview(target, resolvedShare), [target, resolvedShare]);
  const internalShare = target?.internalShare || null;
  const isVersePostShare = Boolean(internalShare && !internalShare.mode && (String(target?.type || '').replace(/_/g, '-') === 'verse-post'
    || String(internalShare.contentType || '').replace(/_/g, '-') === 'verse-post'));
  const isForwardShare = internalShare?.mode === "message-forward";
  const isInternalOnly = target?.internalOnly === true || isForwardShare;
  const isProfileShare = String(target?.type || "").trim().toLowerCase() === "profile";
  const isBoardShare = String(target?.type || "").trim().toLowerCase() === "board";
  const isTrackerShare = String(target?.type || "").trim().toLowerCase() === "tracker";
  // A Verse invite is not content, and the fallthrough preview below is a POST
  // card — avatar, @handle, likes/comments/shares. Rendering an invite through
  // it produced an authorless card claiming "0 likes · 0 comments · 0 shares"
  // about a link. It gets its own case rather than a suppressed one, because
  // "what am I sending?" is the question the preview exists to answer.
  const isVerseInviteShare = String(target?.type || "").trim().toLowerCase() === "verse-invite";
  const invitePreview = target?.invitePreview || null;
  // Tracker preview: prefer the resolved public model, fall back to the
  // locally cached headline so the sheet renders instantly while resolving.
  const trackerModel = resolvedShare?.tracker || null;
  const trackerPreview = target?.trackerPreview || null;
  const trackerCoreLabel = String(
    trackerModel?.coreLabel || trackerPreview?.coreLabel || ""
  ).trim();
  const trackerStatusLabel = String(
    trackerModel?.evolutionStatus || trackerPreview?.status || "forming"
  ).trim();
  const trackerChips = Array.isArray(trackerModel?.chips) ? trackerModel.chips : [];
  const trackerAccent = String(trackerModel?.theme?.accent || trackerPreview?.accent || "").trim();
  // Public-safe meters (0..100 ints, null === still forming). Only the three
  // headline meters surface in the share preview to keep it scannable.
  const trackerMeters = [
    { key: "trust", label: "Trust", value: trackerModel?.meters?.trust },
    { key: "uniqueness", label: "Uniqueness", value: trackerModel?.meters?.uniqueness },
    { key: "pulse", label: "Pulse", value: trackerModel?.meters?.pulse },
  ].filter((meter) => Number.isFinite(Number(meter.value)));
  const trackerOwnerName = String(
    trackerModel?.owner?.displayName || trackerPreview?.ownerName || ""
  ).trim();
  const trackerOwnerAvatar = String(
    trackerModel?.owner?.profilePicture || trackerPreview?.ownerPfp || ""
  ).trim();
  const isTweetShare = String(sharePreview.kind || "").includes("tweet");
  const previewMediaUrl = sharePreview.mediaUrls[0] || String(
    resolvedShare?.previewImage || target?.thumbnailUrl || ""
  ).trim();
  const previewDateLabel = formatSharePreviewDate(sharePreview.createdAt);
  const genericHeading = String(
    target?.shareHeading
      || (isForwardShare
        ? "Forward this message"
        : isBoardShare
        ? "Share this board"
          : String(target?.type || "").trim().toLowerCase() === "verse"
            ? "Share this Verse"
          : String(target?.type || "").trim().toLowerCase() === "verse-post"
          ? "Share this verse post"
          : "Share this post")
  ).trim();

  useEffect(() => {
    if (!open || !target) return undefined;

    let cancelled = false;
    const ownsSession = recoveryOwner(nativeSessionBoundary.account());

    const loadShareState = async () => {
      setResolvedShare(null);
      setCanonicalUrl("");
      setShareError("");
      setShareLoading(true);

      if (isInternalOnly) {
        setShareLoading(false);
        return;
      }

      if (target.shareableHint === false) {
        setShareError(String(target.shareBlockedMessage || "This item can't be shared outside Rora."));
        setShareLoading(false);
        return;
      }

      // A caller that ALREADY holds the canonical link supplies it, and this
      // sheet does not go looking for one. `/api/share/resolve` is the public
      // `/s/:type/:id` system, whose five types are content — post, verse-post,
      // board, profile, tracker. A Verse invite is not one of them: its link is
      // `/join/<token>`, minted by the invite endpoint, single-purpose and
      // revocable. Asking the share resolver about it would 404 and render a
      // "can't be shared" error over a link that works perfectly.
      const supplied = String(target.canonicalUrl || "").trim();
      if (supplied) {
        setCanonicalUrl(supplied);
        setShareLoading(false);
        return;
      }

      try {
        const [resolveResult, canonicalResult] = await Promise.allSettled([
          axios.get(`/api/share/resolve/${encodeURIComponent(String(target.type || ""))}/${encodeURIComponent(String(target.id || ""))}`),
          axios.post("/api/share/canonical", {
            type: target.type,
            id: target.id,
            slugSource: target.slugSource || "",
          }),
        ]);

        if (cancelled || !ownsSession()) return;

        if (resolveResult.status === "fulfilled") {
          setResolvedShare(resolveResult.value?.data?.share || null);
        }

        if (canonicalResult.status === "fulfilled") {
          setCanonicalUrl(String(canonicalResult.value?.data?.canonicalUrl || "").trim());
        } else if (resolveResult.status === "fulfilled") {
          setCanonicalUrl(String(resolveResult.value?.data?.share?.canonicalUrl || "").trim());
        }

        // Only show an error if we have no canonical URL at all — a failed
        // resolve shouldn't block sharing when the link is still available.
        if (resolveResult.status !== "fulfilled" && !canonicalResult?.value?.data?.canonicalUrl) {
          setShareError(normalizeShareError(resolveResult.reason));
        }
      } catch (error) {
        if (cancelled || !ownsSession()) return;
        setShareError(normalizeShareError(error));
      } finally {
        if (!cancelled && ownsSession()) setShareLoading(false);
      }
    };

    const loadFriendsState = async () => {
      if (!internalShare || isVersePostShare) {
        setFriends([]);
        setFriendsError("");
        setFriendsLoading(false);
        return;
      }

      setFriends([]);
      setFriendsError("");
      setFriendsLoading(true);
      try {
        const loadedTargets = await loadShareTargets();
        // Verse invites are directed to individual Rora users. Group threads
        // are valid content-share destinations, but the invite endpoint takes
        // one recipient_user_id; showing groups here would mint an undirected
        // link and then misleadingly imply that it was delivered.
        const nextFriends = internalShare?.mode === "verse-invite"
          ? loadedTargets.filter((destination) => destination.targetType === "friend")
          : loadedTargets;
        if (cancelled || !ownsSession()) return;
        setFriends(nextFriends);
        if (nextFriends.length === 0) {
          setFriendsError("No friends available to share with.");
        }
      } catch (error) {
        if (cancelled || !ownsSession()) return;
        setFriendsError(String(error?.response?.data?.error || "Failed to load friends for sharing."));
      } finally {
        if (!cancelled && ownsSession()) setFriendsLoading(false);
      }
    };

    void Promise.all([loadShareState(), loadFriendsState()]);

    return () => {
      cancelled = true;
    };
  }, [internalShare, isInternalOnly, isVersePostShare, open, target]);

  useEffect(() => {
    setPendingBoardShareFriend(null);
    setCompletionMessage("");
  }, [open, target?.id, target?.type]);

  useEffect(() => {
    if (!completionMessage) return undefined;
    const timer = window.setTimeout(() => setCompletionMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [completionMessage]);

  const externalReady = !shareLoading && !shareError && !!canonicalUrl;
  const hasInternalShare = Boolean(internalShare);
  const externalShareContentType = String(internalShare?.contentType || target?.type || "").trim().toLowerCase();
  const externalShareContentId = String(internalShare?.contentId || target?.id || "").trim();
  const canTrackExternalShare = (externalShareContentType === "post" || externalShareContentType === "verse-post" || externalShareContentType === "verse") && !!externalShareContentId;

  const trackExternalShareAction = useCallback(async (channel) => {
    if (!canTrackExternalShare) return;
    const ownsSession = recoveryOwner(nativeSessionBoundary.account());
    try {
      await axios.post("/rora/main/feed/share/external", {
        contentId: externalShareContentId,
        contentType: externalShareContentType,
        channel: String(channel || "").trim() || null,
      });
      if (ownsSession() && liveRef.current && targetRef.current === target) target?.onExternalShareSuccess?.({ channel });
    } catch {
      // External attribution is non-blocking for UX.
    }
  }, [canTrackExternalShare, externalShareContentId, externalShareContentType, target]);

  const announceCompletion = useCallback((message) => {
    setCompletionMessage("");
    confirmRora(message);
  }, []);

  const copyConfirmed = useCallback(async (text, channel) => {
    if (copyBusy.current) return;
    const ownsSession = recoveryOwner(nativeSessionBoundary.account());
    const current = () => ownsSession() && liveRef.current && targetRef.current === target;
    if (!current()) return;
    if (!navigator?.clipboard?.writeText) { toast.error("Clipboard access is unavailable on this device."); return; }
    copyBusy.current = true;
    try {
      await navigator.clipboard.writeText(text);
      if (!current()) return;
      announceCompletion("Copied");
      void trackExternalShareAction(channel);
    } catch { if (current()) toast.error("Could not copy the link."); }
    finally { copyBusy.current = false; }
  }, [announceCompletion, target, trackExternalShareAction]);

  const nativeShare = async () => {
    if (nativeBusy.current) return;
    const ownsSession = recoveryOwner(nativeSessionBoundary.account());
    const current = () => ownsSession() && liveRef.current && targetRef.current === target;
    nativeBusy.current = true;
    try { await shareCanonicalLink(canonicalUrl, shareTitle); }
    catch (error) { if (current() && !/cancel/i.test(error?.message || "")) toast.error("Sharing is unavailable. Try again."); }
    finally { nativeBusy.current = false; }
  };

  const externalActions = useMemo(() => {
    if (!externalReady) return [];
    return [
      {
        key: "email",
        label: "Email",
        icon: Mail,
        onClick: () => {
          openDesktopIntent(buildEmailHref(shareTitle, shareDescription, canonicalUrl));
          void trackExternalShareAction("email");
          setCompletionMessage("Email share opened.");
        },
      },
      {
        key: "x",
        label: "X",
        icon: Share2,
        onClick: () => {
          openDesktopIntent(buildXHref(shareTitle, canonicalUrl));
          void trackExternalShareAction("x");
          setCompletionMessage("X share opened.");
        },
      },
      {
        key: "reddit",
        label: "Reddit",
        icon: ExternalLink,
        onClick: () => {
          openDesktopIntent(buildRedditHref(shareTitle, canonicalUrl));
          void trackExternalShareAction("reddit");
          setCompletionMessage("Reddit share opened.");
        },
      },
      {
        key: "discord",
        label: "Copy for Discord",
        icon: MessageCircle,
        onClick: () => copyConfirmed(buildDiscordCopy(shareTitle, canonicalUrl), "discord"),
      },
    ];
  }, [copyConfirmed, canonicalUrl, externalReady, shareDescription, shareTitle, trackExternalShareAction]);

  const handleCopyLink = () => { if (externalReady) void copyConfirmed(canonicalUrl, "copy_link"); };

  const handleShareToTarget = async (destination) => {
    if (!internalShare || !destination || sendingRef.current) return;
    const ownsSession = recoveryOwner(nativeSessionBoundary.account());
    const current = () => ownsSession() && liveRef.current && targetRef.current === target;
    if (!current()) return;
    const isThread = destination.targetType === "thread";
    const destinationId = isThread ? destination.threadId : destination.userId;
    if (!destinationId) return;
    const destinationKey = `${isThread ? "thread" : "friend"}:${destinationId}`;
    const flightKey = JSON.stringify([nativeSessionBoundary.capture(), internalShare.mode, internalShare.contentType,
      internalShare.contentId, internalShare.sourceThreadId, internalShare.messageId, internalShare.verseId,
      internalShare.referralUrl, destinationKey]);
    if (shareFlights.has(flightKey)) { toast('This share is still sending.'); return; }
    shareFlights.add(flightKey);

    sendingRef.current = true;
    setSharingFriendId(destinationKey);
    const sentText = `Sent to ${destination.displayName || destination.username || destination.name || "conversation"}`;
    try {
      if (internalShare.mode === "verse-referral") {
        // A referral to a Rora friend IS a message with a link in it. There is
        // no token to mint and no membership to grant, so routing it through
        // the invite endpoint would create a revocable credential nobody asked
        // for, and `/feed/share` would need a contentId that does not exist.
        //
        // The thread is resolved FIRST because `sendMessageSchema` requires a
        // `threadId` — the send service accepts `targetUserId` but the schema
        // in front of it does not, and widening a schema every other sender
        // shares is the wrong price for one new caller. `/messages/thread` is
        // find-or-create, so this costs one round trip and no duplicate thread.
        let referralThreadId = isThread ? destinationId : null;
        if (!referralThreadId) {
          const threadRes = await axios.post("/rora/main/messages/thread", {
            kind: "dm",
            targetUserId: destinationId,
          });
          referralThreadId = threadRes?.data?.thread?.id || null;
        }
        if (!current()) return;
        if (!referralThreadId) throw new Error("Could not open a conversation with them.");
        await axios.post("/rora/main/messages/send", {
          threadId: referralThreadId,
          text: `Come see ${internalShare.verseName || "this Verse"} on Rora — ${internalShare.referralUrl}`,
        });
        if (!current()) return;
        confirmRora(sentText);
      } else if (internalShare.mode === "verse-invite") {
        // A DIRECTED INVITE, not a DM'd link. `/rora/main/feed/share` delivers a
        // content card into a thread and requires a friendship; an invite is
        // neither content nor conditional on being friends, and it has to be
        // revocable and countable. `POST /verses/:id/invites` with a recipient
        // mints the token AND emits the `verse_invite_received` inbox event that
        // MainShell already routes to `/join/<token>` — so the recipient lands
        // in the same deep link an external link would have taken them through.
        const response = await axios.post(`/verses/${encodeURIComponent(String(internalShare.verseId))}/invites`, {
          recipient_user_id: destination.userId,
          expires_in_days: Number(internalShare.expiresInDays) || 7,
        });
        // The endpoint always mints a usable token; it reports separately
        // whether the inbox event landed. Saying "sent" when it did not is the
        // failure the receipt exists to prevent.
        if (!current()) return;
        if (response?.data?.inbox_emitted === true) {
          confirmRora(sentText);
        } else {
          toast.success("Invite created — they're already a member, so nothing was sent.");
        }
      } else if (isForwardShare) {
        await axios.post("/rora/main/messages/forward", {
          sourceThreadId: internalShare.sourceThreadId,
          messageId: internalShare.messageId,
          ...(isThread ? { targetThreadId: destinationId } : { targetUserId: destinationId }),
        });
        if (!current()) return;
        confirmRora(sentText);
      } else {
        const delivery = await axios.post("/rora/main/feed/share", {
          ...(isThread ? { threadId: destinationId } : { friendId: destinationId }),
          contentId: internalShare.contentId,
          contentType: internalShare.contentType || target?.type || "post",
          contentPreview: internalShare.contentPreview || null,
          enterVerseUrl: internalShare.enterVerseUrl || null,
          navTarget: internalShare.navTarget || null,
        });
        if (!current()) return;
        if (delivery?.data?.shared !== true) throw new Error("Delivery was not confirmed.");
        confirmRora(sentText);
      }
      if (!current()) return;
      target?.onInternalShareSuccess?.(isThread ? { threadId: destinationId } : { friendId: destinationId });
      setPendingBoardShareFriend(null);
      onClose?.();
    } catch (error) {
      if (current()) toast.error(String(error?.response?.data?.error || error?.response?.data?.message || "Failed to share inside Rora."));
    } finally {
      shareFlights.delete(flightKey);
      sendingRef.current = false;
      if (liveRef.current) setSharingFriendId(null);
    }
  };

  const handleFriendShareClick = (friend) => {
    if (!friend || sharingFriendId) return;
    if (isBoardShare) {
      setPendingBoardShareFriend(friend);
      return;
    }
    void handleShareToTarget(friend);
  };

  const profileUser = resolvedShare?.user || null;
  const profileDisplayName = String(
    profileUser?.displayName
      || target?.displayName
      || shareTitle.replace(/\s+on Rora$/i, "").replace(/\s*[·-]\s*Rora$/i, "")
      || "Rora profile"
  ).trim();
  const profileHandle = String(
    target?.username
      || profileUser?.username
      || target?.subtitle
      || ""
  ).replace(/^@/, "").trim();
  const profileAvatar = String(
    profileUser?.profilePicture
      || target?.avatarUrl
      || ""
  ).trim() || previewImage;
  const profileBackdrop = String(
    target?.backgroundUrl
      || profileUser?.bannerPicture
      || previewImage
      || profileAvatar
      || ""
  ).trim();
  const profileHeading = String(target?.shareHeading || "Share your Rora profile").trim();
  const profilePanelStyle = profileBackdrop
    ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.68), rgba(0,0,0,0.9)), url(${profileBackdrop})` }
    : undefined;

  const externalSectionContent = isInternalOnly ? (
    <div className="main-share-sheet-state">
      <p>This message can be forwarded inside Rora.</p>
    </div>
  ) : shareLoading ? (
    <div className="main-share-sheet-state">
      <LoadingState compact />
    </div>
  ) : shareError ? (
    <div className="main-share-sheet-state is-error">
      <p>{shareError}</p>
    </div>
  ) : (
    <>
      {/* The link, VISIBLE, for an invite only.
          Everywhere else this lane is copy-button-only and that is right: a
          post's canonical URL is a long opaque `/s/...` string nobody reads. An
          invite is the opposite — it is the whole payload, people want to see
          which Verse it points at before they send it, and a clipboard write
          can be refused by the browser with nothing to fall back on. This is
          the same readonly field the Command Panel's own invite receipt
          already shows. */}
      {isVerseInviteShare && externalReady ? (
        <input
          className="main-share-sheet-link-field"
          data-role="share-invite-link"
          readOnly
          value={canonicalUrl}
          aria-label="Invite link"
          onFocus={(event) => event.target.select()}
        />
      ) : null}

      <button
        type="button"
        className="main-share-sheet-copy-btn"
        onClick={handleCopyLink}
        disabled={!externalReady}
      >
        <Copy size={16} />
        <span>{isVerseInviteShare ? "Copy invite link" : "Copy Link"}</span>
      </button>

      {isNativeTrial() ? <button type="button" className="main-share-sheet-copy-btn" disabled={!externalReady}
        onClick={() => void nativeShare()}>
        <Share2 size={16} /><span>Share with another app</span>
      </button> : null}

      <div className="main-share-sheet-action-grid">
        {externalActions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              type="button"
              className="main-share-sheet-action-btn"
              onClick={() => void action.onClick()}
              disabled={!externalReady}
            >
              <Icon size={16} />
              <span>{action.label}</span>
            </button>
          );
        })}
      </div>
      {completionMessage ? (
        <p className="main-share-sheet-completion" role="status">
          <Check size={15} aria-hidden="true" />
          <span>{completionMessage}</span>
        </p>
      ) : null}
    </>
  );

  const pendingBoardFriendName = String(
    pendingBoardShareFriend?.displayName || pendingBoardShareFriend?.username || "this friend"
  ).trim();
  const pendingBoardDestinationKey = pendingBoardShareFriend
    ? `${pendingBoardShareFriend.targetType === "thread" ? "thread" : "friend"}:${pendingBoardShareFriend.targetType === "thread" ? pendingBoardShareFriend.threadId : pendingBoardShareFriend.userId}`
    : null;
  const internalTargets = friends.filter(
    (destination) => !isVerseInviteShare || destination.targetType === "friend"
  );

  const internalSectionContent = !hasInternalShare ? (
    <div className="main-share-sheet-state">
      <p>Direct sends are available for post surfaces inside Rora.</p>
    </div>
  ) : isVersePostShare ? (
    <VerseShareRecipients contentId={String(internalShare.contentId)} active={!closing} onSent={({ friendId, displayName }) => {
      confirmRora(displayName ? `Sent to @${displayName}` : 'Share sent');
      target?.onInternalShareSuccess?.({ friendId });
      onClose?.();
    }} />
  ) : friendsLoading ? (
    <div className="main-share-sheet-state">
      <LoadingState compact />
    </div>
  ) : friendsError ? (
    <div className={`main-share-sheet-state${friends.length === 0 ? " is-error" : ""}`}>
      <p>{friendsError}</p>
    </div>
  ) : internalTargets.length === 0 ? (
    <div className="main-share-sheet-state is-error">
      <p>{isVerseInviteShare ? "No friends are available to invite." : "No conversations are available."}</p>
    </div>
  ) : pendingBoardShareFriend ? (
    <div className="main-share-sheet-confirm">
      <div className="main-share-sheet-confirm-copy">
        <strong>Send board to {pendingBoardFriendName}?</strong>
        <span>They will receive the board preview in your Rora messages.</span>
      </div>
      <div className="main-share-sheet-confirm-actions">
        <button
          type="button"
          className="main-share-sheet-confirm-btn"
          onClick={() => setPendingBoardShareFriend(null)}
          disabled={sharingFriendId === pendingBoardDestinationKey}
        >
          Cancel
        </button>
        <button
          type="button"
          className="main-share-sheet-confirm-btn is-primary"
          onClick={() => void handleShareToTarget(pendingBoardShareFriend)}
          disabled={sharingFriendId === pendingBoardDestinationKey}
        >
          {sharingFriendId === pendingBoardDestinationKey ? (
            <>
              <Loader2 size={14} className="spin" />
              <span>Sending...</span>
            </>
          ) : (
            <span>Send board</span>
          )}
        </button>
      </div>
    </div>
  ) : (
    <div className="main-share-sheet-friends">
      {internalTargets.map((friend) => {
        const isThread = friend.targetType === "thread";
        const destinationKey = `${isThread ? "thread" : "friend"}:${isThread ? friend.threadId : friend.userId}`;
        return (
        <button
          key={`share-${destinationKey}`}
          type="button"
          className="main-share-sheet-friend"
          onClick={() => handleFriendShareClick(friend)}
          disabled={sharingFriendId === destinationKey}
        >
          <span className="main-share-sheet-friend-main">
            {friend.profilePicture ? (
              <ProtectedImage src={friend.profilePicture} alt="" className="main-share-sheet-friend-avatar" />
            ) : (
              <span className="main-share-sheet-avatar-fallback">
                {String(friend.displayName || friend.username || "F").charAt(0).toUpperCase()}
              </span>
            )}
            <span>
              <strong>{friend.displayName || friend.username || "Friend"}</strong>
              <small>{isThread ? `${friend.participantCount || 0} members` : `@${friend.username || "user"}`}</small>
            </span>
          </span>
          {sharingFriendId === destinationKey ? (
            <Loader2 size={14} className="spin" />
          ) : (
            <Send size={14} />
          )}
        </button>
        );
      })}
    </div>
  );

  if (!open || !target) return null;

  const overlay = (
    <div
      className={`main-share-sheet-overlay${closing ? " is-closing" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={sheetTitleId}
      onPointerDown={() => onClose?.()}
    >
      <div
        ref={sheetCardRef}
        className={`main-share-sheet-card${isProfileShare ? " is-profile-sheet" : ""}`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="main-share-sheet-chrome">
        <button type="button" className="main-share-sheet-handle" aria-label="Close share sheet" {...handleProps}><span aria-hidden="true" /></button>
        <header
          className={`main-share-sheet-head${isProfileShare ? " is-profile-head" : ""}`}
        >
          <div className={`main-share-sheet-head-copy${isProfileShare ? " is-profile-head-copy" : ""}`}>
            {isProfileShare ? (
              <h3 id={sheetTitleId}>{profileHeading}</h3>
            ) : (
              <h3 id={sheetTitleId}>{genericHeading}</h3>
            )}
          </div>
          <button
            type="button"
            className="main-share-sheet-close main-subtle-close"
            onClick={() => onClose?.()}
            aria-label="Close share sheet"
          >
            <X className="main-share-sheet-closeIcon" size={18} strokeWidth={2.1} aria-hidden="true" />
          </button>
        </header>
        </div>

        <div className="main-share-sheet-body">
        {isProfileShare ? (
          <div className="main-share-sheet-profile-panel" style={profilePanelStyle}>
            <div className="main-share-sheet-profile-hero">
              {profileAvatar ? (
                <img
                  src={profileAvatar}
                  alt={profileDisplayName}
                  className="main-share-sheet-profile-avatar"
                />
              ) : (
                <div className="main-share-sheet-profile-avatar is-fallback" aria-hidden="true">
                  {String(profileDisplayName || "R").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="main-share-sheet-profile-copy">
                <h4 className="main-share-sheet-profile-name">{profileDisplayName}</h4>
                {profileHandle ? (
                  <span className="main-share-sheet-profile-handle">@{profileHandle}</span>
                ) : null}
              </div>
            </div>

            <div className="main-share-sheet-profile-body">
              <section className="main-share-sheet-profile-section">
                <div className="main-share-sheet-profile-section-head">
                  <h4>Share outside Rora</h4>
                  <p>Built from the canonical public link for desktop-friendly sharing.</p>
                </div>
                {externalSectionContent}
              </section>

              <section className="main-share-sheet-profile-section">
                <div className="main-share-sheet-profile-section-head">
                  <h4>Send in Rora</h4>
                  <p>Keep direct sends separate from the public link flow.</p>
                </div>
                {internalSectionContent}
              </section>
            </div>
          </div>
        ) : (
          <div className="main-share-sheet-generic-panel">
            <div className="main-share-sheet-generic-preview">
              {isVerseInviteShare ? (
                <article className="main-share-sheet-invite-preview">
                  <span className="main-share-sheet-invite-kicker">Verse invite</span>
                  <strong className="main-share-sheet-invite-name">
                    {invitePreview?.verseName || shareTitle}
                  </strong>
                  <p className="main-share-sheet-invite-copy">{shareDescription}</p>
                  <div className="main-share-sheet-invite-facts">
                    {/* `null` and `0` are different answers. A Verse with no
                        members yet says so; a Verse whose count did not load
                        says nothing at all rather than claiming zero. */}
                    {invitePreview?.memberCount != null ? (
                      <span>
                        <Users size={13} aria-hidden="true" />
                        {invitePreview.memberCount} {invitePreview.memberCount === 1 ? "person" : "people"} here
                      </span>
                    ) : null}
                    {invitePreview?.expiresInDays ? (
                      <span>
                        <Clock size={13} aria-hidden="true" />
                        Expires in {invitePreview.expiresInDays} day{invitePreview.expiresInDays === 1 ? "" : "s"}
                      </span>
                    ) : null}
                  </div>
                </article>
              ) : isForwardShare ? (
                <article className="main-share-sheet-post-preview">
                  <div className="main-share-sheet-post-preview-body">
                    <strong>Forwarded message</strong>
                    {sharePreview.text ? <p>{sharePreview.text}</p> : null}
                  </div>
                  {previewMediaUrl ? (
                    <div className="main-share-sheet-post-preview-media-shell">
                      <img src={previewMediaUrl} alt="Attachment preview" className="main-share-sheet-post-preview-media" />
                    </div>
                  ) : null}
                </article>
              ) : isTrackerShare ? (
                /* Foundation preview — the dedicated tracker-share UI pass can
                   restyle this freely; the data contract (label/status/chips/
                   accent/owner) is what's load-bearing. */
                <article
                  className="main-share-sheet-tracker-preview"
                  style={trackerAccent ? { "--share-tracker-accent": trackerAccent } : undefined}
                >
                  <header className="main-share-sheet-tracker-preview-head">
                    {trackerOwnerAvatar ? (
                      <img
                        src={trackerOwnerAvatar}
                        alt={trackerOwnerName || "Rora user"}
                        className="main-share-sheet-tracker-preview-avatar"
                      />
                    ) : (
                      <div className="main-share-sheet-tracker-preview-avatar is-fallback" aria-hidden="true">
                        {String(trackerOwnerName || trackerCoreLabel || "R").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="main-share-sheet-tracker-preview-copy">
                      <span>{trackerOwnerName ? `${trackerOwnerName} · aesthetic tracker` : "Aesthetic tracker"}</span>
                      <strong>{trackerCoreLabel || "Still forming"}</strong>
                      {trackerStatusLabel ? <small>{trackerStatusLabel}</small> : null}
                    </div>
                  </header>
                  {trackerMeters.length > 0 ? (
                    <div className="main-share-sheet-tracker-preview-meters">
                      {trackerMeters.map((meter) => (
                        <div key={meter.key} className="main-share-sheet-tracker-preview-meter">
                          <span>{meter.label}</span>
                          <div className="main-share-sheet-tracker-preview-meter-track" aria-hidden="true">
                            <i style={{ width: `${Math.max(0, Math.min(100, Number(meter.value)))}%` }} />
                          </div>
                          <em>{Math.round(Number(meter.value))}%</em>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {trackerChips.length > 0 ? (
                    <div className="main-share-sheet-tracker-preview-chips">
                      {trackerChips.slice(0, 6).map((chip) => (
                        <span key={chip}>{chip}</span>
                      ))}
                    </div>
                  ) : null}
                </article>
              ) : isBoardShare ? (
                <article className="main-share-sheet-board-preview">
                  {previewMediaUrl ? (
                    <div
                      className="main-share-sheet-board-preview-media"
                      style={{ backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.12), rgba(0,0,0,0.55)), url(${previewMediaUrl})` }}
                      aria-hidden="true"
                    />
                  ) : (
                    <div className="main-share-sheet-board-preview-media is-fallback" aria-hidden="true">
                      <Share2 size={22} />
                    </div>
                  )}
                  <div className="main-share-sheet-board-preview-copy">
                    <div className="main-share-sheet-board-preview-head">
                      <div>
                        <strong>{sharePreview.title || shareTitle}</strong>
                        {sharePreview.actorUsername ? <span>@{sharePreview.actorUsername}</span> : null}
                      </div>
                      {previewDateLabel ? <time dateTime={sharePreview.createdAt || undefined}>{previewDateLabel}</time> : null}
                    </div>
                    {sharePreview.text ? <p>{sharePreview.text}</p> : null}
                    <div className="main-share-sheet-preview-stats">
                      <span>{sharePreview.counts.itemCount || 0} item{sharePreview.counts.itemCount === 1 ? "" : "s"}</span>
                    </div>
                  </div>
                </article>
              ) : (
                <article className={`main-share-sheet-post-preview${isTweetShare ? " is-tweet" : ""}`}>
                  <header className="main-share-sheet-post-preview-head">
                    <div className="main-share-sheet-post-preview-user">
                      {sharePreview.actorAvatar ? (
                        <ProtectedImage
                          src={sharePreview.actorAvatar}
                          alt={sharePreview.actorDisplayName || sharePreview.actorUsername || "Rora user"}
                          className="main-share-sheet-post-preview-avatar"
                        />
                      ) : (
                        <div className="main-share-sheet-post-preview-avatar is-fallback" aria-hidden="true">
                          {String(sharePreview.actorDisplayName || sharePreview.actorUsername || "R").charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="main-share-sheet-post-preview-copy">
                        <strong>{sharePreview.actorDisplayName || sharePreview.title || shareTitle}</strong>
                        {sharePreview.actorUsername ? <span>@{sharePreview.actorUsername}</span> : null}
                      </div>
                    </div>
                    {previewDateLabel ? <time dateTime={sharePreview.createdAt || undefined}>{previewDateLabel}</time> : null}
                  </header>

                  {sharePreview.text ? (
                    <div className="main-share-sheet-post-preview-body">
                      <p>{sharePreview.text}</p>
                    </div>
                  ) : null}

                  {previewMediaUrl ? (
                    <div className="main-share-sheet-post-preview-media-shell">
                      {isLikelyVideoUrl(previewMediaUrl) ? (
                        <ProtectedVideo
                          src={previewMediaUrl}
                          className="main-share-sheet-post-preview-media"
                          controls
                          preload="metadata"
                        />
                      ) : (
                        <ProtectedImage
                          src={previewMediaUrl}
                          alt={sharePreview.text || shareTitle || "Shared preview"}
                          className="main-share-sheet-post-preview-media"
                        />
                      )}
                    </div>
                  ) : null}

                  <footer className="main-share-sheet-post-preview-foot">
                    <span>
                      <Heart size={14} />
                      {sharePreview.counts.likeCount} likes
                    </span>
                    <span>
                      <MessageCircle size={14} />
                      {sharePreview.counts.commentCount} comments
                    </span>
                    <span>
                      <Send size={14} />
                      {sharePreview.counts.shareCount} shares
                    </span>
                  </footer>
                </article>
              )}
            </div>

            <div className="main-share-sheet-generic-body">
              <section className="main-share-sheet-generic-lane">
                <div className="main-share-sheet-generic-lane-head">
                  <h4>{isVerseInviteShare ? "Invite outside Rora" : "Share outside Rora"}</h4>
                  <p>
                    {isVerseInviteShare
                      ? "Copy the invite link or send it anywhere. Whoever opens it lands on this Verse — signing up or logging in first if they need to."
                      : "Use the public link or desktop actions without leaving the clean share flow."}
                  </p>
                </div>
                {externalSectionContent}
              </section>

              <section className="main-share-sheet-generic-lane">
                <div className="main-share-sheet-generic-lane-head">
                  <h4>{isVerseInviteShare ? "Invite someone on Rora" : "Send in Rora"}</h4>
                  <p>
                    {isVerseInviteShare
                      ? "Each person gets their own invite, delivered to their Rora inbox."
                      : "Keep direct sends inside Rora and separate from the public link flow."}
                  </p>
                </div>
                {internalSectionContent}
              </section>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <span ref={anchorRef} aria-hidden="true" style={{ display: "none" }} />
      {portalNode ? createPortal(overlay, portalNode) : null}
    </>
  );
}

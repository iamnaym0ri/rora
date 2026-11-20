import { PostImage, PostVideo, RemovedPost } from '../feed/PostMedia.jsx';
import { postMediaView } from '../contracts/postAdmission.js';
import useVerseEngagement from '../engagement/useVerseEngagement.js';
import { VerseCommentsSetting } from '../engagement/VerseOwnerControls.jsx';
import { postAudienceLabel } from '../components/sharePresentation.js';
import { SharedVersePostDialog } from '../components/SharedVersePostDialog.jsx';
import JoinedPostChrome from '../feed/JoinedPostChrome.jsx';
import { changeSavedPost } from './savedPostAction.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import VersePostPresentation from './VersePostPresentation.jsx';
import DoubleTapLikeLayer from '../engagement/DoubleTapLikeLayer.jsx';
import '../engagement/verseEngagement.css';
import { buildVerseShareTarget } from './verseShareTarget.js';
import { shareAvailable } from '../feed/recipeStats.js';
import ProfileVerseComments from './ProfileVerseComments.jsx';
import './profileVerseLibrary.css';
import { profileVerseCommentResource } from './profileVerseCommentResource.js';
import useCommentController from '../../components/discussion/useCommentController.js';
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowUpRight,
  Eye,
  Globe2,
  Heart,
  LockKeyhole,
  MessageCircle,
  Pin,
  Send as Share2,
  Trash2,
  Users,
} from "lucide-react";
import { showErrorToast } from "../../platform/ErrorToast.jsx";
import {
  effectivePinned,
  overridesAfterPin,
  pinLimitMessage,
  pinLimitReached,
  profilePinErrorMessage,
  profilePinLimit,
  PROFILE_PIN_TOAST_ID,
  setVersePostPinned,
} from "./profilePins.js";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import { getSafeNavigationTarget, toClientPath } from "../utils/safeNavigation.js";
import { buildDeepLinkOrigin, deepLinkDestinationState, rememberDeepLinkOrigin } from "../utils/deepLinkReturn.js";
import { getPacketVerseIdentity } from "../feed/joinedVerseBundles.js";
import { buildVersePreviewPath } from "../utils/versePreviewRoute.js";
import { buildProfileVerseTimeline } from "./profileVerseTimeline.js";
import SavedContentFocusOverlay from "./SavedContentFocusOverlay.jsx";
import { useMain } from "../useMain.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import { RENDERER_COMPONENTS, resolveRenderer } from "../contracts/rendererRegistry.js";
import { getVerseMeta } from "../utils/verseVisuals.js";
import {
  getSavedDestination,
  getSavedMediaItems,
  getSavedPacketAction,
  getSavedRecipeKey,
  getSavedTitle,
  packetFromSaved,
} from "./savedContentPresentation.js";

const SAVED_RECIPE_NATIVE_RENDERERS = new Set([
  "ReaderWorkCard",
  "ShowcaseWorkCard",
  "CollectionAtlasEntryCard",
  "DiscoveryLoopSignalCard",
]);

function countLabel(value) {
  const count = Math.max(0, Number(value || 0));
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(count);
}

function relativeTime(value) {
  const stamp = new Date(value || "").getTime();
  if (!Number.isFinite(stamp)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - stamp) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(stamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function profileVisibilityLabel(visibility) {
  const value = String(visibility || "").trim().toLowerCase();
  if (value === "friends") return "Friends";
  if (value === "private") return "Private";
  return "Public";
}

function inheritedAudience(visibility) {
  const value = String(visibility || "").toLowerCase();
  if (value === "public") return "public";
  if (value === "unlisted" || value === "invite_only") return "friends";
  return "self";
}

function ProfileVersePublicationModal({ open, verse, publication, profileVisibility, onClose, onUpdated, onHidden,
  pinned = false, pinPending = false, onTogglePin }) {
  const [selection, setSelection] = useState("inherit");
  const [pending, setPending] = useState(false);
  const [confirmAction, setConfirmAction] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelection(publication?.followsVerseVisibility === false ? publication.audience : "inherit");
    setConfirmAction("");
  }, [open, publication?.audience, publication?.followsVerseVisibility]);

  const updatePublication = async (payload) => {
    setPending(true);
    try {
      const response = await axios.patch(`/rora/main/profile/verses/${verse.verseId}/publication`, payload);
      const next = response.data?.publication;
      if (next) onUpdated(next);
      if (next?.status === "archived" || next?.status === "removed") onHidden(verse.verseId);
      toast.success(next?.status === "archived" ? "Verse post archived." : next?.status === "removed" ? "Verse post removed from Main." : "Profile visibility updated.");
      onClose();
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not update this Verse post.");
    } finally {
      setPending(false);
    }
  };

  const maxAudience = inheritedAudience(verse.visibility);
  const profileGate = profileVisibilityLabel(profileVisibility);
  const currentProfileAudience = profileGate === "Public"
    ? "anyone can open your profile"
    : profileGate === "Friends"
      ? "only accepted Rora friends can open your profile"
      : "only you can open your profile";
  const choices = [
    {
      value: "inherit",
      icon: <LockKeyhole size={17} />,
      title: "Follow Verse visibility",
      detail: `Updates automatically if the Verse visibility changes. Current post limit: ${postAudienceLabel(maxAudience)}.`,
      allowed: true,
    },
    {
      value: "public",
      icon: <Globe2 size={17} />,
      title: "Follow profile visibility",
      detail: `Updates with your overall ${profileGate} profile setting. Right now, ${currentProfileAudience}.`,
      allowed: maxAudience === "public",
      disabledDetail: "The Verse is not public, so profile-wide visibility would be too broad.",
    },
    {
      value: "friends",
      icon: <Users size={17} />,
      title: "Rora friends only",
      detail: "A fixed friends-only limit. It stays in place unless a stricter Verse setting narrows it.",
      allowed: maxAudience !== "self",
      disabledDetail: "The Verse is private, so a friends audience would be too broad.",
    },
    {
      value: "self",
      icon: <LockKeyhole size={17} />,
      title: "Only me",
      detail: "Keep the Verse post visible only on your own profile view.",
      allowed: true,
    },
  ];

  const isRemoving = confirmAction === "removed";
  const footer = confirmAction ? (
    <>
      <button type="button" className="main-inline-btn" onClick={() => setConfirmAction("")} disabled={pending}>Cancel</button>
      <button
        type="button"
        className={`main-inline-btn${isRemoving ? " is-danger" : ""}`}
        onClick={() => void updatePublication({ status: confirmAction })}
        disabled={pending}
      >
        {pending ? "Updating…" : isRemoving ? "Remove from Main" : "Archive post"}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="main-inline-btn" onClick={onClose} disabled={pending}>Cancel</button>
      <button type="button" className="main-inline-btn is-primary" onClick={() => void updatePublication({ audience: selection })} disabled={pending}>
        {pending ? "Saving…" : "Save visibility"}
      </button>
    </>
  );

  const modal = (
    <MainSurfaceModal
      animateClose
      open={open}
      title={confirmAction ? (isRemoving ? "Remove from Rora Main?" : "Archive this Verse post?") : "Verse post settings"}
      subtitle={confirmAction ? "The Verse itself will remain intact in Verse Hub." : `Control how ${verse.name} appears on your Main profile.`}
      onClose={pending ? undefined : onClose}
      overlayClassName="main-profile-verse-publication-overlay"
      cardClassName="main-profile-verse-publication-modal"
      bodyClassName="main-profile-verse-publication-body"
      footer={footer}
    >
      {confirmAction ? (
        <div className="main-profile-verse-publication-confirm">
          <span>{isRemoving ? <Trash2 size={22} /> : <Archive size={22} />}</span>
          <div>
            <strong>{isRemoving ? "Remove the profile card" : "Set this profile card aside"}</strong>
            <p>{isRemoving ? "This removes the Verse post from Rora Main. It does not delete the Verse or its content." : "This hides the Verse post from Rora Main until it is published again from Verse Hub."}</p>
          </div>
        </div>
      ) : (
        <>
          {open ? <VerseCommentsSetting verseId={verse.verseId} /> : null}
          <section className="main-profile-verse-publication-section">
            <div className="main-profile-verse-publication-section-head">
              <strong>Who can see this post?</strong>
              <span>Your overall {profileGate} profile is the first gate. This setting can only narrow it and can never exceed the Verse's visibility tier.</span>
            </div>
            <div className="main-profile-verse-audience-options">
              {choices.map((choice) => (
                <label key={choice.value} className={`${selection === choice.value ? "is-selected" : ""}${choice.allowed ? "" : " is-disabled"}`}>
                  <input type="radio" name={`verse-publication-${verse.verseId}`} value={choice.value} checked={selection === choice.value} onChange={() => setSelection(choice.value)} disabled={!choice.allowed || pending} />
                  <span className="main-profile-verse-audience-icon">{choice.icon}</span>
                  <span><strong>{choice.title}</strong><small>{choice.allowed ? choice.detail : choice.disabledDetail}</small></span>
                  <span className="main-profile-verse-audience-check" aria-hidden="true" />
                </label>
              ))}
            </div>
          </section>
          <section className="main-profile-verse-publication-section is-management">
            <div className="main-profile-verse-publication-section-head">
              <strong>Profile post controls</strong>
              <span>These actions never archive or delete the Verse itself.</span>
            </div>
            <div className="main-profile-verse-publication-actions">
              {/* Release 2.2.19k (owner, 19 Nov: P4): pin the post to the top of the profile's Verse posts (up to 3). */}
              {onTogglePin ? (
                <button type="button" aria-pressed={pinned} disabled={pending || pinPending}
                  onClick={async () => { if (await onTogglePin()) onClose(); }}>
                  <Pin size={17} />
                  <span><strong>{pinned ? "Unpin" : "Pin"}</strong><small>{pinned ? "Put it back in date order." : "Keep it at the top of your Verse posts."}</small></span>
                </button>
              ) : null}
              <button type="button" onClick={() => setConfirmAction("archived")} disabled={pending}><Archive size={17} /><span><strong>Archive post</strong><small>Hide it from Main for now.</small></span></button>
              <button type="button" className="is-danger" onClick={() => setConfirmAction("removed")} disabled={pending}><Trash2 size={17} /><span><strong>Remove from Main</strong><small>Unpublish this profile card.</small></span></button>
            </div>
          </section>
        </>
      )}
    </MainSurfaceModal>
  );

  // Keep the portal identity stable while MainSurfaceModal plays its exit.
  if (typeof document === "undefined") return modal;
  const mountNode = document.querySelector(".main-shell-root") || document.body;
  return createPortal(modal, mountNode);
}


// WebKit has no scroll anchoring, so when content above an element collapses
// the element slides up. Follow it for the length of the collapse (.46s) and
// scroll by the same amount. Where the browser already anchors, nothing moves
// and this does nothing.
function holdInPlace(element, ms = 620) {
  if (!element?.getBoundingClientRect) return;
  let scroller = element.parentElement;
  while (scroller && !(/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) {
    scroller = scroller.parentElement;
  }
  scroller ||= document.scrollingElement;
  if (!scroller) return;
  const start = element.getBoundingClientRect().top;
  const until = performance.now() + ms;
  // A new touch or wheel hands scrolling back to the person at once.
  let stopped = false;
  const stop = () => { stopped = true; window.removeEventListener('touchstart', stop, true); window.removeEventListener('wheel', stop, true); };
  window.addEventListener('touchstart', stop, { capture: true, passive: true });
  window.addEventListener('wheel', stop, { capture: true, passive: true });
  const step = () => {
    if (stopped || !element.isConnected) return stop();
    const drift = element.getBoundingClientRect().top - start;
    if (Math.abs(drift) >= 1) scroller.scrollTop += drift;
    if (performance.now() < until) requestAnimationFrame(step);
    else stop();
  };
  requestAnimationFrame(step);
}

export function VerseLibraryCard(props) {
  const resource = useMemo(() => profileVerseCommentResource(props.verse), [props.verse]);
  return resource ? <VerseCard key={`${props.viewer?.id}:${resource.key}`} {...props} resource={resource} /> : null;
}

function VerseCard({ verse, owner, viewer, timeline, onPreview, onRequireAuth, onShareTarget, onHidden, resource,
  commentsOpen: sharedCommentsOpen, onCommentsToggle, pinned = false, pinPending = false, onTogglePin }) {
  const engagement = useVerseEngagement(verse.verseId, viewer?.id);
  const stats = engagement.item?.stats || verse.stats || {};
  const liked = stats.viewerLiked === true, likeCount = Number(stats.likeCount || 0), shareCount = Number(stats.shareCount || 0), commentCount = Number(stats.commentCount || 0);
  // Release 2.2.19k (owner: share "ONLY if its a public verse"; contract section 6): only a public Verse's card offers
  // Share. The server's viewer.canShare can only take it away.
  const canShare = shareAvailable(verse) && engagement.item?.viewer?.canShare !== false;
  // A library passes one shared open card, so opening a card's comments
  // closes the others the same way their own button would.
  const [ownCommentsOpen, setOwnCommentsOpen] = useState(false);
  const sharedComments = typeof sharedCommentsOpen === "boolean";
  const commentsOpen = sharedComments ? sharedCommentsOpen : ownCommentsOpen;
  const setCommentsOpen = sharedComments ? (next) => onCommentsToggle?.(typeof next === "function" ? next(commentsOpen) : next) : setOwnCommentsOpen;
  const [cycleIndex, setCycleIndex] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);
  const [publication, setPublication] = useState(() => verse.publication || {
    audience: inheritedAudience(verse.visibility),
    followsVerseVisibility: true,
    status: "published",
  });
  const canManage = Number(viewer?.id) > 0 && Number(viewer.id) === Number(owner?.userId || owner?.id);
  const { isPhone } = useMobileViewport();

  const packet = useMemo(() => ({ verse: { verseId: verse.verseId, verseName: verse.name, verseKey: verse.verseKey || verse.templateKey || verse.slug, recipeKey: verse.recipeKey, identity: verse.identity }, payload: { recipeKey: verse.recipeKey, stats: { commentCount } } }), [verse.verseId, verse.name, verse.recipeKey, verse.verseKey, verse.templateKey, verse.slug, verse.identity, commentCount]);
  const comments = useCommentController({ resource, packet, open: commentsOpen, accountId: viewer?.id, mainSurface: true,
    onCountChange: engagement.refresh });
  const parentComments = (comments.loaded ? comments.rows : verse.commentPreview || []).filter(row => !row.parentId && !row.parentCommentId);
  // On a phone the rotating comment preview covered the card's title, so
  // comments stay in the thread under the card (the comment button opens it).
  const overlayComments = isPhone ? [] : parentComments.slice(0, 4);

  useEffect(() => {
    if (overlayComments.length < 2) return undefined;
    const timer = window.setInterval(() => setCycleIndex((index) => (index + 1) % overlayComments.length), 4200);
    return () => window.clearInterval(timer);
  }, [overlayComments.length]);

  const requireAccount = () => {
    if (viewer?.id) return false;
    onRequireAuth?.();
    return true;
  };

  const toggleComments = (event) => {
    if (requireAccount()) return;
    // Opening may close another card's comments above this one; keep the
    // tapped card where it is while that one collapses.
    if (!commentsOpen) holdInPlace(event?.currentTarget);
    setCommentsOpen(open => !open);
  };

  const toggleLike = async () => {
    // Release 2.2.18 (owner item 21): the heart and count move at once (verseEngagementStore.like); never disabled.
    if (requireAccount()) return;
    try { await engagement.like(); } catch (error) { toast.error(error.message); }
  };

  // Release 2.2.19n (owner, 20 Nov: N22): a double tap on the card's picture likes, and on a liked Verse unlikes, through
  // the same store as the heart, which moves at once and pops on a like.
  const likeFromDoubleTap = (want) => {
    if (requireAccount()) return;
    void Promise.resolve(engagement.like({ want })).catch(error => toast.error(error.message));
  };

  const openShare = () => {
    if (requireAccount()) return;
    onShareTarget(buildVerseShareTarget({ ...verse, stats: { ...verse.stats, likeCount, shareCount, commentCount } }, owner, {
      onShare: engagement.refresh,
      timeline, publication,
    }));
  };

  const activeOverlayComment = overlayComments[cycleIndex % Math.max(overlayComments.length, 1)] || null;
  return (
    <VersePostPresentation {...{ verse, owner, packet, publication, timeline, pinned }}
      onManage={canManage ? () => setManageOpen(true) : undefined} commentPreview={activeOverlayComment} onComments={toggleComments}
      heroLayer={<DoubleTapLikeLayer liked={liked} enabled={!viewer?.id || Boolean(engagement.item)} onToggle={likeFromDoubleTap} />}>
      {/* Each count shows only a number; the names say what it counts. */}
      <div className="main-profile-verse-actions" ref={engagement.activityRef}>
        <div>
          <button type="button" className={liked ? "is-liked" : ""} onClick={toggleLike} aria-label={`${liked ? "Unlike" : "Like"} Verse, ${countLabel(likeCount)} like${Number(likeCount) === 1 ? "" : "s"}`}>
            <Heart key={engagement.pop || 0} className={`main-verse-like-heart${engagement.pop ? " is-popping" : ""}`} size={23} fill={liked ? "currentColor" : "none"} /><span>{countLabel(likeCount)}</span>
          </button>
          <button type="button" onClick={toggleComments} aria-expanded={commentsOpen} aria-label={`${countLabel(commentCount)} comment${Number(commentCount) === 1 ? "" : "s"}`}>
            <MessageCircle size={23} /><span>{countLabel(commentCount)}</span>
          </button>
          {canShare ? <button type="button" onClick={openShare} aria-label={`Share Verse, ${countLabel(shareCount)} share${Number(shareCount) === 1 ? "" : "s"}`}>
            <Share2 size={23} /><span>{countLabel(shareCount)}</span>
          </button> : null}
        </div>
        <button
          type="button"
          className="main-profile-verse-preview-btn"
          onClick={(event) => onPreview(verse, event.currentTarget.closest(".main-profile-verse-card"))}
          aria-label={`Preview Verse: ${verse.name}`}
        >
          <Eye size={16} /> Preview Verse <ArrowUpRight size={14} />
        </button>
      </div>

      {engagement.error ? <p role="status">{engagement.error} <button type="button" onClick={engagement.refresh}>Retry</button></p> : null}
      <ProfileVerseComments {...{ resource, packet }} model={comments} open={commentsOpen} viewerUserId={viewer?.id} />
      {canManage ? (
        <ProfileVersePublicationModal
          open={manageOpen}
          verse={verse}
          publication={publication}
          profileVisibility={owner?.profileVisibility}
          onClose={() => setManageOpen(false)}
          onUpdated={setPublication}
          onHidden={onHidden}
          pinned={pinned}
          pinPending={pinPending}
          onTogglePin={onTogglePin}
        />
      ) : null}
    </VersePostPresentation>
  );
}

function SavedLibraryItem({
  item,
  isOwner,
  viewer,
  metaMap,
  onRequireAuth,
  onRemove,
  onShareTarget,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { openProfileByUsername, openProfileForUser } = useMain();
  const [localPacket, setLocalPacket] = useState(null);
  const savedPacket = packetFromSaved(item);
  const sourcePacket = { ...savedPacket, meta: { ...savedPacket.meta, isSaved: isOwner } };
  // Local like/save patches belong to one source snapshot. A refreshed removed
  // packet must replace its old bytes and text in this render, not a later effect.
  const packet = localPacket?.source === item ? localPacket.packet : sourcePacket;
  const setPacket = update => setLocalPacket(previous => ({ source: item,
    packet: typeof update === 'function'
      ? update(previous?.source === item ? previous.packet : sourcePacket) : update,
  }));
  const [focusOpen, setFocusOpen] = useState(false);
  const mediaItems = useMemo(() => getSavedMediaItems(packet, item), [item, packet]);
  const firstMedia = mediaItems[0] || null;
  const title = getSavedTitle(packet, item);
  const recipeKey = getSavedRecipeKey(packet, item);
  const authorUsername = String(packet?.content?.authorUsername || item.authorUsername || "member").replace(/^@/, "");
  const authorUserId = Number(packet?.meta?.authorUserId ?? packet?.content?.authorUserId ?? item?.authorUserId);
  const verseKey = packet?.verse?.verseKey || item.sourceVerseKey || "verse";
  const verseName = packet?.verse?.verseName || item.sourceVerseKey || "Verse";
  const meta = getVerseMeta(verseKey, metaMap);
  const enter = () => {
    const destination = getSavedDestination(item, packet);
    const safeTarget = destination ? getSafeNavigationTarget(destination, { allowExternal: false }) : null;
    if (!safeTarget) {
      toast.error("This saved item no longer has a safe Verse destination.");
      return;
    }
    setFocusOpen(false);
    // Release 2.2.18 (owner item 5): as the joined feed's Enter (FeedSection enterVerseFromPacket), the Verse lands
    // on this post and remembers where it was entered from, so its Back returns here, on Saved (ProfileSection).
    const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin({ ...location, state: { ...(location.state || {}), profileStream: "saved" } }));
    navigate(toClientPath(safeTarget), {
      state: deepLinkDestinationState(origin, { verseId: getPacketVerseIdentity(packet).verseId || undefined }),
    });
  };
  const unsave = async () => {
    if (onRequireAuth?.() === true || !viewer?.id) return;
    try {
      await changeSavedPost(packet, viewer.id, !packet.meta?.isSaved, (current, saved) => {
        setPacket({ ...current, meta: { ...current.meta, isSaved: saved } });
        confirmRora(saved ? 'Saved' : 'Removed from saved');
        if (isOwner && !saved) { setFocusOpen(false); onRemove(item.id); }
      });
    } catch {
      failRora('Could not confirm the save state. Tap again to check.');
    }
  };
  const share = () => {
    if (onRequireAuth?.() === true) return;
    const contentId = String(packet?.content?.contentId || item.contentId || "");
    const isVerseContent = !!(packet?.verse?.verseKey || item.sourceVerseKey);
    onShareTarget({
      type: isVerseContent ? "verse-post" : "post",
      id: contentId,
      title: item.titleSnapshot || "Saved from Rora",
      description: packet?.payload?.text || item.titleSnapshot || "Saved Verse content",
      thumbnailUrl: firstMedia?.url || "",
      internalShare: {
        contentId,
        contentType: packet?.content?.contentType || item.contentType,
        contentPreview: item.titleSnapshot || null,
        enterVerseUrl: packet?.enterVerseUrl || null,
        navTarget: item.navTarget || packet.nav || null,
      },
    });
  };

  const patchLike = (liked, likeCount) => {
    setPacket((current) => {
      const actions = Array.isArray(current?.payload?.actions) ? current.payload.actions : [];
      return {
        ...current,
        payload: {
          ...(current?.payload || {}),
          stats: {
            ...(current?.payload?.stats || {}),
            likeCount: Math.max(0, Number(likeCount || 0)),
          },
          actions: actions.map((action) => (
            String(action?.key || "").toLowerCase() === "like"
              ? { ...action, active: !!liked }
              : action
          )),
        },
      };
    });
  };

  const toggleLike = async (currentPacket = packet) => {
    const likeAction = getSavedPacketAction(currentPacket, "like");
    const endpoint = String(likeAction?.endpoint || "").trim();
    if (!endpoint) return;
    const optimisticLiked = likeAction?.active !== true;
    const currentCount = Number(currentPacket?.payload?.stats?.likeCount || 0);
    try {
      const response = await axios.post(endpoint);
      const liked = typeof response?.data?.liked === "boolean" ? response.data.liked : optimisticLiked;
      const responseCount = Number(response?.data?.likeCount);
      patchLike(
        liked,
        Number.isFinite(responseCount) ? responseCount : Math.max(0, currentCount + (liked ? 1 : -1)),
      );
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not update like state.");
    }
  };

  const openActorProfile = (rawUserId, fallbackUsername = authorUsername) => {
    const parsedUserId = Number(rawUserId);
    if (Number.isFinite(parsedUserId) && parsedUserId > 0) {
      void openProfileForUser(parsedUserId);
      return;
    }
    const username = String(fallbackUsername || "").replace(/^@/, "").trim();
    if (username) openProfileByUsername(username);
  };

  const rendererId = resolveRenderer(
    recipeKey || verseKey,
    packet?.packetType,
    packet?.renderVariant,
  );
  const usesNativeWorkRenderer = SAVED_RECIPE_NATIVE_RENDERERS.has(rendererId);
  let renderedCard = null;
  if (usesNativeWorkRenderer) {
    const Renderer = RENDERER_COMPONENTS[rendererId];
    renderedCard = (
      <Renderer
        packet={packet}
        meta={meta}
        onToggleLike={toggleLike}
        onSave={() => void unsave()}
        onShare={share}
        onEnterVerse={enter}
        onOpenOverlay={() => setFocusOpen(true)}
        onOpenAuthorProfile={(userId) => openActorProfile(userId)}
      />
    );
  }

  return (
    <div className="main-profile-saved-native-card" data-saved-tile>
      <JoinedPostChrome packet={packet} onSave={unsave} staticPreview>
      {postMediaView(packet).removed ? <RemovedPost post={packet} /> : usesNativeWorkRenderer ? (
        <div className="main-profile-saved-feed-card main-feed-packet-shell" role="button" tabIndex={0} aria-label={`Open saved content: ${title}`}
          onClick={() => setFocusOpen(true)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFocusOpen(true); } }}>
          <div inert className="main-saved-tile-static">{renderedCard}</div>
        </div>
      ) : (
        <div
          className={`main-profile-saved-strip${firstMedia ? " has-media" : " is-text-only"}${recipeKey ? ` is-${recipeKey.replace(/[^a-z0-9_-]/g, "-")}` : ""}`}
          onClick={() => setFocusOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setFocusOpen(true);
            }
          }}
          role="button"
          tabIndex={0}
          aria-label={`Open saved content: ${title}`}
        >
          {firstMedia ? (
            firstMedia.kind === "video"
              ? <PostVideo post={packet} src={firstMedia.url} muted playsInline preload="metadata" />
              : <PostImage post={packet} src={firstMedia.url} alt="" loading="lazy" />
          ) : null}
          <span className="main-profile-saved-strip-shade" aria-hidden="true" />
          <span className="main-profile-saved-strip-head">
            <button
              type="button"
              className="main-profile-saved-author-link"
              onClick={(event) => {
                event.stopPropagation();
                openActorProfile(authorUserId, authorUsername);
              }}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {packet?.content?.authorPfp || item.authorPfp ? (
                <ProtectedImage src={packet?.content?.authorPfp || item.authorPfp} alt="" />
              ) : (
                <span>{authorUsername.charAt(0).toUpperCase()}</span>
              )}
              <strong>@{authorUsername}</strong>
            </button>
            <small>{verseName}</small>
            <time dateTime={item.savedAt || undefined}>{relativeTime(item.savedAt)}</time>
          </span>
          {/* Release 2.2.19 (owner item 15): the row is the picture, who posted it and the caption. Its stats and
              Enter are in the post it opens (PostOpenView's Saved layout). */}
          <span className="main-profile-saved-strip-copy">
            <strong>{title}</strong>
          </span>
        </div>
      )}
      </JoinedPostChrome>
      {focusOpen && (packet?.verse?.verseKey || item.sourceVerseKey) ? (
        <SharedVersePostDialog onClose={() => setFocusOpen(false)} shared={{
          contentId: packet?.content?.contentId || item.contentId,
          savedLayout: true,
          // Enter from the opened post comes back here, on Saved, as the row's Enter did (2.2.18 item 5).
          conversationReturn: { path: `${location.pathname}${location.search}`, state: { ...(location.state || {}), profileStream: "saved" } },
        }} />
      ) : focusOpen ? (
        <SavedContentFocusOverlay
          item={item}
          packet={packet}
          isOwner={isOwner}
          viewer={viewer}
          onClose={() => setFocusOpen(false)}
          onPacketChange={setPacket}
          onShare={share}
          onUnsave={() => void unsave()}
          onViewInsideVerse={enter}
          onRequireAuth={onRequireAuth}
        />
      ) : null}
    </div>
  );
}

export default function ProfileVerseLibrary({
  mode,
  verses = [],
  savedItems = [],
  savedVisible = true,
  owner = {},
  viewer = {},
  metaMap = {},
  pinLimit,
  onRequireAuth,
  onVerseHidden,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [shareTarget, setShareTarget] = useState(null);
  const [removedSavedIds, setRemovedSavedIds] = useState(() => new Set());
  const [hiddenVerseIds, setHiddenVerseIds] = useState(() => new Set());
  // Only one card's comments are open at a time on a profile.
  const [openCommentsVerseId, setOpenCommentsVerseId] = useState(null);
  const [timelineNow, setTimelineNow] = useState(() => Date.now());
  const visibleSavedItems = useMemo(
    () => savedItems.filter((item) => !removedSavedIds.has(String(item.id))),
    [removedSavedIds, savedItems],
  );
  const visibleVerses = useMemo(
    () => verses.filter((verse) => !hiddenVerseIds.has(String(verse.verseId))),
    [hiddenVerseIds, verses],
  );
  // Release 2.2.19k (owner, 19 Nov: P2–P4; contract S2): pinned posts lead the list. The server sends them first with
  // `pinned` on each item; a pin changed here shows at once (overrides), and the client's pinned-first order is the
  // fallback that agrees with the server's.
  const pinCap = profilePinLimit(pinLimit);
  const [pinOverrides, setPinOverrides] = useState(() => new Map());
  const [pinPendingId, setPinPendingId] = useState("");
  const isPinned = useCallback((verse) => effectivePinned(verse, pinOverrides), [pinOverrides]);
  const verseTimeline = useMemo(() => {
    return buildProfileVerseTimeline(visibleVerses, timelineNow, { isPinned });
  }, [isPinned, timelineNow, visibleVerses]);
  const isOwner = Number(owner?.userId) === Number(viewer?.id);
  const togglePin = async (verse) => {
    const key = String(verse.verseId);
    const pinning = !isPinned(verse);
    if (pinPendingId) return false;
    if (pinning && pinLimitReached(visibleVerses, pinOverrides, pinCap)) {
      showErrorToast(pinLimitMessage(pinCap), PROFILE_PIN_TOAST_ID);
      return false;
    }
    setPinPendingId(key);
    try {
      const answer = await setVersePostPinned(axios, verse.verseId, pinning);
      setPinOverrides((current) => overridesAfterPin(current, visibleVerses, verse.verseId, answer));
      confirmRora(answer.pinned ? "Pinned" : "Unpinned");
      return true;
    } catch (error) {
      showErrorToast(profilePinErrorMessage(error, pinning, pinCap), PROFILE_PIN_TOAST_ID);
      return false;
    } finally {
      setPinPendingId("");
    }
  };
  const openPreview = (verse, cardNode = null) => {
    const scrollContainer = cardNode?.closest?.(".main-profile-stream-shell")
      || cardNode?.closest?.(".main-profile-content-panel")
      || null;
    const cardBounds = cardNode?.getBoundingClientRect?.() || null;
    const scrollBounds = scrollContainer?.getBoundingClientRect?.() || null;
    navigate(buildVersePreviewPath(verse.slug), {
      state: {
        versePreviewOrigin: {
          kind: "profile",
          path: `${location.pathname || ""}${location.search || ""}${location.hash || ""}`,
          verseId: String(verse.verseId || "").trim(),
          scrollTop: scrollContainer ? scrollContainer.scrollTop : null,
          // Layout pixels, so the return path can add it straight to scrollTop.
          cardOffset: cardBounds && scrollBounds ? toLayoutLength(cardBounds.top - scrollBounds.top) : null,
        },
      },
    });
  };
  const removeSaved = (id) => setRemovedSavedIds((current) => new Set([...current, String(id)]));
  const hideVerse = (id) => {
    setHiddenVerseIds((current) => new Set([...current, String(id)]));
    onVerseHidden?.(id);
  };

  useEffect(() => {
    if (mode !== "content" || visibleVerses.length === 0) return undefined;
    const hasSecondScalePost = visibleVerses.some((verse) => {
      const stamp = new Date(verse.createdAt || "").getTime();
      return Number.isFinite(stamp) && Math.max(0, Date.now() - stamp) < 60_000;
    });
    const interval = window.setInterval(
      () => setTimelineNow(Date.now()),
      hasSecondScalePost ? 1000 : 60_000,
    );
    return () => window.clearInterval(interval);
  }, [mode, visibleVerses]);

  return (
    <>
      {mode === "content" ? (
        visibleVerses.length > 0 ? (
          <div className="main-profile-verse-library">
            {verseTimeline.map(({ verse, timeline, showCluster, pinned }) => (
              <Fragment key={verse.verseId}>
                {showCluster ? (
                  <div
                    className="main-profile-verse-date-cluster"
                    role="separator"
                    aria-label={timeline.clusterLabel}
                  >
                    <span>{timeline.clusterLabel}</span>
                  </div>
                ) : null}
                <VerseLibraryCard
                  verse={verse}
                  owner={owner}
                  viewer={viewer}
                  timeline={timeline}
                  onPreview={openPreview}
                  onRequireAuth={onRequireAuth}
                  onShareTarget={setShareTarget}
                  onHidden={hideVerse}
                  commentsOpen={openCommentsVerseId === verse.verseId}
                  onCommentsToggle={(open) => setOpenCommentsVerseId((current) => (
                    open ? verse.verseId : current === verse.verseId ? null : current))}
                  pinned={pinned}
                  pinPending={pinPendingId === String(verse.verseId)}
                  onTogglePin={isOwner ? () => togglePin(verse) : undefined}
                />
              </Fragment>
            ))}
          </div>
        ) : <div className="main-empty-state main-profile-library-empty main-profile-verse-library-empty"><p>No Verses in this library yet.</p></div>
      ) : !savedVisible ? (
        <div className="main-empty-state main-profile-library-empty"><p>Saved content is private for this profile.</p></div>
      ) : visibleSavedItems.length > 0 ? (
        <div className="main-profile-saved-native-library">
          {visibleSavedItems.map((item) => (
            <SavedLibraryItem
              key={item.id || `${item.contentType}:${item.contentId}`}
              item={item}
              isOwner={isOwner}
              viewer={viewer}
              metaMap={metaMap}
              onRequireAuth={onRequireAuth}
              onRemove={removeSaved}
              onShareTarget={setShareTarget}
            />
          ))}
        </div>
      ) : <div className="main-empty-state main-profile-library-empty"><p>No saved Verse content.</p></div>}

      <ShareSheetModal open={!!shareTarget} target={shareTarget} onClose={() => setShareTarget(null)} />
    </>
  );
}

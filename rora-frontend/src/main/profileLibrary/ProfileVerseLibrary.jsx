import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import ProfileVerseComments from './ProfileVerseComments.jsx';
import { profileVerseCommentResource } from './profileVerseCommentResource.js';
import useCommentController from '../../components/discussion/useCommentController.js';
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { Fragment, useEffect, useMemo, useState } from "react";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { createPortal } from "react-dom";
import {
  Archive,
  ArrowUpRight,
  EllipsisVertical,
  Eye,
  Globe2,
  Heart,
  LockKeyhole,
  MessageCircle,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import { getSafeNavigationTarget, toClientPath } from "../utils/safeNavigation.js";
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

function avatar(owner = {}) {
  return String(owner.profilePicture || owner.pfp || "").trim();
}

function ownerName(owner = {}) {
  return String(owner.name || owner.displayName || owner.username || "Rora creator").trim();
}

function postAudienceLabel(audience) {
  if (audience === "public") return "all profile viewers";
  if (audience === "friends") return "Rora friends only";
  return "Only me";
}

function audienceLabel(publication = {}) {
  if (publication.followsVerseVisibility !== false) return "Follows Verse visibility";
  if (publication.audience === "public") return "Follows profile visibility";
  return postAudienceLabel(publication.audience);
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

function ProfileVersePublicationModal({ open, verse, publication, profileVisibility, onClose, onUpdated, onHidden }) {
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
              <button type="button" onClick={() => setConfirmAction("archived")} disabled={pending}><Archive size={17} /><span><strong>Archive post</strong><small>Hide it from Main for now.</small></span></button>
              <button type="button" className="is-danger" onClick={() => setConfirmAction("removed")} disabled={pending}><Trash2 size={17} /><span><strong>Remove from Main</strong><small>Unpublish this profile card.</small></span></button>
            </div>
          </section>
        </>
      )}
    </MainSurfaceModal>
  );

  if (!open || typeof document === "undefined") return modal;
  const mountNode = document.querySelector(".main-shell-root") || document.body;
  return createPortal(modal, mountNode);
}

function buildVerseShareTarget(verse, owner, { onShare } = {}) {
  const previewPath = buildVersePreviewPath(verse.slug);
  const canonicalUrl = typeof window === "undefined" ? previewPath : `${window.location.origin}${previewPath}`;
  return {
    type: "verse",
    id: String(verse.verseId),
    title: `${verse.name} on Rora`,
    shareHeading: "Share this Verse",
    description: verse.tagline || verse.description || `Explore ${verse.name}, a world created on Rora.`,
    thumbnailUrl: verse.heroImageUrl || verse.backgroundImageUrl || "",
    canonicalUrl,
    preview: {
      kind: "post",
      text: verse.tagline || verse.description || verse.name,
      mediaUrls: [verse.heroImageUrl || verse.backgroundImageUrl].filter(Boolean),
      actor: {
        username: owner.username,
        displayName: ownerName(owner),
        profilePicture: avatar(owner),
      },
      counts: verse.stats || {},
    },
    internalShare: {
      contentId: String(verse.verseId),
      contentType: "verse",
      contentPreview: verse.name,
      navTarget: {
        route: "verse_preview",
        verseId: verse.verseId,
        slug: verse.slug,
        surface: "preview",
        params: { verseId: verse.verseId, slug: verse.slug, recipeKey: verse.recipeKey || null },
      },
    },
    onInternalShareSuccess: onShare,
    onExternalShareSuccess: onShare,
  };
}

export function VerseLibraryCard(props) {
  const resource = useMemo(() => profileVerseCommentResource(props.verse), [props.verse]);
  return resource ? <VerseCard key={`${props.viewer?.id}:${resource.key}`} {...props} resource={resource} /> : null;
}

function VerseCard({ verse, owner, viewer, timeline, onPreview, onRequireAuth, onShareTarget, onHidden, resource }) {
  const [liked, setLiked] = useState(verse?.stats?.viewerLiked === true);
  const [likeCount, setLikeCount] = useState(Number(verse?.stats?.likeCount || 0));
  const [shareCount, setShareCount] = useState(Number(verse?.stats?.shareCount || 0));
  const [commentCount, setCommentCount] = useState(Number(verse?.stats?.commentCount || 0));
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);
  const [publication, setPublication] = useState(() => verse.publication || {
    audience: inheritedAudience(verse.visibility),
    followsVerseVisibility: true,
    status: "published",
  });
  const canManage = Number(viewer?.id) > 0 && Number(viewer.id) === Number(owner?.userId || owner?.id);
  const { isPhone } = useMobileViewport();

  const packet = useMemo(() => ({ verse: { verseId: verse.verseId, verseName: verse.name, verseKey: verse.verseKey || verse.templateKey || verse.slug, recipeKey: verse.recipeKey, identity: verse.identity }, payload: { recipeKey: verse.recipeKey } }), [verse.verseId, verse.name, verse.recipeKey, verse.verseKey, verse.templateKey, verse.slug, verse.identity]);
  const comments = useCommentController({ resource, packet, open: commentsOpen, accountId: viewer?.id, mainSurface: true,
    onCountChange: (_packet, delta) => setCommentCount(count => Math.max(0, count + delta)) });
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

  const toggleComments = () => {
    if (requireAccount()) return;
    setCommentsOpen(open => !open);
  };

  const toggleLike = async () => {
    if (requireAccount() || likePending) return;
    const previousLiked = liked;
    const previousCount = likeCount;
    const optimistic = !liked;
    setLiked(optimistic);
    setLikeCount((count) => Math.max(0, count + (optimistic ? 1 : -1)));
    setLikePending(true);
    try {
      const response = await axios.post(`/rora/main/profile/verses/${verse.verseId}/like`);
      setLiked(response.data?.liked === true);
      setLikeCount(Number(response.data?.likeCount || 0));
    } catch (error) {
      setLiked(previousLiked);
      setLikeCount(previousCount);
      toast.error(error?.response?.data?.error || "Could not update this like.");
    } finally {
      setLikePending(false);
    }
  };

  const openShare = () => {
    if (requireAccount()) return;
    onShareTarget(buildVerseShareTarget(verse, owner, {
      onShare: () => setShareCount((count) => count + 1),
    }));
  };

  const activeOverlayComment = overlayComments[cycleIndex % Math.max(overlayComments.length, 1)] || null;
  const heroStyle = {
    "--profile-verse-accent": verse.accentColor || "#9ea6b6",
    "--profile-verse-palette": verse.heroPalette || "slate",
  };

  return (
    <article className="main-profile-verse-card" data-profile-verse-id={verse.verseId} style={heroStyle}>
      <div className="main-profile-verse-hero">
        {verse.heroImageUrl || verse.backgroundImageUrl ? (
          <ProtectedImage
            src={verse.heroImageUrl || verse.backgroundImageUrl}
            alt={`${verse.name} hero`}
            loading="lazy"
            style={{ objectPosition: verse.heroImagePosition || verse.backgroundImagePosition || "50% 50%" }}
          />
        ) : (
          <div className="main-profile-verse-hero-fallback" aria-hidden="true" />
        )}
        <header className="main-profile-verse-owner">
          {avatar(owner) ? <ProtectedImage src={avatar(owner)} alt="" /> : <span>{ownerName(owner).charAt(0).toUpperCase()}</span>}
          <div>
            <strong>{ownerName(owner)}</strong>
          </div>
          <div className="main-profile-verse-owner-meta">
            <span>{verse.recipeKey || verse.templateKey || "self Verse"}</span>
            <span><Users size={15} /> {countLabel(verse?.stats?.memberCount)}</span>
          </div>
          {canManage ? (
            <button type="button" className="main-profile-verse-manage-btn" onClick={() => setManageOpen(true)} aria-label={`Manage ${verse.name} profile post`} title="Verse post settings">
              <EllipsisVertical size={19} />
            </button>
          ) : null}
        </header>
        <div className="main-profile-verse-title-overlay">
          <NativeVerseTitle as="h3" packet={packet}>{verse.name}</NativeVerseTitle>
          {verse.tagline ? <p>{verse.tagline}</p> : null}
          <small>
            {audienceLabel(publication)} · {verse.visibility === "invite_only" ? "Invite-only Verse" : verse.visibility === "unlisted" ? "Unlisted Verse" : verse.visibility === "private" ? "Private Verse" : "Public Verse"}
            {timeline?.inlineLabel ? (
              <> · <time dateTime={timeline.dateTime} title={new Date(verse.createdAt).toLocaleString()}>{timeline.inlineLabel}</time></>
            ) : null}
          </small>
        </div>
        {activeOverlayComment ? (
          <button type="button" className="main-profile-verse-comment-cycle" onClick={toggleComments}>
            <span>{activeOverlayComment.profilePicture ? <ProtectedImage src={activeOverlayComment.profilePicture} alt="" /> : activeOverlayComment.displayName?.charAt(0) || "M"}</span>
            <span><strong>{activeOverlayComment.displayName}</strong>{activeOverlayComment.body}</span>
          </button>
        ) : null}
      </div>

      {/* Each count shows only a number; the names say what it counts. */}
      <div className="main-profile-verse-actions">
        <div>
          <button type="button" className={liked ? "is-liked" : ""} onClick={toggleLike} disabled={likePending} aria-label={`${liked ? "Unlike" : "Like"} Verse, ${countLabel(likeCount)} like${Number(likeCount) === 1 ? "" : "s"}`}>
            <Heart size={23} fill={liked ? "currentColor" : "none"} /><span>{countLabel(likeCount)}</span>
          </button>
          <button type="button" onClick={toggleComments} aria-expanded={commentsOpen} aria-label={`${countLabel(commentCount)} comment${Number(commentCount) === 1 ? "" : "s"}`}>
            <MessageCircle size={23} /><span>{countLabel(commentCount)}</span>
          </button>
          <button type="button" onClick={openShare} aria-label={`Share Verse, ${countLabel(shareCount)} share${Number(shareCount) === 1 ? "" : "s"}`}>
            <Share2 size={23} /><span>{countLabel(shareCount)}</span>
          </button>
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
        />
      ) : null}
    </article>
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
  const { openProfileByUsername, openProfileForUser } = useMain();
  const [packet, setPacket] = useState(() => packetFromSaved(item));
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
    navigate(toClientPath(safeTarget));
  };
  const unsave = async () => {
    if (!isOwner || onRequireAuth?.() === true) return;
    try {
      const response = await axios.post("/rora/main/saved/toggle", {
        contentId: String(item.contentId),
        contentType: item.contentType,
      });
      if (response.data?.saved === false) {
        setFocusOpen(false);
        onRemove(item.id);
      }
    } catch {
      toast.error("Could not remove this saved item.");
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
    <div className="main-profile-saved-native-card">
      {usesNativeWorkRenderer ? (
        <div className="main-profile-saved-feed-card main-feed-packet-shell">
          {renderedCard}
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
              ? <ProtectedVideo src={firstMedia.url} muted playsInline preload="metadata" />
              : <ProtectedImage src={firstMedia.url} alt="" loading="lazy" />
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
          <span className="main-profile-saved-strip-copy">
            <strong>{title}</strong>
            {mediaItems.length > 1 ? <small>{mediaItems.length} media items</small> : null}
          </span>
        </div>
      )}
      {focusOpen ? (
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
  onRequireAuth,
  onVerseHidden,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [shareTarget, setShareTarget] = useState(null);
  const [removedSavedIds, setRemovedSavedIds] = useState(() => new Set());
  const [hiddenVerseIds, setHiddenVerseIds] = useState(() => new Set());
  const [timelineNow, setTimelineNow] = useState(() => Date.now());
  const visibleSavedItems = useMemo(
    () => savedItems.filter((item) => !removedSavedIds.has(String(item.id))),
    [removedSavedIds, savedItems],
  );
  const visibleVerses = useMemo(
    () => verses.filter((verse) => !hiddenVerseIds.has(String(verse.verseId))),
    [hiddenVerseIds, verses],
  );
  const verseTimeline = useMemo(() => {
    return buildProfileVerseTimeline(visibleVerses, timelineNow);
  }, [timelineNow, visibleVerses]);
  const isOwner = Number(owner?.userId) === Number(viewer?.id);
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
            {verseTimeline.map(({ verse, timeline, showCluster }) => (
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

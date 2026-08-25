import { Fragment, useEffect, useMemo, useState } from "react";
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
  SendHorizontal,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import ShareSheetModal from "../components/ShareSheetModal.jsx";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import { RENDERER_COMPONENTS, resolveRenderer } from "../contracts/rendererRegistry.js";
import { buildVersePreviewPath } from "../utils/versePreviewRoute.js";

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

const VERSE_POST_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function versePostTimeline(value, now = Date.now()) {
  const date = new Date(value || "");
  const stamp = date.getTime();
  if (!Number.isFinite(stamp)) {
    return { inlineLabel: "", clusterKey: "", clusterLabel: "", dateTime: "" };
  }

  const elapsedMs = Math.max(0, now - stamp);
  const seconds = Math.floor(elapsedMs / 1000);
  const dateTime = date.toISOString();
  if (elapsedMs < VERSE_POST_WEEK_MS) {
    let inlineLabel = `${seconds}s`;
    if (seconds >= 86400) inlineLabel = `${Math.floor(seconds / 86400)}d`;
    else if (seconds >= 3600) inlineLabel = `${Math.floor(seconds / 3600)}h`;
    else if (seconds >= 60) inlineLabel = `${Math.floor(seconds / 60)}m`;
    return { inlineLabel, clusterKey: "", clusterLabel: "", dateTime };
  }

  const weeks = Math.floor(elapsedMs / VERSE_POST_WEEK_MS);
  if (weeks <= 4) {
    return {
      inlineLabel: "",
      clusterKey: `week:${weeks}`,
      clusterLabel: `${weeks} week${weeks === 1 ? "" : "s"} ago`,
      dateTime,
    };
  }

  const clusterKey = [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  return {
    inlineLabel: "",
    clusterKey: `date:${clusterKey}`,
    clusterLabel: date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    dateTime,
  };
}

function avatar(owner = {}) {
  return String(owner.profilePicture || owner.pfp || "").trim();
}

function ownerName(owner = {}) {
  return String(owner.name || owner.displayName || owner.username || "Rora creator").trim();
}

function audienceLabel(publication = {}) {
  if (publication.audience === "public") return "Everyone";
  if (publication.audience === "friends") return "Friends only";
  return "Only me";
}

function inheritedAudience(visibility) {
  const value = String(visibility || "").toLowerCase();
  if (value === "public") return "public";
  if (value === "unlisted" || value === "invite_only") return "friends";
  return "self";
}

function ProfileVersePublicationModal({ open, verse, publication, onClose, onUpdated, onHidden }) {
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
  const choices = [
    {
      value: "inherit",
      icon: <LockKeyhole size={17} />,
      title: "Match Verse access",
      detail: `Automatically follows this Verse (${audienceLabel({ audience: maxAudience })}).`,
      allowed: true,
    },
    {
      value: "public",
      icon: <Globe2 size={17} />,
      title: "Everyone",
      detail: "Anyone who can view this profile can see the Verse post.",
      allowed: maxAudience === "public",
    },
    {
      value: "friends",
      icon: <Users size={17} />,
      title: "Friends only",
      detail: "Only your Rora friends can see the Verse post.",
      allowed: maxAudience !== "self",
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
              <span>Profile visibility can be stricter than Verse access, never broader.</span>
            </div>
            <div className="main-profile-verse-audience-options">
              {choices.map((choice) => (
                <label key={choice.value} className={`${selection === choice.value ? "is-selected" : ""}${choice.allowed ? "" : " is-disabled"}`}>
                  <input type="radio" name={`verse-publication-${verse.verseId}`} value={choice.value} checked={selection === choice.value} onChange={() => setSelection(choice.value)} disabled={!choice.allowed || pending} />
                  <span className="main-profile-verse-audience-icon">{choice.icon}</span>
                  <span><strong>{choice.title}</strong><small>{choice.allowed ? choice.detail : "This would be broader than the Verse's current access."}</small></span>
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

function CommentActor({ comment }) {
  const name = String(comment?.displayName || comment?.username || "Member");
  return (
    <div className="main-profile-verse-comment-actor">
      {comment?.profilePicture ? <img src={comment.profilePicture} alt="" /> : <span>{name.charAt(0).toUpperCase()}</span>}
      <strong>{name}</strong>
      <small>{relativeTime(comment?.createdAt)}</small>
    </div>
  );
}

function VerseComment({ comment, replies, onReply }) {
  return (
    <div className="main-profile-verse-comment">
      <CommentActor comment={comment} />
      <p>{comment.body}</p>
      <button type="button" onClick={() => onReply(comment)}>Reply</button>
      {replies.length > 0 ? (
        <div className="main-profile-verse-comment-replies">
          {replies.map((reply) => (
            <div key={reply.id} className="main-profile-verse-comment is-reply">
              <CommentActor comment={reply} />
              <p>{reply.body}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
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

function VerseLibraryCard({ verse, owner, viewer, timeline, onPreview, onRequireAuth, onShareTarget, onHidden }) {
  const [liked, setLiked] = useState(verse?.stats?.viewerLiked === true);
  const [likeCount, setLikeCount] = useState(Number(verse?.stats?.likeCount || 0));
  const [shareCount, setShareCount] = useState(Number(verse?.stats?.shareCount || 0));
  const [comments, setComments] = useState(Array.isArray(verse.commentPreview) ? verse.commentPreview : []);
  const [commentCount, setCommentCount] = useState(Number(verse?.stats?.commentCount || 0));
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);
  const [publication, setPublication] = useState(() => verse.publication || {
    audience: inheritedAudience(verse.visibility),
    followsVerseVisibility: true,
    status: "published",
  });
  const canManage = Number(viewer?.id) > 0 && Number(viewer.id) === Number(owner?.userId || owner?.id);

  const parentComments = useMemo(() => comments.filter((row) => row.parentCommentId == null), [comments]);
  const repliesByParent = useMemo(() => {
    const grouped = new Map();
    for (const row of comments) {
      if (row.parentCommentId == null) continue;
      const key = Number(row.parentCommentId);
      grouped.set(key, [...(grouped.get(key) || []), row]);
    }
    return grouped;
  }, [comments]);
  const overlayComments = parentComments.slice(0, 4);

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

  const loadComments = async () => {
    if (commentsLoaded || commentsLoading || !viewer?.id) return;
    setCommentsLoading(true);
    try {
      const response = await axios.get(`/rora/main/profile/verses/${verse.verseId}/comments`);
      setComments(Array.isArray(response.data?.comments) ? response.data.comments : []);
      setCommentsLoaded(true);
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not load Verse comments.");
    } finally {
      setCommentsLoading(false);
    }
  };

  const toggleComments = () => {
    if (requireAccount()) return;
    setCommentsOpen((open) => !open);
    if (!commentsLoaded) void loadComments();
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

  const submitComment = async (event) => {
    event.preventDefault();
    if (requireAccount() || submitting) return;
    const body = draft.trim();
    if (!body) return;
    setSubmitting(true);
    try {
      const response = await axios.post(`/rora/main/profile/verses/${verse.verseId}/comments`, {
        body,
        parentCommentId: replyTarget?.id || null,
      });
      if (response.data?.comment) setComments((rows) => [...rows, response.data.comment]);
      setCommentCount((count) => count + 1);
      toast.success(replyTarget ? "Reply posted." : "Comment posted.");
      setDraft("");
      setReplyTarget(null);
      setCommentsLoaded(true);
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not add your comment.");
    } finally {
      setSubmitting(false);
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
          <img
            src={verse.heroImageUrl || verse.backgroundImageUrl}
            alt={`${verse.name} hero`}
            loading="lazy"
            style={{ objectPosition: verse.heroImagePosition || verse.backgroundImagePosition || "50% 50%" }}
          />
        ) : (
          <div className="main-profile-verse-hero-fallback" aria-hidden="true" />
        )}
        <header className="main-profile-verse-owner">
          {avatar(owner) ? <img src={avatar(owner)} alt="" /> : <span>{ownerName(owner).charAt(0).toUpperCase()}</span>}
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
          <h3>{verse.name}</h3>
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
            <span>{activeOverlayComment.profilePicture ? <img src={activeOverlayComment.profilePicture} alt="" /> : activeOverlayComment.displayName?.charAt(0) || "M"}</span>
            <span><strong>{activeOverlayComment.displayName}</strong>{activeOverlayComment.body}</span>
          </button>
        ) : null}
      </div>

      <div className="main-profile-verse-actions">
        <div>
          <button type="button" className={liked ? "is-liked" : ""} onClick={toggleLike} disabled={likePending} aria-label={liked ? "Unlike Verse" : "Like Verse"}>
            <Heart size={23} fill={liked ? "currentColor" : "none"} /><span>{countLabel(likeCount)}</span>
          </button>
          <button type="button" className={commentsOpen ? "is-active" : ""} onClick={toggleComments} aria-expanded={commentsOpen}>
            <MessageCircle size={23} /><span>{countLabel(commentCount)}</span>
          </button>
          <button type="button" onClick={openShare}>
            <Share2 size={23} /><span>{countLabel(shareCount)}</span>
          </button>
        </div>
        <button
          type="button"
          className="main-profile-verse-preview-btn"
          onClick={(event) => onPreview(verse, event.currentTarget.closest(".main-profile-verse-card"))}
        >
          <Eye size={16} /> Preview Verse <ArrowUpRight size={14} />
        </button>
      </div>

      <div className={`main-profile-verse-comments${commentsOpen ? " is-open" : ""}`}>
        <div className="main-profile-verse-comments-inner">
          <div className="main-profile-verse-comments-head">
            <div><strong>About this Verse</strong>{verse.description ? <p>{verse.description}</p> : null}</div>
            <span>{commentCount} comment{commentCount === 1 ? "" : "s"}</span>
          </div>
          {commentsLoading ? <p className="main-profile-verse-comments-status">Loading comments…</p> : null}
          {!commentsLoading && parentComments.length === 0 ? <p className="main-profile-verse-comments-status">Start the conversation about this Verse.</p> : null}
          <div className="main-profile-verse-comment-list">
            {parentComments.map((comment) => (
              <VerseComment key={comment.id} comment={comment} replies={repliesByParent.get(Number(comment.id)) || []} onReply={setReplyTarget} />
            ))}
          </div>
          <form className="main-profile-verse-comment-composer" onSubmit={submitComment}>
            {replyTarget ? (
              <div className="main-profile-verse-reply-target">
                Replying to {replyTarget.displayName}
                <button type="button" onClick={() => setReplyTarget(null)}>Cancel</button>
              </div>
            ) : null}
            <div>
              <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder={replyTarget ? "Write a reply…" : "Comment on this Verse…"} />
              <button type="submit" disabled={submitting || !draft.trim()} aria-label="Send comment"><SendHorizontal size={16} /></button>
            </div>
          </form>
        </div>
      </div>
      {canManage ? (
        <ProfileVersePublicationModal
          open={manageOpen}
          verse={verse}
          publication={publication}
          onClose={() => setManageOpen(false)}
          onUpdated={setPublication}
          onHidden={onHidden}
        />
      ) : null}
    </article>
  );
}

function mediaPreview(snapshot) {
  const source = snapshot?.preview || snapshot;
  if (typeof source === "string") return { url: source, kind: "image" };
  if (source && typeof source === "object") {
    const url = String(source.url || source.src || source.previewUrl || "").trim();
    if (url) return { ...source, url, kind: source.kind || source.type || "image" };
  }
  return null;
}

function packetFromSaved(item) {
  const snapshotPacket = item?.mediaSnapshot?.packet;
  if (snapshotPacket && typeof snapshotPacket === "object") {
    return {
      ...snapshotPacket,
      meta: { ...(snapshotPacket.meta || {}), isSaved: true, createdAt: item.savedAt || snapshotPacket.meta?.createdAt },
    };
  }
  const preview = mediaPreview(item?.mediaSnapshot);
  const recipeKey = item?.navTarget?.params?.recipeKey || null;
  const verseKey = item?.navTarget?.params?.slug || item?.sourceVerseKey || "verse";
  return {
    packetId: `saved:${item.id}`,
    verse: { verseKey, verseName: item.sourceVerseKey || "Verse", recipeKey, slug: item?.navTarget?.params?.slug || null },
    content: { contentId: item.contentId, contentType: item.contentType, authorUsername: item.authorUsername, authorPfp: item.authorPfp },
    packetType: preview ? "media" : "post",
    renderVariant: "standard",
    payload: { text: item.titleSnapshot || "Saved Verse content", media: preview ? [preview] : [], stats: {}, actions: [] },
    nav: item.navTarget || null,
    meta: { createdAt: item.savedAt, isSaved: true },
  };
}

function savedDestination(item, packet) {
  const direct = String(packet?.enterVerseUrl || "").trim();
  if (direct.startsWith("/")) return direct;
  const nav = item?.navTarget || packet?.nav || {};
  const params = nav.params || {};
  const slug = String(params.slug || packet?.verse?.slug || nav.verseKey || item?.sourceVerseKey || "").trim();
  if (!slug) return null;
  const surface = String(params.defaultSurface || "").trim();
  const postId = params.postId || item?.contentId || null;
  const query = postId ? `?focusPostId=${encodeURIComponent(String(postId))}` : "";
  return `/verse/${encodeURIComponent(slug)}${surface ? `/${encodeURIComponent(surface)}` : ""}${query}`;
}

function SavedLibraryItem({ item, onRemove, onShareTarget }) {
  const navigate = useNavigate();
  const [packet, setPacket] = useState(() => packetFromSaved(item));
  const rendererKey = packet?.verse?.recipeKey || packet?.verse?.verseKey;
  const rendererId = packet?.renderHints?.rendererId || resolveRenderer(rendererKey, packet.packetType, packet.renderVariant);
  const Renderer = RENDERER_COMPONENTS[rendererId] || RENDERER_COMPONENTS.GenericPacketCard;
  const enter = () => {
    const destination = savedDestination(item, packet);
    if (destination) navigate(destination);
    else toast.error("This saved item no longer has a Verse destination.");
  };
  const unsave = async () => {
    try {
      const response = await axios.post("/rora/main/saved/toggle", {
        contentId: String(item.contentId),
        contentType: item.contentType,
      });
      if (response.data?.saved === false) onRemove(item.id);
    } catch {
      toast.error("Could not remove this saved item.");
    }
  };
  const toggleLike = async (currentPacket) => {
    const action = currentPacket?.payload?.actions?.find((entry) => entry?.key === "like");
    if (!action?.endpoint) return;
    const response = await axios.post(action.endpoint);
    setPacket((current) => ({
      ...current,
      payload: {
        ...current.payload,
        stats: { ...current.payload?.stats, likeCount: Number(response.data?.likeCount ?? current.payload?.stats?.likeCount ?? 0) },
        actions: (current.payload?.actions || []).map((entry) => entry.key === "like" ? { ...entry, active: response.data?.liked === true } : entry),
      },
    }));
  };
  const share = () => {
    const contentId = String(packet?.content?.contentId || item.contentId || "");
    const isVerseContent = !!(packet?.verse?.verseKey || item.sourceVerseKey);
    onShareTarget({
      type: isVerseContent ? "verse-post" : "post",
      id: contentId,
      title: item.titleSnapshot || "Saved from Rora",
      description: packet?.payload?.text || item.titleSnapshot || "Saved Verse content",
      thumbnailUrl: mediaPreview(item.mediaSnapshot)?.url || "",
      internalShare: { contentId, contentType: packet?.content?.contentType || item.contentType, contentPreview: item.titleSnapshot || null, navTarget: item.navTarget || packet.nav || null },
    });
  };
  return (
    <div className="main-profile-saved-native-card">
      <Renderer
        packet={packet}
        meta={{ displayName: packet?.verse?.verseName || item.sourceVerseKey || "Verse", accentColor: packet?.verse?.accentColor }}
        onToggleLike={toggleLike}
        onSave={unsave}
        onShare={share}
        onEnterVerse={enter}
        onOpenOverlay={enter}
      />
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
    let previousClusterKey = "";
    return visibleVerses.map((verse) => {
      const timeline = versePostTimeline(verse.createdAt, timelineNow);
      const showCluster = !!timeline.clusterKey && timeline.clusterKey !== previousClusterKey;
      previousClusterKey = timeline.clusterKey;
      return { verse, timeline, showCluster };
    });
  }, [timelineNow, visibleVerses]);
  const openPreview = (verse, cardNode = null) => {
    const scrollContainer = cardNode?.closest?.(".main-profile-content-panel") || null;
    const cardBounds = cardNode?.getBoundingClientRect?.() || null;
    const scrollBounds = scrollContainer?.getBoundingClientRect?.() || null;
    navigate(buildVersePreviewPath(verse.slug), {
      state: {
        versePreviewOrigin: {
          kind: "profile",
          path: `${location.pathname || ""}${location.search || ""}${location.hash || ""}`,
          verseId: String(verse.verseId || "").trim(),
          scrollTop: scrollContainer ? scrollContainer.scrollTop : null,
          cardOffset: cardBounds && scrollBounds ? cardBounds.top - scrollBounds.top : null,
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
        ) : <div className="main-empty-state"><p>No Verses in this library yet.</p></div>
      ) : !savedVisible ? (
        <div className="main-empty-state"><p>Saved content is private for this profile.</p></div>
      ) : visibleSavedItems.length > 0 ? (
        <div className="main-profile-saved-native-library">
          {visibleSavedItems.map((item) => <SavedLibraryItem key={item.id || `${item.contentType}:${item.contentId}`} item={item} onRemove={removeSaved} onShareTarget={setShareTarget} />)}
        </div>
      ) : <div className="main-empty-state"><p>No saved Verse content.</p></div>}

      <ShareSheetModal open={!!shareTarget} target={shareTarget} onClose={() => setShareTarget(null)} />
    </>
  );
}

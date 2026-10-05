import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, EyeOff, Flag, Heart, MessageCircle, Play, Trash2 } from "lucide-react";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import useDismissLayer from "../../platform/useDismissLayer.js";
import MentionRichText from "../components/MentionRichText.jsx";
import MainPostDeleteConfirm from "../components/MainPostDeleteConfirm.jsx";
import MainSurfaceModal from "../components/MainSurfaceModal.jsx";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { clearTranslate, settleTranslate, startsOnSideways, trackSidewaysSwipe } from "../mobile/swipeGestures.js";
import { REPORT_SUBJECT_TYPES } from "../moderation/reportCatalog.js";
import { useUserModeration } from "../moderation/userModerationContext.js";
import { formatRelativeTimeShort } from "../profileActivity/lib/activityFormatters.js";
import { normalizeAvatarSource } from "../utils/profileDefaults.js";
import { formatShortDate } from "../utils/verseVisuals.js";
import {
  MAIN_POST_STATE,
  applyLikeAnswer,
  compactCount,
  createMainPostsMemory,
  emptyMainPostsPage,
  mainPostDetailError,
  mainPostLikeError,
  mainPostView,
  mainPostsCopy,
  mainPostsEmptyCopy,
  mainPostsHeading,
  mainPostsListParams,
  mainPostsLoadError,
  mergeMainPostsPage,
  patchMainPost,
  rememberMainPosts,
  rememberedMainPosts,
  removeMainPost,
} from "./mainPostsList.js";
import "./profileMainPosts.css";

/**
 * A profile's Main posts: "Main posts" in a profile's actions opens this
 * (coordinator's settled decision; see mainPostsList.js for the server's
 * contract and the rules each row is shown by).
 *
 * One surface, a list and a post: on a phone the app's bottom sheet, on wider
 * screens the app's surface modal. The list is the author's Main posts the
 * viewer may see, newest first, fetched from the server every time it opens
 * (so it is the same after a restart) and paged by the server's cursor. On
 * one's own profile each post says how it is doing (in review, hidden,
 * removed) and has a confirmed Delete (MainPostDeleteConfirm: it leaves only
 * once the server says it is gone). A post opens inside the same surface;
 * Back, Escape or a swipe to the right returns to the list, then closes.
 * Errors are said in place with a way to try again; there is no toast.
 */

const LIST_URL = "/rora/main/content/list";
const SCROLLER = ".main-mobile-sheet-body, .main-surface-modal-body";
const IDLE = Object.freeze({ status: "idle", error: "" });

// One's own list as it last showed, so opening it again shows it at once and
// refreshes quietly (rememberMainPosts keeps nobody else's).
const memory = createMainPostsMemory();

const sameId = (left, right) => String(left ?? "") === String(right ?? "");
const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const seconds = (ms) => {
  const value = Number(ms);
  return ms != null && Number.isFinite(value) && value >= 0 ? value / 1000 : null;
};

function AuthorAvatar({ author }) {
  return (
    <span className="main-posts-avatar" aria-hidden="true">
      <ProtectedImage src={normalizeAvatarSource(author?.pfp)} alt="" className="main-posts-avatar-img" />
    </span>
  );
}

function PostHeader({ view, fullDate = false }) {
  const { author, createdAt, status } = view;
  return (
    <header className="main-posts-head">
      <AuthorAvatar author={author} />
      <span className="main-posts-byline">
        <span className="main-posts-name">{author?.displayName || "Member"}</span>
        <span className="main-posts-meta">
          {author?.username ? <span>@{author.username}</span> : null}
          {createdAt ? (
            <time dateTime={createdAt}>{fullDate ? formatShortDate(createdAt) : formatRelativeTimeShort(createdAt)}</time>
          ) : null}
        </span>
      </span>
      {status ? <span className={`main-posts-chip is-${status.tone}`}>{status.label}</span> : null}
    </header>
  );
}

// A removed post, as anyone but its author receives it, or one this viewer may
// not have: the server sent no body, so there is only the notice (and, on
// one's own profile, the Delete).
function PostNotice({ view, onDelete }) {
  return (
    <div className="main-posts-notice">
      <span className={`main-posts-chip is-${view.status.tone}`}>{view.status.label}</span>
      <span className="main-posts-notice-text">{view.status.detail}</span>
      {view.canDelete ? <DeleteButton view={view} onDelete={onDelete} /> : null}
    </div>
  );
}

function SensitiveCover({ onReveal }) {
  return (
    <div className="main-posts-sensitive">
      <EyeOff size={18} aria-hidden="true" />
      <strong>{mainPostsCopy.sensitiveTitle}</strong>
      <span>{mainPostsCopy.sensitiveDetail}</span>
      <button type="button" className="main-posts-pill" onClick={onReveal}>{mainPostsCopy.sensitiveShow}</button>
    </div>
  );
}

// A Main video as its author trimmed it: it opens on the cover frame (or the
// trim start) and stops at the trim end, as the profile's old post viewer did.
function MainPostVideo({ url, videoMeta, className, controls }) {
  const start = seconds(videoMeta?.trimStartMs);
  const end = seconds(videoMeta?.trimEndMs);
  const cover = seconds(videoMeta?.coverTimeMs);
  const seek = (media, at) => {
    try { media.currentTime = at; } catch { /* not seekable yet */ }
  };
  return (
    <ProtectedVideo
      src={url}
      className={className}
      controls={controls}
      muted={!controls}
      playsInline
      preload="metadata"
      data-swipe-ignore=""
      onLoadedMetadata={(event) => {
        const at = cover ?? start;
        if (at) seek(event.currentTarget, at);
      }}
      onPlay={(event) => {
        if (start && event.currentTarget.currentTime < start - 0.05) seek(event.currentTarget, start);
      }}
      onTimeUpdate={(event) => {
        if (end && event.currentTarget.currentTime >= end) {
          event.currentTarget.pause();
          seek(event.currentTarget, start || 0);
        }
      }}
    />
  );
}

function DeleteButton({ view, onDelete }) {
  return (
    <button
      type="button"
      className="main-posts-pill is-danger"
      onClick={() => onDelete(view)}
      aria-label={`Delete this ${view.kind === "tweet" ? "tweet" : "post"}`}
      data-role="main-posts-delete"
    >
      <Trash2 size={14} aria-hidden="true" />
      <span>{mainPostsCopy.delete}</span>
    </button>
  );
}

function PostActions({ view, likePending, reported, onLike, onDelete, onReport }) {
  const likes = compactCount(view.likeCount);
  const comments = compactCount(view.commentCount);
  return (
    <div className="main-posts-actions">
      {view.state === MAIN_POST_STATE.VISIBLE ? (
        <>
          <button
            type="button"
            className={`main-posts-pill is-like${view.likedByMe ? " is-on" : ""}`}
            onClick={() => onLike(view)}
            disabled={!view.canLike || likePending}
            aria-pressed={view.likedByMe}
            aria-busy={likePending || undefined}
            aria-label={`${view.likedByMe ? "Unlike" : "Like"} post, ${likes} like${view.likeCount === 1 ? "" : "s"}`}
            data-role="main-posts-like"
          >
            <Heart size={15} fill={view.likedByMe ? "currentColor" : "none"} aria-hidden="true" />
            <span>{likes}</span>
          </button>
          <span className="main-posts-count">
            <MessageCircle size={15} aria-hidden="true" />
            <span>{comments}</span>
            <span className="main-posts-sr">{view.commentCount === 1 ? " comment" : " comments"}</span>
          </span>
        </>
      ) : null}
      <span className="main-posts-actions-gap" aria-hidden="true" />
      {view.canReport && onReport ? (
        <button
          type="button"
          className="main-posts-pill"
          onClick={() => onReport(view)}
          disabled={reported || !view.reportable}
          data-role="main-posts-report"
        >
          <Flag size={14} aria-hidden="true" />
          <span>{reported || !view.reportable ? mainPostsCopy.reported : mainPostsCopy.report}</span>
        </button>
      ) : null}
      {view.canDelete ? <DeleteButton view={view} onDelete={onDelete} /> : null}
    </div>
  );
}

function PostCard({ view, revealed, likePending, likeError, onReveal, onOpen, onLike, onDelete }) {
  if (view.state === MAIN_POST_STATE.GONE || view.state === MAIN_POST_STATE.RESTRICTED) {
    return (
      <article className="main-posts-card is-notice" data-post-id={view.key} data-state={view.state}>
        <PostNotice view={view} onDelete={onDelete} />
      </article>
    );
  }
  const preview = view.media[0] || null;
  return (
    <article className="main-posts-card" data-post-id={view.key} data-state={view.state}>
      <PostHeader view={view} />
      {view.status?.detail ? <p className="main-posts-state-detail">{view.status.detail}</p> : null}
      {!view.canOpen ? null : view.sensitive && !revealed ? (
        <SensitiveCover onReveal={() => onReveal(view)} />
      ) : (
        <button
          type="button"
          className="main-posts-open"
          onClick={() => onOpen(view)}
          aria-label={view.text ? undefined : `Open this ${view.kind === "tweet" ? "tweet" : "post"}`}
          data-role="main-posts-open"
        >
          {view.text ? <span className="main-posts-text"><MentionRichText text={view.text} /></span> : null}
          {preview ? (
            <span className="main-posts-preview">
              {preview.kind === "video" ? (
                <>
                  <MainPostVideo url={preview.url} videoMeta={view.videoMeta} className="main-posts-preview-media" controls={false} />
                  <span className="main-posts-preview-badge is-play" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
                </>
              ) : (
                <ProtectedImage src={preview.url} alt="" className="main-posts-preview-media" loading="lazy" />
              )}
              {view.media.length > 1 ? (
                <span className="main-posts-preview-badge">{`1/${view.media.length}`}</span>
              ) : null}
            </span>
          ) : null}
        </button>
      )}
      <PostActions view={view} likePending={likePending} onLike={onLike} onDelete={onDelete} />
      {likeError ? <p className="main-posts-inline-error" role="alert">{likeError}</p> : null}
    </article>
  );
}

function PostDetail({ view, revealed, likePending, likeError, reported, onReveal, onLike, onDelete, onReport, onMention }) {
  if (view.state === MAIN_POST_STATE.GONE || view.state === MAIN_POST_STATE.RESTRICTED) {
    return (
      <article className="main-posts-card is-notice is-detail" data-post-id={view.key} data-state={view.state}>
        <PostNotice view={view} onDelete={onDelete} />
      </article>
    );
  }
  return (
    <article className="main-posts-card is-detail" data-post-id={view.key} data-state={view.state} data-role="main-posts-detail">
      <PostHeader view={view} fullDate />
      {view.status?.detail ? <p className="main-posts-state-detail">{view.status.detail}</p> : null}
      {view.sensitive && !revealed ? (
        <SensitiveCover onReveal={() => onReveal(view)} />
      ) : (
        <>
          {view.text ? (
            <p className="main-posts-text">
              <MentionRichText text={view.text} mentionClassName="main-posts-mention" onMentionClick={onMention} />
            </p>
          ) : null}
          {view.media.length > 0 ? (
            <div className="main-posts-media-stack">
              {view.media.map((media, index) => (
                media.kind === "video" ? (
                  <MainPostVideo key={`${media.url}-${index}`} url={media.url} videoMeta={view.videoMeta} className="main-posts-media" controls />
                ) : (
                  <ProtectedImage
                    key={`${media.url}-${index}`}
                    src={media.url}
                    alt={view.media.length > 1 ? `Picture ${index + 1} of ${view.media.length}` : "Picture"}
                    className="main-posts-media"
                    loading="lazy"
                  />
                )
              ))}
            </div>
          ) : null}
        </>
      )}
      <PostActions
        view={view}
        likePending={likePending}
        reported={reported}
        onLike={onLike}
        onDelete={onDelete}
        onReport={onReport}
      />
      {likeError ? <p className="main-posts-inline-error" role="alert">{likeError}</p> : null}
    </article>
  );
}

export default function ProfileMainPosts({
  open = false,
  authorUserId = null,
  authorUsername = "",
  authorName = "",
  viewerUserId = null,
  isSelf = false,
  isFriend = false,
  initialPostId = null,
  mobileMode = false,
  onClose,
  onOpenProfile,
  http = axios,
}) {
  const author = positiveId(authorUserId);
  const viewer = positiveId(viewerUserId);
  const linkedPostId = positiveId(initialPostId);
  const { openReport } = useUserModeration();

  const [page, setPage] = useState(emptyMainPostsPage);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [more, setMore] = useState(IDLE);
  // { id, status: "ready" | "loading" | "error", row, message, missing }
  const [detail, setDetail] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [likePending, setLikePending] = useState({});
  const [likeErrors, setLikeErrors] = useState({});
  const [revealed, setRevealed] = useState({});
  const [reported, setReported] = useState({});

  const rootRef = useRef(null);
  const detailPaneRef = useRef(null);
  const moreRef = useRef(null);
  const pageRef = useRef(page);
  pageRef.current = page;
  const generationRef = useRef(0);
  const detailGenerationRef = useRef(0);
  const refreshingRef = useRef(false);
  const moreBusyRef = useRef(false);
  const likeBusyRef = useRef(new Set());
  const listScrollRef = useRef(0);
  const detailId = detail?.id || "";

  const heading = mainPostsHeading({ isSelf, username: authorUsername, displayName: authorName });

  const loadFirstPage = useCallback(async ({ quiet = false } = {}) => {
    const params = mainPostsListParams({ authorUserId: author });
    const generation = ++generationRef.current;
    setRefreshError("");
    setMore(IDLE);
    if (!params) {
      setStatus("error");
      setLoadError(mainPostsLoadError(null));
      return;
    }
    if (!quiet) {
      setStatus("loading");
      setLoadError("");
    }
    refreshingRef.current = true;
    try {
      const res = await http.get(LIST_URL, { params });
      if (generation !== generationRef.current) return;
      setPage(mergeMainPostsPage(null, res?.data));
      setStatus("ready");
      setLoadError("");
    } catch (error) {
      if (generation !== generationRef.current) return;
      // A quiet refresh keeps what it showed and says it did not refresh.
      if (quiet) setRefreshError(mainPostsCopy.refreshFailed);
      else {
        setStatus("error");
        setLoadError(mainPostsLoadError(error));
      }
    } finally {
      if (generation === generationRef.current) refreshingRef.current = false;
    }
  }, [author, http]);

  const loadMore = useCallback(async () => {
    const current = pageRef.current;
    const requestCursor = current.nextCursor;
    if (moreBusyRef.current || refreshingRef.current || !current.hasMore || !requestCursor) return;
    const params = mainPostsListParams({ authorUserId: author, before: requestCursor });
    if (!params) return;
    const generation = generationRef.current;
    moreBusyRef.current = true;
    setMore({ status: "loading", error: "" });
    try {
      const res = await http.get(LIST_URL, { params });
      if (generation !== generationRef.current) return;
      setPage((latest) => mergeMainPostsPage(latest, res?.data, { append: true, requestCursor }));
      setMore(IDLE);
    } catch (error) {
      if (generation !== generationRef.current) return;
      setMore({ status: "error", error: `${mainPostsCopy.moreFailed} ${mainPostsLoadError(error)}` });
    } finally {
      moreBusyRef.current = false;
    }
  }, [author, http]);
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  const loadDetail = useCallback(async (postId) => {
    const key = String(postId);
    const generation = ++detailGenerationRef.current;
    setDetail((current) => (current && current.id === key ? { ...current, status: "loading", message: "", missing: false } : current));
    try {
      const res = await http.get(`/rora/main/content/${encodeURIComponent(key)}`);
      if (generation !== detailGenerationRef.current) return;
      const row = res?.data && positiveId(res.data.id) !== null ? res.data : null;
      setDetail((current) => {
        if (!current || current.id !== key) return current;
        return row
          ? { ...current, status: "ready", row }
          : { ...current, status: "error", message: mainPostsCopy.detailMissing, missing: true };
      });
    } catch (error) {
      if (generation !== detailGenerationRef.current) return;
      const failure = mainPostDetailError(error);
      setDetail((current) => (current && current.id === key ? { ...current, status: "error", ...failure } : current));
    }
  }, [http]);

  // Every open asks the server again; one's own list shows what it last
  // showed while it does, instead of "Loading" (owner: no flash on return).
  const openKey = open ? `${viewer || 0}:${author || 0}:${linkedPostId || ""}` : "";
  useEffect(() => {
    if (!openKey) return undefined;
    setDeleteTarget(null);
    setLikePending({});
    setLikeErrors({});
    setRevealed({});
    setReported({});
    likeBusyRef.current = new Set();
    listScrollRef.current = 0;
    const remembered = rememberedMainPosts(memory, { viewerUserId: viewer, authorUserId: author });
    setPage(remembered || emptyMainPostsPage());
    setStatus(remembered ? "ready" : "loading");
    setLoadError("");
    void loadFirstPage({ quiet: Boolean(remembered) });
    setDetail(linkedPostId ? { id: String(linkedPostId), status: "loading", row: null, message: "", missing: false } : null);
    if (linkedPostId) void loadDetail(linkedPostId);
    return () => {
      generationRef.current += 1;
      detailGenerationRef.current += 1;
      refreshingRef.current = false;
    };
    // The open itself is the trigger; the loaders are stable for its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  useEffect(() => {
    if (status === "ready") rememberMainPosts(memory, { viewerUserId: viewer, authorUserId: author }, page);
  }, [author, page, status, viewer]);

  const updateRow = useCallback((postId, update) => {
    setPage((current) => patchMainPost(current, postId, update));
    setDetail((current) => (current?.row && sameId(current.id, postId) ? { ...current, row: update(current.row) } : current));
  }, []);

  const toggleLike = useCallback(async (view) => {
    if (!view?.canLike || likeBusyRef.current.has(view.key)) return;
    likeBusyRef.current.add(view.key);
    setLikePending((current) => ({ ...current, [view.key]: true }));
    setLikeErrors((current) => ({ ...current, [view.key]: "" }));
    try {
      const res = await http.post(`/rora/main/content/${view.id}/like`);
      updateRow(view.id, (row) => applyLikeAnswer(row, res?.data));
    } catch (error) {
      setLikeErrors((current) => ({ ...current, [view.key]: mainPostLikeError(error) }));
    } finally {
      likeBusyRef.current.delete(view.key);
      setLikePending((current) => ({ ...current, [view.key]: false }));
    }
  }, [http, updateRow]);

  const reportPost = useCallback(async (view) => {
    const result = await openReport({
      subjectType: REPORT_SUBJECT_TYPES.POST,
      subjectId: view.id,
      originArchitecture: "main",
      verseType: null,
      subaccountId: null,
      userId: view.author?.userId ?? null,
      username: view.author?.username || null,
      displayName: view.author?.username || null,
    });
    if (result?.action === "reported" || result?.action === "already_reported") {
      setReported((current) => ({ ...current, [view.key]: true }));
    }
  }, [openReport]);

  const openDetail = useCallback((view) => {
    if (!view?.canOpen) return;
    listScrollRef.current = rootRef.current?.closest(SCROLLER)?.scrollTop || 0;
    setDetail({ id: view.key, status: "ready", row: null, message: "", missing: false });
  }, []);

  const backToList = useCallback(() => {
    detailGenerationRef.current += 1;
    setDetail(null);
  }, []);
  const backToListRef = useRef(backToList);
  backToListRef.current = backToList;

  // A post opened from the list reads its row from the list. Should a refresh
  // replace the list without it (it was on an older page), it is asked for.
  const detailNeedsRow = Boolean(detail && detail.status === "ready" && !detail.row
    && !page.items.some((row) => sameId(row?.id, detail.id)));
  useEffect(() => {
    if (detailNeedsRow) void loadDetail(detailId);
  }, [detailId, detailNeedsRow, loadDetail]);

  // The post reads from its top, with focus on the way back; the list comes
  // back where it was left, with focus on the post that was opened.
  const lastOpenedRef = useRef("");
  useLayoutEffect(() => {
    const root = rootRef.current;
    const node = root?.closest(SCROLLER);
    if (!root || !node) return;
    if (detailId) {
      node.scrollTop = 0;
      lastOpenedRef.current = detailId;
      root.querySelector('[data-role="main-posts-back"]')?.focus({ preventScroll: true });
      return;
    }
    node.scrollTop = listScrollRef.current;
    const opened = lastOpenedRef.current;
    lastOpenedRef.current = "";
    if (opened) root.querySelector(`[data-post-id="${opened}"] [data-role="main-posts-open"]`)?.focus({ preventScroll: true });
  }, [detailId]);

  // Android Back closes the post before the surface (this layer opened after
  // the sheet's own, so it is on top of the back stack while a post shows).
  useDismissLayer(Boolean(open && detailId), backToList);

  // Escape does the same. Window, capture phase: ahead of the sheet's own
  // Escape (useModalFocus, on the document), which then sees it handled. Not
  // while a dialog opened over this one (it made this one inert).
  useEffect(() => {
    if (!open || !detailId) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (rootRef.current?.closest("[inert]")) return;
      event.preventDefault();
      backToListRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [detailId, open]);

  // A phone swipe to the right takes the post back to the list; a swipe down
  // still closes the sheet (MobileBottomSheet), and things that move sideways
  // themselves (a video's scrubber) keep their swipe.
  useEffect(() => {
    const pane = detailPaneRef.current;
    if (!mobileMode || !open || !detailId || !pane) return undefined;
    return trackSidewaysSwipe(pane, {
      canStart: (target) => !startsOnSideways(target, pane),
      onDrag: (dx) => {
        pane.style.transition = "none";
        pane.style.translate = `${Math.max(0, Math.round(dx))}px 0`;
      },
      onRelease: (dx, speed) => {
        const back = dx > 80 || (dx > 36 && speed > 0.45);
        if (!back) {
          settleTranslate(pane, 0, () => clearTranslate(pane));
          return;
        }
        // It leaves off to the right and is gone with the post (React drops
        // the pane), so it is never put back where it started for a frame.
        settleTranslate(pane, pane.offsetWidth || 360, () => backToListRef.current?.());
      },
    });
  }, [detailId, mobileMode, open]);

  // Older posts load as the end of the list comes into view; the button that
  // marks the end is also there to tap.
  useEffect(() => {
    const node = moreRef.current;
    if (!open || detailId || !node || !page.hasMore || more.status !== "idle" || status !== "ready") return undefined;
    if (typeof IntersectionObserver !== "function") return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMoreRef.current?.();
    }, { root: rootRef.current?.closest(SCROLLER) || null, rootMargin: "0px 0px 240px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [detailId, more.status, open, page.hasMore, page.nextCursor, status]);

  const requestDelete = useCallback((view) => {
    if (!view?.canDelete) return;
    setDeleteTarget({ id: view.id, kind: view.kind });
  }, []);

  // The server answered: gone (200, or 404 after an earlier success). Only now
  // does the post leave, and a post that was open goes back to the list.
  const handleDeleted = useCallback((postId) => {
    setDeleteTarget(null);
    setPage((current) => removeMainPost(current, postId));
    setDetail((current) => (current && sameId(current.id, postId) ? null : current));
  }, []);

  const reveal = useCallback((view) => setRevealed((current) => ({ ...current, [view.key]: true })), []);
  const openMention = useCallback((username) => onOpenProfile?.(username), [onOpenProfile]);

  const viewOf = (row) => mainPostView(row, { viewerUserId: viewer, listAuthorUserId: author });
  const views = page.items.map(viewOf);
  const empty = mainPostsEmptyCopy({ isSelf, isFriend });

  let listContent;
  if (status === "error" && page.items.length === 0) {
    listContent = (
      <div className="main-empty-state is-error main-posts-state" role="alert">
        <p>{loadError}</p>
        <button type="button" onClick={() => void loadFirstPage()}>{mainPostsCopy.retry}</button>
      </div>
    );
  } else if (status !== "ready" && page.items.length === 0) {
    listContent = <LoadingState label={mainPostsCopy.loading} compact className="main-posts-loading" />;
  } else if (page.items.length === 0) {
    listContent = (
      <div className="main-empty-state main-posts-state" data-role="main-posts-empty">
        <p>{empty.title}</p>
        {empty.detail ? <p className="main-posts-empty-detail">{empty.detail}</p> : null}
      </div>
    );
  } else {
    listContent = (
      <>
        {refreshError ? (
          <div className="main-posts-note" role="alert">
            <p>{refreshError}</p>
            <button type="button" className="main-posts-pill" onClick={() => void loadFirstPage({ quiet: true })}>{mainPostsCopy.retry}</button>
          </div>
        ) : null}
        <ol className="main-posts-list" role="list">
          {views.map((view) => (
            <li key={view.key}>
              <PostCard
                view={view}
                revealed={Boolean(revealed[view.key])}
                likePending={Boolean(likePending[view.key])}
                likeError={likeErrors[view.key] || ""}
                onReveal={reveal}
                onOpen={openDetail}
                onLike={toggleLike}
                onDelete={requestDelete}
              />
            </li>
          ))}
        </ol>
        {page.hasMore ? (
          <div className="main-posts-more">
            {more.status === "error" ? <p className="main-posts-inline-error" role="alert">{more.error}</p> : null}
            {more.status === "loading" ? (
              <LoadingState label={mainPostsCopy.loadingMore} compact />
            ) : (
              <button ref={moreRef} type="button" className="main-posts-pill" onClick={() => void loadMore()} data-role="main-posts-more">
                {more.status === "error" ? mainPostsCopy.retry : mainPostsCopy.more}
              </button>
            )}
          </div>
        ) : null}
      </>
    );
  }

  let detailContent = null;
  if (detail) {
    const listRow = page.items.find((row) => sameId(row?.id, detail.id)) || null;
    const row = detail.row || listRow;
    const view = row ? viewOf(row) : null;
    detailContent = (
      <div className="main-posts-detail">
        <button type="button" className="main-posts-back" onClick={backToList} data-role="main-posts-back">
          <ChevronLeft size={16} aria-hidden="true" />
          <span>{mainPostsCopy.backToList}</span>
        </button>
        {view ? (
          <PostDetail
            view={view}
            revealed={Boolean(revealed[view.key])}
            likePending={Boolean(likePending[view.key])}
            likeError={likeErrors[view.key] || ""}
            reported={Boolean(reported[view.key])}
            onReveal={reveal}
            onLike={toggleLike}
            onDelete={requestDelete}
            onReport={reportPost}
            onMention={openMention}
          />
        ) : detail.status === "error" ? (
          <div className="main-empty-state is-error main-posts-state" role="alert">
            <p>{detail.message}</p>
            {detail.missing ? null : (
              <button type="button" onClick={() => void loadDetail(detail.id)}>{mainPostsCopy.retry}</button>
            )}
          </div>
        ) : (
          <LoadingState label={mainPostsCopy.detailLoading} compact className="main-posts-loading" />
        )}
      </div>
    );
  }

  const content = (
    <div ref={rootRef} className="main-posts-surface" data-view={detailId ? "detail" : "list"} data-role="main-posts">
      <div className="main-posts-pane is-list" hidden={Boolean(detailId)}>{listContent}</div>
      {detailId ? <div ref={detailPaneRef} className="main-posts-pane is-detail">{detailContent}</div> : null}
    </div>
  );

  const confirm = (
    <MainPostDeleteConfirm
      open={Boolean(deleteTarget)}
      postId={deleteTarget?.id}
      postKind={deleteTarget?.kind === "tweet" ? "tweet" : "post"}
      mobileMode={mobileMode}
      onCancel={() => setDeleteTarget(null)}
      onDeleted={handleDeleted}
      http={http}
    />
  );

  if (mobileMode) {
    return (
      <>
        <MobileBottomSheet
          open={open}
          className="main-posts-sheet"
          title={mainPostsCopy.title}
          kicker={heading.kicker}
          labelledBy="main-posts-sheet-title"
          onClose={onClose}
        >
          {content}
        </MobileBottomSheet>
        {confirm}
      </>
    );
  }

  const modal = (
    <MainSurfaceModal
      open={open}
      title={mainPostsCopy.title}
      subtitle={heading.subtitle}
      onClose={onClose}
      overlayClassName="main-posts-overlay"
      cardClassName="main-posts-modal"
      bodyClassName="main-posts-modal-body"
    >
      {content}
    </MainSurfaceModal>
  );
  return (
    <>
      {open && typeof document !== "undefined"
        ? createPortal(modal, document.querySelector(".main-shell-root") || document.body)
        : null}
      {confirm}
    </>
  );
}

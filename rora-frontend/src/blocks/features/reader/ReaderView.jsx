import { canShareRecipeWork } from "../recipeShare.js";
// READER — focused Reader View (editorial_journal.reader, Phase 3).
//
// Presentational, recipe-shared. Renders a single Reader work from the
// normalized work shape (readerWork.normalizeWork): masthead topic, italic
// display title, serif abstract/deck, body-lite, source label, and the
// attached Reference Shelf items (Mode B — the full paper/PDF lives in
// Resource Core, linked through metadata.reader.resourceIds). It never renders
// likes: Reader has none. Release 2.2.19k (owner): on a phone the work's
// signals (views, discussion, shares, saves) show their numbers.
//
// Used by:
//   - ReaderArchiveBlock (internal full-surface view, onBack → archive)
//   - VerseReaderBlock    (OPEN_VERSE_READER modal, onBack → close overlay)
//
// Access control stays with Resource Core: this component only shows resource
// titles/types and calls `onOpenResource(resource)` — the parent fetches a
// fresh signed/public access link at open time. No signed URL is rendered here.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Send as Share2, BookOpen, ExternalLink, FileText, Link2, File, Image as ImageIcon,
  Newspaper, Quote, Lock, Users,
  PenLine, Archive, RotateCcw, Loader2, Bookmark, ChevronLeft, ChevronRight,
  MessageCircle, Trash2, User, X, Flag, Eye,
} from "lucide-react";
import { formatWorkDate, readingMinutes } from "./readerWork.js";
import { readerPresenceCopy } from "./readerRuntimeModel.js";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import ProtectedAvatar from "../../../components/media/ProtectedAvatar.jsx";
import NativeWorkDiscussion from "../../../components/discussion/NativeWorkDiscussion.jsx";
import CommentGestureRow, { commentShownText } from "../../../components/discussion/CommentGestureRow.jsx";
import { EditedMark } from "../../../components/discussion/CommentTime.jsx";
import useDismissLayer from "../../../platform/useDismissLayer.js";
import { holdBackgroundInertAll } from "../../../utils/backgroundInert.js";
import useWorkStats from "../../../main/feed/useWorkStats.js";
import { viewerViewed, workEngagement, workRecipeStats } from "../../../main/feed/recipeStats.js";
import { applyPostStatsPatch } from "../../../main/feed/postStatsLink.js";
import { compactCount, countPhrase } from "../../../main/utils/compactCount.js";
import { isWorkProcessing } from "../../../platform/verseRefresh.js";

const TYPE_ICON = {
  pdf: FileText,
  file: File,
  link: Link2,
  text: Newspaper,
  image: ImageIcon,
};

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function VisibilityTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "owner_only" || v === "private") {
    return <span className="rd-vis private"><Lock size={12} strokeWidth={1.8} aria-hidden="true" /> Private</span>;
  }
  if (v === "members" || v === "followers") {
    return <span className="rd-vis members"><Users size={12} strokeWidth={1.8} aria-hidden="true" /> Members</span>;
  }
  return null;
}

function ResourceRow({ resource, onOpen }) {
  const type = resourceType(resource);
  const Icon = TYPE_ICON[type] || File;
  const title = String(resource?.title || resource?.label || "Reference").trim();
  const desc = String(resource?.description || "").trim();
  return (
    <button type="button" className="rd-ref" aria-label={desc ? `${title} — ${desc}` : title}
      onClick={() => onOpen && onOpen(resource)}>
      <span className={`ic ${type}`} aria-hidden="true"><Icon size={18} strokeWidth={1.7} /></span>
      <span className="info">
        <span className="t">{title}</span>
        <span className="d">{desc || type.toUpperCase()}</span>
      </span>
      <span className="act">
        <VisibilityTag visibility={resource?.visibility} />
        <span className="rd-ref-open">Open</span><ExternalLink size={14} strokeWidth={1.7} aria-hidden="true" />
      </span>
    </button>
  );
}

export function ReaderDiscussionEntry({ entry, reply = false, onOpenProfile, onReply, onBeginEdit, editing, onDelete, onReport, busy, timestamp, editedSuffix, canEdit = true, iconButtons = false, gestures = false }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const Wrapper = reply ? "article" : "div";
  // Refinement list 02 (owner, 22 Nov 2026): Reader's discussion is the same discussion as Showcase's
  // (NativeWorkDiscussion), so it gets the same change: options in the entry's ellipsis or a hold, a swipe left to
  // reply, and an edit being saved shows its new text greyed.
  if (gestures) return (
    <CommentGestureRow as={Wrapper} className={reply ? "rd-reply" : "rd-thread-content"} comment={entry} canReply={!reply && Boolean(onReply)}
      onReply={onReply} onBeginEdit={canEdit ? onBeginEdit : undefined} onDelete={onDelete} onReport={onReport} editing={editing} busy={busy}>
      <header>
        <span className="rd-comment-author">
          <span className="rd-comment-avatar" aria-hidden="true">
            <ProtectedAvatar src={typeof entry.author?.avatar === "string" ? entry.author.avatar : entry.author?.avatar?.src} alt=""
              fallback={String(entry.author?.displayName || '?').charAt(0).toUpperCase()} />
          </span>
        {entry.author?.subaccountId && onOpenProfile ? (
          <button type="button" className="rd-profile-link" onClick={() => onOpenProfile(entry.author.subaccountId)}>
            {!reply ? <User size={12} aria-hidden="true" /> : null} {entry.author.displayName}
          </button>
        ) : <span>{entry.author?.displayName || "Former member"}</span>}
        </span>
        <span>{timestamp ?? formatWorkDate(entry.createdAt)}</span>
      </header>
      <p className={entry.saving ? "is-saving" : undefined} data-role="comment-text">{commentShownText(entry)}{editedSuffix === undefined ? <EditedMark edited={entry.editedAt} /> : editedSuffix}</p>
      {!reply && onReply ? <div className="rd-comment-actions">
        <button type="button" className="rd-alink" aria-label="Reply" disabled={editing} aria-hidden={editing || undefined}
          style={editing ? { visibility: "hidden" } : undefined} onClick={() => onReply(entry)}><MessageCircle size={iconButtons ? 16 : 12} aria-hidden="true" />{!iconButtons && " Reply"}</button>
      </div> : null}
    </CommentGestureRow>
  );
  return (
    <Wrapper className={reply ? "rd-reply" : "rd-thread-content"}>
      <header>
        <span className="rd-comment-author">
          <span className="rd-comment-avatar" aria-hidden="true">
            <ProtectedAvatar src={entry.author?.avatar?.src} alt=""
              fallback={String(entry.author?.displayName || '?').charAt(0).toUpperCase()} />
          </span>
        {entry.author?.subaccountId && onOpenProfile ? (
          <button type="button" className="rd-profile-link" onClick={() => onOpenProfile(entry.author.subaccountId)}>
            {!reply ? <User size={12} aria-hidden="true" /> : null} {entry.author.displayName}
          </button>
        ) : <span>{entry.author?.displayName || "Former member"}</span>}
        </span>
        <span>{timestamp ?? formatWorkDate(entry.createdAt)}</span>
      </header>
      {/* "edited" follows the text itself, small and grey (owner, 23 Oct). */}
      <p>{entry.text}{editedSuffix === undefined ? <EditedMark edited={entry.editedAt} /> : editedSuffix}</p>
      <div className="rd-comment-actions">
        {!editing && !reply && onReply ? <button type="button" className="rd-alink" aria-label="Reply" onClick={() => onReply(entry)}><MessageCircle size={iconButtons ? 16 : 12} aria-hidden="true" />{!iconButtons && " Reply"}</button> : null}
        {!entry.canManage && !entry.pending && onReport ? <button type="button" className="rd-alink" aria-label="Report" onClick={() => onReport(entry)}>{iconButtons ? <Flag size={16} aria-hidden="true" /> : "Report"}</button> : null}
        {entry.canManage && canEdit && onBeginEdit && !editing ? <button type="button" className="rd-alink" aria-label={iconButtons ? "Edit comment" : undefined} disabled={busy} onClick={() => { setConfirmDelete(false); onBeginEdit(entry); }}>{iconButtons ? <PenLine size={16} aria-hidden="true" /> : "Edit"}</button> : null}
        {entry.canManage && onDelete && !editing ? (
          confirmDelete
            ? <><button type="button" className="rd-alink danger" disabled={busy} onClick={() => onDelete?.(entry.id)}>Confirm delete</button><button type="button" className="rd-alink" aria-label={iconButtons ? "Cancel delete" : undefined} onClick={() => setConfirmDelete(false)}>{iconButtons ? <X size={16} aria-hidden="true" /> : "Cancel"}</button></>
            : <button type="button" className="rd-alink danger" aria-label={iconButtons ? "Delete comment" : undefined} disabled={Boolean(entry.localMutation)} onClick={() => { setConfirmDelete(true); }}>{iconButtons ? <Trash2 size={16} aria-hidden="true" /> : "Delete"}</button>
        ) : null}
      </div>
    </Wrapper>
  );
}

export default function ReaderView({
  work,
  resources = [],
  resourcesLoading = false,
  onBack,
  onShare,
  onOpenResource,
  paperMode = false,
  onTogglePaper,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
  mutationPending = false,
  onOpenProfile,
  onToggleSave,
  savePending = false,
  discussion,
  backLabel = "Back to archive",
  phoneReading = false,
  verseTitle = "",
  // Release 2.2.19k (owner, C5): on a phone Focus lives in the Verse header; each new request opens it, and leaving
  // Focus returns to that header button.
  focusRequest = 0,
  focusTrigger = null,
}) {
  const bodyParas = useMemo(() => {
    const raw = String(work?.body || "").trim();
    if (!raw) return [];
    return raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  }, [work?.body]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const [focusMode, setFocusMode] = useState(false);
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const paged = !phoneReading || focusMode;
  const readingAnchor = useRef(null);
  const articleRef = useRef(null);
  const discussionRef = useRef(null);
  const bodyRef = useRef(null);
  const focusCloseRef = useRef(null);
  const focusTriggerRef = useRef(null);
  const discussTriggerRef = useRef(null);
  const changeFocus = useCallback((next) => {
    if (phoneReading) {
      const body = bodyRef.current;
      const scroller = articleRef.current?.closest('.rd-scroll');
      const edge = focusMode ? body?.getBoundingClientRect().left : scroller?.getBoundingClientRect().top;
      const paragraphs = Array.from(body?.children || []);
      readingAnchor.current = Math.max(0, paragraphs.findIndex(node => {
        const rect = node.getBoundingClientRect();
        return focusMode ? rect.right > edge + 1 : rect.bottom > edge + 1;
      }));
    }
    setFocusMode(next);
  }, [focusMode, phoneReading]);
  useDismissLayer(focusMode, () => changeFocus(false));
  const changeFocusRef = useRef(changeFocus);
  changeFocusRef.current = changeFocus;
  const handledFocusRequest = useRef(focusRequest);
  useEffect(() => {
    if (!focusRequest || focusRequest === handledFocusRequest.current) return;
    handledFocusRequest.current = focusRequest;
    if (focusTrigger?.current) focusTriggerRef.current = focusTrigger.current;
    changeFocusRef.current(true);
  }, [focusRequest, focusTrigger]);
  // Release 2.2.19k (owner, C6): the work's own counts on a phone (views, discussion, shares, saves).
  // 2.2.19n (owner, 20 Nov: N2): opening a work counts as a view, at once, wherever it is read.
  const counts = useWorkStats({ workId: work?.id, enabled: phoneReading && Boolean(work?.id), read: !workEngagement(work),
    view: work?.id ? { count: workRecipeStats("reader", work, null).viewCount, viewerViewed: viewerViewed(workEngagement(work)) } : null });
  // Paging bookkeeping that must NOT re-run effects: the settle timer and the
  // page the reader is currently resting on.
  const settleRef = useRef(0);
  const pageRef = useRef(0);
  // The gesture handlers are native, non-passive listeners bound once per body,
  // so they must not close over `pageCount` — they read it here instead.
  const pageCountRef = useRef(1);
  useEffect(() => { pageRef.current = pageIndex; }, [pageIndex]);
  useEffect(() => { pageCountRef.current = pageCount; }, [pageCount]);
  useEffect(() => { setPageIndex(0); setFocusMode(false); setDiscussionOpen(false); }, [work?.id]);

  const reducedMotion = () =>
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  // ONE page stride for every caller. The paged body is a fixed-height CSS
  // multicolumn scroller, so a page is exactly one column box plus one gap —
  // the scroller carries no inline padding of its own (the document page's
  // margins live on the `.rd-rv-page` wrapper) precisely so this stays true.
  const metrics = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return { stride: 1, count: 1, max: 0 };
    const gap = Number.parseFloat(window.getComputedStyle(body).columnGap) || 0;
    // `getBoundingClientRect().width`, NOT `clientWidth`: `clientWidth` is
    // rounded to an integer, and the sheet's own padding is a `clamp()` of a
    // viewport unit, so the column box is very often fractional. Rounding it
    // costs up to a pixel PER PAGE and accumulates — a seven-page work drifted
    // 3px off its own stride and the last pages sat visibly off-register. The
    // deck has no scrollbar gutter and the scroller carries no padding or
    // border, so the border box IS the column box, exactly.
    const width = body.getBoundingClientRect().width || body.clientWidth;
    const stride = Math.max(1, width + gap);
    const count = Math.max(1, Math.round((body.scrollWidth + gap) / stride));
    return { stride, count, max: Math.max(0, body.scrollWidth - width) };
  }, []);

  const measurePages = useCallback(() => {
    setPageCount(metrics().count);
  }, [metrics]);

  // Scroll to an EXACT page stride. Every programmatic move in the component
  // goes through here so no caller can invent its own arithmetic and land the
  // viewport between two pages.
  const scrollToPage = useCallback((next, smooth = true) => {
    const body = bodyRef.current;
    if (!body) return;
    const { stride, count, max } = metrics();
    const bounded = Math.max(0, Math.min(count - 1, Number(next) || 0));
    body.scrollTo({
      left: Math.min(max, bounded * stride),
      behavior: smooth && !reducedMotion() ? "smooth" : "auto",
    });
    setPageIndex(bounded);
  }, [metrics]);

  const goToPage = useCallback((next) => scrollToPage(next, true), [scrollToPage]);

  // The settle. Now that the deck's overflow is `hidden`, no GESTURE can leave
  // the viewport between two pages — but the offset can still drift off a stride
  // for reasons the reader never asked for: a reflow, a font swapping in late,
  // an anchor scroll from `focus()` inside the body, or a caller writing
  // `scrollLeft` directly. This quantizes any such offset back to a whole page.
  // It is idempotent — the correcting scroll fires more scroll events, but the
  // next settle already finds an exact position and does nothing, so it
  // converges rather than oscillating.
  const settleToNearestPage = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const { stride, count, max } = metrics();
    const nearest = Math.max(0, Math.min(count - 1, Math.round(body.scrollLeft / stride)));
    const exact = Math.min(max, nearest * stride);
    setPageIndex(nearest);
    if (Math.abs(body.scrollLeft - exact) > 0.5) {
      body.scrollTo({ left: exact, behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [metrics]);

  // Arming the settle on EVENT SILENCE alone is wrong: a browser that stalls
  // for longer than the debounce window mid-scroll emits no scroll event, the
  // timer fires against a position the viewport is still travelling through,
  // and the reader is yanked back to the page they just left. The window
  // therefore closes on POSITION stillness — if the offset moved while the
  // timer was pending, the gap was a stall and the settle re-arms.
  const armSettle = useCallback(() => {
    window.clearTimeout(settleRef.current);
    const armedAt = bodyRef.current ? bodyRef.current.scrollLeft : 0;
    settleRef.current = window.setTimeout(() => {
      const body = bodyRef.current;
      if (!body) return;
      if (Math.abs(body.scrollLeft - armedAt) > 0.5) { armSettle(); return; }
      settleToNearestPage();
    }, 130);
  }, [settleToNearestPage]);

  const onBodyScroll = useCallback((event) => {
    if (!paged) return;
    const body = event.currentTarget;
    const { stride, count } = metrics();
    // The indicator follows the viewport live; the snap only happens on settle.
    setPageIndex(Math.max(0, Math.min(count - 1, Math.round(body.scrollLeft / stride))));
    armSettle();
  }, [armSettle, metrics, paged]);

  useEffect(() => () => window.clearTimeout(settleRef.current), []);

  useLayoutEffect(() => {
    if (!paged) { setPageCount(1); return undefined; }
    measurePages();
    const body = bodyRef.current;
    if (!body || typeof ResizeObserver === "undefined") return undefined;
    // A reflow changes the stride, so the SAME page number now lives at a
    // different offset. Re-anchoring here is what keeps a resize from leaving
    // the reader halfway between two pages.
    const observer = new ResizeObserver(() => {
      measurePages();
      const { stride, count, max } = metrics();
      const bounded = Math.max(0, Math.min(count - 1, pageRef.current));
      const exact = Math.min(max, bounded * stride);
      if (Math.abs(body.scrollLeft - exact) > 0.5) body.scrollTo({ left: exact, behavior: "auto" });
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [bodyParas, focusMode, measurePages, metrics, paged]);

  useLayoutEffect(() => {
    if (!phoneReading || readingAnchor.current === null) return;
    const paragraph = bodyRef.current?.children[readingAnchor.current];
    if (!paragraph) return;
    if (focusMode) {
      const body = bodyRef.current;
      const offset = paragraph.getBoundingClientRect().left - body.getBoundingClientRect().left + body.scrollLeft;
      scrollToPage(Math.floor(offset / metrics().stride), false);
    } else {
      const scroller = articleRef.current?.closest('.rd-scroll');
      if (scroller) scroller.scrollTop += paragraph.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
    }
    readingAnchor.current = null;
  }, [focusMode, phoneReading, metrics, scrollToPage]);

  /** The one guard every gesture shares: is there a page in this direction? */
  const pageInDirection = useCallback((direction) => {
    const next = pageRef.current + direction;
    if (next < 0 || next > pageCountRef.current - 1) return null;
    return next;
  }, []);

  // Wheel-to-page has to be a NATIVE non-passive listener: React routes
  // `onWheel` through a passive root listener, so `preventDefault()` inside a
  // JSX handler is ignored and the vertical wheel kept scrolling the archive
  // instead of turning the page.
  //
  // One gesture turns exactly ONE page. It used to add the raw delta to
  // `scrollLeft`, which is what made the surface a free scroller: a trackpad
  // flick left the reader mid-spread until the settle timer pulled them back.
  // The cooldown is what keeps a single flick — which fires a long inertial tail
  // of events — from flipping through the whole work.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !paged) return undefined;
    let readyAt = 0;
    const onWheel = (event) => {
      if (body.scrollWidth <= body.clientWidth) return;
      const primary = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (Math.abs(primary) < 2) return;
      const next = pageInDirection(primary > 0 ? 1 : -1);
      // At either end the gesture belongs to the archive again, so it is left
      // alone rather than swallowed against a wall.
      if (next === null) return;
      event.preventDefault();
      const now = event.timeStamp || Date.now();
      if (now < readyAt) return;
      readyAt = now + 460;
      goToPage(next);
    };
    body.addEventListener("wheel", onWheel, { passive: false });
    return () => body.removeEventListener("wheel", onWheel);
  }, [bodyParas, goToPage, pageInDirection, paged]);

  // Touch: a deliberate horizontal swipe turns one page. Anything else — and in
  // particular any gesture with more vertical travel than horizontal — passes
  // straight through to the archive, which is why the listeners are passive and
  // the CSS declares `touch-action: pan-y`.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !paged) return undefined;
    let origin = null;
    const onStart = (event) => {
      origin = event.touches.length === 1
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
        : null;
    };
    const onEnd = (event) => {
      const start = origin;
      origin = null;
      const touch = event.changedTouches && event.changedTouches[0];
      if (!start || !touch || body.scrollWidth <= body.clientWidth) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy)) return;
      const next = pageInDirection(dx < 0 ? 1 : -1);
      if (next !== null) goToPage(next);
    };
    body.addEventListener("touchstart", onStart, { passive: true });
    body.addEventListener("touchend", onEnd, { passive: true });
    body.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      body.removeEventListener("touchstart", onStart);
      body.removeEventListener("touchend", onEnd);
      body.removeEventListener("touchcancel", onEnd);
    };
  }, [bodyParas, goToPage, pageInDirection, paged]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && focusMode) {
        event.preventDefault(); changeFocus(false); return;
      }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || "")) return;
      const body = bodyRef.current;
      if (!body || !paged || pageCount <= 1) return;
      // Page keys only turn pages while the reading surface is the active
      // context. Otherwise Reader would swallow Page Up / Page Down for the
      // whole document whenever a work happened to be open.
      const active = document.activeElement;
      const engaged = focusMode || body.contains(active) || articleRef.current?.contains(active);
      if (!engaged) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        if (pageIndex < pageCount - 1) { event.preventDefault(); goToPage(pageIndex + 1); }
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        if (pageIndex > 0) { event.preventDefault(); goToPage(pageIndex - 1); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, goToPage, pageCount, pageIndex, paged, changeFocus]);

  useEffect(() => {
    if (!focusMode || !articleRef.current) return undefined;
    const article = articleRef.current;
    const changed = [];
    let branch = article;
    while (branch.parentElement && branch.parentElement !== document.body) {
      for (const sibling of branch.parentElement.children) {
        if (sibling === branch || !(sibling instanceof HTMLElement)) continue;
        changed.push(sibling);
      }
      branch = branch.parentElement;
    }
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js.
    const releaseChanged = holdBackgroundInertAll(changed);
    focusCloseRef.current?.focus({ preventScroll: true });
    const trap = (event) => {
      if (event.key !== 'Tab') return;
      const targets = Array.from(article.querySelectorAll('button:not([disabled]), [tabindex="0"]'))
        .filter(node => node.getClientRects().length && !node.closest('[inert]'));
      const first = targets[0], last = targets.at(-1);
      if (event.shiftKey && (document.activeElement === first || !article.contains(document.activeElement))) {
        event.preventDefault(); last?.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus({ preventScroll: true });
      }
    };
    article.addEventListener('keydown', trap);
    return () => {
      article.removeEventListener('keydown', trap);
      releaseChanged();
      if (focusTriggerRef.current?.isConnected) focusTriggerRef.current.focus({ preventScroll: true });
    };
  }, [focusMode]);

  if (!work) return null;

  const published = formatWorkDate(work.publishedAt);
  const mins = readingMinutes(work);
    const attached = Array.isArray(resources) ? resources.filter(resource => resource?.unavailable !== true) : [];
  const filePublishedWork = bodyParas.length === 0 && attached.some((resource) =>
    ["pdf", "file", "image"].includes(resourceType(resource)));
  const presenceCopy = readerPresenceCopy(work.presence);
  const canDiscuss = Boolean(work.discussionEnabled && !work.archivedAt && discussion);
  const canSave = Boolean(onToggleSave && !work.archivedAt);

  const focusToggle = (
    <button ref={focusCloseRef} type="button" className={`rd-rv-circle${focusMode ? " on" : ""}`}
      aria-label={focusMode ? "Close focus" : "Focus"} data-role="reader-focus-toggle" aria-pressed={focusMode} onClick={(event) => {
        if (!focusMode) focusTriggerRef.current = event.currentTarget;
        changeFocus(!focusMode);
      }}>
      <BookOpen size={16} aria-hidden="true" />
    </button>
  );
  // Stage 2 (owner, 23 Oct): on a phone the work's controls share the title's
  // row. In Focus the row is the reading toolbar: Back, the title centred,
  // Focus at the end. Back from the work lives in the Verse header
  // (ReaderPhoneChrome.jsx).
  // Release 2.2.19k (owner, C3/C5/C6): the controls are the work's stats now, each with its number: views first, then
  // the discussion (only while it is on), Share (public Verses only) and Save. Focus moved up into the Verse header
  // and Ink/Paper into the work's ⋯ there.
  // 2.2.19n (N3): what other surfaces published for this work since it opened (a view, a star, a share) moves it too.
  const stats = applyPostStatsPatch(workRecipeStats("reader", work, counts.packet), counts.linked);
  const statValue = count => <span className="rd-rv-stat-value" aria-hidden="true">{compactCount(count)}</span>;
  const phoneTitleRow = (
    <div className="rd-rv-titlerow" data-focus={focusMode ? "true" : undefined}>
      {focusMode && (
        <button type="button" className="rd-rv-plainback" data-role="reader-back" aria-label="Back" onClick={() => changeFocus(false)}>
          <ChevronLeft size={26} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      <h1>{work.title}</h1>
      {!focusMode && (
        <div className="rd-rv-actions rd-rv-stats" role="group" aria-label="Work stats">
          <span className="rd-rv-stat is-view">
            <Eye size={18} aria-hidden="true" />{statValue(stats.viewCount)}<span className="rd-sr">{countPhrase(stats.viewCount, "view")}</span>
          </span>
          {canDiscuss && <button ref={discussTriggerRef} type="button" className="rd-rv-stat" aria-haspopup="dialog"
            aria-label={`Open discussion, ${countPhrase(stats.commentCount, "comment")}`} onClick={() => setDiscussionOpen(true)}>
            <MessageCircle size={18} aria-hidden="true" />{statValue(stats.commentCount)}
          </button>}
          {canShareRecipeWork(work) && onShare && <button type="button" className="rd-rv-stat" aria-label={`Share work, ${countPhrase(stats.shareCount, "share")}`}
            onClick={() => onShare(work)}>
            <Share2 size={18} aria-hidden="true" />{statValue(stats.shareCount)}
          </button>}
          {canSave && <button type="button" className={`rd-rv-stat${work.saved ? " on" : ""}`}
            aria-label={`${work.saved ? "Remove from Saved" : "Save work"}, ${countPhrase(stats.saveCount, "save")}`}
            aria-pressed={Boolean(work.saved)} aria-busy={savePending || undefined} disabled={savePending} onClick={() => onToggleSave(work)}>
            {savePending ? <Loader2 className="rd-skel-spin" size={18} aria-hidden="true" /> : <Bookmark size={18} fill={work.saved ? "currentColor" : "none"} aria-hidden="true" />}
            {statValue(stats.saveCount)}
          </button>}
        </div>
      )}
      {focusMode ? focusToggle : null}
    </div>
  );

  return (
    <article ref={articleRef} className={`rd-readerview${paperMode ? " paper" : ""}${focusMode ? " focus" : ""}`}
      data-phone-reading={phoneReading ? 'true' : undefined}
      data-role="reader-view" role={focusMode ? "dialog" : undefined} aria-modal={focusMode || undefined}
      aria-label={focusMode ? `Focused reading: ${work.title}` : undefined}>
      {/* Header row 1 — the work's identity and its controls share ONE band:
          the title block leads and the control cluster trails it. The controls
          stay FIRST in the DOM (reading order is unchanged from before; the
          visual swap is `order` on the flex row), which is also what lets Focus
          collapse this wrapper to `display: contents` and get the bar back as a
          direct, stickyable child of the scrolling layer. */}
      <div className="rd-rv-topline">
        {/* In Focus this bar becomes the layer's own safe top toolbar (sticky,
            inside the focus inset) so the exit control is reachable at every
            scroll depth rather than only at the top of the reading surface. */}
        {!phoneReading && <div className="rd-rv-bar" data-role="reader-view-bar">
          <button type="button" className="rd-rv-back" data-role="reader-back" aria-label={phoneReading ? "Back" : undefined} onClick={() => focusMode ? changeFocus(false) : onBack?.()}>
            <ChevronLeft size={15} strokeWidth={1.8} aria-hidden="true" /> {!phoneReading && backLabel}
          </button>
          <span className="sp" />
          {work.archivedAt ? <span className="rd-vis private rd-rv-archived">
            <Archive size={12} strokeWidth={1.8} aria-hidden="true" /> Archived
          </span> : null}
          {onTogglePaper && !phoneReading ? (
            <div className="rd-seg sm" role="group" aria-label="Reading mode">
              <button type="button" className={paperMode ? "" : "on"} aria-pressed={!paperMode}
                onClick={() => onTogglePaper(false)}>Ink</button>
              <button type="button" className={paperMode ? "on" : ""} aria-pressed={paperMode}
                onClick={() => onTogglePaper(true)}>Paper</button>
            </div>
          ) : null}
          <button ref={focusCloseRef} type="button" className={`rd-ghostbtn${focusMode ? " on" : ""}`}
            aria-label={focusMode ? "Close focus" : "Focus"} data-role="reader-focus-toggle" aria-pressed={focusMode} onClick={(event) => {
              if (!focusMode) focusTriggerRef.current = event.currentTarget;
              changeFocus(!focusMode);
            }}>
            <BookOpen size={phoneReading ? 18 : 14} aria-hidden="true" />{!phoneReading && (focusMode ? "Close focus" : "Focus")}
          </button>
          {onToggleSave && !work.archivedAt && !phoneReading ? (
            <button type="button" className="rd-ghostbtn" onClick={() => onToggleSave(work)}
              disabled={savePending} aria-busy={savePending || undefined}>
              {savePending ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" />
                : <Bookmark size={14} fill={work.saved ? "currentColor" : "none"} aria-hidden="true" />}
              {work.saved ? "Saved" : "Save"}
            </button>
          ) : null}
          {canShareRecipeWork(work) && onShare && !phoneReading ? (
            <button type="button" className="rd-ghostbtn" onClick={() => onShare(work)}>
              <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> Share
            </button>
          ) : null}
          {!phoneReading && onEdit && !work.archivedAt ? (
            <button type="button" className="rd-ghostbtn" onClick={() => onEdit(work)} disabled={mutationPending}>
              <PenLine size={14} strokeWidth={1.8} aria-hidden="true" /> Edit
            </button>
          ) : null}
          {!phoneReading && onArchive && !work.archivedAt ? (
            <button type="button" className="rd-ghostbtn" onClick={() => onArchive(work)}
              disabled={mutationPending} aria-busy={mutationPending || undefined}>
              {mutationPending ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : <Archive size={14} strokeWidth={1.8} aria-hidden="true" />}
              {mutationPending ? "Working…" : "Archive"}
            </button>
          ) : null}
          {!phoneReading && onRestore && work.archivedAt ? (
            <button type="button" className="rd-ghostbtn" onClick={() => onRestore(work)}
              disabled={mutationPending} aria-busy={mutationPending || undefined}>
              {mutationPending ? <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> : <RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />}
              {mutationPending ? "Working…" : "Restore"}
            </button>
          ) : null}
          {!phoneReading && onDelete ? (
            <button type="button" className="rd-ghostbtn danger" onClick={() => onDelete(work)} disabled={mutationPending}>
              <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /> Delete
            </button>
          ) : null}
        </div>}

        <header className="rd-rv-head">
          {work.topic ? <div className="topic">{work.topic}</div> : null}
          {phoneReading ? phoneTitleRow : <h1>{work.title}</h1>}
          {/* The byline rule: the work's own standfirst on the left, who and
              when on the right, sharing ONE ruled row. They were two stacked
              bands, which spent a whole row of the surface on a single line of
              13px metadata and pushed the document page that much further down.
              Both are still their own elements, so neither loses its role. */}
          <div className="rd-rv-byline">
            {work.excerpt ? <p className="deck">{work.excerpt}</p> : null}
            {/* The page controls belong on this row, not on a strip floating over
                the sheet: as a bottom-sticky footer they painted across the
                middle of the document with the rest of the page still visible
                below them, which read as a rendering fault rather than as a
                toolbar — most obviously in Focus, where the layer is taller than
                the viewport. Centred here they sit between the standfirst and
                the byline and never overlap the page at all. */}
            {paged && bodyParas.length && pageCount > 1 ? (
              <nav className="rd-page-turner" aria-label="Work pages">
                <button type="button" className="rd-btn sm" disabled={pageIndex === 0}
                  aria-label="Previous page" onClick={() => goToPage(pageIndex - 1)}>
                  <ChevronLeft size={phoneReading ? 18 : 14} aria-hidden="true" />{!phoneReading && " Previous page"}
                </button>
                <span aria-live="polite">Page {pageIndex + 1} of {pageCount}</span>
                <button type="button" className="rd-btn sm" disabled={pageIndex === pageCount - 1}
                  aria-label="Next page" onClick={() => goToPage(pageIndex + 1)}>
                  {!phoneReading && "Next page "}<ChevronRight size={phoneReading ? 18 : 14} aria-hidden="true" />
                </button>
              </nav>
            ) : null}
            <div className="rd-rv-meta">
              <span className="au">
                <BookOpen size={14} strokeWidth={1.8} aria-hidden="true" />
                {work.author?.subaccountId && onOpenProfile ? (
                  <button type="button" className="nm rd-profile-link" onClick={() => onOpenProfile(work.author.subaccountId)}>
                    {work.author?.name || "Curator"}
                  </button>
                ) : <span className="nm">{work.author?.name || "Curator"}</span>}
              </span>
              {published ? <span>{published}</span> : null}
              <span>{mins} min read</span>
              <VisibilityTag visibility={work.visibility} />
              {phoneReading && work.archivedAt ? <span className="rd-vis private"><Archive size={12} strokeWidth={1.8} aria-hidden="true" /> Archived</span> : null}
              {presenceCopy ? (
                <span className="rd-presence">
                  <Users size={13} aria-hidden="true" /> {presenceCopy}
                </span>
              ) : null}
            </div>
          </div>
        </header>
        {/* Release 2.2.19k (owner, H3): still being checked; the work updates by itself when the check finishes. */}
        {isWorkProcessing(work) ? <p className="rd-rv-processing" role="status">
          <Loader2 size={14} className="rd-skel-spin" aria-hidden="true" /> Processing
        </p> : null}
      </div>

      {/* Mode B: the post carries an abstract/summary + body-lite; the full
          paper/PDF lives in the Reference Shelf below. When there's no body
          text we still show the abstract as the article surface. */}
      {bodyParas.length ? (
        // The document page. `.rd-rv-page` is the bounded canvas and owns the
        // page margins; `.rd-rv-body` inside it is the padding-free multicolumn
        // scroller, which is what keeps one page exactly one column stride. The
        // article body is still ONE semantic element — pages are a layout of
        // this text, never a copy of it.
        <div className="rd-rv-page" data-role="reader-page">
          <div ref={bodyRef} className={`rd-rv-body${paged ? ' rd-paged' : ' rd-continuous'}`} tabIndex={0}
            aria-label="Work text" onScroll={onBodyScroll}>
            {bodyParas.map((paragraph, index) => <p key={index} data-reading-anchor={index}>{paragraph}</p>)}
          </div>
        </div>
      ) : work.excerpt ? (
        <div className="rd-rv-abstract">{work.excerpt}</div>
      ) : (
        <div className="rd-rv-body"><p>{filePublishedWork
          ? "This work was published as a file. Open the full work below."
          : "This work is a reference entry. Its sources and files are listed below."}</p></div>
      )}

      {(attached.length > 0 || resourcesLoading) ? (
        <section className="rd-rv-related" data-role="reader-view-resources">
          <div className="rd-sec"><h2>{filePublishedWork ? "Work file" : "Attached references"}</h2></div>
          {resourcesLoading && attached.length === 0 ? (
            <div className="rd-state">Loading references…</div>
          ) : (
            attached.map((r) => (
              <ResourceRow key={r.id || r.resource_id} resource={r} onOpen={onOpenResource} />
            ))
          )}
        </section>
      ) : null}

      {work.sourceLabel ? (
        <div className="rd-rv-source">
          <Quote size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{work.sourceLabel}</span>
        </div>
      ) : null}

      {canDiscuss && !phoneReading ? (
        <div ref={discussionRef} tabIndex={-1} className="rd-discussion-destination"><NativeWorkDiscussion coordinate={{ ...discussion, commentCount: stats.commentCount }} renderComment={(entry, props) => (
          <ReaderDiscussionEntry entry={entry} reply={Boolean(entry.parentId)} onOpenProfile={onOpenProfile} {...props} gestures />
        )} /></div>
      ) : null}
      {/* Stage 2 (owner, 23 Oct): on a phone the discussion board is Main's
          half-height discussion sheet, which pulls up to full height, painted
          with this Verse's colours. It stays mounted with the work, so its
          entries are already there when it opens. */}
      {canDiscuss && phoneReading ? <NativeWorkDiscussion iconButtons coordinate={{ ...discussion, commentCount: stats.commentCount }}
        sheet={{ open: discussionOpen, onClose: () => setDiscussionOpen(false), returnFocus: () => discussTriggerRef.current, verseTitle }}
        renderComment={(entry, props) => (
          <ReaderDiscussionEntry iconButtons entry={entry} reply={Boolean(entry.parentId)} onOpenProfile={onOpenProfile} {...props} gestures />
        )} /> : null}
    </article>
  );
}

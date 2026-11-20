import { isLocalPostId } from '../postIdentity.js';
import useAuthoredPosts from '../useAuthoredPosts.js';
import ImageSaveAction from '../../components/media/ImageSaveAction.jsx';
import PostViewerImage from '../../components/media/PostViewerImage.jsx';
import useDismissLayer from '../../platform/useDismissLayer.js';
import { useSwipeBack } from '../../main/mobile/swipeGestures.js';
import usePostFocusTransitions from './usePostFocusTransitions.js';
import useBodyScrollLock from '../../main/mobile/useBodyScrollLock.js';
import useModalFocus from '../../main/mobile/useModalFocus.js';
import { observeVersePosts, versePostStamp, withVersePostCounts } from "../versePostCountClient.js";
import usePostEngagement from "../usePostEngagement.js";
import LikeBurst from "../../components/engagement/LikeBurst.jsx";
import { useDoubleTapAction } from "../../utils/useDoubleTapAction.js";
import { AuthContext } from "../../authContext.js";
import { normalizeAvatarSource } from "../../main/utils/profileDefaults.js";
import { confirmRora } from "../../platform/confirmRora.js";
import { legacyComposerAction } from "../../platform/legacyVerseComments.js";
import useLegacyVerseComments from "../../platform/useLegacyVerseComments.js";
import HeldComments from "../../components/discussion/HeldComments.jsx";
import { adjustBoardItemCount, boardCountLabel, boardItemCount, preserveBoardCount } from "../boardCounts.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import "./aestheticEngagement.css";
import { PostImage, PostVideo, PostEmptyMedia } from "../../main/feed/PostMedia.jsx";
import { postMediaView } from "../../main/contracts/postAdmission.js";
import VersePostNotice from "../VersePostNotice.jsx";
import { canonicalAestheticPostId, curatedPostCredit } from './curatedPosts.js';
import { CuratedPostInfo } from './CuratedPostCredit.jsx';
import ReportUserModal from '../../main/moderation/ReportUserModal.jsx';
import '../../main/moderation/moderation.css';
// AESTHETIC PHONE — Phase 3 full-screen Post Focus surface.
// Blueprint: docs/parking3.md §AUTHORITATIVE BLUEPRINT REQUIREMENTS FOR POST FOCUS.
// Owner: Verse runtime. Mounts ONLY inside the Aesthetic phone shell;
// does not import Main chrome, the Main dock, MainContext, or the
// tablet Aesthetic blocks. The desktop / tablet center-region
// `postFocusBlock.jsx` is untouched — this is a distinct phone surface
// hosted by AestheticPhoneShell when routeState.postFocus or the
// `/verse/<verse>/feed/item?postId=…` URL is active.
//
// Sub-states (all rendered by this single component to keep the file
// phone-scoped and avoid global helpers):
//   - normal post focus (full-screen, media hero ~52% viewport)
//   - immersive media viewer (hides metadata for media-only zoom)
//   - comments bottom sheet (keyboard-safe, internal scroll)
//   - save-to-board bottom sheet
//   - post actions sheet (more menu)
//
// Endpoints reused (no backend / payload changes):
//   - GET  /verses/feed/item
//   - POST /verses/feed/event           (open / view events)
//   - POST /verses/posts/:id/like
//   - GET  /verses/posts/:id/comments
//   - POST /verses/posts/:id/comments
//   - GET  /verses/boards/my-saves
//   - GET  /verses/boards
//   - POST /verses/boards/:id/items
//   - DELETE /verses/boards/:id/items
//
// CSS lives in verse-aesthetic-phone.css, all selectors scoped under
//   .rora-verse-runtime.is-phone[data-archetype="aesthetic"]
// Same z-layer tokens from Phase 1 are reused (full-screen route = 50,
// backdrop = 40, sheet = 45).

import {
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Send,
  Share2,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Star,
  Lock,
  EyeOff,
  Flag,
  Info,
  Edit3,
  Link as LinkIcon,
  ScrollText,
  Sparkles,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../axios.jsx";
import {
  getPacketAuthorUsername,
  getPacketLikedByMe,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketSubaccountId,
} from "../../main/contracts/contentPacket.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { shareAvailable } from "../../main/feed/recipeStats.js";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { authoredPosts } from '../authoredPosts.js';

const FEED_ITEM_ENDPOINT = "/verses/feed/item";
const FEED_EVENT_ENDPOINT = "/verses/feed/event";
const FEED_SEED_EVENT_ENDPOINT = "/verses/feed/seed-event";
const BASE_URL = import.meta.env.VITE_API_BASE_URL;
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";

function asText(value) {
  return String(value || "").trim();
}

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (!baseUrl) return value;
  if (value.startsWith("/")) return `${baseUrl}${value}`;
  return `${baseUrl}/${value}`;
}

function isSeedAssetLikePost(post) {
  if (!post || typeof post !== "object") return false;
  if (canonicalAestheticPostId(post.id)) return false;
  return (
    asText(post?.contentOrigin || post?.content_origin).toLowerCase() === SEED_ASSET_CONTENT_ORIGIN
    || asText(post?.postType || post?.post_type).toLowerCase() === "editorial_seed"
    || /^seed:/i.test(asText(post?.id))
    || Boolean(post?.seedAssetId || post?.seed_asset_id)
  );
}

function extractSeedAssetId(post) {
  if (!post || typeof post !== "object") return null;
  const candidate = post.seedAssetId || post.seed_asset_id || null;
  if (candidate) return asText(candidate);
  const id = asText(post.id);
  const match = id.match(/^seed:(.+)$/i);
  return match ? match[1] : null;
}

function extractHashtags(post) {
  if (!post) return [];
  if (Array.isArray(post.hashtags)) return post.hashtags.map(asText).filter(Boolean);
  if (typeof post.hashtags === "string") {
    return post.hashtags.split(",").map(asText).filter(Boolean);
  }
  if (Array.isArray(post.vibeTags)) return post.vibeTags.map(asText).filter(Boolean);
  return [];
}

function prettyTagLabel(value) {
  const s = String(value ?? "").trim().replace(/^#/, "");
  if (!s) return "";
  return s
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

const BREAKDOWN_MOTIF_STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "of", "to", "in", "on", "at", "by",
  "for", "with", "from", "into", "onto", "as", "is", "are", "was", "were",
  "be", "been", "being", "this", "that", "these", "those", "it", "its",
  "their", "your", "my", "our", "his", "her", "up", "out", "over", "under",
  "then", "than", "so", "very", "just", "really", "you", "we", "they",
  "posing", "poses", "posed", "holding", "holds", "showcasing", "showcase",
  "featuring", "features", "wearing", "wears", "standing", "sitting",
  "looking", "showing", "shows",
]);

function normalizeBreakTag(value) {
  return String(value ?? "").trim().replace(/^#/, "").toLowerCase();
}

function isUsefulBreakTag(value) {
  const tag = normalizeBreakTag(value);
  return tag.length > 1 && !BREAKDOWN_MOTIF_STOPWORDS.has(tag);
}

// Shape the post breakdown (AI-assisted in the future, rules-based today) into
// a view model for the mobile insight sheet. Mirrors the desktop breakdown
// panel, falling back to the post's own hashtags when the API has no payload.
function buildBreakdownView(breakdown, post) {
  const fromTags = extractHashtags(post)
    .map((t) => String(t).replace(/^#/, "").trim())
    .filter(isUsefulBreakTag);
  const fallbackMotifs = fromTags.slice(0, 6).map((id) => ({ id, label: prettyTagLabel(id) }));
  const raw = breakdown && typeof breakdown === "object" ? breakdown : null;

  const motifsRaw = Array.isArray(raw?.motifs) && raw.motifs.length ? raw.motifs : null;
  const motifs = (motifsRaw
    ? motifsRaw.map((m) =>
        typeof m === "string"
          ? { id: m, label: prettyTagLabel(m) }
          : { id: asText(m?.id || m?.label), label: asText(m?.label) || prettyTagLabel(m?.id) }
      )
    : fallbackMotifs
  )
    .filter((m) => m.label)
    .slice(0, 6);

  const boardMatches = (Array.isArray(raw?.boardMatches) ? raw.boardMatches : [])
    .map((b) => {
      if (!b || typeof b !== "object") return null;
      const label = asText(b.label || b.name || prettyTagLabel(b.id));
      if (!label) return null;
      const rawC = Number(b.confidence ?? b.score ?? b.similarity);
      const confidence = Number.isFinite(rawC)
        ? rawC <= 1
          ? Math.round(rawC * 100)
          : Math.round(rawC)
        : null;
      return { label, confidence, reason: asText(b.reason) };
    })
    .filter(Boolean)
    .slice(0, 5);

  const suggestions = (Array.isArray(raw?.suggestions) ? raw.suggestions : [])
    .map((s) => asText(s))
    .filter(Boolean)
    .slice(0, 4);

  const summary =
    asText(raw?.summary) ||
    (fallbackMotifs[0]
      ? `Going by its tags, this leans toward ${fallbackMotifs[0].label}.`
      : "Save this post to a board to start shaping better matches.");

  return {
    title: asText(raw?.title) || "What's going on here",
    summary,
    motifs,
    boardMatches,
    suggestions: suggestions.length
      ? suggestions
      : [
          "Save this to a board so your profile can learn from it.",
          "Add 1-2 descriptive hashtags on future posts for stronger matching.",
        ],
    clipEnabled: raw?.clipEnabled === true,
  };
}

function extractMedia(post) {
  const out = [];
  if (!post) return out;
  const push = (entry) => {
    if (!entry) return;
    if (typeof entry === "string") {
      out.push({ url: entry, type: "image" });
      return;
    }
    const url = entry.url || entry.src || entry.media_url || entry.imageUrl || entry.image_url;
    if (!url) return;
    const type = asText(entry.type || entry.media_type) || "image";
    out.push({ url, type });
  };

  const media = post.media;
  if (Array.isArray(media)) media.forEach(push);
  else if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media);
      if (Array.isArray(parsed)) parsed.forEach(push);
      else if (parsed && typeof parsed === "object") push(parsed);
      else push({ url: media });
    } catch {
      push({ url: media });
    }
  } else if (media && typeof media === "object") {
    if (Array.isArray(media.items)) media.items.forEach(push);
    else push(media);
  }

  if (!out.length) {
    const fallback =
      post.coverUrl || post.cover_url || post.imageUrl || post.image_url || post.thumbUrl || post.thumb_url || null;
    if (fallback) push({ url: fallback });
  }
  return out.filter((entry) => entry?.url);
}

function normalizePost(rawPost, fallbackId) {
  // A legacy seed is resolved by the focus read before actions are enabled.
  if (rawPost && !canonicalAestheticPostId(rawPost.id) && !isLocalPostId(rawPost.id)) return null;
  if (!rawPost) {
    return fallbackId
      ? {
          id: fallbackId,
          text: "",
          author: { username: "rora", displayName: "Rora", pfp: null },
          media: [],
          hashtags: [],
          likeCount: 0,
          commentCount: 0,
          saveCount: 0,
          viewCount: 0,
          likedByMe: false,
          isSeedAsset: /^seed:/i.test(String(fallbackId)),
          seedAssetId: null,
          createdAt: null,
          verseSubaccountId: null,
          isOwner: false,
        }
      : null;
  }
  const seedAsset = isSeedAssetLikePost(rawPost);
  const counts = seedAsset ? null : getPacketMetricCounts(rawPost);
  const author = rawPost.author || rawPost.user || rawPost.user_profile || {};
  const username = seedAsset
    ? asText(author.username || rawPost.displayUsername || "rora")
    : getPacketAuthorUsername(rawPost, author);
  const displayName = asText(author.displayName || author.name || rawPost.displayName);
  const pfp = author.pfp || author.profile_picture || rawPost.pfp || null;

  return {
    id: asText(rawPost.id) || fallbackId || null,
    text: seedAsset
      ? asText(rawPost.text || rawPost.caption_raw || rawPost.captionRaw || rawPost.caption)
      : getPacketPostText(rawPost),
    author: {
      id: author.id || author.subAccId || null,
      username: username.replace(/^@+/, "") || "anon",
      displayName: displayName || (username ? `@${username}` : "User"),
      pfp,
    },
    media: extractMedia(rawPost),
    hashtags: extractHashtags(rawPost),
    likeCount: Number(seedAsset ? rawPost.likeCount ?? rawPost.like_count : counts?.likes) || 0,
    commentCount: Number(seedAsset ? rawPost.commentCount ?? rawPost.comment_count : counts?.comments) || 0,
    saveCount: Number(seedAsset ? rawPost.saveCount ?? rawPost.save_count : counts?.saves) || 0,
    viewCount: Number(seedAsset ? rawPost.viewCount ?? rawPost.view_count : counts?.views) || 0,
    likedByMe: Boolean(seedAsset ? rawPost.likedByMe : getPacketLikedByMe(rawPost)),
    isSeedAsset: seedAsset,
    seedAssetId: seedAsset ? extractSeedAssetId(rawPost) : null,
    createdAt: rawPost.createdAt || rawPost.created_at || null,
    verseSubaccountId: seedAsset ? null : getPacketSubaccountId(rawPost, author),
    isOwner: Boolean(rawPost.isOwner),
    moderation: rawPost.moderation || rawPost._moderation,
    raw: rawPost,
  };
}

function clampCarouselIndex(index, itemCount) {
  return Math.max(0, Math.min(Math.max(0, itemCount - 1), Number(index) || 0));
}

function getObservedCarouselIndex(node, itemCount) {
  if (!node || itemCount <= 0) return 0;
  const width = node.clientWidth || 1;
  return clampCarouselIndex(Math.round(node.scrollLeft / width), itemCount);
}

function carouselScrollBehavior() {
  if (typeof window === "undefined") return "auto";
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth";
}

export default function AestheticPhonePostFocus({ postId: requestedPostId, verseType: verseTypeProp, initialPost = null, arrival = false }) {
  const { emitIntent, routeState, setRouteState, userSubAccount, rawPayload } = useVerse();
  const runtime = useVerseRuntime();
  // Release 2.2.19k (owner, E15): a post of an invite-only Verse cannot be shared, so it shows no Share.
  const canShare = shareAvailable(rawPayload?.verse);
  const verseId = runtime.verseId;
  const verseType =
    normalizeVerseAvailabilityKey(verseTypeProp || routeState?.postFocus?.verseType || runtime.verseType) || "aesthetics";
  const currentUserSubAccId = userSubAccount?.id || runtime.subaccountId || null;
  const ownPosts = useAuthoredPosts({ account: runtime.userId, verseId, persona: currentUserSubAccId }, []);
  const ownPost = isLocalPostId(requestedPostId) ? ownPosts.find(item => item.composerOperationId === requestedPostId.slice(6)) : null;
  const postId = ownPost?.id || requestedPostId;
  const localPost = isLocalPostId(postId);

  // A direct link has an ID but no post yet. Keep it empty until fetched so
  // loading and genuine unavailable errors are not hidden by a placeholder.
  const [post, setPost] = useState(() => initialPost ? normalizePost(initialPost, postId) : null);
  useEffect(() => { if (ownPost) setPost(normalizePost(ownPost, ownPost.id)); }, [ownPost]);
  // 2.2.17 item 3: like/comment/save state shared with the feed and profile.
  const account = useContext(AuthContext)?.user?.id;
  const accountRef = useRef(account);
  accountRef.current = account;
  const engagement = usePostEngagement(post, { verseType, verseId });
  const [likeBurst, setLikeBurst] = useState(0);
  const [likePulse, setLikePulse] = useState(0);
  const [related, setRelated] = useState([]);
  const [breakdown, setBreakdown] = useState(null);
  const [loading, setLoading] = useState(!initialPost || !canonicalAestheticPostId(initialPost.id));
  const [error, setError] = useState("");
  const [activeMedia, setActiveMedia] = useState(0);
  const [activeSheet, setActiveSheet] = useState(() => {
    const focus = routeState?.postFocus;
    return String(focus?.postId) === String(postId) && ['comments', 'save', 'actions'].includes(focus?.initialSheet)
      ? focus.initialSheet : null;
  }); // 'comments' | 'save' | 'actions' | 'breakdown' | null
  const [presentSheet, setPresentSheet] = useState(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerPresent, setViewerPresent] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const viewedRef = useRef(false);
  const rootRef = useRef(null);
  const galleryRef = useRef(null);
  const activeMediaRef = useRef(0);
  const galleryTargetRef = useRef(null);
  const gallerySettleTimerRef = useRef(0);
  const viewerWasOpenRef = useRef(false);
  const mediaItems = post?.media || [];
  // PS-UX-ANDROID-475: a post written without media is text-only, not broken.
  // "Media unavailable" stays for media that was attached and cannot show.
  const mediaPolicy = postMediaView(post);
  const textOnly = !mediaItems.length && !mediaPolicy.unavailable && !mediaPolicy.loadingOnError;
  const isSeedAsset = Boolean(post?.isSeedAsset);
  const postUnavailable = postMediaView(post).unavailable;
  useEffect(() => {
    if (!postUnavailable) return;
    // Unmount bytes and sheets immediately; their discussion store retains drafts.
    setViewerOpen(false);
    setViewerPresent(false);
    setActiveSheet(null);
    setPresentSheet(null);
  }, [postUnavailable]);

  // Keep a closing sheet mounted long enough for the shared primitive's exit
  // state. A direct actions -> save handoff swaps immediately instead of
  // leaving two interactive sheets in the stack.
  useEffect(() => {
    let timer = 0;
    if (activeSheet) {
      setPresentSheet(activeSheet);
    } else if (presentSheet) {
      timer = window.setTimeout(() => setPresentSheet(null), 220);
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [activeSheet, presentSheet]);

  useEffect(() => {
    let timer = 0;
    if (viewerOpen) {
      setViewerPresent(true);
    } else if (viewerPresent) {
      const exitDuration = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? 0 : 180;
      timer = window.setTimeout(() => setViewerPresent(false), exitDuration);
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [viewerOpen, viewerPresent]);

  useEffect(() => {
    viewedRef.current = false;
    activeMediaRef.current = 0;
    galleryTargetRef.current = null;
    if (gallerySettleTimerRef.current) {
      window.clearTimeout(gallerySettleTimerRef.current);
      gallerySettleTimerRef.current = 0;
    }
    setActiveMedia(0);
    const root = rootRef.current;
    if (root) {
      try {
        root.scrollTo({ top: 0, left: 0, behavior: "auto" });
      } catch {
        root.scrollTop = 0;
      }
    }
    const node = galleryRef.current;
    if (node) node.scrollLeft = 0;
  }, [postId]);

  useEffect(() => () => {
    if (gallerySettleTimerRef.current) window.clearTimeout(gallerySettleTimerRef.current);
  }, []);

  // Fetch full post + related on mount / postId change. Skip when the
  // caller already passed a normalized post object that has media
  // resolved AND the request was already made.
  useEffect(() => {
    if (!postId || isLocalPostId(postId)) return;
    let cancelled = false;

    // If post was prefetched and has stable id matching, still fetch to
    // freshen counts and related — but don't show the loader.
    const initialMatch = initialPost && canonicalAestheticPostId(initialPost.id) && asText(initialPost.id) === asText(postId);
    if (!initialMatch) setLoading(true);
    setError("");

    (async () => {
      try {
        const stamp = versePostStamp(accountRef.current);
        const res = await axios.get(FEED_ITEM_ENDPOINT, {
          params: { verseType, verseId, postId, relatedLimit: 12 },
        });
        if (cancelled) return;
        const data = res.data || {};
        const payloadPost =
          data.post || data.item?.post || data.item || data;
        const next = normalizePost(payloadPost, postId);
        if (!next) throw new Error('Curated item not available');
        // The fresh read replaces older counts and liked state everywhere.
        observeVersePosts(accountRef.current, [{ id: next.id, raw: payloadPost }], stamp);
        if (next) {
          // Keep any hashtags we already had (e.g. from the feed-list payload
          // that opened this post) if the fresh fetch came back without them,
          // so the tag chips never flash in and disappear.
          setPost((prev) =>
            next.hashtags?.length || !prev?.hashtags?.length
              ? next
              : { ...next, hashtags: prev.hashtags }
          );
        }
        const relatedList = Array.isArray(data.related) ? data.related : [];
        setRelated(relatedList);
        setBreakdown(data.breakdown || null);
      } catch (err) {
        if (cancelled) return;
        // Broken/legacy media must keep the post openable — preserve
        // initial post if we had one, otherwise surface an error.
        if (!initialMatch) {
          setError(err?.response?.data?.error || "Could not load this post.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [postId, verseId, verseType, initialPost]);

  // Whether this post is on one of the viewer's boards (filled bookmark).
  useEffect(() => {
    if (!canonicalAestheticPostId(postId) || account == null) return undefined;
    let cancelled = false;
    const stamp = versePostStamp(account);
    axios.get("/verses/boards/my-saves", { params: { verseType, verseId, postId } })
      .then((res) => {
        const ids = res?.data?.boardIds;
        if (!cancelled && Array.isArray(ids)) observeVersePosts(account, [{ id: postId, raw: { savedByMe: ids.length > 0 } }], stamp);
      })
      .catch(() => { /* the bookmark stays unfilled; the save sheet reads it again */ });
    return () => { cancelled = true; };
  }, [account, postId, verseId, verseType]);

  // Fire once after the focus read supplies a canonical post, including a
  // legacy seed link. Never send a seed ID to a post event endpoint.
  useEffect(() => {
    if (!canonicalAestheticPostId(post?.id) || viewedRef.current) return;
    viewedRef.current = true;
    axios
      .post(FEED_EVENT_ENDPOINT, {
        verseType,
        verseId,
        postId: post.id,
        eventType: "view",
      })
      .catch(() => {});
  }, [post?.id, verseId, verseType]);

  // Keyboard-safe sheets: read `--mobile-keyboard-inset` published by
  // the runtime hook so the comments composer can lift above the OS
  // keyboard and the tab bar hides cleanly.
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return undefined;
    const sync = () => {
      const root = document.querySelector(
        '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]'
      );
      if (!root) return;
      const raw = getComputedStyle(root).getPropertyValue("--mobile-keyboard-inset");
      const inset = Number.parseInt(String(raw || "").trim(), 10) || 0;
      setKeyboardOpen(inset > 80);
    };
    sync();
    window.visualViewport.addEventListener("resize", sync);
    return () => window.visualViewport.removeEventListener("resize", sync);
  }, []);

  // Escape / browser back unwinds the top layer first: any open sheet
  // → immersive viewer → post focus itself. Browser back from the
  // /feed/item URL itself is owned by React Router — the shell
  // unmounts when the URL no longer matches. This keyboard handler
  // is the desktop-class fallback (also reached when a hardware back
  // dispatches Escape on some Android shells).
  // Release 2.2.17 (owner item 5): Back slides the post away; a pull down from its top closes the whole chain.
  const { closeBack } = usePostFocusTransitions({
    rootRef,
    pullEnabled: !viewerPresent && !activeSheet && !keyboardOpen,
    onBack: () => emitIntent({ type: "CLOSE_POST_FOCUS", from: "AestheticPhonePostFocus" }),
    onDismissStack: () => emitIntent({
      type: "CLOSE_POST_FOCUS",
      from: "AestheticPhonePostFocus",
      payload: { ignorePFReturnTo: true },
    }),
  });

  const handleBack = useCallback(() => {
    if (activeSheet) {
      setActiveSheet(null);
      return;
    }
    if (viewerPresent) {
      setViewerOpen(false);
      return;
    }
    closeBack();
  }, [activeSheet, closeBack, viewerPresent]);

  // Release 2.2.17 (owner item 5): Android Back closes the post in one press, with the slide. The post had no
  // place on the native back stack, so Back fell through to browser history, where the Aesthetic back guard's
  // same-URL entry absorbed the first press. Its sheets and image viewer register after it and close first.
  useDismissLayer(true, handleBack);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      handleBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleBack]);

  // We intentionally DO NOT touch the shell's `.av-phone-content`
  // overflow here. Forcing overflow:hidden on a scroll container
  // resets its scrollTop in most engines, which destroys the Phase 3
  // "feed scroll position survives close" contract. The full-screen
  // route layer is `position: fixed; inset: 0` so the feed is fully
  // covered and cannot receive pointer events; scroll lock is unneeded.

  const commitActiveMedia = useCallback((nextIndex) => {
    const next = clampCarouselIndex(nextIndex, mediaItems.length);
    activeMediaRef.current = next;
    setActiveMedia((previous) => (previous === next ? previous : next));
  }, [mediaItems.length]);

  // The target requested by an arrow/dot is intentionally separate from the
  // index observed while smooth scrolling. Otherwise intermediate `scroll`
  // events overwrite state and a rapid second arrow press targets the same
  // slide (the source of the old "press twice" behavior).
  useEffect(() => {
    const node = galleryRef.current;
    if (!node || mediaItems.length <= 1) return undefined;

    const settle = () => {
      if (gallerySettleTimerRef.current) {
        window.clearTimeout(gallerySettleTimerRef.current);
        gallerySettleTimerRef.current = 0;
      }
      const observed = getObservedCarouselIndex(node, mediaItems.length);
      galleryTargetRef.current = null;
      commitActiveMedia(observed);
    };

    const onScroll = () => {
      const requested = galleryTargetRef.current;
      if (requested == null) {
        commitActiveMedia(getObservedCarouselIndex(node, mediaItems.length));
      } else {
        const requestedLeft = requested * (node.clientWidth || 1);
        if (Math.abs(node.scrollLeft - requestedLeft) <= 1) {
          settle();
          return;
        }
      }
      if (gallerySettleTimerRef.current) window.clearTimeout(gallerySettleTimerRef.current);
      gallerySettleTimerRef.current = window.setTimeout(settle, 120);
    };

    node.addEventListener("scroll", onScroll, { passive: true });
    node.addEventListener("scrollend", settle);
    return () => {
      node.removeEventListener("scroll", onScroll);
      node.removeEventListener("scrollend", settle);
      if (gallerySettleTimerRef.current) {
        window.clearTimeout(gallerySettleTimerRef.current);
        gallerySettleTimerRef.current = 0;
      }
    };
  }, [commitActiveMedia, mediaItems.length]);

  const goMediaTo = useCallback(
    (requestedIndex, behavior = carouselScrollBehavior()) => {
      const node = galleryRef.current;
      if (!node || mediaItems.length <= 1) return;
      const next = clampCarouselIndex(requestedIndex, mediaItems.length);
      galleryTargetRef.current = next;
      commitActiveMedia(next);
      const width = node.clientWidth || 1;
      try {
        node.scrollTo({ left: next * width, behavior });
      } catch {
        node.scrollLeft = next * width;
      }
    },
    [commitActiveMedia, mediaItems.length]
  );

  const goMedia = useCallback(
    (delta) => {
      const base = galleryTargetRef.current ?? activeMediaRef.current;
      goMediaTo(base + delta);
    },
    [goMediaTo]
  );

  // If the immersive viewer changed slides, bring the hero strip to the same
  // settled item before revealing it again. This avoids the old counter/media
  // mismatch after closing the viewer.
  useEffect(() => {
    const wasOpen = viewerWasOpenRef.current;
    viewerWasOpenRef.current = viewerOpen;
    if (!wasOpen || viewerOpen) return undefined;
    const frame = window.requestAnimationFrame(() => {
      goMediaTo(activeMediaRef.current, "auto");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [goMediaTo, viewerOpen]);

  // 2.2.17 item 3: instant like with retraction on failure (usePostEngagement),
  // double-tap on the media likes (never unlikes) with a heart burst.
  const canEngage = !localPost && Boolean(canonicalAestheticPostId(post?.id));
  const { liked, toggleLike: toggleEngagementLike } = engagement;
  const toggleLike = useCallback(() => {
    if (!canEngage) return;
    if (!liked) setLikePulse((value) => value + 1);
    void toggleEngagementLike();
  }, [canEngage, liked, toggleEngagementLike]);
  const likeFromMedia = useCallback(() => {
    if (!canEngage) return;
    setLikeBurst((value) => value + 1);
    if (liked) return;
    setLikePulse((value) => value + 1);
    void toggleEngagementLike(true);
  }, [canEngage, liked, toggleEngagementLike]);
  const mediaTap = useDoubleTapAction({
    enabled: canEngage,
    onDoubleTap: likeFromMedia,
    onSingleTap: () => setViewerOpen(true),
  });

  const handleShare = useCallback(() => {
    if (!post?.id || isLocalPostId(post.id)) return;
    emitIntent({
      type: "SHARE_POST",
      from: "AestheticPhonePostFocus",
      payload: { postId: post.id, post: post.raw || post, verseType },
    });
  }, [emitIntent, post, verseType]);

  // Author byline → aesthetic profile.
  const authorSubAccId = post?.verseSubaccountId || post?.author?.id || null;
  const openAuthorProfile = useCallback(() => {
    if (!authorSubAccId) return;
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticPhonePostFocus",
      payload: { subAccId: authorSubAccId, tab: "posts" },
    });
  }, [authorSubAccId, emitIntent]);

  const handleOpenRelated = useCallback(
    (item) => {
      const id = asText(item?.id || item?.postId || item?.post_id);
      if (!id) return;
      emitIntent({
        type: "OPEN_POST_FOCUS",
        from: "AestheticPhonePostFocus",
        payload: { postId: id, verseType, post: item },
        meta: { source: "phone_post_focus_related" },
      });
    },
    [emitIntent, verseType]
  );

  const handleHide = useCallback(async () => {
    if (!post?.id || isLocalPostId(post.id)) return;
    setActiveSheet(null);
    try {
      if (post.isSeedAsset && post.seedAssetId) {
        await axios.post(FEED_SEED_EVENT_ENDPOINT, {
          verseType,
          verseId,
          assetId: post.seedAssetId,
          eventType: "hide",
          metadata: { surface: "phone_post_focus_actions" },
        });
      } else {
        await axios.post(FEED_EVENT_ENDPOINT, {
          verseType,
          verseId,
          postId: post.id,
          eventType: "hide",
        });
      }
    } catch {
      /* hide is best-effort — closing returns to feed regardless */
    }
    emitIntent({ type: "CLOSE_POST_FOCUS", from: "AestheticPhonePostFocus" });
  }, [emitIntent, post, verseId, verseType]);

  const handleDelete = useCallback(async () => {
    if (!post?.id || isLocalPostId(post.id) || post.isSeedAsset) return;
    try {
      await axios.delete(`/verses/aesthetic/posts/${encodeURIComponent(post.id)}`, {
        params: { verseType, verseId },
      });
      authoredPosts.forget({ account: runtime.userId, verseId, persona: runtime.subaccountId }, post.id);
      toast.success("Post removed");
      setActiveSheet(null);
      emitIntent({
        type: "POST_CREATED",
        from: "AestheticPhonePostFocus",
        payload: { postId: post.id, mode: "delete" },
        meta: { source: "phone_post_focus_actions" },
      });
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not remove this post.");
    }
  }, [emitIntent, post, verseId, verseType, runtime.userId, runtime.subaccountId]);

  const handleCopyLink = useCallback(() => {
    if (typeof navigator === "undefined" || !post?.id || isLocalPostId(post.id)) return;
    const link = `${window.location.origin}/verse/${verseType}/feed/item?postId=${encodeURIComponent(post.id)}`;
    try {
      navigator.clipboard?.writeText(link);
    } catch {
      /* ignore copy failures — best effort UX */
    }
    setActiveSheet(null);
  }, [post?.id, verseType]);

  const handleReport = useCallback(() => {
    if (!post?.id || isLocalPostId(post.id)) return;
    if (post.raw?.curation?.contract === 'seed_curation_v1') {
      setActiveSheet('report');
      return;
    }
    emitIntent({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "AestheticPhonePostFocus",
      payload: {
        target_type: "post",
        // The post id is the report subject (validated + stored server-side).
        // Don't pass reported_user_id here — the verse subaccount id is not a
        // user id, and the post branch keys off post_id, not the author.
        post_id: post.id,
        contextLabel: "Aesthetic Verse · post",
      },
    });
    setActiveSheet(null);
  }, [emitIntent, post]);

  // Tapping a hashtag seeds the feed with that tag and returns to it — the
  // same SET_FEED_SEED path Explore uses, so the chips are a real discovery
  // affordance rather than decoration.
  const handleTagPress = useCallback(
    (tag) => {
      const clean = String(tag || "").replace(/^#/, "").trim();
      if (!clean) return;
      const seed = {
        kind: "search",
        title: `#${clean}`,
        seedId: null,
        seedText: clean,
        seedTags: [clean],
        seedVec: null,
      };
      emitIntent({
        type: "SET_FEED_SEED",
        from: "AestheticPhonePostFocus",
        payload: { seed },
        meta: { source: "phone_post_focus_tag" },
      });
      emitIntent({
        type: "CLOSE_POST_FOCUS",
        from: "AestheticPhonePostFocus",
        payload: { forcePhoneTab: "feed", ignorePFReturnTo: true },
      });
    },
    [emitIntent]
  );

  const isOwnerOfPost = useMemo(() => {
    if (!post?.verseSubaccountId || !currentUserSubAccId) return false;
    return String(post.verseSubaccountId) === String(currentUserSubAccId);
  }, [post?.verseSubaccountId, currentUserSubAccId]);

  // Avoid double-fetching related when the parent fed us payload data.
  const relatedItems = useMemo(() => {
    if (!Array.isArray(related)) return [];
    return related.filter((entry) => entry && (entry.id || entry.postId));
  }, [related]);

  const breakdownData = useMemo(
    () => buildBreakdownView(breakdown, post),
    [breakdown, post]
  );

  // The back button slides the post away (closeBack); an edge swipe has already moved it off, so it only closes.
  const onCloseRequest = closeBack;
  const onSwipedBack = useCallback(() => {
    emitIntent({ type: "CLOSE_POST_FOCUS", from: "AestheticPhonePostFocus" });
  }, [emitIntent]);

  useSwipeBack({
    enabled: !viewerPresent && !activeSheet,
    element: rootRef,
    onBack: onSwipedBack,
    ignore: '.av-phone-postFocus__gallery, button, a',
  });

  if (postUnavailable) return (
    <section ref={rootRef} className="av-phone-postFocus" data-role="phone-post-focus" data-post-id={postId || ""} style={{ paddingTop: "calc(60px + var(--av-safe-top, 0px))" }}>
      <button type="button" className="av-phone-postFocus__floatBtn av-phone-postFocus__floatBtn--back"
        aria-label="Close post" onClick={onCloseRequest} style={{ width: 48, height: 48 }}><ArrowLeft size={20} /></button>
      <VersePostNotice post={post} />
    </section>
  );

  return (
    <section
      ref={rootRef}
      className="av-phone-postFocus"
      data-role="phone-post-focus"
      data-loading={loading ? "true" : "false"}
      data-keyboard-open={keyboardOpen ? "true" : "false"}
      data-viewer-open={viewerPresent ? "true" : "false"}
      data-active-sheet={activeSheet || "none"}
      data-post-id={postId || ""}
      data-direction={routeState?.postFocus?.transitionDirection === "back" ? "back" : arrival ? "arrive" : undefined}
    >
      {/* Media hero column: gallery + floating back / more controls */}
      <div
        className="av-phone-postFocus__hero"
        data-role="post-focus-hero"
        data-text-only={textOnly ? "true" : undefined}
        aria-hidden={viewerPresent ? "true" : undefined}
      >
        <div
          ref={galleryRef}
          className="av-phone-postFocus__gallery"
          data-role="post-focus-gallery"
          data-count={mediaItems.length || 0}
          onPointerDownCapture={() => {
            // A direct drag takes ownership from any in-flight button request.
            galleryTargetRef.current = null;
          }}
        >
          {mediaItems.length ? (
            mediaItems.map((item, idx) => {
              const src = resolveMediaUrl(item.url, BASE_URL);
              const isVideo = String(item.type || "image").toLowerCase().startsWith("video");
              return (
                <button
                  key={`av-pf-media-${idx}`}
                  type="button"
                  className="av-phone-postFocus__slide"
                  data-role="post-focus-slide"
                  data-active={idx === activeMedia ? "true" : "false"}
                  aria-label="Open immersive media viewer"
                  onClick={mediaTap.onClick}
                  onDoubleClick={mediaTap.onDoubleClick}
                  onTouchStart={mediaTap.onTouchStart}
                  onTouchMove={mediaTap.onTouchMove}
                  onTouchEnd={mediaTap.onTouchEnd}
                  onTouchCancel={mediaTap.onTouchCancel}
                >
                  {isVideo ? (
                    <PostVideo post={post} src={src} muted loop playsInline preload="metadata" />
                  ) : (
                    <PostImage post={post} src={src} alt={post?.text || ""} loading="lazy" decoding="async" />
                  )}
                </button>
              );
            })
          ) : postMediaView(post).loadingOnError ? (
            <PostEmptyMedia post={post} className="av-phone-postFocus__slide" />
          ) : textOnly ? null : (
            <div className="av-phone-postFocus__slide is-broken" data-role="post-focus-slide" data-state="broken-media">
              <div className="av-phone-postFocus__brokenMedia">
                <Star size={20} />
                <span>Media unavailable</span>
                <em>The original media couldn’t be loaded. Post details still render below.</em>
              </div>
            </div>
          )}
        </div>

        <LikeBurst burst={likeBurst} />
        <button
          type="button"
          className="av-phone-postFocus__floatBtn av-phone-postFocus__floatBtn--back"
          data-role="post-focus-back"
          aria-label="Close post"
          onClick={onCloseRequest}
        >
          <ArrowLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="av-phone-postFocus__floatBtn av-phone-postFocus__floatBtn--notes"
          data-role="post-focus-breakdown"
          aria-label="Post breakdown"
          onClick={() => setActiveSheet("breakdown")}
        >
          <ScrollText size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="av-phone-postFocus__floatBtn av-phone-postFocus__floatBtn--more"
          data-role="post-focus-more"
          aria-label="Post actions"
          onClick={() => setActiveSheet("actions")}
          disabled={localPost}
        >
          <MoreHorizontal size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>

        {mediaItems.length > 1 ? (
          <div className="av-phone-postFocus__galleryNav" data-role="gallery-nav">
            <button
              type="button"
              className="av-phone-postFocus__galleryArrow"
              aria-label="Previous media"
              onClick={() => goMedia(-1)}
              disabled={activeMedia <= 0}
            >
              <ChevronLeft size={18} />
            </button>
            <div className="av-phone-postFocus__galleryDots" data-role="gallery-dots">
              {mediaItems.map((_, idx) => (
                <button
                  type="button"
                  key={`av-pf-dot-${idx}`}
                  className={`av-phone-postFocus__galleryDot${idx === activeMedia ? " is-active" : ""}`}
                  data-active={idx === activeMedia ? "true" : "false"}
                  aria-label={`Show media ${idx + 1} of ${mediaItems.length}`}
                  aria-current={idx === activeMedia ? "true" : undefined}
                  onClick={() => goMediaTo(idx)}
                />
              ))}
            </div>
            <button
              type="button"
              className="av-phone-postFocus__galleryArrow"
              aria-label="Next media"
              onClick={() => goMedia(1)}
              disabled={activeMedia >= mediaItems.length - 1}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : null}

        {mediaItems.length ? (
          <button
            type="button"
            className="av-phone-postFocus__expandBtn"
            data-role="post-focus-expand"
            aria-label="Open immersive media viewer"
            onClick={() => setViewerOpen(true)}
          >
            <Maximize2 size={16} />
          </button>
        ) : null}
      </div>

      {/* Pull-up metadata drawer: author, caption, action bar, vibe tags,
        * related strip. */}
      <div
        className="av-phone-postFocus__drawer"
        data-role="post-focus-drawer"
        aria-hidden={viewerPresent ? "true" : undefined}
      >
        <div className="av-phone-postFocus__drawerGrip" aria-hidden="true">
          <span />
        </div>

        {loading && !post ? (
          <div className="av-phone-postFocus__loader" data-role="post-focus-loader">
            <p>Loading…</p>
          </div>
        ) : error && !post ? (
          <div className="av-phone-postFocus__errorState" data-role="post-focus-error">
            <h3>Couldn’t load the post.</h3>
            <p>{error}</p>
            <button type="button" onClick={onCloseRequest}>
              Return to feed
            </button>
          </div>
        ) : post ? (
          <>
            <div className="av-phone-postFocus__authorRow" data-role="post-focus-author">
              {authorSubAccId ? (
                <button
                  type="button"
                  className="av-phone-postFocus__authorAvatar is-link"
                  data-role="post-focus-author-link"
                  onClick={openAuthorProfile}
                  aria-label={`Open ${post.author.displayName || post.author.username || "user"}'s profile`}
                >
                  {post.author.pfp ? (
                    <img src={resolveMediaUrl(post.author.pfp, BASE_URL)} alt="" />
                  ) : (
                    <span aria-hidden="true">{(post.author.displayName || post.author.username || "?")[0]}</span>
                  )}
                </button>
              ) : (
                <div className="av-phone-postFocus__authorAvatar">
                  {post.author.pfp ? (
                    <img src={resolveMediaUrl(post.author.pfp, BASE_URL)} alt="" />
                  ) : (
                    <span aria-hidden="true">{(post.author.displayName || post.author.username || "?")[0]}</span>
                  )}
                </div>
              )}
              <div className="av-phone-postFocus__authorMeta">
                {authorSubAccId ? (
                  <button
                    type="button"
                    className="av-phone-postFocus__authorName is-link"
                    data-role="post-focus-author-name-link"
                    onClick={openAuthorProfile}
                  >
                    {post.author.displayName || `@${post.author.username}`}
                  </button>
                ) : (
                  <span className="av-phone-postFocus__authorName">
                    {post.author.displayName || `@${post.author.username}`}
                  </span>
                )}
                <span className="av-phone-postFocus__authorHandle">@{post.author.username}</span>
              </div>
              {/* Follow surfaces in the Profile phase. Without an
                  existing follow handler in the Aesthetic phone runtime,
                  we omit the affordance rather than render a stub. */}
            </div>

            {post.text ? (
              <p className="av-phone-postFocus__caption" data-role="post-focus-caption">
                {post.text}
              </p>
            ) : null}

            <div ref={engagement.ref} className="av-phone-postFocus__actionBar" data-role="post-focus-actions">
              <button
                type="button"
                className={`av-phone-postFocus__action${liked ? " is-on" : ""}`}
                onClick={toggleLike}
                data-action="like"
                disabled={!canEngage}
                aria-pressed={liked ? "true" : "false"}
                aria-label={liked ? 'Unlike post' : 'Like post'}
              >
                <Heart key={likePulse} className={likePulse ? "rora-like-pop" : undefined} size={18} fill={liked ? "currentColor" : "none"} />
                <span>{engagement.likeCount}</span>
              </button>
              {!isSeedAsset ? (
                <button
                  type="button"
                  className="av-phone-postFocus__action"
                  data-action="comment"
                  disabled={localPost}
                  onClick={() => setActiveSheet("comments")}
                  aria-label="Open comments"
                >
                  <MessageCircle size={18} />
                  <span>{engagement.commentCount}</span>
                </button>
              ) : null}
              {canShare ? <button
                type="button"
                className="av-phone-postFocus__action"
                data-action="share"
                disabled={localPost}
                onClick={handleShare}
                aria-label="Share post"
              >
                <Share2 size={18} />
                <span>Share</span>
              </button> : null}
              {!isSeedAsset ? (
                <button
                  type="button"
                  className={`av-phone-postFocus__action${engagement.saved ? " is-saved" : ""}`}
                  data-action="save"
                  disabled={localPost}
                  onClick={() => setActiveSheet("save")}
                  aria-label={engagement.saved ? "Saved. Change boards" : "Save to board"}
                >
                  <Bookmark size={18} fill={engagement.saved ? "currentColor" : "none"} />
                  <span>{engagement.saveCount}</span>
                </button>
              ) : null}
            </div>

            {post.hashtags?.length ? (
              <div className="av-phone-postFocus__vibeTags" data-role="post-focus-vibe-tags">
                {post.hashtags.map((tag) => {
                  const clean = String(tag).replace(/^#/, "");
                  return (
                    <button
                      key={`av-pf-tag-${clean}`}
                      type="button"
                      className="av-phone-postFocus__vibeTag"
                      data-role="post-focus-vibe-tag"
                      onClick={() => handleTagPress(clean)}
                      aria-label={`See more #${clean}`}
                    >
                      #{clean}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <section
              className={`av-phone-postFocus__related${relatedItems.length ? " has-results" : " is-empty"}`}
              data-role="post-focus-related"
            >
              <header>
                <span>More like this</span>
              </header>
              {relatedItems.length ? (
                <div className="av-phone-postFocus__relatedStrip" data-role="related-strip">
                  <div className="av-phone-postFocus__relatedMasonry" data-role="related-masonry">
                    {relatedItems.filter((item) => !postMediaView(item).unavailable).slice(0, 12).map((item, index) => {
                      const thumb =
                        item?.image ||
                        item?.media?.[0]?.url ||
                        item?.media?.url ||
                        item?.coverUrl ||
                        item?.cover_url ||
                        null;
                      const id = item?.id || item?.postId;
                      return (
                        <button
                          key={`av-pf-rel-${id}`}
                          type="button"
                          className={`av-phone-postFocus__relatedCard av-phone-postFocus__relatedCard--${index % 4}`}
                          onClick={() => handleOpenRelated(item)}
                          data-related-id={id}
                        >
                          {thumb ? (
                            <PostImage post={item} src={resolveMediaUrl(thumb, BASE_URL)} alt="" loading="lazy" />
                          ) : (
                            <span aria-hidden="true">{(item?.caption || item?.text || "?")[0]}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="av-phone-postFocus__relatedEmpty" data-role="related-empty">
                  <p>Nothing related yet. Save this post or post more to build matches.</p>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>

      {/* Immersive media viewer — hides metadata for media-only zoom. */}
      {viewerPresent && mediaItems.length ? (
        <ImmersiveMediaViewer
          post={post}
          verseId={verseId || 0}
          open={viewerOpen}
          items={mediaItems}
          index={activeMedia}
          baseUrl={BASE_URL}
          onClose={() => setViewerOpen(false)}
          onNativeExport={() => { setViewerOpen(false); setViewerPresent(false); }}
          onIndexChange={commitActiveMedia}
        />
      ) : null}

      {/* Comments bottom sheet */}
      {activeSheet === 'info' ? (
        <CuratedPostInfo post={post?.raw} onClose={() => setActiveSheet(null)} />
      ) : null}
      {activeSheet === 'report' && canonicalAestheticPostId(post?.id) ? (
        <ReportUserModal subject={{ subjectType: 'post', subjectId: post.id,
          originArchitecture: 'verse', verseType, subaccountId: currentUserSubAccId }}
          onClose={() => setActiveSheet(null)} />
      ) : null}
      {presentSheet === "breakdown" ? (
        <BreakdownSheet
          open={activeSheet === "breakdown"}
          breakdown={breakdownData}
          onClose={() => setActiveSheet(null)}
        />
      ) : null}

      {presentSheet === "comments" && post?.id && !isSeedAsset ? (
        <CommentsSheet
          open={activeSheet === "comments"}
          postId={post.id}
          verseType={verseType}
          verseId={verseId}
          ownerSubAccId={post.verseSubaccountId || null}
          ownerUsername={post.author?.username || null}
          viewerUserId={runtime.userId || null}
          viewerSubAccId={currentUserSubAccId}
          viewerUsername={userSubAccount?.profiledata?.username || userSubAccount?.username || null}
          viewerProfile={{
            username: userSubAccount?.profiledata?.username || userSubAccount?.username || null,
            displayName: userSubAccount?.profiledata?.displayName || userSubAccount?.profiledata?.name || null,
            pfp: userSubAccount?.profiledata?.pfp || userSubAccount?.profiledata?.profile_picture || null,
          }}
          onClose={() => setActiveSheet(null)}
          onCountDelta={(delta) =>
            setPost((p) => (p ? { ...p, commentCount: Math.max(0, Number(p.commentCount || 0) + delta) } : p))
          }
        />
      ) : null}

      {/* Save-to-board bottom sheet */}
      {presentSheet === "save" && post?.id && !isSeedAsset ? (
        <SaveSheet
          open={activeSheet === "save"}
          postId={post.id}
          verseType={verseType}
          verseId={verseId}
          subAccId={currentUserSubAccId}
          engagement={engagement}
          onClose={() => setActiveSheet(null)}
          onSaveDelta={(delta) =>
            setPost((p) => (p ? { ...p, saveCount: Math.max(0, Number(p.saveCount || 0) + delta) } : p))
          }
          onBoardMutation={() => {
            // Re-broadcast BOARD_CONTENT_UPDATED so caches refresh in
            // existing patterns (boards list, profile boards, etc.).
            emitIntent({
              type: "BOARD_CONTENT_UPDATED",
              from: "AestheticPhonePostFocus",
              payload: { source: "phone_save_sheet" },
            });
            // Also touch local routeState so observers refetch.
            setRouteState((s) => ({
              ...(s || {}),
              boardMutationNonce: Date.now(),
            }));
          }}
        />
      ) : null}

      {/* Post actions sheet (more menu) */}
      {presentSheet === "actions" ? (
        <PostActionsSheet
          open={activeSheet === "actions"}
          post={post}
          isOwner={isOwnerOfPost}
          isSeedAsset={isSeedAsset}
          onClose={() => setActiveSheet(null)}
          onHide={handleHide}
          onCopyLink={handleCopyLink}
          onShare={canShare ? () => {
            setActiveSheet(null);
            handleShare();
          } : null}
          onSave={() => setActiveSheet("save")}
          hasInfo={Boolean(curatedPostCredit(post?.raw))}
          onInfo={() => setActiveSheet("info")}
          onReport={handleReport}
          onEdit={() => {
            // Phase 4 — owner-only entry. Routes through the existing
            // OPEN_POST_MODAL intent so the verseNav phone branch can
            // navigate to /compose?postId=… and the composer loads the
            // post through `/verses/aesthetic/posts/get`.
            if (!post?.id) return;
            setActiveSheet(null);
            emitIntent({
              type: "OPEN_POST_MODAL",
              from: "AestheticPhonePostFocus",
              payload: {
                mode: "edit",
                postId: post.id,
                verseType,
              },
              meta: { source: "phone_post_actions_edit" },
              });
            }}
          onDelete={handleDelete}
        />
      ) : null}

      {/* Top-layer backdrop — ensures back gesture closes top layer
       * first. Visible only when one of the sheet/viewer is open and
       * its own backdrop is mounted. */}
    </section>
  );
}

function ImmersiveMediaViewer({ post, verseId, open, items, index, baseUrl, onClose, onNativeExport, onIndexChange }) {
  const viewportRef = useRef(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const activeRef = useRef(clampCarouselIndex(index, items.length));
  const targetRef = useRef(null);
  const settleTimerRef = useRef(0);
  const initializedRef = useRef(false);
  const closeRef = useRef(onClose);
  const onIndexChangeRef = useRef(onIndexChange);
  const goToRef = useRef(null);
  const [active, setActive] = useState(() => clampCarouselIndex(index, items.length));

  closeRef.current = onClose;
  onIndexChangeRef.current = onIndexChange;

  const commit = useCallback((requestedIndex, notify = true) => {
    const next = clampCarouselIndex(requestedIndex, items.length);
    const changed = activeRef.current !== next;
    activeRef.current = next;
    setActive((previous) => (previous === next ? previous : next));
    if (notify && changed) onIndexChangeRef.current?.(next);
    return next;
  }, [items.length]);

  const settle = useCallback(() => {
    const node = viewportRef.current;
    if (!node) return;
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = 0;
    }
    targetRef.current = null;
    commit(getObservedCarouselIndex(node, items.length));
  }, [commit, items.length]);

  const onScroll = useCallback(() => {
    const node = viewportRef.current;
    if (!node || items.length <= 1) return;
    const requested = targetRef.current;
    if (requested == null) {
      commit(getObservedCarouselIndex(node, items.length));
    } else {
      const requestedLeft = requested * (node.clientWidth || 1);
      if (Math.abs(node.scrollLeft - requestedLeft) <= 1) {
        settle();
        return;
      }
    }
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(settle, 120);
  }, [commit, items.length, settle]);

  const goTo = useCallback((requestedIndex, behavior = carouselScrollBehavior()) => {
    const node = viewportRef.current;
    if (!node || items.length <= 1) return;
    const next = clampCarouselIndex(requestedIndex, items.length);
    targetRef.current = next;
    commit(next);
    const width = node.clientWidth || 1;
    try {
      node.scrollTo({ left: next * width, behavior });
    } catch {
      node.scrollLeft = next * width;
    }
  }, [commit, items.length]);
  goToRef.current = goTo;

  const shift = useCallback((delta) => {
    const base = targetRef.current ?? activeRef.current;
    goTo(base + delta);
  }, [goTo]);

  // Align once on entry, then only respond to a genuinely external index
  // change. Viewer-originated updates already moved the strip and must not be
  // converted into an immediate auto jump by the parent prop round-trip.
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return undefined;
    const next = clampCarouselIndex(index, items.length);
    if (initializedRef.current && next === activeRef.current) return undefined;
    initializedRef.current = true;
    targetRef.current = next;
    commit(next, false);
    const frame = window.requestAnimationFrame(() => {
      const width = node.clientWidth || 1;
      try {
        node.scrollTo({ left: next * width, behavior: "auto" });
      } catch {
        node.scrollLeft = next * width;
      }
      targetRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [commit, index, items.length]);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return undefined;
    node.addEventListener("scrollend", settle);
    return () => {
      node.removeEventListener("scrollend", settle);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, [settle]);

  const trigger = useRef(document.activeElement);
  useDismissLayer(open, onClose);
  useBodyScrollLock(true);
  useModalFocus({ active: true, containerRef: dialogRef, layerRef: dialogRef, onEscape: onClose, returnFocus: () => trigger.current });
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const onKey = event => {
      if (event.defaultPrevented || !open || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const base = targetRef.current ?? activeRef.current;
      goToRef.current?.(base + (event.key === 'ArrowLeft' ? -1 : 1));
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);
  const selected = items[active];
  const selectedImage = selected && !String(selected.type || 'image').toLowerCase().startsWith('video');

  return (
    <dialog
      onCancel={event => { event.preventDefault(); onClose(); }}
      ref={dialogRef}
      className="av-phone-postFocus__viewer"
      data-role="immersive-viewer"
      data-state={open ? "open" : "closing"}
      role="dialog"
      aria-modal="true"
      aria-label="Media viewer"
      tabIndex={-1}
    >
      <button
        ref={closeButtonRef}
        type="button"
        className="av-phone-postFocus__viewerClose"
        aria-label="Close media viewer"
        onClick={onClose}
        data-role="viewer-close"
      >
        <X size={20} />
      </button>

      <div
        ref={viewportRef}
        className="av-phone-postFocus__viewerStrip"
        onScroll={onScroll}
        onPointerDown={() => {
          targetRef.current = null;
        }}
      >
        {items.map((item, idx) => {
          const isVideo = String(item.type || "image").toLowerCase().startsWith("video");
          const src = resolveMediaUrl(item.url, baseUrl);
          return (
            <div key={`av-pf-immersive-${idx}`} className="av-phone-postFocus__viewerSlide">
              {isVideo ? (
                <PostVideo post={post} src={src} controls playsInline preload="metadata" autoPlay={idx === active} />
              ) : (
                <PostViewerImage post={post} src={src} onClose={onClose} onNext={idx < items.length - 1 ? () => goTo(idx + 1) : undefined} onPrev={idx > 0 ? () => goTo(idx - 1) : undefined} />
              )}
            </div>
          );
        })}
      </div>

      <div className="av-phone-postFocus__viewerFooter">
      {open && selectedImage && <ImageSaveAction key={`${verseId}:${selected.url}`} verseId={verseId || 0}
        attachment={{ url: resolveMediaUrl(selected.url, baseUrl), type: selected.type || 'image', name: selected.name || 'Image' }}
        onNativeExport={() => { dialogRef.current?.close(); onNativeExport(); }} />}
      {items.length > 1 ? (
        <div className="av-phone-postFocus__viewerControls">
          <button
            type="button"
            aria-label="Previous"
            onClick={() => shift(-1)}
            disabled={active <= 0}
          >
            <ChevronLeft size={18} />
          </button>
          <div className="av-phone-postFocus__viewerPosition">
            <span data-role="viewer-counter">
              {active + 1}/{items.length}
            </span>
            <div className="av-phone-postFocus__viewerDots" role="group" aria-label="Choose media">
              {items.map((_, itemIndex) => (
                <button
                  key={`av-pf-viewer-dot-${itemIndex}`}
                  type="button"
                  className={itemIndex === active ? "is-active" : ""}
                  aria-label={`Show media ${itemIndex + 1} of ${items.length}`}
                  aria-current={itemIndex === active ? "true" : undefined}
                  onClick={() => goTo(itemIndex)}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            aria-label="Next"
            onClick={() => shift(1)}
            disabled={active >= items.length - 1}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      ) : null}
      </div>
    </dialog>
  );
}

// Comments and save-to-board half overlays. Exported for the profile post
// viewer (2.2.17 item 8) so both surfaces share the instant comment/save
// behaviour (items 3, 10). Endpoints and payloads unchanged.
function rowProfile(row) {
  const profile = row?.user || row?.user_profile || {};
  const username = profile.username || row?.username || "user";
  return {
    username,
    name: profile.displayName || profile.name || username,
    pfp: profile.pfp || profile.profile_picture || null,
  };
}

// The sender's own comment as the list shows it, before the list is re-read.
function ownComment(created, viewer) {
  if (created?.user || created?.user_profile) return created;
  const profile = viewer?.viewerProfile || {};
  return {
    ...created,
    user_id: created?.user_id ?? viewer?.viewerUserId ?? null,
    user: {
      id: viewer?.viewerSubAccId ?? null,
      username: profile.username || viewer?.viewerUsername || "you",
      displayName: profile.displayName || profile.username || viewer?.viewerUsername || "You",
      pfp: profile.pfp || null,
    },
  };
}

function BottomSheet({ open, children, onClose, ariaLabel, dataRole, role = "dialog" }) {
  // Delegates to the shared verse bottom-sheet primitive. `bodyScroll={false}`
  // because these sheets manage their own internal scroll (the comments list
  // and breakdown body are self-contained scrollers with a pinned header +
  // composer). Geometry, swipe-down, scroll-lock and the full-cover scrim come
  // from the primitive; the `av-phone-postFocus__sheet*` classes stay as skin.
  // Android Back closes the top sheet before the page under it.
  useDismissLayer(open, onClose);
  return (
    <AestheticBottomSheet
      open={open}
      onClose={onClose}
      ariaLabel={ariaLabel}
      role={role}
      dataRole={dataRole || "sheet"}
      cardClassName="av-phone-postFocus__sheet"
      bodyScroll={false}
    >
      {children}
    </AestheticBottomSheet>
  );
}

export function CommentsSheet({ open, postId, verseType, verseId, ownerSubAccId, ownerUsername, viewerUserId, viewerSubAccId, viewerUsername, viewerProfile = null, onClose, onCountDelta }) {
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const rowsRef = useRef(null);
  const viewerRef = useRef(null);
  viewerRef.current = { viewerUserId, viewerSubAccId, viewerUsername, viewerProfile };

  const {
    rows, setRows, text, setText, loading, sending, pending,
    error, actionError, draftNotice, editing, setEditing, mutatingId,
    setMutatingId, setError, send, editComment, held, capture,
    refresh,
  } = useLegacyVerseComments({
    postId, verseType, verseId, enabled: open && !isLocalPostId(postId),
    // The sent comment takes its pending copy's place in the same render.
    onAdded: (data) => {
      onCountDelta?.(1);
      const created = data?.comment;
      if (created?.id != null) rowsRef.current?.(current => current.some(row => String(row.id) === String(created.id))
        ? current : [...current, ownComment(created, viewerRef.current)]);
    },
    onEdited: (commentId, nextText, data) => {
      const edited = data?.comment || {};
      rowsRef.current?.(current => current.map(row => String(row.id) === String(commentId)
        ? { ...row, text: edited.text ?? nextText, content: edited.text ?? nextText, edited_at: edited.edited_at ?? edited.editedAt ?? row.edited_at ?? new Date().toISOString() }
        : row));
    },
  });
  rowsRef.current = setRows;

  useEffect(() => {
    if (!error) inputRef.current?.focus({ preventScroll: true });
  }, [error]);

  // A new comment lands at the end of the list: keep it in view.
  useEffect(() => {
    const list = listRef.current;
    if (pending && list) list.scrollTop = list.scrollHeight;
  }, [pending]);

  const beginEdit = useCallback((row) => {
    if (sending || mutatingId) return;
    setConfirmRemoveId(null);
    setEditing({ id: row.id, text: row.text || row.content || "" });
    inputRef.current?.focus({ preventScroll: true });
  }, [mutatingId, sending, setEditing]);

  const submitComposer = useCallback(() => {
    const action = legacyComposerAction({ editing, text });
    if (!action.text) return;
    if (action.kind === "edit") void editComment(action.commentId);
    else void send();
  }, [editComment, editing, send, text]);

  const deleteComment = useCallback(async (row) => {
    if (!row?.id || mutatingId) return;
    const current = capture();
    setMutatingId(row.id);
    try {
      await withVersePostCounts(postId, "commentCount", () => axios.delete(`/verses/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(row.id)}`, { params: { verseType, verseId } }), row.parent_comment_id == null ? -1 : 0);
      if (!current()) return;
      setConfirmRemoveId(null);
      if (String(editing?.id) === String(row.id)) setEditing(null);
      setRows((current) => current.filter((entry) => String(entry.id) !== String(row.id) && String(entry.parent_comment_id || "") !== String(row.id)));
      if (row.parent_comment_id == null) onCountDelta?.(-1);
    } catch (err) {
      if (!current()) return;
      setError(err?.response?.data?.error || "Couldn’t remove that comment.");
    } finally {
      if (current()) setMutatingId(null);
    }
  }, [mutatingId, onCountDelta, postId, verseId, verseType, capture, editing?.id, setEditing, setMutatingId, setRows, setError]);

  const isViewer = (row, profile) => {
    const commenterSubAccId = row?.subAccId ?? row?.sub_acc_id ?? row?.verse_subaccount_id ?? (row?.user || row?.user_profile)?.id ?? row?.user_id ?? null;
    return (
      (viewerUserId != null && row?.user_id != null && String(row.user_id) === String(viewerUserId))
      || (viewerSubAccId != null && commenterSubAccId != null && String(commenterSubAccId) === String(viewerSubAccId))
      || (viewerUsername && profile.username && String(profile.username).toLowerCase() === String(viewerUsername).toLowerCase())
    );
  };

  const renderRow = (row) => {
    const profile = rowProfile(row);
    const commenterSubAccId =
      row?.subAccId ?? row?.sub_acc_id ?? row?.verse_subaccount_id ?? (row?.user || row?.user_profile)?.id ?? row?.user_id ?? null;
    const isOwnerById =
      ownerSubAccId != null && commenterSubAccId != null && String(commenterSubAccId) === String(ownerSubAccId);
    const isOwnerByUsername =
      !isOwnerById && ownerUsername && profile.username && String(profile.username).toLowerCase() === String(ownerUsername).toLowerCase();
    const isOwner = isOwnerById || isOwnerByUsername;
    const isOwn = isViewer(row, profile);
    const beingEdited = editing != null && String(editing.id) === String(row.id);
    const saving = beingEdited && String(mutatingId) === String(row.id);
    const shownText = saving ? editing.text : (row.text || row.content || "");
    return (
      <li key={row.id} className={`av-phone-postFocus__commentRow${saving ? " is-pending" : ""}${beingEdited ? " is-editing" : ""}`} data-role="comment-row">
        <div className="av-phone-postFocus__commentAvatar">
          <img src={normalizeAvatarSource(profile.pfp ? resolveMediaUrl(profile.pfp, BASE_URL) : "")} alt="" />
        </div>
        <div className="av-phone-postFocus__commentBody">
          <div className="av-phone-postFocus__commentName">
            {profile.name}
            <em>@{profile.username}</em>
            {isOwner ? <i className="av-phone-postFocus__commentOwnerBadge">author</i> : null}
          </div>
          <div className="av-phone-postFocus__commentText">{shownText}{row.editedAt || row.edited_at ? <em> (edited)</em> : null}</div>
          {saving ? <span className="av-phone-postFocus__commentState" role="status">Saving…</span> : null}
          {isOwn && !beingEdited ? (
            <div className="av-phone-postFocus__commentManage">
              <button type="button" disabled={Boolean(mutatingId) || Boolean(pending)} onClick={() => beginEdit(row)}><Edit3 size={12} /> Edit</button>
              {confirmRemoveId === row.id ? (
                <>
                  <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(null)}>Keep</button>
                  <button type="button" className="is-danger" disabled={Boolean(mutatingId)} onClick={() => deleteComment(row)}>Remove</button>
                </>
              ) : (
                <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(row.id)}><Trash2 size={12} /> Remove</button>
              )}
            </div>
          ) : null}
        </div>
      </li>
    );
  };

  const pendingRow = pending && pending.parentId == null ? (() => {
    const own = ownComment({}, viewerRef.current).user;
    return (
      <li key="pending" className="av-phone-postFocus__commentRow is-pending" data-role="comment-row-pending">
        <div className="av-phone-postFocus__commentAvatar">
          <img src={normalizeAvatarSource(own.pfp ? resolveMediaUrl(own.pfp, BASE_URL) : "")} alt="" />
        </div>
        <div className="av-phone-postFocus__commentBody">
          <div className="av-phone-postFocus__commentName">{own.displayName}<em>@{own.username}</em></div>
          <div className="av-phone-postFocus__commentText">{pending.text}</div>
          <span className="av-phone-postFocus__commentState" role="status">Sending…</span>
        </div>
      </li>
    );
  })() : null;

  const editingRow = editing ? rows.find(row => String(row.id) === String(editing.id)) : null;
  const composerBusy = Boolean(pending) || (editing != null && String(mutatingId) === String(editing.id));
  const composerText = editing ? editing.text : pending ? "" : text;

  return (
    <BottomSheet
      open={open}
      ariaLabel="Comments"
      onClose={onClose}
      role="dialog"
      dataRole="comments-sheet"
    >
      <header className="av-phone-postFocus__sheetHeader">
        <span className="av-phone-postFocus__sheetTitle">Comments</span>
        <button
          type="button"
          className="av-phone-postFocus__sheetClose"
          aria-label="Close comments"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      <div
        ref={listRef}
        className="av-phone-postFocus__commentList"
        data-role="comments-list"
        data-state={loading ? "loading" : !rows.length ? "empty" : "loaded"}
      >
        <HeldComments model={held} />
        {draftNotice ? <p role="status">{draftNotice}</p> : null}

        {loading && !pendingRow ? (
          <p className="av-phone-postFocus__commentHint">Loading comments…</p>
        ) : null}
        {!loading && error ? (
          <div className="av-phone-postFocus__commentError" data-role="comments-error">
            <p>{error}</p>
            <button type="button" onClick={refresh}>
              Retry
            </button>
          </div>
        ) : null}
        {!loading && !error && !rows.length && !pendingRow ? (
          <p className="av-phone-postFocus__commentHint" data-role="comments-empty">
            Be the first to comment.
          </p>
        ) : null}
        {(!loading && !error && rows.length) || pendingRow ? (
          <ul className="av-phone-postFocus__commentRows">{!loading && !error ? rows.map(renderRow) : null}{pendingRow}</ul>
        ) : null}
      </div>

      <form
        className="av-phone-postFocus__commentCompose"
        data-role="comments-compose"
        data-editing={editing ? "true" : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          submitComposer();
        }}
      >
        <ErrorToast message={actionError} id="aesthetic-post-comment-error" />
        {editing ? (
          <div className="av-phone-postFocus__editBar" data-role="comments-editing">
            <span>{editingRow || loading ? "Editing your comment" : "This comment is no longer here to edit"}</span>
            <button type="button" aria-label="Cancel edit" disabled={composerBusy} onClick={() => { setEditing(null); setError(""); }}>
              Cancel
            </button>
          </div>
        ) : null}
        <input
          ref={inputRef}
          type="text"
          value={composerText}
          readOnly={composerBusy}
          maxLength={2000}
          onChange={(event) => (editing ? setEditing({ id: editing.id, text: event.target.value }) : setText(event.target.value))}
          placeholder={editing ? "Edit your comment" : "Leave a comment"}
          aria-label={editing ? "Edit comment" : "Comment text"}
          enterKeyHint={editing ? "done" : "send"}
          data-role="comments-input"
        />
        <button
          type="submit"
          aria-label={editing ? "Save edit" : "Send comment"}
          disabled={!composerText.trim() || composerBusy || sending || (editing != null && !editingRow)}
          data-role="comments-send"
        >
          <Send size={16} />
        </button>
      </form>
    </BottomSheet>
  );
}

export function SaveSheet({ open, postId, verseType, verseId, subAccId, engagement = null, onClose, onSaveDelta, onBoardMutation }) {
  const [boards, setBoards] = useState([]);
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(() => new Set());
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", isPrivate: false });
  const [createBusy, setCreateBusy] = useState(false);
  const savedRef = useRef(savedIds);
  const busyRef = useRef(busy);
  const liveRef = useRef(true);
  const engagementRef = useRef(engagement); engagementRef.current = engagement;
  useEffect(() => () => { liveRef.current = false; }, []);

  const commitSaved = useCallback((next) => {
    savedRef.current = next;
    setSavedIds(next);
    engagementRef.current?.setSaved(next.size > 0);
  }, []);
  const markBusy = useCallback((key, on) => {
    const next = new Set(busyRef.current);
    if (on) next.add(key); else next.delete(key);
    busyRef.current = next;
    setBusy(next);
  }, []);

  const load = useCallback(async () => {
    if (!postId || isLocalPostId(postId)) return;
    setLoading(true);
    setError("");
    try {
      const [boardsRes, savesRes] = await Promise.allSettled([
        axios.get("/verses/boards", {
          params: { verseType, verseId, subAccId: subAccId || undefined, previewPerBoard: 0, limit: 80 },
        }),
        axios.get("/verses/boards/my-saves", { params: { verseType, verseId, postId } }),
      ]);
      if (!liveRef.current) return;

      if (boardsRes.status === "fulfilled") {
        const list = Array.isArray(boardsRes.value?.data?.boards) ? boardsRes.value.data.boards : [];
        setBoards(list);
        if (!list.length) setCreating(true);
      } else {
        setError("Couldn’t load boards.");
        setBoards([]);
      }

      if (savesRes.status === "fulfilled") {
        const ids = savesRes.value?.data?.boardIds;
        commitSaved(new Set((Array.isArray(ids) ? ids : []).map(String)));
      }
    } finally {
      if (liveRef.current) setLoading(false);
    }
  }, [commitSaved, postId, subAccId, verseId, verseType]);

  useEffect(() => {
    load();
  }, [load]);

  // 2.2.17 item 3: the star and count change at once; a refused or failed
  // request puts them back and says so in place.
  const toggleSave = useCallback(
    async (board) => {
      const boardId = board?.id;
      const key = String(boardId ?? "");
      if (!key || busyRef.current.has(key)) return;
      const wasSaved = savedRef.current.has(key);
      const delta = wasSaved ? -1 : 1;
      const flip = (saved) => {
        const next = new Set(savedRef.current);
        if (saved) next.add(key); else next.delete(key);
        commitSaved(next);
      };
      flip(!wasSaved);
      setBoards((previous) => previous.map((row) => String(row.id) === key ? { ...row, itemCount: adjustBoardItemCount(row, delta) } : row));
      setActionError("");
      markBusy(key, true);
      const token = engagementRef.current?.beginSave(delta) ?? null;
      try {
        if (wasSaved) {
          // postId is a PATH segment on this route.
          await axios.delete(`/verses/boards/${boardId}/items/${encodeURIComponent(postId)}`, {
            params: { verseType, verseId },
          });
          engagementRef.current?.settleSave(token, true);
          onSaveDelta?.(-1);
        } else {
          const response = await axios.post(`/verses/boards/${boardId}/items`, {
            verseType,
            verseId,
            postId,
          });
          const added = response.data?.added !== false;
          engagementRef.current?.settleSave(token, added);
          const summary = response.data?.board;
          if (liveRef.current && summary && String(summary.id) === key) {
            setBoards((previous) => previous.map((row) => String(row.id) === key
              ? { ...row, itemCount: boardItemCount(preserveBoardCount(summary, row)), countsUnavailable: summary.countsUnavailable === true } : row));
          }
          onSaveDelta?.(added ? 1 : 0);
          confirmRora(`Saved to ${board?.name || "board"}`);
        }
        onBoardMutation?.();
      } catch (err) {
        engagementRef.current?.settleSave(token, false);
        if (!liveRef.current) return;
        flip(wasSaved);
        setBoards((previous) => previous.map((row) => String(row.id) === key ? { ...row, itemCount: adjustBoardItemCount(row, -delta) } : row));
        setActionError(err?.response?.data?.error || (wasSaved ? "Couldn’t remove it from that board. Try again." : "Couldn’t save to that board. Try again."));
      } finally {
        if (liveRef.current) markBusy(key, false);
      }
    },
    [commitSaved, markBusy, onSaveDelta, onBoardMutation, postId, verseId, verseType]
  );

  // Create a board here and save the post into it (owner, item 8). Same
  // request as You → Boards.
  const createBoard = useCallback(async () => {
    const name = draft.name.trim();
    if (!name || createBusy) return;
    setCreateBusy(true);
    setActionError("");
    try {
      const form = new FormData();
      form.append("verseType", verseType);
      if (verseId != null) form.append("verseId", String(verseId));
      form.append("name", name);
      form.append("description", "");
      form.append("isPrivate", draft.isPrivate ? "true" : "false");
      const response = await axios.post("/verses/boards", form);
      const created = response.data?.board || null;
      if (!created?.id) throw new Error("The new board could not be confirmed.");
      if (!liveRef.current) return;
      setBoards((previous) => [{ ...created, name: created.name || name, itemCount: boardItemCount(created) ?? 0 }, ...previous.filter((row) => String(row.id) !== String(created.id))]);
      setDraft({ name: "", isPrivate: false });
      setCreating(false);
      await toggleSave({ ...created, name: created.name || name });
    } catch (err) {
      if (liveRef.current) setActionError(err?.response?.data?.error || "Couldn’t create that board. Try again.");
    } finally {
      if (liveRef.current) setCreateBusy(false);
    }
  }, [createBusy, draft, toggleSave, verseId, verseType]);

  const createForm = (
    <form
      className="av-phone-postFocus__boardCreate"
      data-role="save-create-board"
      onSubmit={(event) => { event.preventDefault(); void createBoard(); }}
    >
      <input
        type="text"
        value={draft.name}
        maxLength={200}
        onChange={(event) => setDraft((previous) => ({ ...previous, name: event.target.value }))}
        placeholder="Board name"
        aria-label="New board name"
        enterKeyHint="done"
        disabled={createBusy}
      />
      <button
        type="button"
        className={`av-phone-postFocus__boardPrivacy${draft.isPrivate ? " is-on" : ""}`}
        aria-pressed={draft.isPrivate ? "true" : "false"}
        aria-label="Private board"
        onClick={() => setDraft((previous) => ({ ...previous, isPrivate: !previous.isPrivate }))}
        disabled={createBusy}
      >
        <Lock size={14} aria-hidden="true" />
      </button>
      <button type="submit" disabled={!draft.name.trim() || createBusy}>
        {createBusy ? "Creating…" : "Create"}
      </button>
    </form>
  );

  return (
    <BottomSheet open={open} ariaLabel="Save to board" onClose={onClose} role="dialog" dataRole="save-sheet">
      <header className="av-phone-postFocus__sheetHeader">
        <span className="av-phone-postFocus__sheetTitle">Save to board</span>
        <button
          type="button"
          className="av-phone-postFocus__sheetClose"
          aria-label="Close save sheet"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      <div
        className="av-phone-postFocus__boardList"
        data-role="save-list"
        data-state={loading ? "loading" : !boards.length ? "empty" : "loaded"}
      >
        <ErrorToast message={actionError} id="aesthetic-post-save-error" />
        {loading ? (
          <p className="av-phone-postFocus__commentHint">Loading boards…</p>
        ) : null}
        {!loading && error ? (
          <div className="av-phone-postFocus__commentError">
            <p>{error}</p>
            <button type="button" onClick={load}>
              Retry
            </button>
          </div>
        ) : null}
        {!loading && !error ? (
          creating ? (
            <div className="av-phone-postFocus__boardCreateWrap">
              {!boards.length ? <p className="av-phone-postFocus__commentHint">No boards yet. Name one and this post is saved to it.</p> : null}
              {createForm}
            </div>
          ) : (
            <button type="button" className="av-phone-postFocus__boardNew" data-role="save-new-board" onClick={() => setCreating(true)}>
              <Plus size={16} aria-hidden="true" />
              <span>Create a board</span>
            </button>
          )
        ) : null}
        {!loading && !error && boards.length ? (
          <ul className="av-phone-postFocus__boardRows">
            {boards.map((board) => {
              const id = board?.id;
              const key = String(id);
              const saved = savedIds.has(key);
              const isPrivate =
                board?.isPrivate === true ||
                board?.is_private === true ||
                String(board?.visibility || "").toLowerCase() === "private";
              const itemCount = boardItemCount(board);
              return (
                <li key={`av-pf-board-${id}`} className="av-phone-postFocus__boardRow">
                  <button
                    type="button"
                    className={`av-phone-postFocus__boardBtn${saved ? " is-saved" : ""}`}
                    data-saved={saved ? "true" : "false"}
                    data-board-id={id}
                    aria-pressed={saved ? "true" : "false"}
                    aria-busy={busy.has(key) ? "true" : undefined}
                    onClick={() => toggleSave(board)}
                  >
                    <span className="av-phone-postFocus__boardStar">
                      <Star size={16} fill={saved ? "currentColor" : "none"} />
                    </span>
                    <span className="av-phone-postFocus__boardName">
                      <b>{isPrivate ? <Lock size={12} aria-hidden="true" /> : null}{board?.name || "Untitled board"}</b>
                      <em>
                        {boardCountLabel(board)} item{itemCount === 1 ? "" : "s"}
                      </em>
                    </span>
                    <span className="av-phone-postFocus__boardSavedTag">
                      {saved ? "Saved" : "Save"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </BottomSheet>
  );
}

function PostActionsSheet({ open, post, isOwner, isSeedAsset, onClose, onHide, onCopyLink, onShare, onSave, hasInfo, onInfo, onReport, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <BottomSheet open={open} ariaLabel="Post actions" onClose={onClose} role="dialog" dataRole="actions-sheet">
      <header className="av-phone-postFocus__sheetHeader">
        <span className="av-phone-postFocus__sheetTitle">Post</span>
        <button
          type="button"
          className="av-phone-postFocus__sheetClose"
          aria-label="Close actions"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      <ul className="av-phone-postFocus__actionList" data-role="actions-list">
        {onShare ? <li>
          <button type="button" onClick={onShare} data-action="share">
            <Share2 size={16} />
            <span>Share</span>
          </button>
        </li> : null}
        <li>
          <button type="button" onClick={onCopyLink} data-action="copy-link">
            <LinkIcon size={16} />
            <span>Copy link</span>
          </button>
        </li>
        {hasInfo ? (
          <li>
            <button type="button" onClick={onInfo} data-action="info">
              <Info size={16} />
              <span>Info</span>
            </button>
          </li>
        ) : null}
        {!isSeedAsset ? (
          <li>
            <button type="button" onClick={onSave} data-action="save-shortcut">
              <Bookmark size={16} />
              <span>Save to board</span>
            </button>
          </li>
        ) : null}
        <li>
          <button type="button" onClick={onHide} data-action="hide">
            <EyeOff size={16} />
            <span>Hide</span>
          </button>
        </li>
        {!isSeedAsset && !isOwner ? (
          <li>
            <button type="button" onClick={onReport} data-action="report">
              <Flag size={16} />
              <span>Report</span>
            </button>
          </li>
        ) : null}
        {isOwner && !isSeedAsset ? (
          <>
            <li>
              <button type="button" onClick={onEdit} data-action="owner-edit">
                <Edit3 size={16} />
                <span>Edit post</span>
              </button>
            </li>
            <li>
              {confirmDelete ? (
                <div className="av-phone-postFocus__deleteConfirm" data-action="owner-delete-confirm">
                  <span>Remove this post permanently?</span>
                  <button type="button" onClick={() => setConfirmDelete(false)}>Keep</button>
                  <button type="button" className="is-danger" onClick={onDelete}>Remove</button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} data-action="owner-delete">
                  <Trash2 size={16} />
                  <span>Remove post</span>
                </button>
              )}
            </li>
          </>
        ) : null}
      </ul>

      {!post?.id ? (
        <p className="av-phone-postFocus__commentHint" data-role="actions-hint">
          No post loaded.
        </p>
      ) : null}
    </BottomSheet>
  );
}

function BreakdownSheet({ open, breakdown, onClose }) {
  const { title, summary, motifs, boardMatches, suggestions, clipEnabled } = breakdown || {};
  return (
    <BottomSheet open={open} ariaLabel="Post breakdown" onClose={onClose} role="dialog" dataRole="breakdown-sheet">
      <header className="av-phone-postFocus__sheetHeader">
        <span className="av-phone-postFocus__sheetTitle">Breakdown</span>
        <span className="av-phone-postFocus__breakBadge" data-clip={clipEnabled ? "on" : "off"}>
          <Sparkles size={12} aria-hidden="true" />
          Insight
        </span>
        <button
          type="button"
          className="av-phone-postFocus__sheetClose"
          aria-label="Close breakdown"
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </header>

      <div className="av-phone-postFocus__breakScroll" data-role="breakdown-body">
        <div className="av-phone-postFocus__breakLede">
          <strong>{title}</strong>
          <p>{summary}</p>
        </div>

        {motifs?.length ? (
          <section className="av-phone-postFocus__breakSection" data-role="breakdown-motifs">
            <h4>Key motifs</h4>
            <div className="av-phone-postFocus__breakChips">
              {motifs.map((m) => (
                <span key={`bd-motif-${m.id || m.label}`} className="av-phone-postFocus__breakChip">
                  {m.label}
                </span>
              ))}
            </div>
          </section>
        ) : null}

        <section className="av-phone-postFocus__breakSection" data-role="breakdown-matches">
          <h4>Board matches</h4>
          {boardMatches?.length ? (
            <ul className="av-phone-postFocus__breakMatches">
              {boardMatches.map((b, idx) => (
                <li key={`bd-match-${idx}`}>
                  <div className="av-phone-postFocus__breakMatchTop">
                    <span className="av-phone-postFocus__breakMatchLabel">{b.label}</span>
                    {Number.isFinite(Number(b.confidence)) ? (
                      <span className="av-phone-postFocus__breakMatchPct">{b.confidence}%</span>
                    ) : null}
                  </div>
                  {b.reason ? (
                    <p className="av-phone-postFocus__breakMatchReason">{b.reason}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="av-phone-postFocus__breakEmpty">Save this post to build board match history.</p>
          )}
        </section>

        {suggestions?.length ? (
          <section className="av-phone-postFocus__breakSection" data-role="breakdown-suggestions">
            <h4>Suggestions</h4>
            <ul className="av-phone-postFocus__breakTips">
              {suggestions.map((tip, idx) => (
                <li key={`bd-tip-${idx}`}>{tip}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="av-phone-postFocus__breakFoot">
          Breakdown is based on captions, tags, and saved boards when available.
          {clipEnabled ? " Visual matching is on." : ""}
        </p>
      </div>
    </BottomSheet>
  );
}

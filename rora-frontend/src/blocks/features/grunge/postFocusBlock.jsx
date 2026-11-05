import { boardItemCount, boardCountLabel, adjustBoardItemCount, preserveBoardCount } from "../../../verses/boardCounts.js";
import usePostImageGallery from '../../../components/media/usePostImageGallery.jsx';
import ImageSaveAction from '../../../components/media/ImageSaveAction.jsx';
import PostViewerImage from '../../../components/media/PostViewerImage.jsx';
import useDismissLayer from '../../../platform/useDismissLayer.js';
import { acknowledgedVerseLikeCount } from "../../../verses/postCountsStore.js";
import { withVersePostCounts } from "../../../verses/versePostCountClient.js";
import VersePostCount from "../../../verses/VersePostCount.jsx";
import useLegacyVerseComments from "../../../platform/useLegacyVerseComments.js";
import HeldComments from "../../../components/discussion/HeldComments.jsx";
import { PostImage, PostVideo, PostEmptyMedia } from "../../../main/feed/PostMedia.jsx";
import { postMediaView } from "../../../main/contracts/postAdmission.js";
import VersePostNotice from "../../../verses/VersePostNotice.jsx";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { toLayoutLength } from "../../../displayScale/displayScale.js";
import { Pencil, Send as Share2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import CardContain from "../../../MainComponents/CardContain.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { useDoubleTapAction } from "../../../utils/useDoubleTapAction.js";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import { useAestheticCarousel } from "./useAestheticCarousel.js";
import {
  getPacketAuthorUsername,
  getPacketCreatedAt,
  getPacketLikedByMe,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketPostType,
  getPacketSubaccountId,
} from "../../../main/contracts/contentPacket.js";
import "../../../verse.css";
import { HeartI, StarI, CommentI, EyeI, XI, Back, CrownI, PrivateI, LeftI, RightI } from "../../../assets/svg.jsx";

const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const FEED_SEED_EVENT_ENDPOINT = "/verses/feed/seed-event";
const RORA_EDITORIAL_NAME = "Rora";
const RORA_EDITORIAL_USERNAME = "rora";

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);

  // already absolute or special schemes
  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;

  // relative path => prefix base
  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

function extractSeedAssetId(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const prefixed = raw.match(/^seed:([0-9a-f-]{36})$/i);
  if (prefixed?.[1]) return String(prefixed[1]).trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)
    ? raw
    : null;
}

function isSeedAssetLikePost(post) {
  if (!post || typeof post !== "object") return false;
  return (
    String(post?.contentOrigin || post?.content_origin || "").trim().toLowerCase() === SEED_ASSET_CONTENT_ORIGIN
    || String(post?.postType || post?.post_type || "").trim().toLowerCase() === "editorial_seed"
    || Boolean(extractSeedAssetId(post?.seedAssetId || post?.seed_asset_id || post?.id))
  );
}

function isBoardActive(board) {
  if (!board || typeof board !== "object") return false;
  if (board.isActive === false) return false;
  if (board.active === false) return false;
  if (board.archived === true) return false;
  if (String(board.status || "").toLowerCase() === "inactive") return false;
  return true;
}

function getBoardItemCount(board) {
  return boardItemCount(board);
}

function isBoardPrivate(board) {
  const privateFlag = board?.isPrivate ?? board?.is_private;
  if (privateFlag === true || String(privateFlag).toLowerCase() === "true") return true;
  if (board?.isPublic === false || board?.public === false) return true;

  const visibility = String(board?.visibility || board?.privacy || board?.access || "").toLowerCase();
  return visibility === "private";
}

function normalizeBreakTag(value) {
  const s = String(value ?? "").trim().replace(/^#/, "");
  return s ? s.toLowerCase() : "";
}

function prettyBreakTag(value) {
  const s = normalizeBreakTag(value);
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

function isUsefulBreakTag(value) {
  const tag = normalizeBreakTag(value);
  return tag.length > 1 && !BREAKDOWN_MOTIF_STOPWORDS.has(tag);
}

function normalizeBreakSentence(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function humanizeBreakText(value) {
  let text = String(value ?? "").trim();
  if (!text) return "";

  const replacements = [
    [/\bclip\b/gi, "visual style read"],
    [/\bembedding(?:s)?\b/gi, "style pattern"],
    [/\bvector(?:s)?\b/gi, "style signal"],
    [/\bcosine similarity\b/gi, "match score"],
    [/\bsimilarity\b/gi, "match"],
    [/\bkeyword(?:s)?\b/gi, "tag"],
    [/\bfallback\b/gi, "backup read"],
    [/\baligned\b/gi, "in sync"],
    [/\bmodel\b/gi, "matcher"],
  ];

  replacements.forEach(([pattern, replacement]) => {
    text = text.replace(pattern, replacement);
  });

  return normalizeBreakSentence(text.replace(/\s*[-_]\s*/g, " ").replace(/\s{2,}/g, " "));
}

function humanizeBreakReason(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const low = raw.toLowerCase();
  if (low.includes("visual style is close")) return "Visual style is close to this board.";
  if (low.includes("visual match active")) return "Visual style read is active for this match.";
  if (low.includes("shares")) return humanizeBreakText(raw);
  if (low.includes("embedding-aligned")) return "Strong style fit based on your saved posts.";
  if (low.includes("clip")) return "Visual vibe is close to this board.";
  if (low.includes("keyword")) return "Captions and tags line up with this board.";

  return humanizeBreakText(raw);
}

function extractPostHashtags(post) {
  let tags = [];
  if (Array.isArray(post?.hashtags)) tags = post.hashtags;
  else if (typeof post?.hashtags === "string") tags = post.hashtags.split(",");
  return [...new Set(tags.map(normalizeBreakTag).filter(isUsefulBreakTag))];
}

function buildFallbackBreakdown(post) {
  const motifIds = extractPostHashtags(post).slice(0, 3);
  const motifs = motifIds.map((id) => ({ id, label: prettyBreakTag(id) || id }));
  const firstMotif = motifs[0]?.label || null;

  return {
    title: "What's going on here",
    summary: firstMotif
      ? `Going by its tags, this leans toward ${firstMotif}.`
      : "Save this post to a board to start building your aesthetic profile.",
    motifs,
    boardMatches: [],
    suggestions: [
      firstMotif
        ? `Save this to a ${firstMotif} board.`
        : "Save this post to a board for better matching.",
      "Add 1-2 descriptive hashtags on future posts.",
    ],
    clipEnabled: false,
  };
}

function normalizeBreakdownPayload(raw, post) {
  const fallback = buildFallbackBreakdown(post);
  if (!raw || typeof raw !== "object") return fallback;

  const topAesthetics = Array.isArray(raw?.topAesthetics)
    ? raw.topAesthetics.map(normalizeBreakTag).filter(Boolean)
    : [];

  const motifsRaw =
    Array.isArray(raw?.motifs) && raw.motifs.length
      ? raw.motifs
      : topAesthetics;

  const motifSeen = new Set();
  const motifs = (Array.isArray(motifsRaw) ? motifsRaw : [])
    .map((entry) => {
      if (typeof entry === "string") {
        const id = normalizeBreakTag(entry);
        if (!id) return null;
        return { id, label: prettyBreakTag(id) || id };
      }
      if (entry && typeof entry === "object") {
        const id = normalizeBreakTag(entry.id || entry.key || entry.label || entry.name || "");
        const label = String(entry.label || entry.name || prettyBreakTag(id) || "").trim();
        if (!id && !label) return null;
        return { id: id || normalizeBreakTag(label), label: label || prettyBreakTag(id) || id };
      }
      return null;
    })
    .filter((item) => {
      if (!item?.id || motifSeen.has(item.id)) return false;
      motifSeen.add(item.id);
      return true;
    })
    .slice(0, 5);

  const matchesRaw =
    Array.isArray(raw?.boardMatches)
      ? raw.boardMatches
      : Array.isArray(raw?.matches)
      ? raw.matches
      : [];

  const matchSeen = new Set();
  const boardMatches = (Array.isArray(matchesRaw) ? matchesRaw : [])
    .map((entry) => {
      if (typeof entry === "string") {
        const id = normalizeBreakTag(entry);
        if (!id) return null;
        return { id, label: prettyBreakTag(id) || id, confidence: null, reason: "" };
      }
      if (entry && typeof entry === "object") {
        const id = normalizeBreakTag(entry.id || entry.key || entry.label || entry.name || "");
        const label = String(entry.label || entry.name || prettyBreakTag(id) || "").trim();

        const rawConfidence = Number(
          entry.confidence ?? entry.score ?? entry.similarity ?? entry.affinity
        );
        const confidence = Number.isFinite(rawConfidence)
          ? rawConfidence <= 1
            ? Math.round(rawConfidence * 100)
            : Math.round(rawConfidence)
          : null;

        return {
          id: id || normalizeBreakTag(label),
          label: label || prettyBreakTag(id) || id,
          confidence,
          reason: String(entry.reason || "").trim(),
        };
      }
      return null;
    })
    .filter((item) => {
      if (!item?.id || matchSeen.has(item.id)) return false;
      matchSeen.add(item.id);
      return true;
    })
    .slice(0, 5);

  const suggestions = (Array.isArray(raw?.suggestions) ? raw.suggestions : [])
    .map((entry) => humanizeBreakText(entry))
    .filter(Boolean)
    .slice(0, 4);

  const legacyText = typeof raw?.text === "string" ? raw.text.trim() : "";
  const firstLegacyLine = legacyText
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);

  return {
    title: String(raw?.title || fallback.title).trim() || fallback.title,
    summary:
      humanizeBreakText(raw?.summary) ||
      humanizeBreakText(firstLegacyLine) ||
      fallback.summary,
    motifs: motifs.length ? motifs : fallback.motifs,
    boardMatches: boardMatches.map((item) => ({
      ...item,
      reason: humanizeBreakReason(item?.reason),
    })),
    suggestions: suggestions.length ? suggestions : fallback.suggestions,
    clipEnabled: raw?.clipEnabled === true || /\bclip:\s*on\b/i.test(legacyText),
  };
}

export default function PostFocusBlock({ data, ui, behavior }) {
  const { emitIntent, userSubAccount, verseName, routeState, isAestheticTablet } = useVerse();
  const runtime = useVerseRuntime();

  const BASE_URL = import.meta.env.VITE_API_BASE_URL;

  const initialPost = data?.post || null;
  const [post, setPost] = useState(initialPost);
  const [activePostId, setActivePostId] = useState(data?.postId || initialPost?.id || null);
  const [navStack, setNavStack] = useState([]); // history of postIds for back navigation

  const [leftView, setLeftView] = useState("stats"); // stats | comments | saves
  const [rightView, setRightView] = useState("breakdown");
  const [breakdown, setBreakdown] = useState(data?.breakdown || null);
  const [related, setRelated] = useState(Array.isArray(data?.related) ? data.related : []);
  const [loading, setLoading] = useState(false);
  const [liking, setLiking] = useState(false);
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [boardsLoaded, setBoardsLoaded] = useState(false);
  const [availableBoards, setAvailableBoards] = useState([]);
  const [savedBoardIds, setSavedBoardIds] = useState(new Set());
  const [savingBoardId, setSavingBoardId] = useState(null);
  // save feedback now uses toast notifications
  const [savesRefreshTick, setSavesRefreshTick] = useState(0);
  const [boardPickerMounted, setBoardPickerMounted] = useState(false);
  const [boardPickerClosing, setBoardPickerClosing] = useState(false);
  const [tabletCommentsOpen, setTabletCommentsOpen] = useState(false);
  const [tabletCommentsClosing, setTabletCommentsClosing] = useState(false);
  const [tabletCommentsDragOffset, setTabletCommentsDragOffset] = useState(0);
  const [tabletPostHeight, setTabletPostHeight] = useState(0);
  const [mediaOverlayOpen, setMediaOverlayOpen] = useState(false);
  const [mediaOverlayClosing, setMediaOverlayClosing] = useState(false);
  const [confirmPostDelete, setConfirmPostDelete] = useState(false);
  const savePickerRef = useRef(null);
  const rightPanelScrollRef = useRef(null);
  const preBoardPickerScrollTopRef = useRef(0);
  const boardPickerWasOpenRef = useRef(false);
  const boardPickerCloseTimerRef = useRef(null);
  const focusScrollRef = useRef(null);
  const relatedScrollRef = useRef(null);
  const pendingRelatedScrollResetRef = useRef(false);
  const tabletCommentsDragRef = useRef(null);
  const tabletPostInnerRef = useRef(null);
  const mediaOverlayDialogRef = useRef(null);
  const mediaOverlayCloseButtonRef = useRef(null);
  const mediaOverlayReturnFocusRef = useRef(null);
  const mediaOverlayReturnFrameRef = useRef(null);
  const mediaOverlayCloseTimerRef = useRef(null);
  const carouselIndexRef = useRef(0);

  const rawVerseType =
    runtime.verseType ||
    behavior?.verseType ||
    data?.verseType ||
    userSubAccount?.versetype ||
    verseName;
  const verseType = normalizeVerseAvailabilityKey(rawVerseType) || "aesthetics";
  const verseId = runtime.verseId;
  const subAccId = runtime.subaccountId || userSubAccount?.id || null;
  const isOwnPost = Boolean(
    post && subAccId != null
    && String(post?.subAccId ?? post?.author?.subAccId ?? post?.author?.id ?? "") === String(subAccId)
  );

  const cfg = useMemo(() => {
    const endpointBase = behavior?.endpointBase || "/verses";
    return {
      endpointBase,
      autoFetch: behavior?.autoFetch ?? true,
      endpoints: {
        getPost: behavior?.endpoints?.getPost || `${endpointBase}/feed/item`,
        toggleLike: behavior?.endpoints?.toggleLike || `${endpointBase}/posts/:postId/like`,
      },
      comments: {
        getComments: behavior?.endpoints?.getComments || `${endpointBase}/posts/:postId/comments`,
        addComment: behavior?.endpoints?.addComment || `${endpointBase}/posts/:postId/comments`,
        autoFetch: behavior?.commentsBehavior?.autoFetch ?? true,
      },
      saves: {
        getSaves: behavior?.savesBehavior?.getSaves || `${endpointBase}/posts/:postId/saves`,
        autoFetch: behavior?.savesBehavior?.autoFetch ?? true,
      },
    };
  }, [behavior]);

  const handleIntent = useCallback(
    (type, payload = {}, meta = {}) => emitIntent({ type, from: "PostFocusBlock", payload, meta }),
    [emitIntent]
  );

  const deletePost = useCallback(async () => {
    if (!post?.id || isSeedAssetLikePost(post)) return;
    try {
      await axios.delete(`/verses/aesthetic/posts/${encodeURIComponent(post.id)}`, { params: { verseType, verseId } });
      toast.success("Post removed");
      handleIntent("CLOSE_POST_FOCUS", { ignorePFReturnTo: true });
    } catch (error) {
      toast.error(error?.response?.data?.error || "Could not remove this post.");
    }
  }, [handleIntent, post, verseId, verseType]);

  const activeBoards = useMemo(
    () => (Array.isArray(availableBoards) ? availableBoards.filter(isBoardActive) : []),
    [availableBoards]
  );

  const orderedBoards = useMemo(() => {
    return activeBoards
      .map((board, index) => {
        const boardId = String(board?.id || "");
        const saved = boardId && savedBoardIds.has(boardId);
        const privateBoard = isBoardPrivate(board);
        const rank = saved ? 0 : privateBoard ? 1 : 2;
        return { board, index, rank };
      })
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.index - b.index;
      })
      .map((row) => row.board);
  }, [activeBoards, savedBoardIds]);

  const fetchBoardsForPicker = useCallback(async (postId) => {
    if (!verseType) return;
    if (extractSeedAssetId(postId)) return;

    try {
      setBoardsLoading(true);
      setBoardsError("");
      setBoardsLoaded(false);

      const [boardsRes, savesRes] = await Promise.allSettled([
        axios.get("/verses/boards", {
          params: { verseType, verseId, subAccId: subAccId || undefined, previewPerBoard: 0, limit: 80 },
        }),
        postId
          ? axios.get("/verses/boards/my-saves", { params: { verseType, verseId, postId } })
          : Promise.resolve(null),
      ]);

      setAvailableBoards(
        boardsRes.status === "fulfilled" && Array.isArray(boardsRes.value?.data?.boards)
          ? boardsRes.value.data.boards
          : []
      );

      if (savesRes.status === "fulfilled" && savesRes.value) {
        const ids = savesRes.value.data?.boardIds;
        setSavedBoardIds(new Set((Array.isArray(ids) ? ids : []).map(String)));
      }

      if (boardsRes.status === "rejected") {
        const e = boardsRes.reason;
        setBoardsError(
          e?.response?.data?.error ||
            e?.response?.data?.message ||
            "Could not load boards right now."
        );
      }
    } catch (e) {
      console.error("[PostFocus] fetch boards failed:", e);
      setAvailableBoards([]);
      setBoardsError("Could not load boards right now.");
    } finally {
      setBoardsLoading(false);
      setBoardsLoaded(true);
    }
  }, [subAccId, verseId, verseType]);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => (params?.[k] ?? `:${k}`));

  const restoreFocusScrollTop = useCallback((behavior = "smooth") => {
    const root = focusScrollRef.current;
    if (!root) return;

    try {
      root.scrollTo({ top: 0, left: 0, behavior });
    } catch {
      root.scrollTop = 0;
      root.scrollLeft = 0;
    }
  }, []);

  const restoreRelatedScrollTop = useCallback((behavior = "smooth") => {
    const relatedRoot = relatedScrollRef.current;
    if (!relatedRoot) return;

    try {
      relatedRoot.scrollTo({ top: 0, left: 0, behavior });
    } catch {
      relatedRoot.scrollTop = 0;
      relatedRoot.scrollLeft = 0;
    }
  }, []);

  const bumpCommentCount = useCallback((delta = 1) => {
    setPost((p) =>
      p ? { ...p, commentCount: Math.max(0, Number(p.commentCount || 0) + delta) } : p
    );
  }, []);

  const normalizePost = (p) => {
    if (!p) return null;

    if (isSeedAssetLikePost(p)) {
      const seedAssetId = extractSeedAssetId(p?.seedAssetId || p?.seed_asset_id || p?.id);
      const createdAt =
        p?.createdAt ||
        p?.created_at ||
        p?.publishedAt ||
        p?.published_at ||
        p?.processedAt ||
        p?.processed_at ||
        null;
      const media =
        p?.media ||
        (p?.imageUrl || p?.image_url || p?.coverUrl || p?.cover_url || p?.thumbUrl || p?.thumb_url
          ? [{
              url: p?.imageUrl || p?.image_url || p?.coverUrl || p?.cover_url || p?.thumbUrl || p?.thumb_url,
              thumbUrl: p?.thumbUrl || p?.thumb_url || p?.imageUrl || p?.image_url || p?.coverUrl || p?.cover_url || null,
              type: "image",
            }]
          : []);

      return {
        id: String(p?.id || (seedAssetId ? `seed:${seedAssetId}` : "")).trim() || null,
        seedAssetId,
        moderation: p.moderation || p._moderation,
        contentOrigin: SEED_ASSET_CONTENT_ORIGIN,
        subAccId: null,
        postType: "editorial_seed",
        text: String(p?.text || p?.caption_raw || p?.captionRaw || "").trim(),
        hashtags: Array.isArray(p?.hashtags) ? p.hashtags : [],
        createdAt,
        likeCount: Math.max(0, Number(p?.likeCount ?? p?.like_count ?? 0)),
        commentCount: Math.max(0, Number(p?.commentCount ?? p?.comment_count ?? 0)),
        saveCount: Math.max(0, Number(p?.saveCount ?? p?.save_count ?? 0)),
        likedByMe: Boolean(p?.likedByMe ?? p?.liked_by_me),
        viewCount: Math.max(0, Number(p?.viewCount ?? p?.view_count ?? 0)),
        author: {
          id: "rora-editorial",
          subAccId: null,
          username: String(p?.author?.username || RORA_EDITORIAL_USERNAME).replace(/^@+/, "") || RORA_EDITORIAL_USERNAME,
          name: String(p?.author?.name || p?.displayName || RORA_EDITORIAL_NAME).trim() || RORA_EDITORIAL_NAME,
          pfp: p?.author?.pfp || null,
        },
        media,
        sourcePlatform: p?.sourcePlatform || p?.source_platform || null,
        sourcePageUrl: p?.sourcePageUrl || p?.source_page_url || null,
        sourceUrl: p?.sourceUrl || p?.source_url || null,
        creatorName: p?.creatorName || p?.creator_name || null,
        creatorUrl: p?.creatorUrl || p?.creator_url || null,
        licenseType: p?.licenseType || p?.license_type || null,
        licenseUrl: p?.licenseUrl || p?.license_url || null,
        attributionText: p?.attributionText || p?.attribution_text || null,
        feedEligible: Boolean(p?.feedEligible),
        moderationStatus: p?.moderationStatus || p?.moderation_status || null,
      };
    }

    const profile = p.user_profile || p.userProfile || p.author || {};
    const media = p.media || null;
    const subAccId = getPacketSubaccountId(p, profile);
    const counts = getPacketMetricCounts(p);

    return {
      id: p.id,
      moderation: p.moderation || p._moderation,
      subAccId,
      postType: getPacketPostType(p),
      text: getPacketPostText(p),
      hashtags: p.hashtags || [],
      createdAt: getPacketCreatedAt(p),
      likeCount: counts.likes,
      commentCount: counts.comments,
      saveCount: counts.saves,
      likedByMe: getPacketLikedByMe(p),
      viewCount: counts.views,

      author: {
        id: profile.id,
        subAccId,
        username: getPacketAuthorUsername(p, profile),
        name: profile.name || getPacketAuthorUsername(p, profile),
        pfp: profile.pfp || profile.profile_picture || null,
      },

      media,
    };
  };

  const extractMediaItems = useCallback((rawMedia) => {
    if (!rawMedia) return [];

    if (Array.isArray(rawMedia)) {
      return rawMedia
        .map((x) => ({
          url: x.url || x.src || x.media_url,
          type: x.type || x.media_type || "image",
        }))
        .filter((x) => !!x.url);
    }

    if (Array.isArray(rawMedia.items)) return extractMediaItems(rawMedia.items);

    if (rawMedia.url || rawMedia.src) {
      return [{ url: rawMedia.url || rawMedia.src, type: rawMedia.type || "image" }];
    }

    return [];
  }, []);

  const postUnavailable = postMediaView(post).unavailable;
  useEffect(() => {
    if (!postUnavailable) return;
    setMediaOverlayOpen(false);
    setMediaOverlayClosing(false);
    setTabletCommentsOpen(false);
    setBoardPickerOpen(false);
    setBoardPickerMounted(false);
    setConfirmPostDelete(false);
    setLeftView("stats");
  }, [postUnavailable]);

  const mediaItems = useMemo(() => extractMediaItems(post?.media), [post?.media, extractMediaItems]);
  const {
    viewportRef: mediaOverlayViewportRef,
    index: mediaOverlayIndex,
    goToIndex: goToMediaOverlayIndex,
    shiftBy: shiftMediaOverlay,
    viewportProps: mediaOverlayViewportProps,
    reducedMotion: mediaOverlayReducedMotion,
  } = useAestheticCarousel({
    count: mediaItems.length,
    resetKey: post?.id,
    active: mediaOverlayOpen,
  });
  const resolvedPostId = useMemo(() => {
    const normalizedPostId = String(post?.id || "").trim();
    if (/^\d+$/.test(normalizedPostId)) return normalizedPostId;
    const fallbackId = String(activePostId || "").trim();
    return fallbackId || null;
  }, [post?.id, activePostId]);
  const hasResolvedNumericPost = useMemo(
    () => /^\d+$/.test(String(post?.id || "").trim()),
    [post?.id]
  );
  const activeSeedAssetId = useMemo(
    () =>
      extractSeedAssetId(post?.seedAssetId || post?.seed_asset_id)
      || (!hasResolvedNumericPost ? extractSeedAssetId(resolvedPostId) : null)
      || extractSeedAssetId(initialPost?.seedAssetId || initialPost?.seed_asset_id || initialPost?.id),
    [
      hasResolvedNumericPost,
      initialPost?.id,
      initialPost?.seedAssetId,
      initialPost?.seed_asset_id,
      post?.seedAssetId,
      post?.seed_asset_id,
      resolvedPostId,
    ]
  );
  const isSeedAssetPost = !hasResolvedNumericPost && (Boolean(activeSeedAssetId) || isSeedAssetLikePost(post));
  const breakdownData = useMemo(
    () => normalizeBreakdownPayload(breakdown, post),
    [breakdown, post]
  );

  const getSmoothBehavior = useCallback(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return "auto";
    }
    return "smooth";
  }, []);

  const ensureBoardPickerVisible = useCallback((behavior = "smooth") => {
    const panel = rightPanelScrollRef.current;
    const root = savePickerRef.current;
    if (!panel || !root) return;

    const dropdown = root.querySelector(".v-postFocus-saveDropdown");
    const target = dropdown || root;
    const panelRect = panel.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();

    // Rect differences are viewport pixels; scrollTop is a layout length.
    const overBottom = toLayoutLength(targetRect.bottom + 12 - panelRect.bottom);
    const overTop = toLayoutLength(panelRect.top + 10 - targetRect.top);

    if (overBottom > 0) {
      const top = panel.scrollTop + overBottom;
      try {
        panel.scrollTo({ top, behavior });
      } catch {
        panel.scrollTop = top;
      }
      return;
    }

    if (overTop > 0) {
      const top = Math.max(0, panel.scrollTop - overTop);
      try {
        panel.scrollTo({ top, behavior });
      } catch {
        panel.scrollTop = top;
      }
    }
  }, []);

  // Fetch post + related
  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!activePostId) return;

    let cancelled = false;

    const run = async () => {
      try {
        setLoading(true);

        const res = await axios.get(cfg.endpoints.getPost, {
          params: { verseType, verseId, postId: activePostId, relatedLimit: 24 },
        });

        const payloadPost =
          res.data?.post ||
          res.data?.item?.post ||
          res.data?.item ||
          res.data;

        if (import.meta.env.DEV) {
          console.log("feed/item view fields:", {
            view_count: payloadPost?.view_count,
            viewCount: payloadPost?.viewCount,
            full: payloadPost,
          });
        }

        const nextPost = normalizePost(payloadPost);
        const nextBreakdown = res.data?.breakdown || null;
        const nextRelated = Array.isArray(res.data?.related) ? res.data.related : [];

        if (!cancelled) {
          setPost(prev => {
            if (!prev) return nextPost;
            return {
              ...nextPost,
              viewCount: Math.max(Number(prev.viewCount || 0), Number(nextPost.viewCount || 0)),
            };
          });
          setBreakdown(nextBreakdown);
          setRelated(nextRelated);
        }
      } catch (e) {
        if (!cancelled) console.error("[PostFocus] fetch failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => { cancelled = true; };
  }, [cfg.autoFetch, cfg.endpoints.getPost, activePostId, verseId, verseType, routeState?.boardMutationNonce]);

  // Reset nav stack + active post when the block is opened for a new source post
  const sourcePostId = data?.postId || initialPost?.id || null;
  useEffect(() => {
    setNavStack([]);
    setPost(initialPost ? normalizePost(initialPost) : null);
    setBreakdown(data?.breakdown || null);
    // Only reset activePostId to source if it has actually changed from the source
    setActivePostId(sourcePostId);
  }, [data?.breakdown, initialPost, sourcePostId]);

  useEffect(() => {
    if (!data?.post) return;
    setPost(normalizePost(data.post));
  }, [data?.post]);

  useEffect(() => {
    const valid = ["stats", "comments", "saves"];
    const requested = data?.initialLeftView;
    const seedLikeRoute = isSeedAssetPost;
    setLeftView(
      isAestheticTablet || seedLikeRoute
        ? "stats"
        : valid.includes(requested)
        ? requested
        : "stats"
    );
    setRightView("breakdown");
    setBreakdown(data?.breakdown || null);
  }, [data?.initialLeftView, data?.breakdown, isAestheticTablet, isSeedAssetPost, resolvedPostId]);

  useEffect(() => {
    if (!isAestheticTablet) {
      setTabletCommentsOpen(false);
      setTabletCommentsDragOffset(0);
      return;
    }

    const requested = data?.initialLeftView;
    if (isSeedAssetPost) {
      setTabletCommentsOpen(false);
      setTabletCommentsDragOffset(0);
      return;
    }
    setTabletCommentsOpen(requested === "comments");
    setTabletCommentsDragOffset(0);
  }, [data?.initialLeftView, isAestheticTablet, isSeedAssetPost, resolvedPostId]);

  useEffect(() => {
    if (!boardPickerOpen) return;
    if (!resolvedPostId) return;
    if (isSeedAssetPost) return;
    fetchBoardsForPicker(resolvedPostId);
  }, [boardPickerOpen, fetchBoardsForPicker, isSeedAssetPost, resolvedPostId]);

  useEffect(() => {
    if (!resolvedPostId) return;
    if (isSeedAssetPost) return;
    fetchBoardsForPicker(resolvedPostId);
  }, [fetchBoardsForPicker, isSeedAssetPost, resolvedPostId, routeState?.profileBoardsNonce, routeState?.boardMutationNonce]);

  useEffect(() => {
    if (!boardPickerOpen) return;

    const closeOnOutside = (event) => {
      const root = savePickerRef.current;
      if (root && !root.contains(event.target)) {
        setBoardPickerOpen(false);
      }
    };

    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setBoardPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutside);
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [boardPickerOpen]);

  useEffect(() => {
    if (boardPickerCloseTimerRef.current) {
      clearTimeout(boardPickerCloseTimerRef.current);
      boardPickerCloseTimerRef.current = null;
    }

    if (boardPickerOpen) {
      setBoardPickerMounted(true);
      setBoardPickerClosing(false);
      return undefined;
    }

    if (!boardPickerMounted) return undefined;

    setBoardPickerClosing(true);
    boardPickerCloseTimerRef.current = setTimeout(() => {
      setBoardPickerMounted(false);
      setBoardPickerClosing(false);
      boardPickerCloseTimerRef.current = null;
    }, 180);

    return () => {
      if (boardPickerCloseTimerRef.current) {
        clearTimeout(boardPickerCloseTimerRef.current);
        boardPickerCloseTimerRef.current = null;
      }
    };
  }, [boardPickerOpen, boardPickerMounted]);

  useEffect(() => {
    const panel = rightPanelScrollRef.current;
    if (!panel) return;

    const wasOpen = boardPickerWasOpenRef.current;
    boardPickerWasOpenRef.current = boardPickerOpen;

    if (boardPickerOpen && !wasOpen) {
      preBoardPickerScrollTopRef.current = panel.scrollTop;

      const raf = requestAnimationFrame(() => {
        ensureBoardPickerVisible(getSmoothBehavior());
      });

      return () => cancelAnimationFrame(raf);
    }

    if (!boardPickerOpen && wasOpen) {
      const targetTop = preBoardPickerScrollTopRef.current;
      try {
        panel.scrollTo({ top: targetTop, behavior: getSmoothBehavior() });
      } catch {
        panel.scrollTop = targetTop;
      }
    }

    return undefined;
  }, [boardPickerOpen, ensureBoardPickerVisible, getSmoothBehavior]);

  useEffect(() => {
    if (!boardPickerOpen) return;

    const raf = requestAnimationFrame(() => {
      ensureBoardPickerVisible(getSmoothBehavior());
    });

    return () => cancelAnimationFrame(raf);
  }, [boardPickerOpen, boardsLoading, orderedBoards.length, boardsError, ensureBoardPickerVisible, getSmoothBehavior]);

  useEffect(() => {
    setBoardPickerOpen(false);

    setSavingBoardId(null);
    setSavedBoardIds(new Set());
    setSavesRefreshTick(0);
  }, [activePostId]);

  useEffect(() => {
    if (!tabletCommentsOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setTabletCommentsOpen(false);
        setTabletCommentsDragOffset(0);
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [tabletCommentsOpen]);

  useEffect(() => {
    const active = isAestheticTablet && tabletCommentsOpen;
    document.body.classList.toggle("is-aesthetic-tablet-comments-open", active);
    return () => document.body.classList.remove("is-aesthetic-tablet-comments-open");
  }, [isAestheticTablet, tabletCommentsOpen]);

  useEffect(() => {
    if (!isAestheticTablet) {
      setTabletPostHeight(0);
      return undefined;
    }

    const root = tabletPostInnerRef.current;
    if (!root) return undefined;

    const measure = () => {
      const nextHeight = Math.max(0, Math.ceil(root.getBoundingClientRect().height || 0));
      setTabletPostHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    };

    measure();

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => measure());
      ro.observe(root);
    }

    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activePostId, isAestheticTablet, post?.id, post?.text, post?.hashtags?.length, mediaItems.length, tabletCommentsOpen]);

  useEffect(() => {
    if (!pendingRelatedScrollResetRef.current) return;
    pendingRelatedScrollResetRef.current = false;

    const raf = requestAnimationFrame(() => {
      restoreFocusScrollTop("smooth");
      restoreRelatedScrollTop("smooth");
    });
    const settle = setTimeout(() => {
      restoreFocusScrollTop("auto");
      restoreRelatedScrollTop("auto");
    }, 220);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [activePostId, restoreFocusScrollTop, restoreRelatedScrollTop]);

  const toggleLike = async () => {
    if (!post?.id || liking) return;

    const prevLiked = !!post.likedByMe;
    const prevCount = Number(post.likeCount || 0);

    if (isSeedAssetPost) {
      if (!post?.seedAssetId || prevLiked) return;

      const optimisticCount = Math.max(1, prevCount + 1);
      setPost((p) => (p ? { ...p, likedByMe: true, likeCount: optimisticCount } : p));
      setLiking(true);

      try {
        const res = await axios.post(FEED_SEED_EVENT_ENDPOINT, {
          verseType,
          assetId: post.seedAssetId,
          eventType: "like",
          metadata: { surface: "post_focus" },
        });

        const state = res?.data?.state || {};
        setPost((p) =>
          p
            ? {
                ...p,
                likedByMe: state?.likedByMe === true,
                likeCount: state?.likedByMe === true ? Math.max(optimisticCount, 1) : prevCount,
              }
            : p
        );
      } catch (e) {
        setPost((p) => (p ? { ...p, likedByMe: prevLiked, likeCount: prevCount } : p));
        console.error("[PostFocus] seed like failed:", e);
      } finally {
        setLiking(false);
      }
      return;
    }

    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    setPost((p) => (p ? { ...p, likedByMe: optimisticLiked, likeCount: optimisticCount } : p));
    setLiking(true);

    try {
      const url = buildUrl(cfg.endpoints.toggleLike, { postId: post.id });
      const res = await withVersePostCounts(post.id, "likeCount", () => axios.post(url, { verseType, verseId }));

      const payload = res.data?.payload || {};
      const liked = !!payload.liked;
      const likeCount = acknowledgedVerseLikeCount(res.data, post.id, prevCount);

      setPost((p) => (p ? { ...p, likedByMe: liked, likeCount } : p));
    } catch (e) {
      // rollback
      setPost((p) => (p ? { ...p, likedByMe: prevLiked, likeCount: prevCount } : p));
      console.error("[PostFocus] toggleLike failed:", e);
    } finally {
      setLiking(false);
    }
  };

  const handlePostMediaDoubleLike = useCallback(() => {
    if (postUnavailable || !isAestheticTablet || !post?.id || liking || post?.likedByMe) return;
    void toggleLike();
  }, [isAestheticTablet, liking, post?.id, post?.likedByMe, postUnavailable, toggleLike]);

  const legacyImages = usePostImageGallery({ post, items: mediaItems.map(item => ({ ...item, url: resolveMediaUrl(item.url, BASE_URL) })), verseId: verseId || 0 });
  const openMediaOverlayRef = useRef(null);

  const handlePostMediaSingleTap = useCallback(() => {
    openMediaOverlayRef.current?.(carouselIndexRef.current);
  }, []);

  const postMediaDoubleTap = useDoubleTapAction({
    enabled: isAestheticTablet,
    onDoubleTap: handlePostMediaDoubleLike,
    onSingleTap: handlePostMediaSingleTap,
  });

  const postMediaInteractionHandlers = isAestheticTablet
    ? {
        onClick: postMediaDoubleTap.onClick,
        onDoubleClick: postMediaDoubleTap.onDoubleClick,
        onTouchStart: postMediaDoubleTap.onTouchStart,
        onTouchMove: postMediaDoubleTap.onTouchMove,
        onTouchEnd: postMediaDoubleTap.onTouchEnd,
        onTouchCancel: postMediaDoubleTap.onTouchCancel,
      }
    : { onClick: event => { if (!event.target.closest('button, video, a')) { event.currentTarget.focus({ preventScroll: true }); legacyImages.open(carouselIndexRef.current); } } };

  const onCarouselIndexChange = useCallback((idx) => {
    carouselIndexRef.current = idx;
  }, []);

  const openProfile = (subAccIdOrUserId) => {
    if (!subAccIdOrUserId) return;
    handleIntent("OPEN_USER_OVERLAY", { subAccId: subAccIdOrUserId, verseType });
  };

  const close = () => handleIntent("CLOSE_POST_FOCUS");
  const closeToFeed = () => handleIntent("CLOSE_POST_FOCUS", { ignorePFReturnTo: true });

  const focusRelated = (id) => {
    if (!id) return;
    // Push current post to the back stack before navigating
    const currentFocusId = resolvedPostId || activePostId;
    if (currentFocusId) setNavStack((prev) => [...prev, currentFocusId]);
    pendingRelatedScrollResetRef.current = true;
    setActivePostId(id);
  };

  const onBack = () => {
    if (isAestheticTablet && tabletCommentsOpen) {
      setTabletCommentsOpen(false);
      setTabletCommentsDragOffset(0);
      return;
    }

    // Step 1: if left panel is open (comments/saves), collapse it first
    if (leftView !== "stats") {
      setLeftView("stats");
      return;
    }
    // Step 2: if there's post history, go back to the previous post
    if (navStack.length > 0) {
      const next = [...navStack];
      const prevPostId = next.pop();
      setNavStack(next);
      setActivePostId(prevPostId);
      return;
    }
    // Step 3: nothing left — close the focus view
    close();
  };

  // The generic focus is a center replacement, not an overlay. Register its
  // existing Back order so the Verse's edge gesture and native Back can reach
  // it, while sheets opened later retain priority above it.
  useDismissLayer(true, onBack);

  const toggleBoardPicker = () => {
    if (!resolvedPostId || isSeedAssetPost) return;

    setBoardPickerOpen((prev) => !prev);
  };

  const openTabletComments = useCallback(() => {
    setTabletCommentsDragOffset(0);
    setTabletCommentsClosing(false);
    setTabletCommentsOpen(true);
  }, []);

  const closeTabletComments = useCallback(() => {
    setTabletCommentsClosing(true);
    setTimeout(() => {
      setTabletCommentsOpen(false);
      setTabletCommentsClosing(false);
      setTabletCommentsDragOffset(0);
    }, 220);
  }, []);

  const startTabletCommentsDrag = useCallback((event) => {
    if (!tabletCommentsOpen) return;

    const pointerY = Number(event.clientY || 0);
    tabletCommentsDragRef.current = {
      pointerY,
      offset: tabletCommentsDragOffset,
    };

    const onMove = (moveEvent) => {
      if (!tabletCommentsDragRef.current) return;
      const delta = Math.max(0, Number(moveEvent.clientY || 0) - tabletCommentsDragRef.current.pointerY);
      tabletCommentsDragRef.current.offset = delta;
      setTabletCommentsDragOffset(delta);
    };

    const onUp = (upEvent) => {
      if (event.currentTarget?.releasePointerCapture && upEvent.pointerId != null) {
        try {
          event.currentTarget.releasePointerCapture(upEvent.pointerId);
        } catch {
          // ignore capture cleanup failures on browsers that do not support it
        }
      }

      const nextOffset = Math.max(0, tabletCommentsDragRef.current?.offset || tabletCommentsDragOffset);
      tabletCommentsDragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);

      if (nextOffset >= 110) {
        closeTabletComments();
        return;
      }

      setTabletCommentsDragOffset(0);
    };

    if (event.currentTarget?.setPointerCapture && event.pointerId != null) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // ignore browsers that fail pointer capture on synthetic mouse paths
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [closeTabletComments, tabletCommentsDragOffset, tabletCommentsOpen]);

  // ── Media overlay (single-tap image viewer) ──
  const openMediaOverlay = useCallback((startIndex = 0) => {
    if (postUnavailable || !mediaItems.length) return;
    mediaOverlayReturnFocusRef.current = document.activeElement;
    setMediaOverlayClosing(false);
    goToMediaOverlayIndex(startIndex, { animate: false });
    setMediaOverlayOpen(true);
  }, [goToMediaOverlayIndex, mediaItems.length, postUnavailable]);
  openMediaOverlayRef.current = openMediaOverlay;

  const closeMediaOverlay = useCallback(() => {
    if (mediaOverlayCloseTimerRef.current) {
      window.clearTimeout(mediaOverlayCloseTimerRef.current);
    }
    setMediaOverlayClosing(true);
    if (mediaOverlayReducedMotion) {
      setMediaOverlayOpen(false);
      setMediaOverlayClosing(false);
      return;
    }
    mediaOverlayCloseTimerRef.current = window.setTimeout(() => {
      setMediaOverlayOpen(false);
      setMediaOverlayClosing(false);
      mediaOverlayCloseTimerRef.current = null;
    }, 200);
  }, [mediaOverlayReducedMotion]);

  useDismissLayer(mediaOverlayOpen && !mediaOverlayClosing, closeMediaOverlay);

  useEffect(() => {
    if (!mediaOverlayOpen || postUnavailable) return undefined;
    const dialog = mediaOverlayDialogRef.current;
    dialog?.showModal();
    if (mediaOverlayReturnFrameRef.current != null) {
      window.cancelAnimationFrame(mediaOverlayReturnFrameRef.current);
      mediaOverlayReturnFrameRef.current = null;
    }
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const modalSiblings = dialog?.parentElement
      ? [...dialog.parentElement.children]
          .filter((node) => node !== dialog)
          .map((node) => ({
            node,
            inert: node.hasAttribute("inert"),
            ariaHidden: node.getAttribute("aria-hidden"),
          }))
      : [];
    modalSiblings.forEach(({ node }) => {
      node.setAttribute("inert", "");
      node.setAttribute("aria-hidden", "true");
    });

    const focusFrame = window.requestAnimationFrame(() => {
      mediaOverlayCloseButtonRef.current?.focus({ preventScroll: true });
    });

    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMediaOverlay();
        return;
      }
      if (event.key === "ArrowLeft" && mediaItems.length > 1) {
        event.preventDefault();
        event.stopPropagation();
        shiftMediaOverlay(-1, { wrap: true });
        return;
      }
      if (event.key === "ArrowRight" && mediaItems.length > 1) {
        event.preventDefault();
        event.stopPropagation();
        shiftMediaOverlay(1, { wrap: true });
        return;
      }
      if (event.key !== "Tab" || !dialog) return;

      const focusable = [...dialog.querySelectorAll(
        "button:not([disabled]), video[controls], [href], [tabindex]:not([tabindex='-1'])"
      )].filter((node) => node.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", onKey, true);
    return () => {
      dialog?.close();
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = previousBodyOverflow;
      modalSiblings.forEach(({ node, inert, ariaHidden }) => {
        if (inert) node.setAttribute("inert", "");
        else node.removeAttribute("inert");
        if (ariaHidden == null) node.removeAttribute("aria-hidden");
        else node.setAttribute("aria-hidden", ariaHidden);
      });
      const returnTarget = mediaOverlayReturnFocusRef.current;
      if (returnTarget?.isConnected && typeof returnTarget.focus === "function") {
        mediaOverlayReturnFrameRef.current = window.requestAnimationFrame(() => {
          mediaOverlayReturnFrameRef.current = null;
          returnTarget.focus({ preventScroll: true });
        });
      }
    };
  }, [closeMediaOverlay, mediaItems.length, mediaOverlayOpen, postUnavailable, shiftMediaOverlay]);

  useEffect(() => () => {
    if (mediaOverlayCloseTimerRef.current) window.clearTimeout(mediaOverlayCloseTimerRef.current);
    if (mediaOverlayReturnFrameRef.current != null) window.cancelAnimationFrame(mediaOverlayReturnFrameRef.current);
  }, []);

  const openCreateBoard = () => {
    setBoardPickerOpen(false);
    toast("Create a board, then tap Save to board again.");
    handleIntent("OPEN_BOARD_CREATION", { subAccId, verseType, verseId });
  };

  const savePostToBoard = async (board) => {
    const boardId = board?.id;
    if (!boardId || !post?.id || !verseType || savingBoardId) return;
    if (savedBoardIds.has(String(boardId))) return; // already saved, no-op

    const boardKey = String(boardId);
    const prevSaveCount = Math.max(0, Number(post?.saveCount || 0));
    const prevBoardCount = getBoardItemCount(board);

    try {
      setSavingBoardId(boardId);
      setBoardsError("");
  

      // Optimistic: mark board as saved and bump visible save count instantly.
      setSavedBoardIds((prev) => {
        const next = new Set(prev);
        next.add(boardKey);
        return next;
      });
      setPost((p) =>
        p ? { ...p, saveCount: Math.max(0, Number(p.saveCount || 0) + 1) } : p
      );
      setAvailableBoards((prev) =>
        (Array.isArray(prev) ? prev : []).map((b) =>
          String(b?.id) === boardKey
            ? {
                ...b,
                itemCount: adjustBoardItemCount(b, 1),
              }
            : b
        )
      );

      const res = await axios.post(`/verses/boards/${boardId}/items`, {
        verseType,
        verseId,
        postId: post.id,
      });

      const added = res?.data?.added !== false;
      const nextSaveCount = Number(res?.data?.postSaveCount);
      const nextBoard = res?.data?.board || null;

      if (String(nextBoard?.id) === boardKey) {
        setAvailableBoards((prev) =>
          (Array.isArray(prev) ? prev : []).map((b) =>
            String(b?.id) === String(nextBoard.id)
              ? {
                  ...b,
                  itemCount: boardItemCount(preserveBoardCount(nextBoard, { ...board, itemCount: prevBoardCount })),
                  countsUnavailable: nextBoard.countsUnavailable === true,
                  items: Array.isArray(nextBoard.items) ? nextBoard.items : b?.items,
                }
              : b
          )
        );
      }

      if (String(nextBoard?.id) !== boardKey) {
        setAvailableBoards((prev) => prev.map((b) => String(b?.id) === boardKey
          ? { ...b, itemCount: prevBoardCount, countsUnavailable: true } : b));
      }

      setPost((p) => {
        if (!p) return p;
        if (Number.isFinite(nextSaveCount)) {
          return { ...p, saveCount: Math.max(0, nextSaveCount) };
        }
        return { ...p, saveCount: prevSaveCount };
      });

      if (added) {
        setSavesRefreshTick((n) => n + 1);
        setBoardPickerOpen(false);
        toast.success(`Saved to ${board?.name || "board"}.`);
      } else {
        toast(`Already saved in ${board?.name || "that board"}.`);
      }
    } catch (e) {
      // Roll back optimistic updates on failure.
      setSavedBoardIds((prev) => {
        const next = new Set(prev);
        next.delete(boardKey);
        return next;
      });
      setPost((p) => (p ? { ...p, saveCount: prevSaveCount } : p));
      setAvailableBoards((prev) =>
        (Array.isArray(prev) ? prev : []).map((b) =>
          String(b?.id) === boardKey
            ? { ...b, itemCount: prevBoardCount }
            : b
        )
      );

      console.error("[PostFocus] save to board failed:", e);
      toast.error(
        e?.response?.data?.error ||
        e?.response?.data?.message ||
        "Could not save this post to that board."
      );
    } finally {
      setSavingBoardId(null);
    }
  };

  const title = ui?.title || post?.author?.name || "Post";
  const sourceHref =
    post?.sourcePageUrl ||
    post?.sourceUrl ||
    mediaItems?.[0]?.url ||
    null;

  const openSource = useCallback(() => {
    if (!sourceHref || typeof window === "undefined") return;
    window.open(sourceHref, "_blank", "noopener,noreferrer");
  }, [sourceHref]);

  const renderPostPresentation = (mode = "desktop") => {
    const isTabletLayout = mode === "tablet";

    if (loading && !post) {
      return <LoadingState compact className="v-postFocus-loading" />;
    }

    if (!post) {
      return <div className="v-postFocus-empty">No post selected.</div>;
    }

    return (
      <>
        <div className="v-postFocus-authorRow">
          {post.author?.subAccId || post.author?.id ? (
            <button type="button" className="v-postFocus-author" onClick={() => openProfile(post.author?.subAccId || post.author?.id)}>
              {post.author?.pfp ? (
                <CardContain
                  dataType="image"
                  dimensions="3rem"
                  border="1px solid rgba(255,255,255,0.10)"
                  shape="circle"
                  upData={true}
                  content={post.author.pfp}
                />
              ) : (
                <div className="v-postFocus-authorFallback">{(post.author?.name || "?")[0]}</div>
              )}
              <div className="v-postFocus-authorMeta">
                <div className="v-postFocus-authorName">{post.author?.name || "User"}</div>
                <div className="v-postFocus-authorHandle">{post.author?.username ? `@${post.author.username}` : ""}</div>
              </div>
            </button>
          ) : (
            <div className="v-postFocus-author">
              {post.author?.pfp ? (
                <CardContain
                  dataType="image"
                  dimensions="3rem"
                  border="1px solid rgba(255,255,255,0.10)"
                  shape="circle"
                  upData={true}
                  content={post.author.pfp}
                />
              ) : (
                <div className="v-postFocus-authorFallback">{(post.author?.name || "?")[0]}</div>
              )}
              <div className="v-postFocus-authorMeta">
                <div className="v-postFocus-authorName">{post.author?.name || "User"}</div>
                <div className="v-postFocus-authorHandle">{post.author?.username ? `@${post.author.username}` : ""}</div>
              </div>
            </div>
          )}
        </div>

        {mediaItems.length ? (
          <PostMediaCarousel
            post={post}
            items={mediaItems}
            baseUrl={BASE_URL}
            postId={post?.id}
            interactionHandlers={postMediaInteractionHandlers}
            onOpenMedia={isAestheticTablet ? openMediaOverlay : legacyImages.open}
            onIndexChange={onCarouselIndexChange}
          />
        ) : postMediaView(post).loadingOnError ? <PostEmptyMedia post={post} className="v-carouselFrame" /> : null}

        <div className={`v-postFocus-caption${isTabletLayout ? " v-postFocus-caption--tablet" : ""}`}>
          {post.createdAt && post.text ? (
            <>
              <div className={`v-postFocus-authorHandle${isTabletLayout ? " v-postFocus-captionHandle" : " v-no-padding"}`}>
                {post.author?.username ? `@${post.author.username}: ` : ""}
              </div>
              <div className={`v-postFocus-text${isTabletLayout ? " v-postFocus-captionText" : " v-no-padding"}`}>
                {post.text}
                <span className={`v-postFocus-time${isTabletLayout ? "" : " v-no-padding"}`}>{getRelativeTime(post.createdAt)}</span>
              </div>
            </>
          ) : null}
        </div>

        {Array.isArray(post.hashtags) && post.hashtags.length ? (
          <div className="v-postFocus-tags">
            {post.hashtags.map((t, i) => (
              <span key={i} className="v-postFocus-tag">#{String(t).replace(/^#/, "")}</span>
            ))}
          </div>
        ) : null}

        {isOwnPost && !isSeedAssetPost ? (
          <div className="v-postFocus-ownerActions" aria-label="Manage your post">
            <button type="button" onClick={() => handleIntent("OPEN_POST_MODAL", { postId: post.id, post, mode: "edit" })}>
              <Pencil size={14} /> Edit post
            </button>
            {confirmPostDelete ? (
              <span className="v-postFocus-ownerDeleteConfirm">
                <span>Remove permanently?</span>
                <button type="button" onClick={() => setConfirmPostDelete(false)}>Keep</button>
                <button type="button" className="is-danger" onClick={deletePost}>Remove</button>
              </span>
            ) : (
              <button type="button" className="is-danger" onClick={() => setConfirmPostDelete(true)}>
                <Trash2 size={14} /> Remove post
              </button>
            )}
          </div>
        ) : null}

        {isTabletLayout ? (
          <div className="v-postFocus-tabletActions" aria-label="Post actions">
            <button
              type="button"
              className={`v-postFocus-tabletAction${post?.likedByMe ? " is-on" : ""}`}
              onClick={toggleLike}
              disabled={liking || (isSeedAssetPost && post?.likedByMe)}
              aria-label={`${post?.likedByMe ? "Unlike" : "Like"} post`}
            >
              <span className="v-postFocus-tabletActionIcon"><HeartI filled={!!post?.likedByMe} /></span>
              <span className="v-postFocus-tabletActionValue"><VersePostCount item={post} field="likeCount" value={post?.likeCount ?? 0} /></span>
            </button>
            {!isSeedAssetPost ? (
              <>
                <button
                  type="button"
                  className="v-postFocus-tabletAction"
                  onClick={openTabletComments}
                  aria-label="Comments"
                >
                  <span className="v-postFocus-tabletActionIcon"><CommentI /></span>
                  <span className="v-postFocus-tabletActionValue"><VersePostCount item={post} field="commentCount" value={post?.commentCount ?? 0} /></span>
                </button>
                <button
                  type="button"
                  className="v-postFocus-tabletAction"
                  onClick={() => handleIntent("SHARE_POST", { postId: post?.id, post, verseType })}
                >
                  <span className="v-postFocus-tabletActionIcon"><Share2 size={16} /></span>
                  <span className="v-postFocus-tabletActionValue">Share</span>
                </button>
                <span className="v-postFocus-tabletStat" aria-label="Board saves">
                  <span className="v-postFocus-tabletActionIcon"><StarI /></span>
                  <span className="v-postFocus-tabletActionValue">{post?.saveCount ?? 0}</span>
                </span>
              </>
            ) : null}
            <span className="v-postFocus-tabletStat" aria-label="Views">
              <span className="v-postFocus-tabletActionIcon"><EyeI /></span>
              <span className="v-postFocus-tabletActionValue">{post?.viewCount ?? 0}</span>
            </span>
          </div>
        ) : null}
      </>
    );
  };

  const renderBreakdownPanel = () => {
    if (isSeedAssetPost) {
      const sourceRows = [
        { label: "Source", value: post?.sourcePlatform || "Curated source" },
        { label: "Creator", value: post?.creatorName || "Unknown creator" },
        { label: "License", value: post?.licenseType || "Not provided" },
      ].filter((row) => row.value);

      return (
        <div className="v-postFocus-breakdown">
          <section className="v-postFocus-breakCard v-postFocus-breakIntro">
            <div className="v-postFocus-breakTitle">Curated by Rora</div>
            <p className="v-postFocus-breakText">
              {post?.text || post?.attributionText || "A curated visual from Aesthetic Verse."}
            </p>
          </section>

          <section className="v-postFocus-breakCard">
            <div className="v-postFocus-breakStrong">Source details</div>
            <ul className="v-postFocus-breakList">
              {sourceRows.map((row) => (
                <li key={row.label} className="v-postFocus-breakItem">
                  <span className="v-postFocus-dot" />
                  <div className="v-postFocus-breakItemBody">
                    <div className="v-postFocus-breakItemTop">
                      <span className="v-postFocus-breakItemMain">{row.label}</span>
                    </div>
                    <span className="v-postFocus-breakReason">{row.value}</span>
                  </div>
                </li>
              ))}
              {post?.attributionText ? (
                <li className="v-postFocus-breakItem">
                  <span className="v-postFocus-dot" />
                  <div className="v-postFocus-breakItemBody">
                    <div className="v-postFocus-breakItemTop">
                      <span className="v-postFocus-breakItemMain">Credit</span>
                    </div>
                    <span className="v-postFocus-breakReason">{post.attributionText}</span>
                  </div>
                </li>
              ) : null}
            </ul>
            {sourceHref ? (
              <div className="v-postFocus-saveFlow">
                <button
                  type="button"
                  className="v-postFocus-primary"
                  onClick={openSource}
                >
                  View original source
                </button>
              </div>
            ) : null}
          </section>
        </div>
      );
    }

    return (
      <div className="v-postFocus-breakdown">
        <section className="v-postFocus-breakCard v-postFocus-breakIntro">
          <div className="v-postFocus-breakTitle">{breakdownData.title}</div>
          <p className="v-postFocus-breakText">{breakdownData.summary}</p>
        </section>

        <section className="v-postFocus-breakCard">
          <div className="v-postFocus-breakStrong">Key motifs</div>
          <ul className="v-postFocus-breakList">
            {breakdownData.motifs.length ? (
              breakdownData.motifs.map((motif, idx) => (
                <li
                  key={`motif-${motif.id || idx}`}
                  className="v-postFocus-breakItem"
                >
                  <span className="v-postFocus-dot" />
                  <span className="v-postFocus-breakItemMain">{motif.label}</span>
                </li>
              ))
            ) : (
              <li className="v-postFocus-breakItem">
                <span className="v-postFocus-dot" />
                <span className="v-postFocus-breakItemMain">Collecting motifs from this post.</span>
              </li>
            )}
          </ul>
        </section>

        <section className="v-postFocus-breakCard">
          <div className="v-postFocus-breakStrong">Board matches</div>
          <ul className="v-postFocus-breakList">
            {breakdownData.boardMatches.length ? (
              breakdownData.boardMatches.map((match, idx) => (
                <li
                  key={`match-${match.id || idx}`}
                  className="v-postFocus-breakItem"
                >
                  <span className="v-postFocus-dot" />
                  <div className="v-postFocus-breakItemBody">
                    <div className="v-postFocus-breakItemTop">
                      <span className="v-postFocus-breakItemMain">{match.label}</span>
                      {match.confidence != null ? (
                        <span className="v-postFocus-breakConfidence">{match.confidence}%</span>
                      ) : null}
                    </div>
                    {match.reason ? (
                      <span className="v-postFocus-breakReason">{match.reason}</span>
                    ) : null}
                  </div>
                </li>
              ))
            ) : (
              <li className="v-postFocus-breakItem">
                <span className="v-postFocus-dot" />
                <span className="v-postFocus-breakItemMain">Save this post to build match history.</span>
              </li>
            )}
          </ul>
        </section>

        <section className="v-postFocus-breakCard">
          <div className="v-postFocus-breakStrong">Suggestions</div>
          <ul className="v-postFocus-breakList">
            {breakdownData.suggestions.map((tip, idx) => (
              <li
                key={`tip-${idx}`}
                className="v-postFocus-breakItem"
              >
                <span className="v-postFocus-dot" />
                <span className="v-postFocus-breakItemMain">{tip}</span>
              </li>
            ))}
          </ul>
          <div className="v-postFocus-breakHint">
            {breakdownData.clipEnabled
              ? "Visual style read is active for stronger matches."
              : "Matches are based on your caption and hashtags for now."}
          </div>
        </section>

        <div className="v-postFocus-saveFlow" ref={savePickerRef}>
          <button
            type="button"
            className="v-postFocus-primary"
            onClick={toggleBoardPicker}
            disabled={!post?.id || !!savingBoardId}
          >
            Save to board
          </button>

          {boardPickerMounted ? (
            <div
              className={`v-postFocus-saveDropdown ${boardPickerOpen && !boardPickerClosing ? "is-open" : "is-closing"}`}
            >
              {boardsLoading ? <LoadingState compact className="v-postFocus-saveHint" /> : null}

              {!boardsLoading && orderedBoards.length > 0 ? (
                <>
                  <div className="v-postFocus-saveBoardTitle">Pick a board</div>
                  <div className="v-postFocus-saveList">
                    {orderedBoards.map((board, idx) => {
                      const id = board?.id || `board-${idx}`;
                      const count = getBoardItemCount(board);
                      const alreadySaved = savedBoardIds.has(String(board?.id));
                      const privateBoard = isBoardPrivate(board);
                      const isSaving =
                        savingBoardId != null &&
                        String(savingBoardId) === String(board?.id);

                      return (
                        <button
                          key={id}
                          type="button"
                          className={`v-postFocus-saveOption${alreadySaved ? " is-saved" : " action"}`}
                          onClick={() => savePostToBoard(board)}
                          disabled={!board?.id || !!savingBoardId || alreadySaved}
                        >
                          <span className="v-postFocus-saveBoardStar">
                            <StarI filled={alreadySaved} size={16} />
                          </span>
                          <span className="v-postFocus-saveBoardNameWrap">
                            {privateBoard ? (
                              <span
                                className="v-postFocus-savePrivateBadge"
                                title="Private board"
                                aria-label="Private board"
                              >
                                <PrivateI size={14} />
                              </span>
                            ) : null}
                            <span className="v-postFocus-saveBoardName">
                              {board?.name || "Untitled board"}
                            </span>
                          </span>
                          <span className="v-postFocus-saveBoardMeta">
                            {isSaving
                              ? "Saving..."
                              : alreadySaved
                              ? "Saved"
                              : `${boardCountLabel(board)} item${count === 1 ? "" : "s"}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {!boardsLoading && boardsLoaded && !boardsError && orderedBoards.length === 0 ? (
                <button
                  type="button"
                  className="v-postFocus-saveCreate action"
                  onClick={openCreateBoard}
                >
                  Create a board
                </button>
              ) : null}

              {boardsError ? (
                <div className="v-postFocus-saveHint is-error">{boardsError}</div>
              ) : null}
            </div>
          ) : null}

        </div>
      </div>
    );
  };

  if (postUnavailable) return (
    <div className="v-postFocus">
      <button type="button" className="v-postFocus-back action" aria-label="Close post" onClick={closeToFeed} style={{ minWidth: 48, minHeight: 48 }}>
        <Back size={20} />
      </button>
      <VersePostNotice post={post} />
    </div>
  );

  return (
    <div className="v-postFocus">
      <div className="v-postFocus-head">
        <button
          type="button"
          className="v-postFocus-back action"
          aria-label={leftView !== "stats" || navStack.length ? "Back" : "Close post"}
          onClick={onBack}
          title={
            leftView !== "stats"
              ? "Back to stats"
              : navStack.length > 0
              ? `Back (${navStack.length})`
              : "Close"
          }
        >
          <Back size={20} />
          {navStack.length > 0 && leftView === "stats" ? (
            <span className="v-postFocus-backCount">{navStack.length}</span>
          ) : null}
        </button>

        <div className="v-postFocus-headMeta">
          <div className="v-postFocus-title">{title}</div>
        </div>

        <div className="v-postFocus-headActions">
          <button type="button" className="v-postFocus-close action" onClick={closeToFeed} title="Close" aria-label="Close post"><XI size={15} /></button>
        </div>
      </div>

      <div className="v-postFocus-scroll" ref={focusScrollRef}>
        {isAestheticTablet ? (
          <div className="v-postFocus-tabletTop">
            <div className="v-postFocus-tabletGrid">
              <section className="v-postFocus-tabletPost">
                <div className="v-postFocus-tabletPostInner" ref={tabletPostInnerRef}>
                  {renderPostPresentation("tablet")}
                </div>
              </section>

              <aside
                className="v-postFocus-panel v-postFocus-right v-postFocus-tabletBreakdown"
                style={
                  tabletPostHeight > 0
                    ? {
                        height: `${tabletPostHeight}px`,
                        minHeight: `${tabletPostHeight}px`,
                        maxHeight: `${tabletPostHeight}px`,
                      }
                    : undefined
                }
              >
                <div className="v-postFocus-panelHead">
                  <div className="v-postFocus-panelTitle">Breakdown</div>
                  <div className="v-postFocus-tabs">
                    <button
                      type="button"
                      className={`v-postFocus-tab ${rightView === "breakdown" ? "is-on" : ""}`}
                      onClick={() => setRightView("breakdown")}
                    >
                      Insight
                    </button>
                  </div>
                </div>

                <div className="v-postFocus-panelScroll v-postFocus-rightScroll v-postFocus-tabletBreakdownScroll" ref={rightPanelScrollRef}>
                  {rightView === "breakdown" ? renderBreakdownPanel() : null}
                </div>
              </aside>
            </div>
          </div>
        ) : (
          <div className="v-postFocus-grid">
            {/* LEFT PANEL */}
            <aside className="v-postFocus-panel v-postFocus-left">
              <div className="v-postFocus-panelHead">
                <div className="v-postFocus-panelTitle">Activity</div>
              </div>

              <div className="v-postFocus-panelScroll">
                {leftView === "stats" ? (
                  <div className="v-postFocus-stats">
                    <div className="v-postFocus-statRow-T">
                      <button
                        type="button"
                        className={`v-postFocus-statLabel-T${!liking && !(isSeedAssetPost && post?.likedByMe) ? " action" : ""}`}
                        onClick={toggleLike}
                        disabled={liking || (isSeedAssetPost && post?.likedByMe)}
                        aria-pressed={Boolean(post?.likedByMe)}
                        aria-label={`${post?.likedByMe ? "Unlike" : "Like"} post`}
                        style={{ color: "inherit", font: "inherit" }}
                      >
                        <HeartI filled={Boolean(post?.likedByMe)} /> <VersePostCount item={post} field="likeCount" value={post?.likeCount ?? 0} />
                      </button>
                      <div className="v-postFocus-statLabel-T"><EyeI /> {post?.viewCount ?? 0}</div>
                    </div>
                    {!isSeedAssetPost ? (
                      <>
                        <button
                          type="button"
                          className="v-postFocus-statRow action"
                          onClick={() => setLeftView("comments")}
                          style={{ color: "inherit", font: "inherit", textAlign: "inherit" }}
                        >
                          <span className="v-postFocus-statLabel"><CommentI /><span>Comments</span></span>
                          <span className="v-postFocus-statValue"><VersePostCount item={post} field="commentCount" value={post?.commentCount ?? 0} /></span>
                        </button>
                        <button
                          type="button"
                          className="v-postFocus-statRow action"
                          onClick={() => setLeftView("saves")}
                          style={{ color: "inherit", font: "inherit", textAlign: "inherit" }}
                        >
                          <span className="v-postFocus-statLabel"><StarI /><span>Board Saves</span></span>
                          <span className="v-postFocus-statValue">{post?.saveCount ?? 0}</span>
                        </button>
                        <button
                          type="button"
                          className="v-postFocus-statRow action"
                          onClick={() => handleIntent("SHARE_POST", { postId: post?.id, post, verseType })}
                          style={{ color: "inherit", font: "inherit", textAlign: "inherit" }}
                        >
                          <span className="v-postFocus-statLabel"><Share2 size={16} /><span>Share</span></span>
                          <span className="v-postFocus-statValue">Open</span>
                        </button>
                      </>
                    ) : (
                      sourceHref ? (
                        <button
                          type="button"
                          className="v-postFocus-statRow action"
                          onClick={openSource}
                          style={{ color: "inherit", font: "inherit", textAlign: "inherit" }}
                        >
                          <span className="v-postFocus-statLabel"><EyeI /><span>View Source</span></span>
                          <span className="v-postFocus-statValue">Open</span>
                        </button>
                      ) : null
                    )}
                  </div>
                ) : null}

                {!isSeedAssetPost && leftView === "comments" ? (
                  <PostFocusCommentsPanel
                    postId={post?.id}
                    verseType={verseType}
                    verseId={verseId}
                    cfg={cfg.comments}
                    onOpenProfile={openProfile}
                    postOwnerSubAccId={post?.subAccId ?? post?.author?.subAccId ?? post?.author?.id ?? null}
                    postOwnerUsername={post?.author?.username || null}
                    viewerUserId={runtime.userId || null}
                    viewerSubAccId={subAccId}
                    viewerUsername={userSubAccount?.profiledata?.username || userSubAccount?.username || null}
                    onOptimisticAdd={() => bumpCommentCount(1)}
                    onOptimisticRollback={() => bumpCommentCount(-1)}
                  />
                ) : null}

                {!isSeedAssetPost && leftView === "saves" ? (
                  <PostFocusSavesPanel
                    postId={post?.id}
                    verseType={verseType}
                    verseId={verseId}
                    cfg={cfg.saves}
                    onOpenProfile={openProfile}
                    apiBase={BASE_URL}
                    refreshKey={`${routeState?.boardMutationNonce || 0}:${savesRefreshTick}`}
                  />
                ) : null}
              </div>
            </aside>

            {/* CENTER PANEL */}
            <main className="v-postFocus-panel v-postFocus-center">
              <div className="v-postFocus-panelScroll v-postFocus-centerScroll">
                {renderPostPresentation("desktop")}
              </div>
            </main>

            {/* RIGHT PANEL */}
            <aside className="v-postFocus-panel v-postFocus-right">
              <div className="v-postFocus-panelHead">
                <div className="v-postFocus-panelTitle">Breakdown</div>
                <div className="v-postFocus-tabs">
                  <button
                    type="button"
                    className={`v-postFocus-tab ${rightView === "breakdown" ? "is-on" : ""}`}
                    onClick={() => setRightView("breakdown")}
                  >
                    Insight
                  </button>
                </div>
              </div>

              <div className="v-postFocus-panelScroll v-postFocus-rightScroll" ref={rightPanelScrollRef}>
                {rightView === "breakdown" ? renderBreakdownPanel() : null}
              </div>
            </aside>
          </div>
        )}
        <div className="v-postFocus-related">
          <div className="v-postFocus-relatedHead">More Aesthetics like this</div>

          <div className="v-postFocus-relatedViewport" ref={relatedScrollRef}>
            {Array.isArray(related) && related.length > 0 ? (
              <div className="v-postFocus-relatedGrid">
                {related.filter((item) => !postMediaView(item).unavailable).slice(0, 12).map((it) => {
                  const thumb = it.image || it.media?.[0]?.url || it.media?.url || null;

                  return (
                    <button
                      key={it.id}
                      type="button"
                      className="v-postFocus-relatedCard"
                      onClick={() => focusRelated(it.id)}
                      title="Open"
                    >
                      {thumb ? <PostImage post={it} src={resolveMediaUrl(thumb, BASE_URL)} alt="" loading="lazy" /> : <div className="v-postFocus-relatedFallback" />}
                      <div className="v-postFocus-relatedCap">
                        {it.caption || it.text_content || it.text || ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="v-postFocus-relatedEmpty">
                <p className="v-postFocus-related-E-text">
                  No related posts are available yet. Check back as the Verse grows.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {isAestheticTablet && !isSeedAssetPost && tabletCommentsOpen ? (
        <div className={`v-postFocus-commentsSheetLayer${tabletCommentsClosing ? " is-closing" : ""}`}>
          <button
            type="button"
            className="v-postFocus-commentsSheetBackdrop"
            onClick={closeTabletComments}
            aria-label="Close comments"
          />

          <section
            className="v-postFocus-commentsSheet"
            style={{ "--v-postFocus-sheet-offset": `${tabletCommentsDragOffset}px` }}
            aria-label="Comments sheet"
          >
            <div
              className="v-postFocus-commentsSheetGrip"
              onPointerDown={startTabletCommentsDrag}
            >
              <span className="v-postFocus-commentsSheetHandle" />
              <span className="v-postFocus-commentsSheetTitle">Comments</span>
              <button
                type="button"
                className="v-postFocus-commentsSheetClose action"
                onClick={closeTabletComments}
                aria-label="Close comments"
              >
                <XI size={14} />
              </button>
            </div>

            <div className="v-postFocus-commentsSheetBody">
              <PostFocusCommentsPanel
                postId={post?.id}
                verseType={verseType}
                verseId={verseId}
                cfg={cfg.comments}
                onOpenProfile={openProfile}
                postOwnerSubAccId={post?.subAccId ?? post?.author?.subAccId ?? post?.author?.id ?? null}
                postOwnerUsername={post?.author?.username || null}
                viewerUserId={runtime.userId || null}
                viewerSubAccId={subAccId}
                viewerUsername={userSubAccount?.profiledata?.username || userSubAccount?.username || null}
                onOptimisticAdd={() => bumpCommentCount(1)}
                onOptimisticRollback={() => bumpCommentCount(-1)}
              />
            </div>
          </section>
        </div>
      ) : null}

      {legacyImages.viewer}
      {isAestheticTablet && mediaOverlayOpen && mediaItems.length > 0 ? (
        <dialog
          onCancel={event => { event.preventDefault(); closeMediaOverlay(); }}
          ref={mediaOverlayDialogRef}
          className={`v-postFocus-mediaOverlay${mediaOverlayClosing ? " is-closing" : ""}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeMediaOverlay();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Media viewer"
          tabIndex={-1}
          style={mediaOverlayReducedMotion ? { animation: "none", transition: "none" } : undefined}
        >
          <div
            className="v-postFocus-mediaOverlay-shell"
            onMouseDown={(e) => e.stopPropagation()}
            style={mediaOverlayReducedMotion ? { animation: "none", transition: "none" } : undefined}
          >
            <div className="v-postFocus-mediaOverlay-frame">
              <div
                ref={mediaOverlayViewportRef}
                className="v-postFocus-mediaOverlay-viewport"
                {...mediaOverlayViewportProps}
              >
                {mediaItems.map((m, i) => {
                  const src = resolveMediaUrl(m.url, BASE_URL);
                  const isVideo = String(m.type || "image").toLowerCase().startsWith("video");
                  return (
                    <div key={`ov-${post?.id}-${i}`} className="v-postFocus-mediaOverlay-slide">
                      {isVideo ? (
                        <PostVideo post={post}
                          src={src}
                          controls
                          autoPlay={i === mediaOverlayIndex}
                          playsInline
                          preload="metadata"
                          className="v-postFocus-mediaOverlay-media"
                        />
                      ) : (
                        <PostViewerImage post={post} src={src} onClose={closeMediaOverlay}
                          onNext={i < mediaItems.length - 1 ? () => goToMediaOverlayIndex(i + 1) : undefined} />
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                ref={mediaOverlayCloseButtonRef}
                type="button"
                className="v-postFocus-mediaOverlay-nav"
                onClick={closeMediaOverlay}
                aria-label="Close media viewer"
                style={{ top: 12, right: 12, transform: "none", zIndex: 3 }}
              >
                <XI size={18} />
              </button>

              {!mediaOverlayClosing && !String(mediaItems[mediaOverlayIndex]?.type || 'image').toLowerCase().startsWith('video') && <ImageSaveAction
                key={`${verseId}:${mediaItems[mediaOverlayIndex]?.url}`} verseId={verseId || 0}
                attachment={{ url: resolveMediaUrl(mediaItems[mediaOverlayIndex]?.url, BASE_URL), type: mediaItems[mediaOverlayIndex]?.type || 'image', name: 'Image' }}
                onNativeExport={() => { mediaOverlayDialogRef.current?.close(); setMediaOverlayOpen(false); }} />}
              {mediaItems.length > 1 ? (
                <>
                  <button
                    type="button"
                    className="v-postFocus-mediaOverlay-nav is-left"
                    onClick={() => shiftMediaOverlay(-1, { wrap: true })}
                    aria-label="Previous"
                  >
                    <LeftI size={20} />
                  </button>
                  <button
                    type="button"
                    className="v-postFocus-mediaOverlay-nav is-right"
                    onClick={() => shiftMediaOverlay(1, { wrap: true })}
                    aria-label="Next"
                  >
                    <RightI size={20} />
                  </button>
                  <div className="v-postFocus-mediaOverlay-indicator">
                    {mediaOverlayIndex + 1}/{mediaItems.length}
                  </div>
                  <div className="v-postFocus-mediaOverlay-dots">
                    {mediaItems.map((_, i) => (
                      <button
                        key={`ov-dot-${i}`}
                        type="button"
                        className={`v-postFocus-mediaOverlay-dot${i === mediaOverlayIndex ? " is-active" : ""}`}
                        onClick={() => goToMediaOverlayIndex(i)}
                        aria-label={`Go to media ${i + 1}`}
                        aria-current={i === mediaOverlayIndex ? "true" : undefined}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}

//HELPER
 function getRelativeTime(timestamp) {
    const now = new Date();
    const then = new Date(timestamp);
    const diffInSeconds = Math.floor((now - then) / 1000);
    const diffInMinutes = Math.floor(diffInSeconds / 60);
    const diffInHours = Math.floor(diffInSeconds / 3600);
    const diffInDays = Math.floor(diffInSeconds / 86400);
    const diffInWeeks = Math.floor(diffInSeconds / 604800);

    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${diffInMinutes}m`;
    if (diffInSeconds < 86400) return `${diffInHours}h`;

    const isYesterday =
        diffInDays === 1 &&
        now.getDate() !== then.getDate(); 

    if (isYesterday) return "Yesterday";
    if (diffInSeconds < 604800) return `${diffInDays}d`;
    return `${diffInWeeks}w`;
}
   
/*INTERNAL PANELS*/
function PostFocusCommentsPanel({
  postId,
  verseType,
  verseId = null,
  cfg,
  onOpenProfile,
  postOwnerSubAccId = null,
  postOwnerUsername = null,
  viewerUserId = null,
  viewerSubAccId = null,
  viewerUsername = null,
  onOptimisticAdd,
  onOptimisticRollback,
}) {
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  // reply mode

  // dropdown: which parent ids are expanded
  const [openReplies, setOpenReplies] = useState(() => new Set());

  const {
    rows, setRows, text, setText, loading, sending,
    error, actionError, draftNotice, editing, setEditing, mutatingId,
    setMutatingId, send, editComment, held, capture, replyTo,
    setReplyTo,
  } = useLegacyVerseComments({
    postId, verseType, verseId, enabled: Boolean(cfg?.autoFetch), getComments: cfg.getComments, addComment: cfg.addComment,
    onAdded: onOptimisticAdd,
    onReplySent: parentId => setOpenReplies(old => new Set([...old, String(parentId)])),
  });

  const isPostOwnerComment = useCallback((comment) => {
    if (!comment || typeof comment !== "object") return false;

    const pd = comment?.user || comment?.user_profile || comment?.profiledata || {};
    const username = pd?.username || comment?.username || "";
    const commenterSubAccId =
      comment?.subAccId ??
      comment?.sub_acc_id ??
      comment?.verse_subaccount_id ??
      pd?.id ??
      comment?.user_id ??
      comment?.userId ??
      null;

    const isById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isByUsername =
      !isById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();

    return isById || isByUsername;
  }, [postOwnerSubAccId, postOwnerUsername]);

  const byOwnerFirstThenCreatedAt = useCallback((a, b) => {
    const ownerA = isPostOwnerComment(a);
    const ownerB = isPostOwnerComment(b);
    if (ownerA !== ownerB) return ownerA ? -1 : 1;

    return new Date(a?.created_at || 0) - new Date(b?.created_at || 0);
  }, [isPostOwnerComment]);

  // --- build threaded structure ---
  const { parents, repliesByParent, replyCountByParent } = useMemo(() => {
    const parents = [];
    const repliesByParent = new Map();
    const replyCountByParent = new Map();

    for (const c of rows) {
      const pid = c.parent_comment_id;
      if (pid == null) {
        parents.push(c);
      } else {
        const key = String(pid);
        if (!repliesByParent.has(key)) repliesByParent.set(key, []);
        repliesByParent.get(key).push(c);
      }
    }

    for (const p of parents) {
      const key = String(p.id);
      const count = (repliesByParent.get(key) || []).length;
      replyCountByParent.set(key, count);
    }

    parents.sort(byOwnerFirstThenCreatedAt);

    // replies oldest -> newest feels IG-ish
    for (const [k, list] of repliesByParent.entries()) {
      list.sort(byOwnerFirstThenCreatedAt);
      repliesByParent.set(k, list);
    }

    return { parents, repliesByParent, replyCountByParent };
  }, [rows, byOwnerFirstThenCreatedAt]);

  const toggleReplies = (parentId) => {
    setOpenReplies((prev) => {
      const next = new Set(prev);
      const key = String(parentId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startReply = (comment) => {
    const u = comment?.user || comment?.user_profile || {};
    const username = u.username || "user";
    setReplyTo({ id: comment.id, username });
    // optionally focus input if you have a ref
  };

  const cancelReply = () => setReplyTo(null);

  const deleteComment = async (comment) => {
    if (!comment?.id || mutatingId) return;
    const current = capture();
    setMutatingId(comment.id);
    try {
      await withVersePostCounts(postId, "commentCount", () => axios.delete(`/verses/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(comment.id)}`, { params: { verseType, verseId } }), comment.parent_comment_id == null ? -1 : 0);
      if (!current()) return;
      setRows((current) => current.filter((entry) => String(entry.id) !== String(comment.id) && String(entry.parent_comment_id || "") !== String(comment.id)));
      if (comment.parent_comment_id == null) onOptimisticRollback?.();
      setConfirmRemoveId(null);
    } catch (error) {
      if (!current()) return;
      toast.error(error?.response?.data?.error || "Could not remove that comment.");
    } finally {
      if (current()) setMutatingId(null);
    }
  };

  const renderCommentRow = (c, { isReply = false } = {}) => {
    const pd = c.user || c.user_profile || {};
    const name = pd.displayName || pd.name || pd.username || "user";
    const username = pd.username || "user";
    const profileId = c.subAccId ?? pd?.id ?? c.user_id;
    const commenterSubAccId =
      c?.subAccId ??
      c?.sub_acc_id ??
      c?.verse_subaccount_id ??
      pd?.id ??
      c?.user_id ??
      c?.userId ??
      null;
    const pfp = pd.pfp;
    const isPostOwnerById =
      postOwnerSubAccId != null &&
      commenterSubAccId != null &&
      String(commenterSubAccId) === String(postOwnerSubAccId);
    const isPostOwnerByUsername =
      !isPostOwnerById &&
      postOwnerUsername &&
      username &&
      String(username).toLowerCase() === String(postOwnerUsername).toLowerCase();
    const isPostOwner = isPostOwnerById || isPostOwnerByUsername;
    const isOwn = (
      (viewerUserId != null && c?.user_id != null && String(c.user_id) === String(viewerUserId))
      || (viewerSubAccId != null && commenterSubAccId != null && String(commenterSubAccId) === String(viewerSubAccId))
      || (viewerUsername && username && String(username).toLowerCase() === String(viewerUsername).toLowerCase())
    );

    return (
      <div key={c.id} className={`v-postComments-rowWrap ${isReply ? "is-reply" : ""}`}>
        {editing?.id === c.id ? (
          <form className="v-postComments-inlineEdit" onSubmit={(event) => { event.preventDefault(); editComment(c.id); }}>
            <input maxLength={2000} value={editing.text} disabled={mutatingId === c.id} onChange={(event) => setEditing({ id: c.id, text: event.target.value })} />
            <button type="submit" disabled={!editing.text.trim() || mutatingId === c.id}>Save</button>
            <button type="button" disabled={mutatingId === c.id} onClick={() => setEditing(null)}>Cancel</button>
          </form>
        ) : (
          <button
            type="button"
            className="v-postComments-row"
            onClick={() => onOpenProfile?.(profileId)}
            title="Open profile"
          >
            <CardContain
              dataType="image"
              shape="circle"
              dimensions={isReply ? "2rem" : "2.5rem"}
              border="1px solid rgba(255, 255, 255, 0.45)"
              upData={true}
              content={pfp}
            />
            <div className="v-postComments-container">
              <div className="v-postComments-meta">
                <div className="v-postComments-name">{name}</div>
                <div className="v-postComments-handleWrap">
                  <div className="v-postComments-handle">@{username}</div>
                  {isPostOwner ? (
                    <span className="v-postComments-ownerBadge" title="Post author">
                      <CrownI size={12} />
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="v-postComments-text">{c.text || c.content || ""}{c.editedAt || c.edited_at ? <em> (edited)</em> : null}</div>
              <span onClick={(e) => { e.stopPropagation(); startReply(c); }} className="v-postComments-replyTrigger">reply</span>
            </div>
          </button>
        )}
        {isOwn && editing?.id !== c.id ? (
          <div className="v-postComments-authorActions">
            <button type="button" disabled={Boolean(mutatingId)} onClick={() => setEditing({ id: c.id, text: c.text || c.content || "" })}><Pencil size={11} /> Edit</button>
            {confirmRemoveId === c.id ? (
              <>
                <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(null)}>Keep</button>
                <button type="button" className="is-danger" disabled={Boolean(mutatingId)} onClick={() => deleteComment(c)}>Remove</button>
              </>
            ) : (
              <button type="button" disabled={Boolean(mutatingId)} onClick={() => setConfirmRemoveId(c.id)}><Trash2 size={11} /> Remove</button>
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="v-postComments">
      <div className="v-postComments-head">
        <div className="v-postComments-title">Comments</div>
      </div>

      <HeldComments model={held} />
      {error ? <p role="status">{error}</p> : null}
      {actionError ? <p role="status">{actionError}</p> : null}
      {draftNotice ? <p role="status">{draftNotice}</p> : null}

      <div className={`v-postComments-list ${loading || !parents.length ? "v-postComment-list-empty" : ""}`}>
        {loading && !parents.length ? <LoadingState compact className="v-postComments-hint" /> : null}
        {!loading && !parents.length ? <div className="v-postComments-hint">Be the first to comment!</div> : null}

        {parents.map((p) => {
          const pid = String(p.id);
          const count = replyCountByParent.get(pid) || 0;
          const isOpen = openReplies.has(pid);
          const replies = repliesByParent.get(pid) || [];

          return (
            <div key={p.id} className="v-postComments-thread">
              {renderCommentRow(p)}

              <div className="v-postComments-threadMeta">
                {count > 0 ? (
                  <button
                    type="button"
                    onClick={() => toggleReplies(p.id)}
                    className="v-postComments-viewReplies"
                    aria-expanded={isOpen}
                    style={{ appearance: "none", border: 0, padding: 0, background: "transparent", font: "inherit" }}
                  >
                    {isOpen ? `Hide replies` : `View ${count} repl${count === 1 ? "y" : "ies"}`}
                  </button>
                ) : (
                  <div className="v-postComments-noReplies" />
                )}
              </div>

              {isOpen && replies.length > 0 ? (
                <div className="v-postComments-replies">
                  {replies.map((r) => renderCommentRow(r, { isReply: true }))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Reply mode banner */}
      {replyTo ? (
        <div className="v-postComments-replyMode">
          <div className="v-postComments-replyText">
            <button onClick={cancelReply} className="v-postComments-cancelReply"><XI size={12} /></button>
            <div className="v-postComments-replyInidcator">{`Replying to @${replyTo.username}`}</div>
          </div>
        </div>
      ) : null}

      <div className="v-postComments-compose">
        <input
          value={replyTo ? `@${replyTo.username}: ${text}` : text}
          onChange={(e) => {
            const v = e.target.value;

            // If in reply mode, keep the prefix stable
            if (replyTo) {
              const prefix = `@${replyTo.username}: `;
              if (v.startsWith(prefix)) setText(v.slice(prefix.length));
              else setText(v); // if user deletes prefix, whatever, let it happen
            } else {
              setText(v);
            }
          }}
          placeholder={replyTo ? `Reply to @${replyTo.username}…` : "leave a comment!"}
          onKeyDown={(e) => {
            if (e.key === "Escape" && replyTo) {
              e.preventDefault();
              cancelReply();
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="button" className={`v-postComments-sendBtn ${!text.trim() || sending ? "" : "action"}`} onClick={send} disabled={!text.trim() || sending}>
          {sending ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}

function PostFocusSavesPanel({
  postId,
  verseType,
  verseId = null,
  cfg,
  onOpenProfile,
  apiBase = "",
  refreshKey = 0,
}) {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => (params?.[k] ?? `:${k}`));

  useEffect(() => {
    if (!cfg?.autoFetch) return;
    if (!postId) return;
    if (!cfg.getSaves?.includes(":postId")) return;

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError("");
        const url = buildUrl(cfg.getSaves, { postId });
        const res = await axios.get(url, { params: { verseType, verseId, limit: 80 } });
        if (!cancelled) setPayload(res.data || null);
      } catch {
        if (!cancelled) setError("Save details could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [cfg?.autoFetch, cfg?.getSaves, postId, retryTick, verseId, verseType, refreshKey]);

  const users = useMemo(() => {
    const list = Array.isArray(payload?.users) ? payload.users : [];
    const byKey = new Map();

    for (const raw of list) {
      const pd = raw?.profiledata || raw?.user_profile || {};
      const usernameRaw = pd?.username || raw?.username || "user";
      const username = String(usernameRaw || "user");
      const name = pd?.name || pd?.displayName || username;
      const id = raw?.id ?? raw?.subAccId ?? pd?.id ?? null;
      const pfp = pd?.pfp || pd?.profile_picture || raw?.pfp || null;
      const key = id != null ? `id:${id}` : `user:${username.toLowerCase()}`;

      if (byKey.has(key)) continue;
      byKey.set(key, { id, username, name, pfp });
    }

    return [...byKey.values()];
  }, [payload?.users]);

  const total = Number(payload?.total ?? users.length ?? 0);

  return (
    <div className="v-postSaves">
      <div className="v-postSaves-head">
        <div className="v-postSaves-title">Board saves</div>
        <div className="v-postSaves-sub">{total} saves</div>
      </div>

      <div className={`${(loading && !payload) || (!loading && !users.length) ? "v-postSaves-listEmpty" : "v-postSaves-list" }`}>
        {loading && !payload ? <LoadingState compact className="v-postSaves-hint" /> : null}
        {error ? (
          <div className="v-postSaves-hint is-error" role="alert">
            <span>{error}{payload ? " Showing the last available list." : ""}</span>
            <button type="button" onClick={() => setRetryTick((value) => value + 1)} disabled={loading}>
              Try again
            </button>
          </div>
        ) : null}
        {!loading && payload && !users.length && !error ? (
          <div className="v-postSaves-hint">No saves yet.</div>
        ) : null}
        {!loading && !payload && !error ? (
          <div className="v-postSaves-hint">Save details aren’t available for this post.</div>
        ) : null}

        {users.length ? (
          <div className="v-postSaves-section">
            <div className="v-postSaves-sectionTitle">Users who saved this post</div>
            <div className="v-postSaves-users">
              {users.map((u, i) => {
                const name = u?.name || u?.username || "user";
                const username = u?.username || "user";
                const id = u?.id || `${username}-${i}`;
                const pfp = u?.pfp || null;

                return (
                  <button
                    key={id}
                    type="button"
                    className="v-postSaves-user"
                    onClick={() => onOpenProfile?.(u?.id)}
                    disabled={!u?.id}
                  >
                    <div className="v-postSaves-avatar">
                      {pfp ? (
                        <img src={resolveMediaUrl(pfp, apiBase)} alt="" loading="lazy" />
                      ) : (
                        <span>{String(name).slice(0, 1)}</span>
                      )}
                    </div>
                    <div className="v-postSaves-userMeta">
                      <div className="v-postSaves-userName">{name}</div>
                      <div className="v-postSaves-userHandle">@{username}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PostMediaCarousel({ post, items = [], baseUrl = "", postId, interactionHandlers = null, onIndexChange = null, onOpenMedia = null }) {
  const POST_FOCUS_MIN_FRAME_RATIO = 1.15;
  const POST_FOCUS_MAX_FRAME_RATIO = 1.65;
  const POST_FOCUS_FALLBACK_RATIO = 1.22;
  const settleTimerRef = useRef(null);
  const stableFrameRatioRef = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [mediaRatios, setMediaRatios] = useState({});
  const [stableFrameRatio, setStableFrameRatio] = useState(null);

  const count = items.length;
  const {
    viewportRef,
    index: idx,
    goToIndex,
    shiftBy,
    viewportProps,
  } = useAestheticCarousel({ count, resetKey: postId, onIndexChange });

  // reset when opening a different post
  useEffect(() => {
    setMediaRatios({});
    stableFrameRatioRef.current = null;
    setStableFrameRatio(null);
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, [postId]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const updateWidth = () => {
      setViewportWidth(vp.clientWidth || 0);
    };
    updateWidth();

    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateWidth);
      ro.observe(vp);
    }

    window.addEventListener("resize", updateWidth);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, [postId, viewportRef]);

  const onMediaSize = useCallback((i, w, h) => {
    const width = Number(w);
    const height = Number(h);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;

    const ratio = height / width;
    setMediaRatios((prev) => {
      if (Number.isFinite(prev[i])) return prev;
      return { ...prev, [i]: ratio };
    });
  }, []);

  useEffect(() => {
    if (Number.isFinite(stableFrameRatioRef.current) && stableFrameRatioRef.current > 0) return undefined;

    const vals = Object.values(mediaRatios).filter((v) => Number.isFinite(v) && v > 0);
    if (!vals.length) return undefined;

    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
    }

    settleTimerRef.current = window.setTimeout(() => {
      const latest = Object.values(mediaRatios).filter((v) => Number.isFinite(v) && v > 0);
      const rawRatio = latest.length ? Math.max(...latest) : POST_FOCUS_FALLBACK_RATIO;
      const nextRatio = Math.min(
        POST_FOCUS_MAX_FRAME_RATIO,
        Math.max(POST_FOCUS_MIN_FRAME_RATIO, rawRatio)
      );
      stableFrameRatioRef.current = nextRatio;
      setStableFrameRatio(nextRatio);
      settleTimerRef.current = null;
    }, 120);

    return () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [mediaRatios]);

  const normalizedFrameHeight = useMemo(() => {
    if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return null;
    const ratio =
      Number.isFinite(stableFrameRatio) && stableFrameRatio > 0
        ? stableFrameRatio
        : POST_FOCUS_FALLBACK_RATIO;
    return Math.max(1, Math.round(viewportWidth * ratio));
  }, [stableFrameRatio, viewportWidth]);

  const canNav = count > 1;

  return (
    <div className="v-carousel" role="region" aria-label="Post media carousel">
      {canNav ? (
        <button
          type="button"
          className="v-carouselNav is-prev action"
          onClick={() => shiftBy(-1)}
          disabled={idx <= 0}
          aria-label="Previous media"
        >
          ‹
        </button>
      ) : null}

      <div
        ref={viewportRef}
        className={`v-carouselViewport${count <= 1 ? " is-single" : ""}`}
        role="group"
        tabIndex={canNav || onOpenMedia ? 0 : undefined}
        aria-label="Media slides"
        {...viewportProps}
        {...(interactionHandlers || {})}
        onClick={event => {
          if (onOpenMedia && !event.target.closest('button, video, a')) event.currentTarget.focus({ preventScroll: true });
          interactionHandlers?.onClick?.(event);
        }}
        onKeyDown={event => {
          viewportProps.onKeyDown?.(event);
          if (!event.defaultPrevented && onOpenMedia && event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
            event.preventDefault(); event.stopPropagation(); onOpenMedia(idx);
          }
        }}
      >
        {items.map((m, i) => {
          const mediaSrc = resolveMediaUrl(m.url, baseUrl);
          const mediaType = String(m.type || "image").toLowerCase();
          const isVideo = mediaType.startsWith("video");

          return (
            <div key={`${postId || "post"}:${i}`} className="v-carouselSlide">
              <div
                className="v-carouselFrame v-postFocus-carouselFrame"
                style={
                  normalizedFrameHeight
                    ? { height: `${normalizedFrameHeight}px`, aspectRatio: "auto" }
                    : { aspectRatio: `1 / ${POST_FOCUS_FALLBACK_RATIO}` }
                }
              >
                {isVideo ? (
                  <PostVideo post={post}
                    className="v-carouselMedia"
                    src={mediaSrc}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) =>
                      onMediaSize(i, e.currentTarget.videoWidth, e.currentTarget.videoHeight)
                    }
                  />
                ) : (
                  <PostImage post={post}
                    className="v-carouselMedia"
                    src={mediaSrc}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    onLoad={(e) =>
                      onMediaSize(i, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)
                    }
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {canNav ? (
        <button
          type="button"
          className="v-carouselNav is-next action"
          onClick={() => shiftBy(1)}
          disabled={idx >= count - 1}
          aria-label="Next media"
        >
          ›
        </button>
      ) : null}

      {canNav ? (
        <div className="v-carouselHud">
          <div className="v-carouselDots" role="group" aria-label="Choose media">
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`v-carouselDot ${i === idx ? "is-on" : ""}`}
                onClick={() => goToIndex(i)}
                aria-label={`Go to media ${i + 1}`}
                aria-current={i === idx ? "true" : undefined}
                style={{ padding: 0 }}
              />
            ))}
          </div>

          <div className="v-carouselCount" role="status" aria-live="polite" aria-atomic="true">
            {idx + 1}/{count}
          </div>
        </div>
      ) : null}
    </div>
  );
}

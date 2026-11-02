import useComposerStages, { composerStages } from "../../platform/useComposerStages.js";
import ComposerRecoveryExit from '../../platform/ComposerRecoveryExit.jsx';
import { authoredPosts } from '../authoredPosts.js';
import { useDurableFields } from '../../platform/useDurableFields.js';
import ProtectedVideo from "../../components/media/ProtectedVideo.jsx";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
// AESTHETIC PHONE — Phase 4 Composer (parking3.md §AUTHORITATIVE BLUEPRINT
// REQUIREMENTS FOR COMPOSER).
//
// Owner: Verse runtime (phone). Renders ONLY inside
// `.rora-verse-runtime.is-phone[data-archetype="aesthetic"]`. Full-screen
// route-like surface mounted at `/verse/<verse>/compose` (and
// `?postId=…` for edit). Does NOT import Main chrome / Main dock /
// MainContext, and does NOT reuse the desktop / tablet `postCuration`
// overlay layout — only its data contract (endpoints + request shape).
//
// Creates stage picked files privately through composer-stage .1, then send
// meta.stagedMedia with no multipart media. Updates retain their published
// multipart contract. The upload may finish while the author composes; the
// server's checks never become a sender-visible status or a completion sheet.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Eye,
  Hash,
  Image as ImageIcon,
  Plus,
  RefreshCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import axios from "../../axios.jsx";
import { unusableFileError, unusableFileMessage } from "../../platform/mediaRefusal.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { EDIT_OUTCOME, editErrorOutcome } from "../../main/contracts/editOutcome.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { pickProfileAvatar, safeUrl } from "./aestheticPhoneUtils.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";

const CREATE_ENDPOINT = "/verses/aesthetic/posts/create";
const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";
const GET_ENDPOINT = "/verses/aesthetic/posts/get";
const MAX_FILES = 6;
const CAPTION_MAX = 2200;

const VISIBILITY_OPTIONS = [
  { value: "public", label: "Everyone", hint: "Anyone in Aesthetic Verse." },
  { value: "followers", label: "Followers", hint: "Only people who follow you." },
  { value: "private", label: "Only me", hint: "Hidden from feed + search." },
];

const VIBE_SUGGESTIONS = [
  "grunge",
  "y2k",
  "softgirl",
  "scene",
  "moodboard",
  "chrome",
  "lace",
  "midnight",
];

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `m_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function asText(v) {
  return String(v || "").trim();
}

function parseHashtags(text) {
  if (!text) return [];
  const hits = String(text).match(/#[\p{L}\p{N}_]+/gu) || [];
  return Array.from(new Set(hits.map((t) => t.replace("#", "").trim()).filter(Boolean)));
}

function fileKind(file) {
  const type = String(file?.type || "").toLowerCase();
  if (type.startsWith("video")) return "video";
  return "image";
}

function normalizeServerMedia(raw = {}) {
  const kind = raw?.kind || (String(raw?.type || "").startsWith("video") ? "video" : "image");
  return {
    id: asText(raw?.id) || uid(),
    file: null,
    url: raw?.url || raw?.publicUrl || raw?.src || "",
    kind,
    name: raw?.name || raw?.filename || "media",
    size: Number(raw?.size || 0) || 0,
    alt: raw?.alt || "",
    isCover: Boolean(raw?.isCover),
    existing: true,
    status: "ready",
    error: "",
  };
}

function composerDraftFingerprint({
  caption = "",
  vibeTags = [],
  visibility = "public",
  contentWarning = false,
  primaryAesthetic = "",
  media = [],
} = {}) {
  return JSON.stringify({
    caption: String(caption ?? ""),
    vibeTags: Array.isArray(vibeTags) ? vibeTags.map((tag) => String(tag)) : [],
    visibility: String(visibility || "public"),
    contentWarning: Boolean(contentWarning),
    primaryAesthetic: String(primaryAesthetic || ""),
    media: (Array.isArray(media) ? media : []).map((item) => ({
      id: String(item?.id || ""),
      url: item?.existing ? String(item?.url || "") : "",
      name: String(item?.name || item?.file?.name || ""),
      kind: String(item?.kind || "image"),
      size: Number(item?.size || item?.file?.size || 0),
      alt: String(item?.alt || ""),
      isCover: Boolean(item?.isCover),
      existing: Boolean(item?.existing),
      status: String(item?.status || "ready"),
    })),
  });
}

function readPostIdFromSearch(search) {
  try {
    const query = new URLSearchParams(search || "");
    const postId = query.get("postId") || "";
    return asText(postId);
  } catch {
    return "";
  }
}

function readComposeMode(search) {
  const postId = readPostIdFromSearch(search);
  return { mode: postId ? "edit" : "create", postId };
}

export default function AestheticPhoneComposer({ verseName }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { emitIntent, routeState, setRouteState, userSubAccount } = useVerse();
  const runtime = useVerseRuntime();

  const verseId = runtime.verseId;
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";

  const { postId: urlPostId } = useMemo(
    () => readComposeMode(location.search),
    [location.search]
  );
  const statePostId = asText(routeState?.composerPostId || "");
  const seed = routeState?.composerSeed || null;
  const presetAesthetic = routeState?.composerPresetAesthetic || "";

  // Mount-time URL fallback. The verseNav state-sync useEffect chain
  // fires `navigate(".", { replace: true })` shortly after mount, which
  // strips the `?postId=` query in React Router v7. By snapshotting the
  // search-string postId on the very first render we keep edit mode
  // stable for the lifetime of the composer even if both `location.search`
  // and `routeState.composerPostId` momentarily drop the value before the
  // shell's seed effect re-stamps it.
  const mountPostIdRef = useRef(null);
  if (mountPostIdRef.current === null) {
    const seeded =
      asText(routeState?.composerPostId || "") ||
      readPostIdFromSearch(location.search) ||
      readPostIdFromSearch(
        typeof window !== "undefined" ? window.location.search : ""
      );
    mountPostIdRef.current = seeded;
  }

  // Source of truth: if a postId is present in the URL, routeState, or
  // the mount-time snapshot, this is edit mode. Otherwise create.
  // Deriving from postId (not a separate `composerMode` field) eliminates
  // flip-flop when the URL is the entry path but routeState was seeded
  // by a different intent — direct-URL `/compose?postId=…` and
  // intent-driven edit converge on the same surface either way.
  const postId = statePostId || urlPostId || mountPostIdRef.current || "";
  const mode = postId ? "edit" : "create";

  // ---- Draft state ----
  const draftScope = `aesthetic:1:${verseId}:${postId || 'new'}`;
  const scopeRef = useRef(draftScope);
  scopeRef.current = draftScope;
  const [fields, setters, recovery] = useDurableFields(draftScope, { caption: "", vibeTags: [], vibeInput: "", visibility: "public", contentWarning: false, primaryAesthetic: "", missingFiles: [], fileRefusal: "" });
  const { caption, vibeTags, vibeInput, visibility, contentWarning, primaryAesthetic, missingFiles, fileRefusal } = fields;
  const { setCaption, setVibeTags, setVibeInput, setVisibility, setContentWarning, setPrimaryAesthetic, setMissingFiles, setFileRefusal } = setters;
  const discardSavedDraft = recovery.discard;
  const recoveredAtMount = useRef(recovery.hasSaved);
  const [showVisibilitySheet, setShowVisibilitySheet] = useState(false);
  const [media, setMedia] = useState([]); // staged + existing
  const postStages = useComposerStages({ scope: draftScope, target: { kind: "verse_post", verseType, verseId }, files: media.filter(m => m.file && m.status !== "removed").map(m => m.file), enabled: mode !== "edit",
    draftSnapshot: JSON.stringify(fields), onRecovered: discardSavedDraft });
  const [activeMediaId, setActiveMediaId] = useState(null);

  const [editLoading, setEditLoading] = useState(mode === "edit");
  const [editError, setEditError] = useState("");
  const [editReady, setEditReady] = useState(mode !== "edit");
  const [editAttempt, setEditAttempt] = useState(0);
  const [baselineFingerprint, setBaselineFingerprint] = useState(() => (
    mode === "create"
      ? composerDraftFingerprint()
      : null
  ));
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0); // 0..1 aggregate
  const [uploadError, setUploadError] = useState("");
  // The draft a refusal was for: it cannot go through as it is, so no Retry
  // and no Save until it changes.
  const [refusedFingerprint, setRefusedFingerprint] = useState(null);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const fileInputRef = useRef(null);
  const objectUrlRef = useRef(new Set());
  const exitSwipeRef = useRef(null);
  const editRequestRef = useRef(0);

  const hadLiveFiles = useRef(false);
  useEffect(() => {
    const files = media.filter(item => item.file).map(item => item.file.name);
    if (files.length || hadLiveFiles.current) setMissingFiles(files);
    hadLiveFiles.current = files.length > 0;
  }, [media, setMissingFiles]);

  // ---- Edit mode boot: load existing post ----
  useEffect(() => {
    if (mode !== "edit" || !postId) {
      setEditLoading(false);
      setEditReady(true);
      return undefined;
    }
    const requestId = ++editRequestRef.current;
    let cancelled = false;
    setEditLoading(true);
    setEditError("");
    setEditReady(false);
    setBaselineFingerprint(null);
    (async () => {
      try {
        const res = await axios.get(GET_ENDPOINT, {
          params: { verseId, postId, verseType },
        });
        if (cancelled || editRequestRef.current !== requestId) return;
        const post = res?.data?.post || res?.data || null;
        const hasEditablePayload = Boolean(
          post
          && typeof post === "object"
          && (
            post.id != null
            || Object.prototype.hasOwnProperty.call(post, "caption")
            || Object.prototype.hasOwnProperty.call(post, "text")
            || Array.isArray(post.media)
          )
        );
        if (!hasEditablePayload) {
          throw new Error("Could not load this post for editing.");
        }
        const existingMedia = Array.isArray(post?.media) ? post.media.map(normalizeServerMedia) : [];
        if (existingMedia.length && !existingMedia.some((m) => m.isCover)) {
          existingMedia[0].isCover = true;
        }
        // These three are stored inside `metadata` and the detail route returns
        // `metadata` nested, so reading them off the top level found undefined
        // every time: re-opening a post for edit silently lost its saved
        // warning, its vibe tags and its aesthetic, and a save then wrote the
        // defaults back over them. The top-level read is kept as a fallback
        // because some callers hand this component an already-flattened post.
        const meta = post?.metadata || {};
        const loadedDraft = {
          caption: asText(post?.caption || post?.text || ""),
          vibeTags: Array.isArray(meta.vibeTags) ? meta.vibeTags.filter(Boolean)
            : Array.isArray(post?.vibeTags) ? post.vibeTags.filter(Boolean) : [],
          visibility: asText(post?.visibility) || "public",
          contentWarning: Boolean(meta.contentWarning ?? post?.contentWarning),
          primaryAesthetic: asText(meta.primaryAesthetic ?? post?.primaryAesthetic) || "",
          media: existingMedia,
        };
        if (!recoveredAtMount.current) {
        setCaption(loadedDraft.caption);
        setVibeTags(loadedDraft.vibeTags);
        setVisibility(loadedDraft.visibility);
        setContentWarning(loadedDraft.contentWarning);
        setPrimaryAesthetic(loadedDraft.primaryAesthetic);
        }
        setMedia(existingMedia);
        setActiveMediaId(existingMedia.find((m) => m.isCover)?.id || existingMedia[0]?.id || null);
        setBaselineFingerprint(composerDraftFingerprint(loadedDraft));
        setEditReady(true);
      } catch (err) {
        if (cancelled || editRequestRef.current !== requestId) return;
        setEditError(err?.response?.data?.error || "Could not load this post for editing.");
        setEditReady(false);
      } finally {
        if (!cancelled && editRequestRef.current === requestId) setEditLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editAttempt, mode, postId, setCaption, setContentWarning, setPrimaryAesthetic, setVibeTags, setVisibility, verseId, verseType]);

  const retryEditBootstrap = useCallback(() => {
    if (mode !== "edit" || editLoading) return;
    setEditAttempt((attempt) => attempt + 1);
  }, [editLoading, mode]);

  // ---- Seed primaryAesthetic / suggested tags from route state ----
  useEffect(() => {
    if (mode !== "create") return;
    if (presetAesthetic && !primaryAesthetic) setPrimaryAesthetic(presetAesthetic);
    if (seed?.seedTags && Array.isArray(seed.seedTags) && vibeTags.length === 0) {
      const seeded = seed.seedTags.filter((t) => typeof t === "string" && t.trim().length).slice(0, 4);
      if (seeded.length) setVibeTags(seeded);
    }
    // run once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Cleanup object URLs on unmount ----
  useEffect(() => {
    const urls = objectUrlRef.current;
    return () => {
      for (const url of urls) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // no-op
        }
      }
      urls.clear();
    };
  }, []);

  // ---- Hashtags derived from caption (read-only display) ----
  const derivedHashtags = useMemo(() => parseHashtags(caption), [caption]);

  // ---- Author identity (safe fallback per blueprint §AUTHOR/CONTEXT) ----
  const authorIdentity = useMemo(() => {
    const sub = userSubAccount || runtime.subaccount || null;
    const profile = sub?.profiledata || sub?.profileData || sub?.profile || {};
    return {
      username: asText(profile.username) || asText(sub?.username) || asText(sub?.handle) || "you",
      displayName:
        asText(profile.displayName) ||
        asText(profile.name) ||
        asText(sub?.display_name) ||
        asText(sub?.displayName) ||
        asText(profile.username) ||
        asText(sub?.username) ||
        "You",
      pfp: safeUrl(pickProfileAvatar(profile, sub)),
    };
  }, [userSubAccount, runtime.subaccount]);

  const currentFingerprint = useMemo(() => composerDraftFingerprint({
    caption,
    vibeTags,
    visibility,
    contentWarning,
    primaryAesthetic,
    media,
  }), [caption, contentWarning, media, primaryAesthetic, vibeTags, visibility]);
  const exitFingerprint = useRef(currentFingerprint);
  exitFingerprint.current = currentFingerprint;
  const exitState = useRef({ busy: false, mounted: true });
  useEffect(() => {
    const state = exitState.current;
    state.mounted = true;
    return () => { state.mounted = false; };
  }, []);

  const dirty = useMemo(() => {
    if (mode === "edit" && !editReady) return false;
    if (baselineFingerprint == null) return false;
    return currentFingerprint !== baselineFingerprint;
  }, [baselineFingerprint, currentFingerprint, editReady, mode]);

  const editorAvailable = mode !== "edit" || editReady;

  const canPost = useMemo(() => {
    if (uploading || fileRefusal) return false;
    if (refusedFingerprint !== null && refusedFingerprint === currentFingerprint) return false;
    if (editLoading) return false;
    if (!editorAvailable || editError) return false;
    const hasMedia = media.some((m) => m.status !== "removed");
    const hasCaption = caption.trim().length > 0;
    return hasMedia || hasCaption;
  }, [uploading, fileRefusal, refusedFingerprint, currentFingerprint, editLoading, editorAvailable, editError, media, caption]);

  // ---- Media handlers ----
  const addFiles = useCallback((files) => {
    if (fileRefusal || uploading) return;
    const list = Array.from(files || []);
    if (!list.length) return;
    setUploadError("");
    setMedia((prev) => {
      const room = MAX_FILES - prev.filter((m) => m.status !== "removed").length;
      if (room <= 0) return prev;
      const take = list.slice(0, room);
      const next = [...prev];
      for (const file of take) {
        const type = String(file?.type || "").toLowerCase();
        if (!type.startsWith("image") && !type.startsWith("video")) continue;
        const url = URL.createObjectURL(file);
        objectUrlRef.current.add(url);
        next.push({
          id: uid(),
          file,
          url,
          kind: fileKind(file),
          name: file?.name || "media",
          size: file?.size || 0,
          alt: "",
          isCover: false,
          existing: false,
          status: "staged",
          error: "",
        });
      }
      if (!next.some((m) => m.isCover && m.status !== "removed") && next[0]) {
        next[0] = { ...next[0], isCover: true };
      }
      return next;
    });
  }, [fileRefusal, uploading]);

  const removeStaged = useCallback((id) => {
    setMedia((prev) => {
      const target = prev.find((m) => m.id === id);
      if (!target) return prev;
      if (target.file && target.url && objectUrlRef.current.has(target.url)) {
        try {
          URL.revokeObjectURL(target.url);
        } catch {
          // no-op
        }
        objectUrlRef.current.delete(target.url);
      }
      if (target.existing) {
        // Edit mode: tombstone existing media so update can drop it.
        return prev.map((m) => (m.id === id ? { ...m, status: "removed", isCover: false } : m));
      }
      const next = prev.filter((m) => m.id !== id);
      if (!next.some((m) => m.isCover && m.status !== "removed") && next[0]) {
        next[0] = { ...next[0], isCover: true };
      }
      return next;
    });
    setActiveMediaId((cur) => (cur === id ? null : cur));
  }, []);

  const setCover = useCallback((id) => {
    setMedia((prev) => prev.map((m) => ({ ...m, isCover: m.id === id && m.status !== "removed" })));
    setActiveMediaId(id);
  }, []);

  const moveMedia = useCallback((id, direction) => {
    setMedia((prev) => {
      const visible = prev.filter((m) => m.status !== "removed");
      const hidden = prev.filter((m) => m.status === "removed");
      const idx = visible.findIndex((m) => m.id === id);
      if (idx < 0) return prev;
      const next = [...visible];
      const swap = direction === "left" ? idx - 1 : idx + 1;
      if (swap < 0 || swap >= next.length) return prev;
      const tmp = next[idx];
      next[idx] = next[swap];
      next[swap] = tmp;
      return [...next, ...hidden];
    });
  }, []);

  // ---- Tag handlers ----
  const addVibeTag = useCallback((tag) => {
    const clean = asText(tag);
    if (!clean) return;
    setVibeTags((prev) => (prev.includes(clean) ? prev : [...prev, clean].slice(0, 24)));
  }, [setVibeTags]);

  const removeVibeTag = useCallback((tag) => {
    setVibeTags((prev) => prev.filter((t) => t !== tag));
  }, [setVibeTags]);

  // ---- Close handling ----
  const goBackToFeed = useCallback(async () => {
    if (exitState.current.busy) return;
    exitState.current.busy = true;
    const generation = nativeSessionBoundary.capture();
    const current = () => exitState.current.mounted && nativeSessionBoundary.current(generation)
      && scopeRef.current === draftScope && exitFingerprint.current === currentFingerprint;
    try {
      // Explicit discard retires the local upload row before leaving. A
      // submitted/uncertain post keeps its separate publication fence.
      if (mode !== 'edit') await composerStages.removeUnsubmitted(nativeSessionBoundary.account(), draftScope,
        { kind: 'verse_post', verseType, verseId }, current);
      if (!current()) return;
      discardSavedDraft();
      setRouteState((s) => ({
        ...(s || {}), composerMode: null, composerPostId: null,
        composerSeed: null, composerPresetAesthetic: null, phoneTab: "feed",
      }));
      navigate(`/verse/${verseName}/feed`, { replace: true });
    } catch {
      if (current()) setUploadError('The draft could not be discarded. Your draft is kept. Try again.');
    } finally { exitState.current.busy = false; }
  }, [navigate, discardSavedDraft, setRouteState, verseName, mode, draftScope, verseType, verseId, currentFingerprint]);

  const onClose = useCallback(() => {
    if (uploading) return;
    if (dirty) {
      setDiscardConfirm(true);
      return;
    }
    goBackToFeed();
  }, [uploading, dirty, goBackToFeed]);

  const confirmDiscard = useCallback(() => {
    setDiscardConfirm(false);
    goBackToFeed();
  }, [goBackToFeed]);

  // ---- Submit ----
  const submit = useCallback(async () => {
    if (!canPost) return;
    const generation = nativeSessionBoundary.capture();
    const currentSubmission = () => nativeSessionBoundary.current(generation) && scopeRef.current === draftScope;
    setUploading(true);
    setUploadError("");
    setRefusedFingerprint(null);
    setUploadProgress(0);

    // Cover index over visible (non-removed) media. mediaMeta carries
    // existing/file metadata + tombstones so the existing endpoint
    // contract can drop or preserve as it already does.
    const visibleMedia = media.filter((m) => m.status !== "removed");
    const coverIndex = Math.max(
      0,
      visibleMedia.findIndex((m) => m.isCover)
    );
    const mediaMeta = media.map((m) => ({
      id: m.id,
      kind: m.kind,
      name: m.name,
      size: m.size,
      alt: m.alt || "",
      isCover: !!m.isCover && m.status !== "removed",
      existing: !!m.existing,
      removed: m.status === "removed",
      // Existing-server media carries its server URL; newly staged
      // multipart files send no URL (the server attaches one).
      url: m.file ? null : m.existing ? m.url || null : null,
    }));

    const meta = {
      verseId,
      verseType,
      caption,
      location: "",
      mood: "",
      primaryAesthetic: primaryAesthetic || null,
      vibeTags,
      hashtags: derivedHashtags,
      visibility,
      contentWarning,
      // Preserve postCuration defaults so existing endpoint isn't
      // surprised by missing optional fields. Phone Phase 4 does not
      // surface these toggles — they keep their existing defaults.
      allowComments: true,
      showLikes: true,
      allowRemix: true,
      style: { layout: "carousel", grain: 20 },
      coverIndex: coverIndex < 0 ? 0 : coverIndex,
      mediaMeta,
    };

    const isEdit = mode === "edit" && postId;
    if (isEdit) meta.postId = postId;

    const fd = new FormData();
    fd.append("meta", JSON.stringify(meta));
    for (const m of media) {
      if (m.file && m.status !== "removed") {
        fd.append("media", m.file, m.file.name || "media");
      }
    }

    const endpoint = isEdit ? UPDATE_ENDPOINT : CREATE_ENDPOINT;

    try {
      const res = await postStages.post(endpoint, fd, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (!evt || !currentSubmission()) return;
          if (evt.total) setUploadProgress(Math.min(1, evt.loaded / evt.total));
          else if (evt.progress != null) setUploadProgress(Math.min(1, Number(evt.progress) || 0));
        },
      });
      if (!currentSubmission()) return;
      if (!res?.data?.composerRecovered) discardSavedDraft();
      const respPostId =
        res?.data?.postId || res?.data?.id || res?.data?.post?.id || postId || null;
      if (!isEdit && !res?.data?.composerRecovered && respPostId) {
        authoredPosts.remember({ account: runtime.userId, verseId, persona: runtime.subaccountId || userSubAccount?.id },
          { id: respPostId, caption, visibility, media: visibleMedia, author: userSubAccount?.profiledata || userSubAccount });
      }
      // Phone branch of POST_CREATED in verseNav.jsx handles feed
      // nonce + return-to-feed navigation. Composer just emits.
      emitIntent({
        type: "POST_CREATED",
        from: "AestheticPhoneComposer",
        payload: { postId: respPostId, mode: isEdit ? "edit" : "create" },
        meta: { source: "phone_composer" },
      });
    } catch (err) {
      if (!currentSubmission()) return;
      if (unusableFileError(err)) {
        // An exact typed refusal is final for these bytes. Keep the text and
        // existing edit media, but drop submitted local files and their URLs.
        // Persist the fence even if the composer was unmounted while waiting.
        const code = err.response.data.code;
        const submitted = new Set(visibleMedia.filter(item => item.file).map(item => item.id));
        for (const item of visibleMedia) {
          if (!submitted.has(item.id) || !objectUrlRef.current.has(item.url)) continue;
          URL.revokeObjectURL(item.url);
          objectUrlRef.current.delete(item.url);
        }
        setFileRefusal(code);
        setMissingFiles([]);
        setMedia(previous => {
          const remaining = previous.filter(item => !submitted.has(item.id));
          const first = remaining.find(item => item.status !== 'removed');
          return first && !remaining.some(item => item.isCover && item.status !== 'removed')
            ? remaining.map(item => item === first ? { ...item, isCover: true } : item)
            : remaining;
        });
        setActiveMediaId(null);
        setUploadError(unusableFileMessage(code));
        setUploading(false);
        return;
      }
      // A refused post or edit wrote nothing: the draft stays here to be changed.
      const failure = editErrorOutcome(err);
      setRefusedFingerprint(failure.outcome === EDIT_OUTCOME.REFUSED ? currentFingerprint : null);
      setUploadError(failure.notice || err?.response?.data?.error || err?.message || "Upload failed. Tap retry to try again.");
      setUploading(false);
      return;
    }
    setUploading(false);
  }, [canPost, postStages, media, verseId, verseType, caption, primaryAesthetic, vibeTags, derivedHashtags, visibility, contentWarning, mode, postId, currentFingerprint, discardSavedDraft, emitIntent, draftScope, setFileRefusal, setMissingFiles, runtime.userId, runtime.subaccountId, userSubAccount]);

  const retryFailedSubmit = useCallback(() => {
    setUploadError("");
    setUploadProgress(0);
    submit();
  }, [submit]);

  // ---- Visible media (for strip) ----
  const visibleMedia = useMemo(() => media.filter((m) => m.status !== "removed"), [media]);
  const stagedFileCount = useMemo(
    () => visibleMedia.filter((m) => !m.existing).length,
    [visibleMedia]
  );

  // The Save that was tapped is disabled now; its answer gets the focus.

  // ---- Disable Escape during dirty close confirm ----
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      if (uploading) return;
      if (discardConfirm) {
        setDiscardConfirm(false);
        return;
      }
      if (showVisibilitySheet) {
        setShowVisibilitySheet(false);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, uploading, discardConfirm, showVisibilitySheet]);

  const handleComposerPointerDown = useCallback(
    (event) => {
      if (event.pointerType !== "touch") return;
      if (uploading || discardConfirm || showVisibilitySheet) return;
      const interactive = event.target?.closest?.("button, a, input, textarea, select");
      if (interactive) return;
      // The swipe-to-close gesture must only arm from the chrome, never from
      // inside the scrollable body. The media strip scrolls horizontally and
      // the body scrolls vertically, so a drift during those interactions — or
      // a stray pointer event fired as the native file picker dismisses — was
      // closing the composer mid-task ("shaky" file select). Arming only from
      // the header keeps the back-swipe without hijacking content gestures.
      if (event.target?.closest?.('[data-role="composer-body"]')) return;
      exitSwipeRef.current = {
        x: event.clientX,
        y: event.clientY,
        time: Date.now(),
      };
    },
    [discardConfirm, showVisibilitySheet, uploading]
  );

  const handleComposerPointerUp = useCallback(
    (event) => {
      if (event.pointerType !== "touch") return;
      const start = exitSwipeRef.current;
      exitSwipeRef.current = null;
      if (!start || uploading || discardConfirm || showVisibilitySheet) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      const elapsed = Date.now() - start.time;
      if (dx < 86 || Math.abs(dy) > 72 || elapsed > 700) return;
      event.preventDefault();
      onClose();
    },
    [discardConfirm, onClose, showVisibilitySheet, uploading]
  );

  const progressPct = Math.round((uploadProgress || 0) * 100);

  return (
    <section
      className="av-phone-composer"
      data-role="phone-composer"
      data-mode={mode}
      data-state={
        uploading
          ? "uploading"
          : uploadError || fileRefusal
              ? "error"
              : editLoading
                ? "edit-loading"
                : editError
                  ? "edit-error"
                  : "ready"
      }
      role="dialog"
      aria-modal="true"
      aria-label={mode === "edit" ? "Edit post" : "Create post"}
      onPointerDown={handleComposerPointerDown}
      onPointerUp={handleComposerPointerUp}
    >
      <header className="av-phone-composer__header" data-role="composer-header">
        <button
          type="button"
          className="av-phone-composer__iconBtn"
          data-role="composer-close"
          aria-label="Close composer"
          onClick={onClose}
          disabled={uploading}
        >
          <ArrowLeft size={20} />
        </button>
        <div className="av-phone-composer__headerMeta">
          <span className="av-phone-composer__eyebrow" data-role="composer-context">
            posting to <span aria-hidden="true">✦</span> Aesthetics Verse
          </span>
          <span className="av-phone-composer__author" data-role="composer-author">
            <span className="av-phone-composer__authorAvatar" aria-hidden="true">
              {authorIdentity.pfp ? (
                <img src={authorIdentity.pfp} alt="" />
              ) : (
                <span className="av-phone-composer__authorInitial">
                  {(authorIdentity.displayName || "Y").slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>
            <span className="av-phone-composer__authorName">
              @{authorIdentity.username}
            </span>
          </span>
        </div>
        <button
          type="button"
          className="av-phone-composer__publish"
          data-role="composer-publish"
          onClick={submit}
          disabled={!canPost}
        >
          {uploading ? `${progressPct}%` : mode === "edit" ? "Save" : "Post"}
        </button>
      </header>

      {editError && mode === "edit" ? (
        <div className="av-phone-composer__alert av-phone-composer__alert--error" role="alert" data-role="composer-edit-error">
          <span>{editError} Your original post has not been changed.</span>
          <button type="button" onClick={retryEditBootstrap} data-role="composer-edit-retry">
            <RefreshCcw size={14} aria-hidden="true" /> Retry
          </button>
          <button type="button" onClick={goBackToFeed} data-role="composer-edit-back">
            <ArrowLeft size={14} aria-hidden="true" /> Back
          </button>
        </div>
      ) : null}


      <ComposerRecoveryExit stages={postStages} disabled={uploading} onRecovered={() => emitIntent({ type: 'POST_CREATED', payload: { postId: null, mode: 'create' } })} />
      {(postStages.recovery || fileRefusal || uploadError || recovery.notice || missingFiles.length > 0 && !media.some(item => item.file)) ? (
        <div className="av-phone-composer__alert av-phone-composer__alert--error" role="alert" data-role="composer-upload-error">
          <span>{postStages.recovery || (fileRefusal ? unusableFileMessage(fileRefusal) : uploadError || recovery.notice || `Reselect your files: ${missingFiles.join(", ")}. Your text and settings were restored.`)}</span>
          {postStages.recovery ? <button type="button" disabled={uploading} style={{ minHeight: 48, minWidth: 48 }} onClick={async () => {
            const res = await postStages.check();
            if (res) emitIntent({ type: 'POST_CREATED', from: 'AestheticPhoneComposer', payload: { postId: null, mode: 'create' }, meta: { source: 'phone_composer' } });
          }}>Check again</button> : fileRefusal ? <button type="button" disabled={uploading} onClick={() => { setFileRefusal(''); setUploadError(''); }}>Remove refused files</button> : refusedFingerprint !== null ? null : (
            <button type="button" onClick={retryFailedSubmit} data-role="composer-retry-all">
              <RefreshCcw size={14} /> Retry
            </button>
          )}
        </div>
      ) : null}

      {uploading ? (
        <div
          className="av-phone-composer__progress"
          data-role="composer-progress"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="av-phone-composer__progressBar"
            style={{ width: `${progressPct}%` }}
          />
          <span className="av-phone-composer__progressLabel">
            Uploading {stagedFileCount ? `${stagedFileCount} file${stagedFileCount === 1 ? "" : "s"}` : "post"}
            {" "}
            ({progressPct}%)
          </span>
        </div>
      ) : null}

      <div className="av-phone-composer__body" data-role="composer-body">
        {editLoading ? (
          <div className="av-phone-composer__loading" data-role="composer-edit-loading">
            <span>Loading post…</span>
          </div>
        ) : null}

        {!editLoading && editorAvailable ? (
          <>
            <section className="av-phone-composer__stage" data-role="media-stage">
              <div className="av-phone-composer__stageHeader">
                <span className="av-phone-composer__stageTitle">Media</span>
                <span className="av-phone-composer__stageHint" data-role="media-count">
                  {visibleMedia.length}/{MAX_FILES}
                </span>
              </div>

              <div
                className="av-phone-composer__stageStrip"
                data-role="media-strip"
                data-empty={visibleMedia.length === 0 ? "true" : "false"}
              >
                {visibleMedia.length === 0 ? (
                  <button
                    type="button"
                    className="av-phone-composer__emptyTile"
                    data-role="media-empty-add"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || Boolean(fileRefusal)}
                  >
                    <ImageIcon size={20} aria-hidden="true" />
                    <span className="av-phone-composer__emptyTileTitle">Add media</span>
                    <span className="av-phone-composer__emptyTileHint">
                      Up to {MAX_FILES} photos/videos.
                    </span>
                  </button>
                ) : (
                  <>
                    {visibleMedia.map((m, index) => (
                      <article
                        key={m.id}
                        className="av-phone-composer__tile"
                        data-role="media-tile"
                        data-media-id={m.id}
                        data-cover={m.isCover ? "true" : "false"}
                        data-existing={m.existing ? "true" : "false"}
                      >
                        <button
                          type="button"
                          className="av-phone-composer__tileSurface"
                          onClick={() => setActiveMediaId(m.id)}
                          data-active={m.id === activeMediaId ? "true" : "false"}
                          aria-label={`Select media ${index + 1}`}
                        >
                          {m.kind === "video" ? (
                            <ProtectedVideo src={m.url} muted playsInline />
                          ) : (
                            <img src={m.url} alt={m.alt || ""} draggable={false} />
                          )}
                          {m.isCover ? (
                            <span className="av-phone-composer__tileBadge">Cover</span>
                          ) : null}
                        </button>
                        <div className="av-phone-composer__tileActions">
                          <button
                            type="button"
                            data-role="tile-cover"
                            aria-label={`Set media ${index + 1} as cover`}
                            onClick={() => setCover(m.id)}
                            disabled={m.isCover || uploading}
                          >
                            <Sparkles size={12} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            data-role="tile-move-left"
                            aria-label={`Move media ${index + 1} left`}
                            onClick={() => moveMedia(m.id, "left")}
                            disabled={index === 0 || uploading}
                          >
                            ‹
                          </button>
                          <button
                            type="button"
                            data-role="tile-move-right"
                            aria-label={`Move media ${index + 1} right`}
                            onClick={() => moveMedia(m.id, "right")}
                            disabled={index === visibleMedia.length - 1 || uploading}
                          >
                            ›
                          </button>
                          <button
                            type="button"
                            data-role="tile-remove"
                            aria-label={`Remove media ${index + 1}`}
                            onClick={() => removeStaged(m.id)}
                            disabled={uploading}
                          >
                            <Trash2 size={12} aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    ))}
                    {visibleMedia.length < MAX_FILES ? (
                      <button
                        type="button"
                        className="av-phone-composer__addTile"
                        data-role="media-add-more"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || Boolean(fileRefusal)}
                        aria-label="Add more media"
                      >
                        <Plus size={18} aria-hidden="true" />
                      </button>
                    ) : null}
                  </>
                )}
              </div>

              <NativeFileInput
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*"
                className="av-phone-composer__nativeFile"
                data-role="composer-native-file"
                onChange={(e) => {
                  addFiles(e.target.files);
                  // Reset so picking the same file twice still fires onChange.
                  e.target.value = "";
                }}
                disabled={uploading || Boolean(fileRefusal)}
              />
            </section>

            <section className="av-phone-composer__caption" data-role="caption-section">
              <label className="av-phone-composer__captionLabel" htmlFor="av-phone-composer-caption">
                Caption
              </label>
              <textarea
                id="av-phone-composer-caption"
                className="av-phone-composer__captionInput"
                data-role="composer-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value.slice(0, CAPTION_MAX))}
                placeholder="Say something. Drop #tags. Set the tone."
                rows={4}
                disabled={uploading}
              />
              <div className="av-phone-composer__captionMeta">
                <span data-role="caption-counter">{caption.length}/{CAPTION_MAX}</span>
                {derivedHashtags.length > 0 ? (
                  <span data-role="caption-hashtag-count">
                    <Hash size={12} aria-hidden="true" /> {derivedHashtags.length}
                  </span>
                ) : null}
              </div>
            </section>

            <section className="av-phone-composer__tags" data-role="vibe-section">
              <div className="av-phone-composer__rowTitle">
                <span>Vibe tags</span>
                <span className="av-phone-composer__rowHint">{vibeTags.length}/24</span>
              </div>
              <div className="av-phone-composer__tagInputRow">
                <input
                  type="text"
                  className="av-phone-composer__tagInput"
                  data-role="vibe-input"
                  value={vibeInput}
                  onChange={(e) => setVibeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addVibeTag(vibeInput);
                      setVibeInput("");
                    }
                  }}
                  placeholder="distressed, chrome, midnight…"
                  disabled={uploading}
                />
                <button
                  type="button"
                  className="av-phone-composer__tagAdd"
                  data-role="vibe-add"
                  onClick={() => {
                    addVibeTag(vibeInput);
                    setVibeInput("");
                  }}
                  disabled={uploading || !vibeInput.trim()}
                >
                  Add
                </button>
              </div>
              {vibeTags.length > 0 ? (
                <ul className="av-phone-composer__tagList" data-role="vibe-list">
                  {vibeTags.map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        className="av-phone-composer__tagChip"
                        data-role="vibe-chip"
                        onClick={() => removeVibeTag(tag)}
                        disabled={uploading}
                        aria-label={`Remove tag ${tag}`}
                      >
                        <span>{tag}</span>
                        <X size={11} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="av-phone-composer__tagSuggest" data-role="vibe-suggest">
                  {VIBE_SUGGESTIONS.slice(0, 6).map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        onClick={() => addVibeTag(tag)}
                        disabled={uploading}
                      >
                        + {tag}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="av-phone-composer__row" data-role="visibility-row">
              <button
                type="button"
                className="av-phone-composer__rowBtn"
                data-role="visibility-toggle"
                onClick={() => setShowVisibilitySheet(true)}
                disabled={uploading}
              >
                <span className="av-phone-composer__rowIcon" aria-hidden="true">
                  <Eye size={16} />
                </span>
                <span className="av-phone-composer__rowText">
                  <span className="av-phone-composer__rowLabel">Visibility</span>
                  <span className="av-phone-composer__rowValue" data-role="visibility-value">
                    {(VISIBILITY_OPTIONS.find((o) => o.value === visibility) || VISIBILITY_OPTIONS[0]).label}
                  </span>
                </span>
                <span className="av-phone-composer__rowChevron" aria-hidden="true">
                  <ChevronDown size={16} />
                </span>
              </button>
            </section>

            <section className="av-phone-composer__row" data-role="cw-row">
              <button
                type="button"
                className="av-phone-composer__rowBtn"
                data-role="content-warning-toggle"
                onClick={() => setContentWarning((v) => !v)}
                disabled={uploading}
                aria-pressed={contentWarning}
              >
                <span className="av-phone-composer__rowIcon" aria-hidden="true">
                  <ShieldAlert size={16} />
                </span>
                <span className="av-phone-composer__rowText">
                  <span className="av-phone-composer__rowLabel">Content warning</span>
                  <span className="av-phone-composer__rowValue" data-role="cw-value">
                    {contentWarning ? "Marked NSFW" : "Off"}
                  </span>
                </span>
                <span
                  className="av-phone-composer__switch"
                  data-on={contentWarning ? "true" : "false"}
                  aria-hidden="true"
                >
                  <span />
                </span>
              </button>
            </section>
          </>
        ) : null}
      </div>

      {editorAvailable ? (
        <footer
          className="av-phone-composer__toolbar"
          data-role="composer-toolbar"
          aria-label="Compose toolbar"
        >
          <button
            type="button"
            className="av-phone-composer__toolBtn"
            data-role="toolbar-add-media"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || Boolean(fileRefusal) || visibleMedia.length >= MAX_FILES}
          >
            <ImageIcon size={18} aria-hidden="true" />
            <span>Media</span>
          </button>
          <button
            type="button"
            className="av-phone-composer__toolBtn"
            data-role="toolbar-camera"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || Boolean(fileRefusal) || visibleMedia.length >= MAX_FILES}
          >
            <Camera size={18} aria-hidden="true" />
            <span>Camera</span>
          </button>
          <button
            type="button"
            className="av-phone-composer__toolBtn"
            data-role="toolbar-visibility"
            onClick={() => setShowVisibilitySheet(true)}
            disabled={uploading}
          >
            <Eye size={18} aria-hidden="true" />
            <span>{(VISIBILITY_OPTIONS.find((o) => o.value === visibility) || VISIBILITY_OPTIONS[0]).label}</span>
          </button>
          <button
            type="button"
            className="av-phone-composer__toolBtn"
            data-role="toolbar-cw"
            onClick={() => setContentWarning((v) => !v)}
            disabled={uploading}
            aria-pressed={contentWarning}
          >
            <ShieldAlert size={18} aria-hidden="true" />
            <span>{contentWarning ? "CW on" : "CW"}</span>
          </button>
        </footer>
      ) : null}

      {showVisibilitySheet ? (
        <AestheticBottomSheet
          open
          onClose={() => setShowVisibilitySheet(false)}
          dataRole="visibility-sheet"
          ariaLabel="Choose visibility"
          bodyClassName="av-phone-composer__sheetBody"
        >
          <h3 className="av-phone-composer__sheetTitle">Visibility</h3>
          <ul className="av-phone-composer__sheetList">
            {VISIBILITY_OPTIONS.map((opt) => (
              <li key={opt.value}>
                <button
                  type="button"
                  className="av-phone-composer__sheetOption"
                  data-role="visibility-option"
                  data-value={opt.value}
                  data-selected={opt.value === visibility ? "true" : "false"}
                  onClick={() => {
                    setVisibility(opt.value);
                    setShowVisibilitySheet(false);
                  }}
                >
                  <span className="av-phone-composer__sheetOptionLabel">{opt.label}</span>
                  <span className="av-phone-composer__sheetOptionHint">{opt.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        </AestheticBottomSheet>
      ) : null}

      {discardConfirm ? (
        <AestheticBottomSheet
          open
          onClose={() => setDiscardConfirm(false)}
          role="alertdialog"
          dataRole="discard-sheet"
          ariaLabel="Discard post draft"
          bodyClassName="av-phone-composer__sheetBody av-phone-composer__sheetBody--compact"
        >
          <h3 className="av-phone-composer__sheetTitle">Discard this draft?</h3>
          <p className="av-phone-composer__sheetCopy">
            Your caption, vibe tags, and staged media will be lost.
          </p>
          <div className="av-phone-composer__sheetActions">
            <button
              type="button"
              className="av-phone-composer__sheetBtn av-phone-composer__sheetBtn--ghost"
              data-role="discard-cancel"
              onClick={() => setDiscardConfirm(false)}
            >
              Keep editing
            </button>
            <button
              type="button"
              className="av-phone-composer__sheetBtn av-phone-composer__sheetBtn--danger"
              data-role="discard-confirm"
              onClick={confirmDiscard}
            >
              Discard
            </button>
          </div>
        </AestheticBottomSheet>
      ) : null}
    </section>
  );
}

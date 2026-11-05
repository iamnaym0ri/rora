import useComposerStages from "../../../platform/useComposerStages.js";
import ComposerRecoveryExit from '../../../platform/ComposerRecoveryExit.jsx';
import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import {
  EDIT_OUTCOME,
  editErrorOutcome,
} from "../../../main/contracts/editOutcome.js";
import "../../../verse.css";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { useDurableDraft } from "../../../platform/useDurableDraft.js";
import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { unusableFileError, unusableFileMessage } from "../../../platform/mediaRefusal.js";

// Refusal recovery never serializes File objects or temporary preview URLs.
function recoverablePost(draft) {
  return {
    ...draft,
    media: (draft.media || []).filter(item => !item.file),
    missingFiles: (draft.media || []).some(item => item.file)
      ? draft.media.filter(item => item.file).map(item => item.name) : draft.missingFiles || [],
  };
}

const DEFAULT_AESTHETICS = [
  { key: "grunge", label: "Grunge" },
  { key: "y2k", label: "Y2K" },
  { key: "softgirl", label: "Soft Girl" },
  { key: "scene", label: "Scene" },
  { key: "pink", label: "Pink" },
  { key: "goth", label: "Goth" },
];

const STAGES = [
  { key: "content", label: "Content", subtitle: "Media, caption, aesthetic" },
  { key: "style", label: "Style", subtitle: "Filters and framing" },
  { key: "review", label: "Review", subtitle: "Final preview and publish" },
];

const DEFAULT_MEDIA_STYLE = {
  filterPreset: "none",
  blur: 0,
  contrast: 100,
  brightness: 100,
  saturate: 100,
  zoom: 100,
  positionX: 50,
  positionY: 50,
};

const DEFAULT_POST_STYLE = {
  layout: "carousel", // carousel | collage | single
  grain: 20,
};

const STYLE_ADJUSTMENT_OPTIONS = [
  { key: "blur", label: "Blur", min: 0, max: 30, step: 1 },
  { key: "contrast", label: "Contrast", min: 40, max: 220, step: 1 },
  { key: "brightness", label: "Brightness", min: 40, max: 220, step: 1 },
  { key: "saturate", label: "Saturation", min: 0, max: 220, step: 1 },
  { key: "zoom", label: "Zoom", min: 100, max: 220, step: 1 },
  { key: "positionX", label: "Horizontal focus", min: 0, max: 100, step: 1 },
  { key: "positionY", label: "Vertical focus", min: 0, max: 100, step: 1 },
];

function uid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function clamp(num, min, max) {
  const n = Number(num);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function parseHashtags(text) {
  if (!text) return [];
  const hits = text.match(/#[\p{L}\p{N}_]+/gu) || [];
  return Array.from(new Set(hits.map((t) => t.replace("#", "").trim()).filter(Boolean)));
}

function mergeMediaStyle(style = {}) {
  return {
    ...DEFAULT_MEDIA_STYLE,
    ...style,
    blur: clamp(style?.blur ?? DEFAULT_MEDIA_STYLE.blur, 0, 30),
    contrast: clamp(style?.contrast ?? DEFAULT_MEDIA_STYLE.contrast, 40, 220),
    brightness: clamp(style?.brightness ?? DEFAULT_MEDIA_STYLE.brightness, 40, 220),
    saturate: clamp(style?.saturate ?? DEFAULT_MEDIA_STYLE.saturate, 0, 220),
    zoom: clamp(style?.zoom ?? DEFAULT_MEDIA_STYLE.zoom, 100, 220),
    positionX: clamp(style?.positionX ?? DEFAULT_MEDIA_STYLE.positionX, 0, 100),
    positionY: clamp(style?.positionY ?? DEFAULT_MEDIA_STYLE.positionY, 0, 100),
    filterPreset: String(style?.filterPreset || DEFAULT_MEDIA_STYLE.filterPreset),
  };
}

function buildFilterCss(style = {}) {
  const s = mergeMediaStyle(style);
  const preset = {
    none: "",
    warm: "sepia(10%) hue-rotate(-8deg)",
    cool: "hue-rotate(12deg)",
    mono: "grayscale(100%)",
    dream: "hue-rotate(-5deg) saturate(115%)",
  }[s.filterPreset] || "";

  const base = [
    `blur(${s.blur}px)`,
    `contrast(${s.contrast}%)`,
    `brightness(${s.brightness}%)`,
    `saturate(${s.saturate}%)`,
    preset,
  ]
    .filter(Boolean)
    .join(" ");

  return base || "none";
}

function normalizeMediaItem(raw = {}, fallbackMediaStyle = {}) {
  const kind = raw?.kind || (String(raw?.type || "").startsWith("video") ? "video" : "image");
  const style = mergeMediaStyle({ ...fallbackMediaStyle, ...(raw?.style || {}) });
  const widthRaw = Number(raw?.naturalWidth ?? raw?.width ?? 0);
  const heightRaw = Number(raw?.naturalHeight ?? raw?.height ?? 0);

  return {
    id: raw?.id || uid(),
    file: raw?.file || null,
    url: raw?.url || "",
    kind,
    name: raw?.name || "media",
    size: Number(raw?.size || 0),
    alt: raw?.alt || "",
    isCover: Boolean(raw?.isCover),
    style,
    naturalWidth: Number.isFinite(widthRaw) && widthRaw > 0 ? widthRaw : null,
    naturalHeight: Number.isFinite(heightRaw) && heightRaw > 0 ? heightRaw : null,
  };
}

function countFrom(arr) {
  return Array.isArray(arr) ? arr.length : 0;
}

function postDraftFingerprint(draft = {}) {
  const caption = String(draft?.caption ?? "");
  const hashtags = Array.from(new Set([
    ...(Array.isArray(draft?.hashtags) ? draft.hashtags : []),
    ...parseHashtags(caption),
  ].map((tag) => String(tag)))).sort();

  return JSON.stringify({
    caption,
    location: String(draft?.location ?? ""),
    mood: String(draft?.mood ?? ""),
    primaryAesthetic: String(draft?.primaryAesthetic ?? ""),
    vibeTags: Array.isArray(draft?.vibeTags) ? draft.vibeTags.map(String) : [],
    hashtags,
    visibility: String(draft?.visibility || "public"),
    allowComments: Boolean(draft?.allowComments),
    showLikes: Boolean(draft?.showLikes),
    allowRemix: Boolean(draft?.allowRemix),
    contentWarning: Boolean(draft?.contentWarning),
    style: draft?.style || {},
    media: (Array.isArray(draft?.media) ? draft.media : []).map((item) => ({
      id: String(item?.id || ""),
      url: item?.file ? "" : String(item?.url || ""),
      name: String(item?.name || item?.file?.name || ""),
      kind: String(item?.kind || "image"),
      size: Number(item?.size || item?.file?.size || 0),
      alt: String(item?.alt || ""),
      isCover: Boolean(item?.isCover),
      style: mergeMediaStyle(item?.style || {}),
    })),
  });
}

export default function PostCurationBlock({ verseId: verseIdProp, data = {}, ui = {}, behavior = {} }) {
  const { emitIntent, userSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  const verseId = runtime.verseId ?? verseIdProp;

  const draftKey = useMemo(() => `rora:aesthetics:postDraft:${verseId}`, [verseId]);
  const refusalScope = `aesthetic-desktop:${verseId}:${data?.mode === 'edit' ? data?.postId : 'new'}`;
  const scopeRef = useRef(refusalScope);
  scopeRef.current = refusalScope;
  const [savedRefusal, saveRefusal, refusalRecovery] = useDurableDraft(refusalScope, null);
  const recoveredRef = useRef(savedRefusal);
  recoveredRef.current = savedRefusal;
  const fileRefusal = savedRefusal?.code || '';
  const discardRefusal = refusalRecovery.discard;
  const maxFiles = Math.min(6, behavior?.maxFiles ?? 6);
  const verseType = runtime.verseType || behavior?.verseType || "aesthetics";

  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [baselineFingerprint, setBaselineFingerprint] = useState(null);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [error, setError] = useState(null);
  // The draft a refusal was for: Save waits until it changes.
  const [refusedFingerprint, setRefusedFingerprint] = useState(null);
  const [stageIndex, setStageIndex] = useState(0);
  const [activeMediaId, setActiveMediaId] = useState(null);
  const [draggingMediaId, setDraggingMediaId] = useState(null);
  const [styleAdjustKey, setStyleAdjustKey] = useState("blur");

  const bodyScrollRef = useRef(null);
  const dragStateRef = useRef(null);
  const liveMediaRef = useRef([]);
  const draftRef = useRef(null);
  const submittingRef = useRef(false);
  const loadedScopeRef = useRef(null);
  const [loadedScope, setLoadedScope] = useState(null);

  const initialDraft = useMemo(() => ({
    mode: data?.mode || "create",
    postId: data?.postId || null,

    caption: "",
    location: "",
    mood: "",

    primaryAesthetic: data?.presetAesthetic || "",
    vibeTags: [],
    hashtags: [],

    visibility: "public", // public | followers | private
    allowComments: true,
    showLikes: true,
    allowRemix: true,
    contentWarning: false,

    style: { ...DEFAULT_POST_STYLE },
    media: [],
  }), [data?.mode, data?.postId, data?.presetAesthetic]);
  const [draft, setDraft] = useState(initialDraft);
  const postStages = useComposerStages({ scope: draftKey, target: { kind: "verse_post", verseType, verseId }, files: draft.media.filter(m => m.file).map(m => m.file), enabled: draft.mode !== "edit",
    draftSnapshot: postDraftFingerprint(draft), onRecovered: () => { discardRefusal(); localStorage.removeItem(draftKey); } });
  draftRef.current = draft;

  const closeImmediately = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", payload: { from: "postCuration" } });
  }, [emitIntent]);

  useEffect(() => {
    liveMediaRef.current = draft.media || [];
  }, [draft.media]);

  useEffect(() => {
    return () => {
      const list = liveMediaRef.current || [];
      for (const item of list) {
        if (item?.file && item?.url) {
          try {
            URL.revokeObjectURL(item.url);
          } catch {
            // no-op
          }
        }
      }
    };
  }, []);

  // Boot: local create-draft or edit payload
  useEffect(() => {
    let mounted = true;
    const requestedMode = data?.mode || "create";

    const load = async () => {
      if (loadedScopeRef.current !== refusalScope) {
        for (const item of liveMediaRef.current) {
          if (item.file && item.url) URL.revokeObjectURL(item.url);
        }
      }
      loadedScopeRef.current = null;
      setLoadedScope(null);
      submittingRef.current = false;
      setDraft(initialDraft);
      setLoading(false);
      setError(null);
      setRefusedFingerprint(null);
      setActiveMediaId(null);
      setStageIndex(0);
      setBooting(true);
      setBootError(null);
      setBaselineFingerprint(null);
      const recovered = recoveredRef.current?.draft;
      try {
        if (requestedMode === "create") {
          const raw = recovered ? null : localStorage.getItem(draftKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (mounted) {
              setDraft((d) => ({
                ...d,
                ...parsed,
                mode: "create",
                media: d.media,
                style: { ...d.style, ...(parsed?.style || {}) },
                showLikes: parsed?.showLikes ?? d.showLikes,
              }));
            }
          }
          if (recovered && mounted) setDraft(recovered);
        }

        if (requestedMode === "edit") {
          if (!data?.postId || !behavior?.fetchEndpoint) {
            throw new Error("This post could not be opened for editing.");
          }
          const res = await axios.get(behavior.fetchEndpoint, {
            params: { verseId, postId: data.postId, verseType },
          });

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
            throw new Error("This post could not be loaded for editing.");
          }
          if (mounted) {
            const legacyBlur = Number(post?.style?.blur);
            const legacyContrast = Number(post?.style?.contrast);
            const fallbackMediaStyle = {
              blur: Number.isFinite(legacyBlur) ? clamp(legacyBlur, 0, 30) : DEFAULT_MEDIA_STYLE.blur,
              contrast: Number.isFinite(legacyContrast)
                ? clamp(100 + legacyContrast, 40, 220)
                : DEFAULT_MEDIA_STYLE.contrast,
            };

            const mediaFromServer = Array.isArray(post?.media)
              ? post.media.map((m) => normalizeMediaItem({
                  id: m?.id || uid(),
                  file: null,
                  url: m?.url || "",
                  kind: m?.kind || (String(m?.type || "").startsWith("video") ? "video" : "image"),
                  name: m?.name || "media",
                  size: m?.size || 0,
                  alt: m?.alt || "",
                  isCover: Boolean(m?.isCover),
                  style: m?.style || {},
                  naturalWidth: m?.naturalWidth ?? m?.width ?? null,
                  naturalHeight: m?.naturalHeight ?? m?.height ?? null,
                }, fallbackMediaStyle))
              : [];

            setDraft((d) => ({
              ...d,
              mode: "edit",
              postId: data.postId,
              caption: post?.caption || post?.text || "",
              location: post?.location || "",
              mood: post?.mood || "",
              primaryAesthetic: post?.primaryAesthetic || "",
              vibeTags: Array.isArray(post?.vibeTags) ? post.vibeTags : [],
              hashtags: Array.isArray(post?.hashtags) ? post.hashtags : [],
              visibility: post?.visibility || "public",
              allowComments: post?.allowComments ?? true,
              showLikes: post?.showLikes ?? true,
              allowRemix: post?.allowRemix ?? true,
              contentWarning: post?.contentWarning ?? false,
              style: { ...d.style, ...(post?.style || {}) },
              media: mediaFromServer,
              ...(recovered || {}),
            }));

            const cover = mediaFromServer.find((x) => x.isCover) || mediaFromServer[0] || null;
            setActiveMediaId(cover?.id || null);
          }
        }
      } catch (e) {
        if (!mounted) return;
        if (requestedMode === "edit") {
          setBootError(
            e?.response?.data?.error
            || e?.message
            || "This post could not be loaded for editing."
          );
        } else {
          // A malformed local create draft must not strand the composer. The
          // blank create surface remains usable and the error is presented.
          setError("Your saved draft could not be restored. You can start a new post.");
        }
      } finally {
        if (mounted) {
          loadedScopeRef.current = refusalScope;
          setLoadedScope(refusalScope);
          setBooting(false);
        }
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [behavior?.fetchEndpoint, bootAttempt, data?.mode, data?.postId, draftKey, initialDraft, refusalScope, verseId, verseType]);

  // Capture the complete post only after bootstrap succeeds. This makes an
  // untouched edit clean while still detecting visibility, safety toggles,
  // media order/cover/alt/framing, and all text/tag changes.
  useEffect(() => {
    if (booting || bootError || baselineFingerprint != null) return;
    setBaselineFingerprint(postDraftFingerprint(draft));
  }, [baselineFingerprint, bootError, booting, draft]);

  const dirty = useMemo(() => (
    baselineFingerprint != null
    && postDraftFingerprint(draft) !== baselineFingerprint
  ), [baselineFingerprint, draft]);

  const requestClose = useCallback(() => {
    if (loading) return;
    if (dirty) {
      setDiscardConfirm(true);
      return;
    }
    closeImmediately();
  }, [closeImmediately, dirty, loading]);

  const retryBoot = useCallback(() => {
    setBootAttempt((attempt) => attempt + 1);
  }, []);

  useEffect(() => {
    if (!dirty) return undefined;

    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (discardConfirm) {
        setDiscardConfirm(false);
      } else {
        setDiscardConfirm(true);
      }
    };
    const onPointerDown = (event) => {
      const backdrop = event.target?.closest?.(".v-overlay-backdrop");
      const ownOverlay = bodyScrollRef.current?.closest?.(".v-overlay-root");
      if (!backdrop || !ownOverlay?.contains(backdrop)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      setDiscardConfirm(true);
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [dirty, discardConfirm]);

  // Save non-file create draft
  useEffect(() => {
    if (booting || loadedScope !== refusalScope || loadedScopeRef.current !== refusalScope) return;
    // Only drafts that met a definite file refusal use this scoped recovery
    // record. Keep subsequent edits too, including after explicit removal.
    if (recoveredRef.current) {
      saveRefusal(previous => ({ ...previous, draft: recoverablePost(draft) }));
    }
    if (draft.mode !== "create") return;
    const rest = { ...draft };
    delete rest.media;
    try {
      localStorage.setItem(draftKey, JSON.stringify(rest));
    } catch {
      setError("This draft cannot be saved on this device. Keep this screen open or copy your text.");
    }
  }, [booting, draft, draftKey, loadedScope, refusalScope, saveRefusal]);

  // keep hashtags synced from caption mentions
  useEffect(() => {
    const extracted = parseHashtags(draft.caption);
    setDraft((d) => ({
      ...d,
      hashtags: Array.from(new Set([...(d.hashtags || []), ...extracted])).slice(0, 24),
    }));
  }, [draft.caption]);

  useEffect(() => {
    if (!activeMediaId && countFrom(draft.media) > 0) {
      const cover = (draft.media || []).find((m) => m.isCover) || draft.media[0];
      if (cover) setActiveMediaId(cover.id);
    }
  }, [activeMediaId, draft.media]);

  useEffect(() => {
    const root = bodyScrollRef.current;
    if (!root) return;
    root.scrollTo({ top: 0, behavior: "smooth" });
  }, [stageIndex]);

  const addFiles = useCallback((files) => {
    if (fileRefusal || submittingRef.current) return;
    const list = Array.from(files || []);
    if (!list.length) return;

    setError(null);
    setDraft((d) => {
      const remaining = Math.max(0, maxFiles - (d.media?.length || 0));
      const take = list.slice(0, remaining);
      const nextItems = take
        .map((file) => {
          const type = String(file?.type || "");
          if (!type.startsWith("image") && !type.startsWith("video")) return null;

          const url = URL.createObjectURL(file);
          return normalizeMediaItem({
            id: uid(),
            file,
            url,
            kind: type.startsWith("video") ? "video" : "image",
            name: file?.name || "media",
            size: file?.size || 0,
            alt: "",
            isCover: false,
            style: DEFAULT_MEDIA_STYLE,
          });
        })
        .filter(Boolean);

      const nextMedia = [...(d.media || []), ...nextItems];
      if (!nextMedia.some((m) => m.isCover) && nextMedia[0]) {
        nextMedia[0] = { ...nextMedia[0], isCover: true };
      }

      return { ...d, media: nextMedia, missingFiles: [] };
    });
  }, [fileRefusal, maxFiles]);

  const removeMedia = useCallback((id) => {
    setDraft((d) => {
      const existing = d.media || [];
      const removed = existing.find((m) => m.id === id);
      const next = existing.filter((m) => m.id !== id);

      if (removed?.file && removed?.url) {
        try {
          URL.revokeObjectURL(removed.url);
        } catch {
          // no-op
        }
      }

      if (next.length && !next.some((m) => m.isCover)) {
        next[0] = { ...next[0], isCover: true };
      }

      if (activeMediaId === id) {
        const cover = next.find((m) => m.isCover) || next[0] || null;
        setActiveMediaId(cover?.id || null);
      }

      return { ...d, media: next, missingFiles: [] };
    });
  }, [activeMediaId]);

  const setCover = useCallback((id) => {
    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) => ({ ...m, isCover: m.id === id })),
    }));
    setActiveMediaId(id);
  }, []);

  const moveMedia = useCallback((id, dir) => {
    setDraft((d) => {
      const arr = [...(d.media || [])];
      const idx = arr.findIndex((m) => m.id === id);
      if (idx < 0) return d;

      const nextIdx = dir === "up" ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= arr.length) return d;

      const tmp = arr[idx];
      arr[idx] = arr[nextIdx];
      arr[nextIdx] = tmp;
      return { ...d, media: arr };
    });
  }, []);

  const updateMediaAlt = useCallback((id, alt) => {
    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) => (m.id === id ? { ...m, alt } : m)),
    }));
  }, []);

  const updateMediaStyle = useCallback((id, patch) => {
    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) =>
        m.id === id
          ? { ...m, style: mergeMediaStyle({ ...(m.style || {}), ...(patch || {}) }) }
          : m
      ),
    }));
  }, []);

  const updateMediaNaturalSize = useCallback((id, w, h) => {
    const width = Number(w);
    const height = Number(h);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;

    setDraft((d) => ({
      ...d,
      media: (d.media || []).map((m) => {
        if (m.id !== id) return m;

        const oldW = Number(m.naturalWidth || 0);
        const oldH = Number(m.naturalHeight || 0);
        if (oldW === width && oldH === height) return m;
        return { ...m, naturalWidth: width, naturalHeight: height };
      }),
    }));
  }, []);

  const addVibeTag = useCallback((tag) => {
    const clean = String(tag || "").trim();
    if (!clean) return;
    setDraft((d) => ({
      ...d,
      vibeTags: Array.from(new Set([...(d.vibeTags || []), clean])).slice(0, 24),
    }));
  }, []);

  const removeVibeTag = useCallback((tag) => {
    setDraft((d) => ({ ...d, vibeTags: (d.vibeTags || []).filter((t) => t !== tag) }));
  }, []);

  const addHashtag = useCallback((tag) => {
    const clean = String(tag || "").replace(/^#/, "").trim();
    if (!clean) return;
    setDraft((d) => ({
      ...d,
      hashtags: Array.from(new Set([...(d.hashtags || []), clean])).slice(0, 24),
    }));
  }, []);

  const removeHashtag = useCallback((tag) => {
    setDraft((d) => ({ ...d, hashtags: (d.hashtags || []).filter((t) => t !== tag) }));
  }, []);

  const onCropDragMove = useCallback((event) => {
    const st = dragStateRef.current;
    if (!st) return;
    if (st.pointerId != null && event.pointerId != null && st.pointerId !== event.pointerId) return;

    const dxPct = ((event.clientX - st.startX) / st.width) * 100;
    const dyPct = ((event.clientY - st.startY) / st.height) * 100;
    updateMediaStyle(st.id, {
      positionX: clamp(st.originX + dxPct, 0, 100),
      positionY: clamp(st.originY + dyPct, 0, 100),
    });
  }, [updateMediaStyle]);

  const endCropDrag = useCallback(() => {
    const st = dragStateRef.current;
    if (st?.targetEl && st?.pointerId != null) {
      try {
        st.targetEl.releasePointerCapture(st.pointerId);
      } catch {
        // no-op
      }
    }
    dragStateRef.current = null;
    setDraggingMediaId(null);
    window.removeEventListener("pointermove", onCropDragMove);
    window.removeEventListener("pointerup", endCropDrag);
    window.removeEventListener("pointercancel", endCropDrag);
  }, [onCropDragMove]);

  const startCropDrag = useCallback((event, media) => {
    if (!media || media.kind !== "image") return;
    if (event.button != null && event.button !== 0) return;

    const targetEl = event.currentTarget;
    const rect = event.currentTarget.getBoundingClientRect();
    const style = mergeMediaStyle(media.style);
    dragStateRef.current = {
      id: media.id,
      startX: event.clientX,
      startY: event.clientY,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
      originX: clamp(style.positionX, 0, 100),
      originY: clamp(style.positionY, 0, 100),
      pointerId: event.pointerId ?? null,
      targetEl: targetEl || null,
    };

    if (targetEl && event.pointerId != null) {
      try {
        targetEl.setPointerCapture(event.pointerId);
      } catch {
        // no-op
      }
    }

    setDraggingMediaId(media.id);
    window.addEventListener("pointermove", onCropDragMove);
    window.addEventListener("pointerup", endCropDrag);
    window.addEventListener("pointercancel", endCropDrag);
    event.stopPropagation();
    event.preventDefault();
  }, [endCropDrag, onCropDragMove]);

  useEffect(() => {
    return () => endCropDrag();
  }, [endCropDrag]);

  const goToStage = useCallback((next) => {
    setStageIndex(clamp(next, 0, STAGES.length - 1));
  }, []);

  const nextStage = useCallback(() => {
    if (stageIndex === 0 && !(((draft.media || []).length > 0) || (draft.caption || "").trim().length > 0)) {
      setError("Add media or a caption before moving to styling.");
      return;
    }
    setError(null);
    goToStage(stageIndex + 1);
  }, [draft.caption, draft.media, goToStage, stageIndex]);

  const prevStage = useCallback(() => {
    setError(null);
    goToStage(stageIndex - 1);
  }, [goToStage, stageIndex]);

  const activeMedia = useMemo(
    () => (draft.media || []).find((m) => m.id === activeMediaId) || null,
    [draft.media, activeMediaId]
  );

  const activeMediaStyle = useMemo(
    () => mergeMediaStyle(activeMedia?.style || {}),
    [activeMedia?.style]
  );

  const activeAdjustment = useMemo(() => {
    return (
      STYLE_ADJUSTMENT_OPTIONS.find((opt) => opt.key === styleAdjustKey) ||
      STYLE_ADJUSTMENT_OPTIONS[0]
    );
  }, [styleAdjustKey]);

  const activeAdjustmentValue = useMemo(() => {
    if (!activeAdjustment) return 0;
    return Number(activeMediaStyle?.[activeAdjustment.key] ?? 0);
  }, [activeAdjustment, activeMediaStyle]);

  const draftFingerprint = useMemo(() => postDraftFingerprint(draft), [draft]);

  const canPost = useMemo(() => {
    if (fileRefusal) return false;
    if (refusedFingerprint !== null && refusedFingerprint === draftFingerprint) return false;
    const hasMedia = (draft.media || []).length > 0;
    const hasCaption = (draft.caption || "").trim().length > 0;
    return hasMedia || hasCaption;
  }, [draft.caption, draft.media, draftFingerprint, fileRefusal, refusedFingerprint]);

  const tallestImageRatio = useMemo(() => {
    const ratios = (draft.media || [])
      .filter((m) => m.kind === "image")
      .map((m) => {
        const w = Number(m.naturalWidth || 0);
        const h = Number(m.naturalHeight || 0);
        if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
        return h / w;
      })
      .filter((v) => Number.isFinite(v) && v > 0);

    if (!ratios.length) return 9 / 16;
    return Math.max(...ratios);
  }, [draft.media]);

  const normalizedAspectRatio = useMemo(() => {
    if (!Number.isFinite(tallestImageRatio) || tallestImageRatio <= 0) return 16 / 9;
    return 1 / tallestImageRatio;
  }, [tallestImageRatio]);

  const resetActiveFraming = useCallback(() => {
    if (!activeMedia?.id) return;
    updateMediaStyle(activeMedia.id, { positionX: 50, positionY: 50, zoom: 100 });
  }, [activeMedia?.id, updateMediaStyle]);

  const submit = useCallback(async () => {
    if (!canPost || loading || submittingRef.current) return;
    const generation = nativeSessionBoundary.capture();
    const currentSubmission = () => nativeSessionBoundary.current(generation) && scopeRef.current === refusalScope;
    submittingRef.current = true;

    setLoading(true);
    setError(null);
    let presented = false;

    try {
      const mediaMeta = (draft.media || []).map((m) => ({
        id: m.id,
        kind: m.kind,
        name: m.name,
        size: m.size,
        alt: m.alt || "",
        isCover: !!m.isCover,
        url: m.file ? null : m.url,
        naturalWidth: m.naturalWidth || null,
        naturalHeight: m.naturalHeight || null,
        style: mergeMediaStyle(m.style || {}),
      }));

      const meta = {
        verseId,
        verseType,
        caption: draft.caption,
        location: draft.location,
        mood: draft.mood,
        primaryAesthetic: draft.primaryAesthetic || null,
        vibeTags: draft.vibeTags || [],
        hashtags: draft.hashtags || [],
        visibility: draft.visibility,
        allowComments: !!draft.allowComments,
        showLikes: !!draft.showLikes,
        allowRemix: !!draft.allowRemix,
        contentWarning: !!draft.contentWarning,
        style: {
          ...(draft.style || {}),
          normalizedAspectRatio,
          frameStrategy: "tallest-image-cover",
        },
        coverIndex: (draft.media || []).findIndex((m) => m.isCover),
        mediaMeta,
      };

      const isEdit = draft.mode === "edit" && draft.postId;
      if (isEdit) meta.postId = draft.postId;

      const endpoint = isEdit ? behavior.updateEndpoint : behavior.createEndpoint;
      const fd = new FormData();
      fd.append("meta", JSON.stringify(meta));

      (draft.media || []).forEach((m) => {
        if (m.file) fd.append("media", m.file, m.file.name);
      });

      const savedDraftBytes = globalThis.localStorage?.getItem(draftKey);
      const res = await postStages.post(endpoint, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      }, isEdit ? undefined : {
        persona: runtime.subaccountId || userSubAccount?.id, author: userSubAccount?.profiledata || userSubAccount,
        onConfirmed: () => {
          if (savedDraftBytes != null && globalThis.localStorage?.getItem(draftKey) === savedDraftBytes) {
            globalThis.localStorage.removeItem(draftKey);
          }
        },
        media: draft.media, onPosted: ({ postId: localId }) => {
          presented = true;
          setLoading(false);
          emitIntent({ type: "POST_CREATED", payload: { postId: localId } });
          closeImmediately();
        },
      });
      if (presented || !currentSubmission()) return;
      if (!res?.data?.composerRecovered) discardRefusal();

      const postId = res?.data?.postId || res?.data?.id || res?.data?.post?.id || null;
      try {
        if (!res?.data?.composerRecovered) localStorage.removeItem(draftKey);
      } catch {
        // no-op
      }

      // Saved, but hidden from everyone else until it is checked (8B, the
      // publication gate): say so here, in place, before closing.

      emitIntent({ type: "POST_CREATED", payload: { postId } });
      closeImmediately();
    } catch (e) {
      if (presented || !currentSubmission()) return;
      if (unusableFileError(e)) {
        const code = e.response.data.code;
        const submitted = new Set(draft.media.filter(item => item.file).map(item => item.id));
        for (const item of draft.media) {
          if (submitted.has(item.id) && item.url) URL.revokeObjectURL(item.url);
        }
        // Fields may have changed while the request was pending. Preserve the
        // current text/settings and existing media; only refused bytes leave.
        const current = draftRef.current;
        const remaining = current.media.filter(item => !submitted.has(item.id));
        const media = remaining.length && !remaining.some(item => item.isCover)
          ? remaining.map((item, index) => ({ ...item, isCover: index === 0 })) : remaining;
        const retained = { ...current, media, missingFiles: [] };
        saveRefusal({ code, draft: recoverablePost(retained) });
        setDraft(retained);
        setActiveMediaId(null);
        setError(null);
        return;
      }
      // A refused post or edit wrote nothing: the draft stays open to be changed.
      const failure = editErrorOutcome(e);
      setRefusedFingerprint(failure.outcome === EDIT_OUTCOME.REFUSED ? draftFingerprint : null);
      setError(failure.notice || e?.response?.data?.error || e?.message || "Failed to publish post");
    } finally {
      if (!presented && currentSubmission()) {
        submittingRef.current = false;
        setLoading(false);
      }
    }
  }, [
    postStages,
    runtime.subaccountId,
    userSubAccount,
    behavior.createEndpoint,
    behavior.updateEndpoint,
    canPost,
    closeImmediately,
    draft.allowComments,
    draft.allowRemix,
    draft.caption,
    draft.contentWarning,
    draft.hashtags,
    draft.location,
    draft.media,
    draft.mode,
    draft.mood,
    draft.postId,
    draft.primaryAesthetic,
    draft.showLikes,
    draft.style,
    draft.vibeTags,
    draft.visibility,
    draftFingerprint,
    draftKey,
    discardRefusal,
    emitIntent,
    loading,
    normalizedAspectRatio,
    refusalScope,
    saveRefusal,
    verseId,
    verseType,
  ]);

  if (booting) {
    return (
      <div className="pc-root" style={{ padding: 16 }}>
        <LoadingState />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="pc-root" data-role="post-curation-edit-error">
        <div className="pc-header">
          <div className="pc-headerLeft">
            <div className="pc-titleRow">
              <div className="pc-title">Edit unavailable</div>
              <div className="pc-pill is-edit">Editing</div>
            </div>
            <div className="pc-subtitle">Your original post has not been changed.</div>
          </div>
          <div className="pc-actions">
            <button className="pc-btn pc-btn--ghost" onClick={closeImmediately} type="button">
              Back
            </button>
            <button className="pc-btn pc-btn--primary" onClick={retryBoot} type="button">
              Retry
            </button>
          </div>
        </div>
        <div className="pc-alert pc-alert--error" role="alert">
          <div className="pc-alertTitle">Could not load this post</div>
          <div className="pc-alertMsg">{bootError}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="pc-root">
      <div className="pc-header">
        <div className="pc-headerLeft">
          <div className="pc-titleRow">
            <div className="pc-title">{ui?.title || "Create post"}</div>
            <div className={`pc-pill ${draft.mode === "edit" ? "is-edit" : "is-create"}`}>
              {draft.mode === "edit" ? "Editing" : "New"}
            </div>
          </div>
          <div className="pc-subtitle">3-step curation: content, style, review</div>

          <div className="pc-stageRail" role="tablist" aria-label="Post creation steps">
            {STAGES.map((stage, index) => {
              const isActive = index === stageIndex;
              const isDone = index < stageIndex;
              return (
                <button
                  key={stage.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`pc-stageTab ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""}`}
                  onClick={() => goToStage(index)}
                >
                  <span className="pc-stageNum">{index + 1}</span>
                  <span className="pc-stageText">
                    <span className="pc-stageLabel">{stage.label}</span>
                    <span className="pc-stageSub">{stage.subtitle}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pc-actions">
          <button className="pc-btn pc-btn--ghost" onClick={requestClose} disabled={loading} type="button">
            Cancel
          </button>
          {stageIndex > 0 ? (
            <button className="pc-btn pc-btn--ghost" onClick={prevStage} disabled={loading} type="button">
              Back
            </button>
          ) : null}
          {stageIndex < STAGES.length - 1 ? (
            <button className="pc-btn pc-btn--primary" onClick={nextStage} disabled={loading} type="button">
              Next
            </button>
          ) : (
            <button
              className="pc-btn pc-btn--primary"
              onClick={submit}
              disabled={!canPost || loading}
              type="button"
            >
              {loading ? "Posting..." : draft.mode === "edit" ? "Save" : "Post"}
            </button>
          )}
        </div>
      </div>


      <ComposerRecoveryExit stages={postStages} disabled={loading} className="pc-btn pc-btn--ghost" onRecovered={() => { emitIntent({ type: 'POST_CREATED', payload: { postId: null } }); closeImmediately(); }} />
      {postStages.recovery || fileRefusal || error || refusalRecovery.notice || draft.missingFiles?.length ? (
        <div className="pc-alert pc-alert--error" role="alert">
          <div className="pc-alertTitle">Could not continue</div>
          <div className="pc-alertMsg">{postStages.recovery || (fileRefusal ? unusableFileMessage(fileRefusal) : error || refusalRecovery.notice || 'Reselect your files. Your text and settings were restored.')}</div>
          {postStages.recovery ? <button className="pc-btn pc-btn--ghost" type="button" disabled={loading} style={{ minHeight: 48, minWidth: 48 }} onClick={async () => {
            const res = await postStages.check();
            if (res) { emitIntent({ type: 'POST_CREATED', payload: { postId: res.data?.postId || null } }); closeImmediately(); }
          }}>Check again</button> : null}
          {fileRefusal && refusalRecovery.notice ? <div className="pc-alertMsg">{refusalRecovery.notice}</div> : null}
          {fileRefusal ? <button className="pc-btn pc-btn--ghost" type="button" disabled={loading} onClick={() => { saveRefusal(previous => ({ ...previous, code: '' })); setError(null); }}>Remove refused files</button> : null}
        </div>
      ) : null}

      {discardConfirm ? (
        <div className="pc-alert pc-alert--error" role="alertdialog" aria-label="Discard post changes" data-role="post-curation-discard-confirm">
          <div>
            <div className="pc-alertTitle">Discard your changes?</div>
            <div className="pc-alertMsg">This edit has not been saved.</div>
          </div>
          <div className="pc-actions">
            <button className="pc-btn pc-btn--ghost" type="button" onClick={() => setDiscardConfirm(false)}>
              Keep editing
            </button>
            <button className="pc-btn pc-btn--primary" type="button" onClick={() => { discardRefusal(); closeImmediately(); }}>
              Discard
            </button>
          </div>
        </div>
      ) : null}

      <div className="pc-body" ref={bodyScrollRef}>
        <div className="pc-col">
          {stageIndex === 0 ? (
            <>
              <section className="pc-card pc-stageIntro">
                <div className="pc-cardTitle">Step 1: Build your post</div>
                <div className="pc-cardHint">
                  Pick media first, then write caption and aesthetic tags.
                </div>
              </section>

              <section className="pc-card pc-card--media">
                <div className="pc-cardHeader">
                  <div>
                    <div className="pc-cardTitle">Media</div>
                    <div className="pc-cardHint">Upload up to {maxFiles} images/videos</div>
                  </div>

                  <label className={`pc-btn pc-btn--ghost pc-fileBtn ${loading || fileRefusal ? "is-disabled" : ""}`}>
                    Add media
                    <NativeFileInput
                      type="file"
                      multiple
                      accept="image/*,video/*"
                      onChange={(e) => addFiles(e.target.files)}
                      disabled={loading || Boolean(fileRefusal)}
                    />
                  </label>
                </div>

                {(draft.media || []).length === 0 ? (
                  <div className="pc-empty">
                    <div className="pc-emptyTitle">No media yet</div>
                    <div className="pc-emptyMsg">Add images/videos - or post text-only if you want.</div>
                  </div>
                ) : (
                  <>
                    <PostCurationFrame
                      media={activeMedia}
                      aspectRatio={normalizedAspectRatio}
                      showVideoControls
                      isDraggable={false}
                      onMeasure={updateMediaNaturalSize}
                    />

                    <div className="pc-thumbs" aria-label="Media thumbnails">
                      {(draft.media || []).map((m) => {
                        const selected = m.id === activeMediaId;
                        return (
                          <button
                            key={m.id}
                            onClick={() => setActiveMediaId(m.id)}
                            className={`pc-thumb ${selected ? "is-active" : ""}`}
                            title={m.isCover ? "Cover" : "Media"}
                            type="button"
                          >
                            {m.kind === "video" ? (
                              <ProtectedVideo src={m.url} muted className="pc-thumbMedia" />
                            ) : (
                              <img src={m.url} alt="" className="pc-thumbMedia" draggable={false} />
                            )}
                            {m.isCover ? <span className="pc-thumbBadge">Cover</span> : null}
                          </button>
                        );
                      })}
                    </div>

                    {activeMedia ? (
                      <div className="pc-mediaControls">
                        <div className="pc-row pc-row--wrap">
                          <button
                            className="pc-btn pc-btn--ghost"
                            onClick={() => setCover(activeMedia.id)}
                            disabled={loading}
                            type="button"
                          >
                            Set cover
                          </button>
                          <button
                            className="pc-btn pc-btn--ghost"
                            onClick={() => moveMedia(activeMedia.id, "up")}
                            disabled={loading}
                            type="button"
                          >
                            Move up
                          </button>
                          <button
                            className="pc-btn pc-btn--ghost"
                            onClick={() => moveMedia(activeMedia.id, "down")}
                            disabled={loading}
                            type="button"
                          >
                            Move down
                          </button>
                          <button
                            className="pc-btn pc-btn--danger"
                            onClick={() => removeMedia(activeMedia.id)}
                            disabled={loading}
                            type="button"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="pc-field">
                          <div className="pc-labelRow">
                            <div className="pc-label">Alt text</div>
                            <div className="pc-help">Optional</div>
                          </div>
                          <input
                            className="pc-input"
                            value={activeMedia.alt || ""}
                            onChange={(e) => updateMediaAlt(activeMedia.id, e.target.value)}
                            placeholder="Describe the media"
                          />
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </section>

              <section className="pc-card">
                <div className="pc-cardHeader pc-cardHeader--tight">
                  <div className="pc-cardTitle">Caption</div>
                  <div className="pc-counter">{(draft.caption || "").length}/2200</div>
                </div>
                <textarea
                  className="pc-textarea"
                  value={draft.caption}
                  onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))}
                  placeholder="Say something. Drop #tags. Set the tone."
                  rows={7}
                />
                <HashtagEditor
                  hashtags={draft.hashtags}
                  addHashtag={addHashtag}
                  removeHashtag={removeHashtag}
                  disabled={loading}
                />
              </section>

              <section className="pc-card">
                <div className="pc-cardTitle">Aesthetic</div>

                <div className="pc-field">
                  <div className="pc-labelRow">
                    <div className="pc-label">Primary vibe</div>
                    <div className="pc-help">Optional</div>
                  </div>
                  <select
                    className="pc-select"
                    value={draft.primaryAesthetic}
                    onChange={(e) => setDraft((d) => ({ ...d, primaryAesthetic: e.target.value }))}
                  >
                    <option value="">(none)</option>
                    {DEFAULT_AESTHETICS.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <VibeTagsEditor
                  vibeTags={draft.vibeTags}
                  addVibeTag={addVibeTag}
                  removeVibeTag={removeVibeTag}
                  seed={data?.seed}
                  disabled={loading}
                />
              </section>
            </>
          ) : null}

          {stageIndex === 1 ? (
            <>
              <section className="pc-card pc-stageIntro">
                <div className="pc-cardTitle">Step 2: Style and framing</div>
                <div className="pc-cardHint">
                  Tallest image sets the display frame. Shorter images use cover, and you can drag to choose the visible area.
                </div>
              </section>

              <section className="pc-card">
                <div className="pc-cardHeader">
                  <div>
                    <div className="pc-cardTitle">Frame preview</div>
                    <div className="pc-cardHint">
                      Drag on image preview to set focus area.
                    </div>
                  </div>
                  {activeMedia?.kind === "image" ? (
                    <button className="pc-btn pc-btn--ghost" type="button" onClick={resetActiveFraming}>
                      Reset framing
                    </button>
                  ) : null}
                </div>

                {(draft.media || []).length === 0 ? (
                  <div className="pc-empty">
                    <div className="pc-emptyTitle">No media selected</div>
                    <div className="pc-emptyMsg">Go back and add images/videos first.</div>
                  </div>
                ) : (
                  <>
                    <PostCurationFrame
                      media={activeMedia}
                      aspectRatio={normalizedAspectRatio}
                      compact
                      isDraggable={activeMedia?.kind === "image"}
                      isDragging={draggingMediaId === activeMedia?.id}
                      onPointerStart={startCropDrag}
                      onMeasure={updateMediaNaturalSize}
                    />
                    <div className="pc-frameHint">
                      {activeMedia?.kind === "image"
                        ? "Drag image to reposition. This affects what part is shown when published."
                        : "Video selected. Framing drag is only for images."}
                    </div>

                    <div className="pc-thumbs" aria-label="Media style thumbnails">
                      {(draft.media || []).map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setActiveMediaId(m.id)}
                          className={`pc-thumb ${m.id === activeMediaId ? "is-active" : ""}`}
                          title="Select media"
                          type="button"
                        >
                          {m.kind === "video" ? (
                            <ProtectedVideo src={m.url} muted className="pc-thumbMedia" />
                          ) : (
                            <img src={m.url} alt="" className="pc-thumbMedia" draggable={false} />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </section>

              <section className="pc-card">
                <div className="pc-cardTitle">Image style controls</div>
                {activeMedia ? (
                  <>
                    <div className="pc-field">
                      <div className="pc-labelRow">
                        <div className="pc-label">Filter preset</div>
                        <div className="pc-help">Per media</div>
                      </div>
                      <select
                        className="pc-select"
                        value={activeMediaStyle.filterPreset}
                        onChange={(e) =>
                          updateMediaStyle(activeMedia.id, { filterPreset: e.target.value })
                        }
                      >
                        <option value="none">None</option>
                        <option value="warm">Warm</option>
                        <option value="cool">Cool</option>
                        <option value="mono">Mono</option>
                        <option value="dream">Dream</option>
                      </select>
                    </div>

                    <div className="pc-sliders">
                      <div className="pc-field">
                        <div className="pc-labelRow">
                          <div className="pc-label">Adjustment target</div>
                          <div className="pc-help">One slider controls selected target</div>
                        </div>
                        <select
                          className="pc-select"
                          value={activeAdjustment?.key || STYLE_ADJUSTMENT_OPTIONS[0].key}
                          onChange={(e) => setStyleAdjustKey(e.target.value)}
                        >
                          {STYLE_ADJUSTMENT_OPTIONS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <Slider
                        label={activeAdjustment?.label || "Adjust"}
                        value={activeAdjustmentValue}
                        min={activeAdjustment?.min ?? 0}
                        max={activeAdjustment?.max ?? 100}
                        step={activeAdjustment?.step ?? 1}
                        onChange={(v) => updateMediaStyle(activeMedia.id, { [activeAdjustment.key]: v })}
                        disabled={loading}
                      />
                    </div>
                  </>
                ) : (
                  <div className="pc-emptyMsg">Pick a media item to style.</div>
                )}
              </section>

              <section className="pc-card">
                <div className="pc-cardTitle">Post presentation</div>
                <div className="pc-field">
                  <div className="pc-labelRow">
                    <div className="pc-label">Layout</div>
                    <div className="pc-help">How media appears in feed</div>
                  </div>
                  <select
                    className="pc-select"
                    value={draft.style.layout}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, style: { ...d.style, layout: e.target.value } }))
                    }
                  >
                    <option value="carousel">Carousel</option>
                    <option value="collage">Collage</option>
                    <option value="single">Single</option>
                  </select>
                </div>
                <div className="pc-sliders">
                  <Slider
                    label="Grain"
                    value={draft.style.grain}
                    min={0}
                    max={100}
                    onChange={(v) => setDraft((d) => ({ ...d, style: { ...d.style, grain: v } }))}
                    disabled={loading}
                  />
                </div>
              </section>
            </>
          ) : null}

          {stageIndex === 2 ? (
            <>
              <section className="pc-card pc-stageIntro">
                <div className="pc-cardTitle">Step 3: Review and publish</div>
                <div className="pc-cardHint">
                  Final check before posting to the verse.
                </div>
              </section>

              <section className="pc-card">
                <div className="pc-cardHeader">
                  <div>
                    <div className="pc-cardTitle">Final preview</div>
                    <div className="pc-cardHint">
                      Showing active media with your current style and framing.
                    </div>
                  </div>
                </div>

                {(draft.media || []).length === 0 ? (
                  <div className="pc-empty">
                    <div className="pc-emptyTitle">Text-only post</div>
                    <div className="pc-emptyMsg">No media selected.</div>
                  </div>
                ) : (
                  <>
                    <PostCurationFrame
                      media={activeMedia}
                      aspectRatio={normalizedAspectRatio}
                      showVideoControls
                      onMeasure={updateMediaNaturalSize}
                    />

                    <div className="pc-thumbs">
                      {(draft.media || []).map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setActiveMediaId(m.id)}
                          className={`pc-thumb ${m.id === activeMediaId ? "is-active" : ""}`}
                          type="button"
                        >
                          {m.kind === "video" ? (
                            <ProtectedVideo src={m.url} muted className="pc-thumbMedia" />
                          ) : (
                            <img src={m.url} alt="" className="pc-thumbMedia" draggable={false} />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {draft.caption ? (
                  <div className="pc-reviewCaption">{draft.caption}</div>
                ) : (
                  <div className="pc-emptyMsg">No caption yet.</div>
                )}

                {(draft.vibeTags || []).length > 0 ? (
                  <div className="pc-chipRow">
                    {(draft.vibeTags || []).map((t) => (
                      <span key={t} className="pc-chip">
                        {t}
                      </span>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="pc-card">
                <div className="pc-cardTitle">Post settings</div>

                <div className="pc-field">
                  <div className="pc-labelRow">
                    <div className="pc-label">Visibility</div>
                    <div className="pc-help">Who can see this post</div>
                  </div>
                  <select
                    className="pc-select"
                    value={draft.visibility}
                    onChange={(e) => setDraft((d) => ({ ...d, visibility: e.target.value }))}
                  >
                    <option value="public">Everyone</option>
                    <option value="followers">Only followers</option>
                    <option value="private">Private</option>
                  </select>
                </div>

                <div className="pc-toggles">
                  <ToggleRow
                    label="Allow comments"
                    value={draft.allowComments}
                    onChange={(v) => setDraft((d) => ({ ...d, allowComments: v }))}
                    disabled={loading}
                  />
                  <ToggleRow
                    label="Show likes"
                    value={draft.showLikes}
                    onChange={(v) => setDraft((d) => ({ ...d, showLikes: v }))}
                    disabled={loading}
                  />
                  <ToggleRow
                    label="Mark as NSFW"
                    value={draft.contentWarning}
                    onChange={(v) => setDraft((d) => ({ ...d, contentWarning: v }))}
                    disabled={loading}
                  />
                  <ToggleRow
                    label="Allow remix"
                    value={draft.allowRemix}
                    onChange={(v) => setDraft((d) => ({ ...d, allowRemix: v }))}
                    disabled={loading}
                  />
                </div>

                <div className="pc-metaGrid">
                  <div className="pc-field">
                    <div className="pc-label">Location</div>
                    <input
                      className="pc-input"
                      value={draft.location}
                      onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))}
                      placeholder="Optional"
                      disabled={loading}
                    />
                  </div>
                  <div className="pc-field">
                    <div className="pc-label">Mood</div>
                    <input
                      className="pc-input"
                      value={draft.mood}
                      onChange={(e) => setDraft((d) => ({ ...d, mood: e.target.value }))}
                      placeholder="Optional"
                      disabled={loading}
                    />
                  </div>
                </div>

                <div className="pc-reviewMeta">
                  <div className="pc-reviewMetaItem">
                    <span>Media</span>
                    <strong>{countFrom(draft.media)}</strong>
                  </div>
                  <div className="pc-reviewMetaItem">
                    <span>Hashtags</span>
                    <strong>{countFrom(draft.hashtags)}</strong>
                  </div>
                  <div className="pc-reviewMetaItem">
                    <span>Vibe tags</span>
                    <strong>{countFrom(draft.vibeTags)}</strong>
                  </div>
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PostCurationFrame({
  media = null,
  aspectRatio = 16 / 9,
  compact = false,
  showVideoControls = false,
  isDraggable = false,
  isDragging = false,
  onPointerStart,
  onMeasure,
}) {
  if (!media) {
    return (
      <div className="pc-preview">
        <div className="pc-empty pc-empty--inline">
          <div className="pc-emptyTitle">No media selected</div>
          <div className="pc-emptyMsg">Choose a media item.</div>
        </div>
      </div>
    );
  }

  const style = mergeMediaStyle(media?.style || {});
  const visualStyle = {
    objectPosition: `${style.positionX}% ${style.positionY}%`,
    filter: buildFilterCss(style),
    transform: `scale(${style.zoom / 100})`,
  };

  return (
    <div
      className={`pc-preview pc-preview--framed ${compact ? "is-compact" : ""} ${isDraggable ? "is-draggable" : ""} ${isDragging ? "is-dragging" : ""}`}
      style={{ aspectRatio }}
      onPointerDown={isDraggable ? (e) => onPointerStart?.(e, media) : undefined}
      title={isDraggable ? "Drag to adjust visible area" : undefined}
    >
      {media.kind === "video" ? (
        <ProtectedVideo
          src={media.url}
          className="pc-previewMedia"
          style={visualStyle}
          muted={!showVideoControls}
          controls={showVideoControls}
          playsInline
          onLoadedMetadata={(e) =>
            onMeasure?.(media.id, e.currentTarget.videoWidth, e.currentTarget.videoHeight)
          }
        />
      ) : (
        <img
          src={media.url}
          alt=""
          className="pc-previewMedia"
          style={visualStyle}
          draggable={false}
          onLoad={(e) => onMeasure?.(media.id, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
        />
      )}

      {media?.isCover ? <div className="pc-badge">Cover</div> : null}
      {isDraggable ? <div className="pc-dragOverlay">Drag to reposition</div> : null}
    </div>
  );
}

function Slider({ label, value, onChange, min = 0, max = 100, step = 1, disabled = false }) {
  return (
    <div className={`pc-slider ${disabled ? "is-disabled" : ""}`}>
      <div className="pc-sliderTop">
        <span className="pc-sliderLabel">{label}</span>
        <span className="pc-sliderValue">{Number(value || 0)}</span>
      </div>
      <input
        className="pc-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number(value || 0)}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
      />
    </div>
  );
}

function ToggleRow({ label, value, onChange, disabled = false }) {
  return (
    <div className={`pc-toggleRow ${disabled ? "is-disabled" : ""}`}>
      <div className="pc-toggleLabel">{label}</div>
      <button
        type="button"
        className={`pc-switch ${value ? "is-on" : ""}`}
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        disabled={disabled}
      >
        <span className="pc-switchKnob" />
      </button>
    </div>
  );
}

function HashtagEditor({ hashtags = [], addHashtag, removeHashtag, disabled = false }) {
  const [input, setInput] = useState("");

  return (
    <div className="pc-vibes">
      <div className="pc-labelRow">
        <div className="pc-label">Hashtags</div>
        <div className="pc-help">Press Enter to add</div>
      </div>

      <div className="pc-vibeInputRow">
        <input
          className="pc-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="grunge, collage, midnight..."
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addHashtag(input);
              setInput("");
            }
          }}
        />
        <button
          className="pc-btn pc-btn--ghost"
          onClick={() => {
            addHashtag(input);
            setInput("");
          }}
          type="button"
          disabled={disabled}
        >
          Add
        </button>
      </div>

      {(hashtags || []).length > 0 ? (
        <div className="pc-chipRow" aria-label="Hashtags">
          {(hashtags || []).map((t) => (
            <button
              key={t}
              onClick={() => removeHashtag(t)}
              className="pc-chip pc-chip--removable"
              title="Remove"
              type="button"
              disabled={disabled}
            >
              <span className="pc-chipText">#{t}</span>
              <span className="pc-chipX">x</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function VibeTagsEditor({ vibeTags, addVibeTag, removeVibeTag, seed, disabled = false }) {
  const [input, setInput] = useState("");

  const suggested = useMemo(() => {
    const seedTags = Array.isArray(seed?.seedTags) ? seed.seedTags : [];
    return seedTags.slice(0, 10);
  }, [seed]);

  return (
    <div className="pc-vibes">
      <div className="pc-labelRow">
        <div className="pc-label">Vibe tags</div>
        <div className="pc-help">Press Enter to add</div>
      </div>

      <div className="pc-vibeInputRow">
        <input
          className="pc-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="distressed, chrome, lace..."
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addVibeTag(input);
              setInput("");
            }
          }}
        />
        <button
          className="pc-btn pc-btn--ghost"
          onClick={() => {
            addVibeTag(input);
            setInput("");
          }}
          type="button"
          disabled={disabled}
        >
          Add
        </button>
      </div>

      {(vibeTags || []).length > 0 ? (
        <div className="pc-chipRow" aria-label="Vibe tags">
          {(vibeTags || []).map((t) => (
            <button
              key={t}
              onClick={() => removeVibeTag(t)}
              className="pc-chip pc-chip--removable"
              title="Remove"
              type="button"
              disabled={disabled}
            >
              <span className="pc-chipText">{t}</span>
              <span className="pc-chipX">x</span>
            </button>
          ))}
        </div>
      ) : null}

      {suggested.length > 0 ? (
        <div className="pc-suggest">
          <div className="pc-suggestTitle">Suggested</div>
          <div className="pc-suggestRow">
            {suggested.map((t) => (
              <button
                key={t}
                onClick={() => addVibeTag(t)}
                className="pc-suggestBtn"
                type="button"
                disabled={disabled}
              >
                + {t}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

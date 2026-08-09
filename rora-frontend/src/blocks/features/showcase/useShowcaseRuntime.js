// SHOWCASE — runtime hook (gallery_showcase.showcase_wall).
//
// The single place the wall talks to the server. It consumes the canonical
// Showcase runtime boundary and nothing else: no personalized social feed, no
// generic post writer, no client-side authority inference. Management actions
// come from `runtime.capabilities`, the lead Work comes from
// `runtime.summary.featuredWorkId`, and Work media is whatever descriptor the
// server projected — this module never builds a media URL of its own.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import {
  canonicalShowcaseSection,
  mergeShowcasePages,
  nextShowcaseHistoryState,
  normalizeRuntimeWork,
  normalizeRuntimeWorks,
  parseShowcaseUrl,
  writeShowcaseUrl,
} from "./showcaseRuntimeModel.js";

const PAGE_SIZE = 24;

function uuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Deterministic-shape fallback for environments without crypto.randomUUID.
  const hex = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < 36; i += 1) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += "-";
    else if (i === 14) out += "4";
    else if (i === 19) out += hex[(Math.floor(Math.random() * 16) & 0x3) | 0x8];
    else out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

function errorMessage(err, fallback) {
  return err?.response?.data?.error || err?.message || fallback;
}

function errorCode(err) {
  return err?.response?.data?.code || "";
}

/**
 * @param {object} options
 * @param {number|string|null} options.verseId  authenticated Verse coordinate
 * @param {string|null} options.publicSlug      public wall slug (read-only mode)
 */
export default function useShowcaseRuntime({ verseId = null, publicSlug = null } = {}) {
  const isPublic = Boolean(publicSlug);
  const base = isPublic
    ? `/verses/showcase/public/${encodeURIComponent(String(publicSlug))}`
    : `/verses/${encodeURIComponent(String(verseId ?? ""))}/showcase`;
  const ready = isPublic ? Boolean(publicSlug) : Boolean(verseId);

  const [runtime, setRuntime] = useState(null);
  const [works, setWorks] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  // ── URL-owned navigation state ────────────────────────────────────────────
  const initialUrl = useMemo(
    () => parseShowcaseUrl(typeof window === "undefined" ? "" : window.location.search),
    [],
  );
  const [section, setSectionState] = useState(initialUrl.section);
  const [seriesKey, setSeriesKeyState] = useState(initialUrl.seriesKey);
  const [workId, setWorkIdState] = useState(initialUrl.workId);
  const [composer, setComposer] = useState(null);

  const navRef = useRef({ section: initialUrl.section, seriesKey: initialUrl.seriesKey, workId: initialUrl.workId });
  navRef.current = { section, seriesKey, workId };

  const applyUrl = useCallback((next, { replace = false } = {}) => {
    if (typeof window === "undefined") return;
    const target = writeShowcaseUrl(window.location.href, next);
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target === current && !replace) return;
    const state = nextShowcaseHistoryState(window.history.state, replace);
    try {
      if (replace) window.history.replaceState(state, "", target);
      else window.history.pushState(state, "", target);
    } catch {
      /* history API unavailable — navigation stays in-memory only */
    }
  }, []);

  // Canonicalize the entry URL once, so a `?focusPostId=` share link and a
  // legacy `?section=sets` both become the durable coordinates immediately.
  useEffect(() => {
    applyUrl(navRef.current, { replace: true });
  }, [applyUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onPopState = () => {
      const parsed = parseShowcaseUrl(window.location.search);
      setSectionState(parsed.section);
      setSeriesKeyState(parsed.seriesKey);
      setWorkIdState(parsed.workId);
      setComposer(null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((patch, { replace = false } = {}) => {
    const next = { ...navRef.current, ...patch };
    next.section = canonicalShowcaseSection(next.section) || "wall";
    navRef.current = next;
    setSectionState(next.section);
    setSeriesKeyState(next.seriesKey || "all");
    setWorkIdState(next.workId || null);
    applyUrl(next, { replace });
  }, [applyUrl]);

  // ── Reads ─────────────────────────────────────────────────────────────────
  const seriesLabel = useMemo(() => {
    if (!seriesKey || seriesKey === "all") return null;
    const facet = (runtime?.summary?.series || []).find(
      (row) => String(row?.series || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") === seriesKey,
    );
    return facet ? String(facet.series) : null;
  }, [seriesKey, runtime?.summary?.series]);

  const load = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError("");
    try {
      if (isPublic) {
        const res = await axios.get(`${base}/wall`, { params: { limit: PAGE_SIZE } });
        const data = res.data || {};
        setRuntime({
          identity: data.identity, summary: data.summary,
          capabilities: data.capabilities, viewer: data.viewer,
          share: { slug: data.verseSlug, wallPath: `/showcase/${data.verseSlug}`, publiclyReadable: true },
          setup: [],
        });
        setWorks(normalizeRuntimeWorks(data.works));
        setCursor(data.nextCursor || null);
      } else {
        const [runtimeRes, worksRes] = await Promise.all([
          axios.get(`${base}/runtime`),
          axios.get(`${base}/works`, { params: { limit: PAGE_SIZE } }),
        ]);
        setRuntime(runtimeRes.data?.runtime || null);
        setWorks(normalizeRuntimeWorks(worksRes.data?.works));
        setCursor(worksRes.data?.nextCursor || null);
      }
    } catch (err) {
      setError(errorMessage(err, "Could not load this wall."));
    } finally {
      setLoading(false);
    }
  }, [ready, isPublic, base]);

  useEffect(() => { void load(); }, [load]);

  // A series filter is a server query, not a client slice, so a filtered view is
  // complete across the whole Verse rather than only across loaded works.
  const applySeriesFilter = useCallback(async (nextKey, label) => {
    navigate({ seriesKey: nextKey, workId: null });
    if (!ready) return;
    setLoading(true);
    try {
      const path = isPublic ? `${base}/wall` : `${base}/works`;
      const res = await axios.get(path, {
        params: { limit: PAGE_SIZE, ...(nextKey && nextKey !== "all" && label ? { series: label } : {}) },
      });
      setWorks(normalizeRuntimeWorks(res.data?.works));
      setCursor(res.data?.nextCursor || null);
    } catch (err) {
      setError(errorMessage(err, "Could not load this set of works."));
    } finally {
      setLoading(false);
    }
  }, [navigate, ready, isPublic, base]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const path = isPublic ? `${base}/wall` : `${base}/works`;
      const res = await axios.get(path, {
        params: { limit: PAGE_SIZE, cursor, ...(seriesLabel ? { series: seriesLabel } : {}) },
      });
      setWorks((prev) => mergeShowcasePages(prev, normalizeRuntimeWorks(res.data?.works)));
      setCursor(res.data?.nextCursor || null);
    } catch (err) {
      setError(errorMessage(err, "Could not load more works."));
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, isPublic, base, seriesLabel]);

  // The open Work. It is fetched on demand when a deep link names a Work that is
  // not in the loaded page, so a reloaded share link resolves the same target.
  const [activeWork, setActiveWork] = useState(null);
  const [activeWorkError, setActiveWorkError] = useState("");
  useEffect(() => {
    if (!workId) { setActiveWork(null); setActiveWorkError(""); return undefined; }
    const loaded = works.find((work) => String(work.id) === String(workId));
    if (loaded) { setActiveWork(loaded); setActiveWorkError(""); return undefined; }
    if (!ready) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(`${base}/works/${encodeURIComponent(String(workId))}`);
        if (cancelled) return;
        setActiveWork(normalizeRuntimeWork(res.data?.work));
        setActiveWorkError("");
      } catch (err) {
        if (cancelled) return;
        setActiveWork(null);
        // A hidden, foreign or missing Work is one indistinguishable state.
        setActiveWorkError(errorMessage(err, "This work is not available."));
      }
    })();
    return () => { cancelled = true; };
  }, [workId, works, ready, base]);

  // ── Writes ────────────────────────────────────────────────────────────────
  const patchLocalWork = useCallback((updated) => {
    if (!updated?.id) return;
    setWorks((prev) => prev.map((work) => (String(work.id) === String(updated.id) ? updated : work)));
    setActiveWork((prev) => (prev && String(prev.id) === String(updated.id) ? updated : prev));
  }, []);

  const stageMedia = useCallback(async (file, idempotencyKey) => {
    const form = new FormData();
    form.append("file", file);
    form.append("idempotencyKey", idempotencyKey);
    const res = await axios.post(`${base}/media`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return res.data?.media || null;
  }, [base]);

  const discardMedia = useCallback(async (resourceId) => {
    if (!resourceId) return;
    try {
      await axios.delete(`${base}/media/${encodeURIComponent(String(resourceId))}`);
    } catch {
      // A staged image that could not be discarded is retained server-side with
      // an explicit cleanup status; it is never authoritative Work state.
    }
  }, [base]);

  const createWork = useCallback(async ({ showcase, visibility, idempotencyKey }) => {
    const res = await axios.post(`${base}/works`, { showcase, visibility, idempotencyKey });
    const work = normalizeRuntimeWork(res.data?.work);
    if (work) {
      setWorks((prev) => mergeShowcasePages([work], prev));
    }
    return work;
  }, [base]);

  const editWork = useCallback(async ({ workId: id, expectedUpdatedAt, showcase, visibility, idempotencyKey }) => {
    const res = await axios.patch(`${base}/works/${encodeURIComponent(String(id))}`, {
      expectedUpdatedAt, idempotencyKey, changes: { showcase, visibility },
    });
    const work = normalizeRuntimeWork(res.data?.work);
    if (work) patchLocalWork(work);
    return work;
  }, [base, patchLocalWork]);

  /**
   * Feature/unfeature.
   *
   * Featured is a server-enforced zero-or-one invariant, so the response's
   * `demotedIds` is authoritative about which Work lost the lead. The local
   * state follows the server rather than guessing, and the whole-Verse summary
   * is refreshed so the hero and counts stay truthful even when the demoted
   * Work is on a page that is not loaded.
   */
  const featureWork = useCallback(async (work, featured) => {
    if (!work?.updatedAt) throw new Error("STALE");
    const res = await axios.post(`${base}/works/${encodeURIComponent(String(work.id))}/feature`, {
      expectedUpdatedAt: work.updatedAt, idempotencyKey: uuid(), featured,
    });
    const updated = normalizeRuntimeWork(res.data?.work);
    const demoted = new Set((res.data?.demotedIds || []).map(String));
    setWorks((prev) => prev.map((entry) => {
      if (updated && String(entry.id) === String(updated.id)) return updated;
      if (demoted.has(String(entry.id))) return { ...entry, featured: false };
      return entry;
    }));
    if (updated) setActiveWork((prev) => (prev && String(prev.id) === String(updated.id) ? updated : prev));
    setRuntime((prev) => (prev ? {
      ...prev,
      summary: {
        ...prev.summary,
        featuredWorkId: featured ? String(work.id) : null,
        featuredOverflow: 0,
      },
    } : prev));
    return updated;
  }, [base]);

  /**
   * Share.
   *
   * The server produces the canonical link and states whether it is genuinely
   * publicly readable, so the surface can tell the truth instead of promising
   * visitor access an invite-only Verse does not grant. The setup task is
   * persisted by that same call, as the outcome of producing a real link.
   */
  const share = useCallback(async (target = "wall", targetWorkId = null) => {
    if (isPublic) {
      const path = `${window.location.origin}${window.location.pathname}`;
      return { url: path, publiclyReadable: true };
    }
    const res = await axios.post(`${base}/share`, {
      target, ...(targetWorkId ? { workId: String(targetWorkId) } : {}),
    });
    const data = res.data || {};
    return {
      url: `${window.location.origin}${data.path || ""}`,
      publiclyReadable: data.publiclyReadable === true,
    };
  }, [base, isPublic]);

  const refresh = useCallback(() => load(), [load]);

  return {
    ready,
    isPublic,
    runtime,
    works,
    activeWork,
    activeWorkError,
    loading,
    loadingMore,
    hasMore: Boolean(cursor),
    error,
    section,
    seriesKey,
    seriesLabel,
    workId,
    composer,
    setComposer,
    navigate,
    applySeriesFilter,
    loadMore,
    refresh,
    actions: { stageMedia, discardMedia, createWork, editWork, featureWork, share },
    newIdempotencyKey: uuid,
    errorCode,
  };
}

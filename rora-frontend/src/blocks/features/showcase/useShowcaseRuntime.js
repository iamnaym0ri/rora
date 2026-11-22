import useCommandOperation from '../../../commands/pages/useCommandOperation.js';
import { checkShowcaseMutation, showcaseDefiniteFailure } from './showcaseOperations.js';
import { recipeWorkShareTarget } from "../recipeShare.js";
import useRecipeShareGuard from "../useRecipeShareGuard.js";
import { trustedShareUrl } from "../../../platform/sharePolicy.js";
import { verseContentCache } from "../../../verses/verseContentCache.js";
import { subscribePostStats } from "../../../main/feed/postStatsLink.js";
import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { patchWorkStar } from "./showcaseWorkStar.js";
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
const LOCAL_OUTCOME = { roraLocalShowcaseOutcome: true };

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

function isCancelledRequest(err) {
  return err?.name === "CanceledError" || err?.name === "AbortError" || err?.code === "ERR_CANCELED";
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
  const captureShare = useRecipeShareGuard(base);

  const operation = useCommandOperation(`showcase:${verseId}:work-management`);
  const managementFlight = useRef(false);
  // Refinement list 02 (owner, 22 Nov 2026: "cache as much repetitive data"): a wall opened before in this app session
  // shows what it last read at once (verses/verseContentCache.js) and refreshes quietly over it. Signed-in walls only.
  const cacheKey = isPublic || !verseId ? null : `showcase:${verseId}`;
  const [seed] = useState(() => (cacheKey ? verseContentCache.read("recipe", cacheKey) : undefined) || null);
  const [runtime, setRuntime] = useState(() => seed?.runtime || null);
  const [works, setWorks] = useState(() => seed?.works || []);
  const [cursor, setCursor] = useState(() => seed?.cursor || null);
  const [loading, setLoading] = useState(() => !seed);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);
  const collectionGenerationRef = useRef(0);
  const collectionAbortRef = useRef(null);

  const beginCollectionRequest = useCallback(() => {
    collectionGenerationRef.current += 1;
    collectionAbortRef.current?.abort();
    const controller = new AbortController();
    collectionAbortRef.current = controller;
    return { controller, generation: collectionGenerationRef.current };
  }, []);

  const isCurrentCollectionRequest = useCallback(
    ({ controller, generation }) => !controller.signal.aborted && generation === collectionGenerationRef.current,
    [],
  );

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

  const clearDenied = useCallback(() => {
    setAccessDenied(true); setRuntime(null); setWorks([]); setCursor(null); setActiveWork(null);
  }, []);
  // Release 2.2.19k (owner, H1/H2): `quiet` is a refresh over a wall already on screen (a pull, a finished screening).
  // It shows no loading state and replaces nothing on failure: the works stay and the error is thrown to the caller.
  // A lost access still ends in the access state, as a full load does.
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!ready) return;
    const request = beginCollectionRequest();
    if (!quiet) {
      setLoading(true);
      setError("");
    }
    try {
      if (isPublic) {
        const res = await axios.get(`${base}/wall`, {
          ...LOCAL_OUTCOME, params: { limit: PAGE_SIZE, ...(seriesLabel ? { series: seriesLabel } : {}) }, signal: request.controller.signal,
        });
        if (!isCurrentCollectionRequest(request)) return;
        const data = res.data || {};
        setRuntime({
          identity: data.identity, summary: data.summary,
          capabilities: data.capabilities, viewer: data.viewer,
          presentation: data.presentation || null,
          layoutKey: data.layoutKey || null,
          share: data.share || null,
          setup: [],
        });
        setWorks(normalizeRuntimeWorks(data.works));
        setCursor(data.nextCursor || null);
      } else {
        const [runtimeRes, worksRes] = await Promise.all([
          axios.get(`${base}/runtime`, { ...LOCAL_OUTCOME, signal: request.controller.signal }),
          axios.get(`${base}/works`, { ...LOCAL_OUTCOME, params: { limit: PAGE_SIZE, ...(seriesLabel ? { series: seriesLabel } : {}) }, signal: request.controller.signal }),
        ]);
        if (!isCurrentCollectionRequest(request)) return;
        setRuntime(runtimeRes.data?.runtime || null);
        setWorks(normalizeRuntimeWorks(worksRes.data?.works));
        setCursor(worksRes.data?.nextCursor || null);
      }
      setAccessDenied(false);
    } catch (err) {
      if (isCurrentCollectionRequest(request) && !isCancelledRequest(err)) {
        if (!quiet) setError(errorMessage(err, "Could not load this wall."));
        if ([401, 403, 404].includes(err?.response?.status)) {
          clearDenied();
        }
        if (quiet) throw err;
      }
    } finally {
      if (isCurrentCollectionRequest(request) && !quiet) setLoading(false);
    }
  }, [ready, isPublic, base, beginCollectionRequest, isCurrentCollectionRequest, clearDenied, seriesLabel]);

  const seeded = useRef(seed);
  useEffect(() => {
    // The first read over a cached wall is quiet: what is shown stays, and a failure keeps it.
    if (seeded.current && !seriesLabel) load({ quiet: true }).catch(() => {}).finally(() => { seeded.current = null; });
    else void load();
    return () => {
      collectionGenerationRef.current += 1;
      collectionAbortRef.current?.abort();
    };
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  // The wall as loaded (up to 240 works), for the next visit (no series filter: that is a narrower view of the same wall).
  useEffect(() => {
    if (!cacheKey || loading || accessDenied || !runtime || seriesLabel || works.length > 240) return;
    verseContentCache.write("recipe", cacheKey, { runtime, works, cursor });
  }, [accessDenied, cacheKey, cursor, loading, runtime, seriesLabel, works]);
  useEffect(() => { if (accessDenied && cacheKey) verseContentCache.forget("recipe", cacheKey); }, [accessDenied, cacheKey]);

  // A series filter is a server query, not a client slice, so a filtered view is
  // complete across the whole Verse rather than only across loaded works.
  const applySeriesFilter = useCallback(async (nextKey, label, { replace = false } = {}) => {
    navigate({ seriesKey: nextKey, workId: null }, { replace });
    if (!ready) return;
    const request = beginCollectionRequest();
    setLoading(true);
    setError("");
    try {
      const path = isPublic ? `${base}/wall` : `${base}/works`;
      const res = await axios.get(path, {
        ...LOCAL_OUTCOME, params: { limit: PAGE_SIZE, ...(nextKey && nextKey !== "all" && label ? { series: label } : {}) },
        signal: request.controller.signal,
      });
      if (!isCurrentCollectionRequest(request)) return;
      setWorks(normalizeRuntimeWorks(res.data?.works));
      setCursor(res.data?.nextCursor || null);
    } catch (err) {
      if (isCurrentCollectionRequest(request) && !isCancelledRequest(err)) {
        setError(errorMessage(err, "Could not load this set of works."));
        setWorks([]); setCursor(null);
        if ([401, 403, 404].includes(err?.response?.status)) clearDenied();
      }
    } finally {
      if (isCurrentCollectionRequest(request)) setLoading(false);
    }
  }, [navigate, ready, isPublic, base, beginCollectionRequest, isCurrentCollectionRequest, clearDenied]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    const request = beginCollectionRequest();
    setLoadingMore(true);
    try {
      const path = isPublic ? `${base}/wall` : `${base}/works`;
      const res = await axios.get(path, {
        ...LOCAL_OUTCOME, params: { limit: PAGE_SIZE, cursor, ...(seriesLabel ? { series: seriesLabel } : {}) },
        signal: request.controller.signal,
      });
      if (!isCurrentCollectionRequest(request)) return;
      setWorks((prev) => mergeShowcasePages(prev, normalizeRuntimeWorks(res.data?.works)));
      setCursor(res.data?.nextCursor || null);
    } catch (err) {
      if (isCurrentCollectionRequest(request) && !isCancelledRequest(err)) {
        setError(errorMessage(err, "Could not load more works."));
        if ([401, 403, 404].includes(err?.response?.status)) clearDenied();
      }
    } finally {
      if (isCurrentCollectionRequest(request)) setLoadingMore(false);
    }
  }, [cursor, loadingMore, isPublic, base, seriesLabel, beginCollectionRequest, isCurrentCollectionRequest, clearDenied]);

  // The open Work. It is fetched on demand when a deep link names a Work that is
  // not in the loaded page, so a reloaded share link resolves the same target.
  const [activeWork, setActiveWork] = useState(null);
  const [activeWorkError, setActiveWorkError] = useState("");
  useEffect(() => {
    if (accessDenied || !workId) { setActiveWork(null); setActiveWorkError(""); return undefined; }
    const loaded = works.find((work) => String(work.id) === String(workId));
    if (loaded) { setActiveWork(loaded); setActiveWorkError(""); return undefined; }
    if (!ready) return undefined;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await axios.get(`${base}/works/${encodeURIComponent(String(workId))}`, {
          ...LOCAL_OUTCOME, signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setActiveWork(normalizeRuntimeWork(res.data?.work));
        setActiveWorkError("");
      } catch (err) {
        if (controller.signal.aborted || isCancelledRequest(err)) return;
        setActiveWork(null);
        // A hidden, foreign or missing Work is one indistinguishable state.
        setActiveWorkError(errorMessage(err, "This work is not available."));
      }
    })();
    return () => controller.abort();
  }, [workId, works, ready, base, accessDenied]);

  // Refinement list 03 (owner, I1): a star given anywhere (a double tap on the wall, the work view, the Joined feed,
  // live stats) is written into this Showcase's works, so a work opened later, the wall and the reel all show it.
  // The server's next read replaces them as before.
  useEffect(() => subscribePostStats((event) => {
    const patch = event?.patch;
    if (!patch || (typeof patch.reacted !== "boolean" && typeof patch.reactionCount !== "number")) return;
    const account = nativeSessionBoundary.account();
    if (account == null || event.key !== `${account}:${event.postId}`) return;
    const apply = (work) => (work && String(work.id) === event.postId ? patchWorkStar(work, patch) : work);
    setWorks((prev) => {
      const next = prev.map(apply);
      return next.some((work, index) => work !== prev[index]) ? next : prev;
    });
    setActiveWork((prev) => apply(prev));
  }), []);

  // ── Writes ────────────────────────────────────────────────────────────────
  const patchLocalWork = useCallback((updated) => {
    if (!updated?.id) return;
    setWorks((prev) => prev.map((work) => (String(work.id) === String(updated.id) ? updated : work)));
    setActiveWork((prev) => (prev && String(prev.id) === String(updated.id) ? updated : prev));
  }, []);

  const readWork = useCallback(async id => {
    const res = await axios.get(`${base}/works/${encodeURIComponent(String(id))}`, LOCAL_OUTCOME);
    return normalizeRuntimeWork(res.data?.work);
  }, [base]);
  const readRuntime = useCallback(async ({ fresh = false } = {}) => (await axios.get(`${base}/runtime`, {
    ...LOCAL_OUTCOME,
    ...(fresh ? { params: { recoveryRead: Date.now() }, headers: { 'Cache-Control': 'no-cache' } } : {}),
  })).data?.runtime, [base]);
  const checkWorks = useCallback(async () => (await axios.get(`${base}/works`, { ...LOCAL_OUTCOME, params: { limit: PAGE_SIZE } })).data, [base]);
  const readCreateReceipt = useCallback(async key => {
    try {
      return (await axios.get(`/rora/main/actions/main_post/${encodeURIComponent(key)}`, { roraLocalShowcaseReceipt: true })).data;
    } catch (error) {
      if (error?.response?.status === 404 && error?.response?.data?.code === 'operation_not_found') return null;
      throw error;
    }
  }, []);

  const runManagement = async (kind, work, request, send) => {
    if (managementFlight.current) throw new Error('A work change is already being checked.');
    managementFlight.current = true;
    try {
      let pending = operation.current();
      if (pending) {
        if (String(pending.workId) !== String(work.id) || pending.kind !== kind) throw new Error('Check the previous work change before making another change.');
        const result = await checkShowcaseMutation(readWork, pending);
        if (!operation.live()) throw new Error('The account changed.');
        if (!result.confirmed) throw new Error('The previous change is still unconfirmed. Your original request is kept; nothing was resent.');
        if (!await operation.settle()) throw new Error('The result could not be preserved on this device.');
        return { work: result.work, recovered: true };
      }
      pending = { kind, workId: String(work.id), request };
      if (!await operation.begin(pending)) throw new Error('This device could not preserve the request. Nothing was sent.');
      if (!operation.live()) throw new Error('The account changed.');
      try {
        const result = await send(request);
        if (!operation.live()) throw new Error('The account changed.');
        await operation.settle();
        return result;
      } catch (error) {
        if (operation.live() && showcaseDefiniteFailure(error)) await operation.settle();
        throw error;
      }
    } finally { managementFlight.current = false; }
  };

  const checkManagement = async () => {
    if (managementFlight.current) return false;
    const pending = operation.current();
    if (!pending) return true;
    managementFlight.current = true;
    try {
      const result = await checkShowcaseMutation(readWork, pending);
      if (!operation.live() || !result.confirmed) return false;
      if (!await operation.settle()) return false;
      await load();
      return true;
    } finally { managementFlight.current = false; }
  };

  const stageMedia = useCallback(async (file, idempotencyKey, { onUploadProgress } = {}) => {
    const form = new FormData();
    form.append("file", file);
    form.append("idempotencyKey", idempotencyKey);
    const res = await axios.post(`${base}/media`, form, { ...LOCAL_OUTCOME, onUploadProgress, headers: { "Content-Type": "multipart/form-data" } });
    return res.data?.media || null;
  }, [base]);

  const discardMedia = useCallback(async (resourceId) => {
    if (!resourceId) throw new Error('The staged image receipt is missing.');
    const res = await axios.delete(`${base}/media/${encodeURIComponent(String(resourceId))}`, LOCAL_OUTCOME);
    return res.data;
  }, [base]);

  const readUpload = useCallback(async uploadId => {
    const res = await axios.get(`${base}/media/uploads/${encodeURIComponent(String(uploadId))}`, LOCAL_OUTCOME);
    return res.data;
  }, [base]);

  // The author receives a normal work. Admission metadata is never shown.
  const createWork = useCallback(async ({ showcase, visibility, idempotencyKey }) => {
    const res = await axios.post(`${base}/works`, { showcase, visibility, idempotencyKey }, LOCAL_OUTCOME);
    const work = normalizeRuntimeWork(res.data?.work);
    if (work) {
      setWorks((prev) => mergeShowcasePages([work], prev));
    }
    return { work, review: res.data?.review || null };
  }, [base]);

  const editWork = useCallback(async ({ workId: id, expectedUpdatedAt, showcase, visibility, idempotencyKey }) => {
    const res = await axios.patch(`${base}/works/${encodeURIComponent(String(id))}`, {
      expectedUpdatedAt, idempotencyKey, changes: { showcase, visibility },
    }, LOCAL_OUTCOME);
    const work = normalizeRuntimeWork(res.data?.work);
    if (work) patchLocalWork(work);
    return { work, review: res.data?.review || null };
  }, [base, patchLocalWork]);

  const deleteWork = async (work) => {
    if (!work?.id || !work?.updatedAt) throw new Error('Reopen this work before deleting it.');
    const id = String(work.id);
    const result = await runManagement('delete', work, { expectedUpdatedAt: work.updatedAt }, async request => {
      const res = await axios.delete(`${base}/works/${encodeURIComponent(id)}`, { ...LOCAL_OUTCOME, data: request });
      return res.data;
    });
    setWorks(prev => prev.filter(entry => String(entry.id) !== id));
    setActiveWork(prev => String(prev?.id) === id ? null : prev);
    void load();
    return result;
  };

  /**
   * Feature/unfeature.
   *
   * Featured is a server-enforced zero-or-one invariant, so the response's
   * `demotedIds` is authoritative about which Work lost the lead. The local
   * state follows the server rather than guessing, and the whole-Verse summary
   * is refreshed so the hero and counts stay truthful even when the demoted
   * Work is on a page that is not loaded.
   */
  const featureWork = async (work, featured) => {
    if (!work?.updatedAt) throw new Error('Reopen this work before featuring it.');
    const result = await runManagement('feature', work, { expectedUpdatedAt: work.updatedAt, idempotencyKey: uuid(), featured }, async request => {
      const res = await axios.post(`${base}/works/${encodeURIComponent(String(work.id))}/feature`, request, LOCAL_OUTCOME);
      return { ...res.data, work: normalizeRuntimeWork(res.data?.work) };
    });
    if (result.work) patchLocalWork(result.work);
    void load();
    return result;
  };

  /**
   * Share.
   *
   * The server produces the canonical link and states whether it is genuinely
   * publicly readable, so the surface can tell the truth instead of promising
   * visitor access an invite-only Verse does not grant. The setup task is
   * persisted by that same call, as the outcome of producing a real link.
   */
  const share = useCallback(async (target = "wall", targetWorkId = null) => {
    const live = captureShare();
    const work = String(activeWork?.id) === String(targetWorkId) ? activeWork
      : works.find(item => String(item.id) === String(targetWorkId));
    const shareTarget = target === 'work' ? recipeWorkShareTarget(work) : null;
    const allowed = target === 'work' ? Boolean(shareTarget)
      : target === 'wall' && runtime?.capabilities?.canShare === true;
    if (!live() || !allowed) throw new Error('The gallery link is unavailable.');
    if (isPublic) {
      const url = target === 'work' ? shareTarget.url : trustedShareUrl(runtime?.share?.wallUrl);
      if (!url) throw new Error('The gallery link is unavailable.');
      return { url, share: shareTarget, publiclyReadable: true };
    }
    // The existing resolver rechecks authority and records setup only on success.
    const res = await axios.post(`${base}/share`, {
      target, ...(targetWorkId ? { workId: String(targetWorkId) } : {}),
    }, LOCAL_OUTCOME);
    const data = res.data || {};
    const url = trustedShareUrl(data.url);
    if (!live() || !url || data.publiclyReadable !== true
      || (shareTarget && !recipeWorkShareTarget({ capabilities: { canShare: true }, share: { ...shareTarget, url } }))) {
      throw new Error('The gallery link is unavailable.');
    }
    return { url, share: shareTarget ? { ...shareTarget, url } : null, publiclyReadable: true, setupPersisted: data.setupPersisted === true };
  }, [activeWork, base, captureShare, isPublic, runtime?.capabilities?.canShare, runtime?.share, works]);

  // ── Work views ────────────────────────────────────────────────────────────
  //
  // Recorded when a Work DETAIL opens — never while a collection is listed, so
  // scrolling the wall cannot inflate anyone's numbers. One call per Work per
  // session; the server dedupes properly on top of that, and the response is the
  // authority for the number shown.
  const viewedRef = useRef(new Set());
  useEffect(() => {
    if (!workId || isPublic || !ready) return;
    if (viewedRef.current.has(String(workId))) return;
    viewedRef.current.add(String(workId));
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.post(`${base}/works/${encodeURIComponent(String(workId))}/view`);
        const count = Number(res.data?.viewCount);
        if (cancelled || !Number.isFinite(count)) return;
        const apply = (work) => (work && String(work.id) === String(workId)
          ? { ...work, viewCount: count } : work);
        setWorks((prev) => prev.map(apply));
        setActiveWork((prev) => apply(prev));
      } catch {
        // A view that could not be recorded is not worth telling anyone about;
        // the Work itself is unaffected.
      }
    })();
    return () => { cancelled = true; };
  }, [workId, isPublic, ready, base]);

  // Public galleries never mount the authenticated discussion controller.
  const discussion = { verseId, recipeKey: "showcase_wall", workId, available: ready && !isPublic && Boolean(workId) };

  const refresh = useCallback(() => load(), [load]);
  const quietRefresh = useCallback(() => load({ quiet: true }), [load]);

  // Release 2.2.19k (owner, H2): re-read the works still being checked and put each back where it is, so a
  // finished screening swaps the picture in without reloading or cutting the wall. An older read never replaces a
  // newer copy, and a work that is gone leaves the wall. Other failures are quiet; the watch tries again.
  const recheckWorks = useCallback(async (ids) => {
    for (const id of ids || []) {
      let fresh = null;
      try {
        fresh = await readWork(id);
      } catch (err) {
        if ([404, 410].includes(err?.response?.status)) {
          setWorks((prev) => prev.filter((entry) => String(entry.id) !== String(id)));
          setActiveWork((prev) => (prev && String(prev.id) === String(id) ? null : prev));
        }
        continue;
      }
      if (!fresh?.id || String(fresh.id) !== String(id)) continue;
      const newer = (current) => current && String(current.id) === String(fresh.id)
        && !(current.updatedAt && fresh.updatedAt && String(current.updatedAt) > String(fresh.updatedAt)) ? fresh : current;
      setWorks((prev) => prev.map(newer));
      setActiveWork(newer);
    }
  }, [readWork]);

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
    accessDenied,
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
    quietRefresh,
    recheckWorks,
    discussion,
    actions: { checkManagement, readCreateReceipt, readWork, readRuntime, checkWorks, stageMedia, discardMedia, readUpload, createWork, editWork, deleteWork, featureWork, share },
    newIdempotencyKey: uuid,
    errorCode,
    pendingManagement: operation.pending,
  };
}

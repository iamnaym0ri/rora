import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import axios from "../../../axios.jsx";
import { createVerseResourcesClient } from "../../../api/verseResourcesCore.js";
import {
  generateIdempotencyKey,
  structuredConfigRoutesEnabled,
  submitOwnerConfigMutation,
} from "../../../verses/configCore/ownerConfigMutationAdapter.js";
import {
  createRecipeRuntimeGeneration,
  registerRecipeRuntimeActions,
} from "../../../commands/recipeRuntimeActionRegistry.js";
import { normalizeWork, normalizeWorks, slugifyTopic } from "./readerWork.js";
import {
  deriveReaderSetupState,
  createReaderRequestCoordinator,
  draftFingerprint,
  draftForWork,
  isReaderHistoryState,
  mergeReaderPages,
  nextHistoryState,
  parseReaderUrl,
  readerDependencyState,
  readerErrorMessage,
  writeReaderUrl,
} from "./readerRuntimeModel.js";

const draftCache = new Map();

function errorMessage(err, fallback) {
  return readerErrorMessage(err, fallback);
}

export default function useReaderRuntime({ verseId, verseType, manifest, emitIntent }) {
  const generationRef = useRef({ verseId: null, value: null });
  if (generationRef.current.verseId !== String(verseId)) {
    generationRef.current = {
      verseId: String(verseId),
      value: createRecipeRuntimeGeneration(),
    };
  }
  const generation = generationRef.current.value;
  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const [runtime, setRuntime] = useState(null);
  const [works, setWorks] = useState([]);
  const [archivedWorks, setArchivedWorks] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [archivedCursor, setArchivedCursor] = useState(null);
  const [archivedPaging, setArchivedPaging] = useState(false);
  const [resources, setResources] = useState([]);
  const [resourceCursor, setResourceCursor] = useState(null);
  const [resourcesPaging, setResourcesPaging] = useState(false);
  const [resourceCapabilities, setResourceCapabilities] = useState({ canManageReferences: false });
  const [nav, setNav] = useState(() => parseReaderUrl(typeof window === "undefined" ? "" : window.location.search));
  const [activeWork, setActiveWork] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  // Reader has three independent asynchronous dependencies. They fail
  // independently so one outage can never erase the archive identity or the
  // content that did arrive.
  const [error, setError] = useState("");
  const [worksError, setWorksError] = useState("");
  const [resourcesError, setResourcesError] = useState("");
  const [loaded, setLoaded] = useState({ runtime: false, works: false, resources: false, archived: false });
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState({});
  const [compose, setCompose] = useState(null);
  const [draft, setDraft] = useState(null);
  const [draftBaseline, setDraftBaseline] = useState("");
  const [draftError, setDraftError] = useState("");
  const [discard, setDiscard] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [identityEditor, setIdentityEditor] = useState(null);
  const [textNote, setTextNote] = useState(null);
  const [toast, setToast] = useState("");
  const [setupVisible, setSetupVisible] = useState(true);
  const [shareCompleted, setShareCompleted] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  const requestRef = useRef(null);
  if (!requestRef.current) requestRef.current = createReaderRequestCoordinator();
  const mutationKeys = useRef(new Map());
  const identityKey = useRef(null);
  const toastTimer = useRef(null);
  const mounted = useRef(true);
  // React state updates are asynchronous, so a second click can land before
  // `pending` re-renders. The in-flight set is the duplicate-submission fence.
  const inFlight = useRef(new Set());

  const dirty = Boolean(draft && draftFingerprint(draft) !== draftBaseline);

  const raiseNotice = useCallback((message, tone = "error") => {
    if (!message) return;
    setNotice({ tone, message: String(message) });
  }, []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const showToast = useCallback((message) => {
    setToast(String(message || ""));
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  const topicPresets = useMemo(() => {
    const direct = manifest?.recipe?.starterStructure?.readerTopics;
    const variant = manifest?.recipe?.variant?.readerTopics;
    return [...new Set([...(Array.isArray(direct) ? direct : []), ...(Array.isArray(variant) ? variant : [])]
      .map((item) => String(item || "").trim()).filter(Boolean))];
  }, [manifest]);

  const capabilities = useMemo(() => ({
    canManageWorks: runtime?.capabilities?.canManageWorks === true,
    canEditArchiveIdentity: runtime?.capabilities?.canEditArchiveIdentity === true,
    canManageReferences: resourceCapabilities.canManageReferences === true,
    canShare: runtime?.capabilities?.canShare !== false,
  }), [runtime, resourceCapabilities]);

  const applyUrl = useCallback((next, { replace = false } = {}) => {
    if (typeof window === "undefined") return;
    const normalized = {
      section: next.section || "archive",
      topic: next.topic || "all",
      workId: next.workId || null,
      invalid: false,
    };
    // Claim the entry Reader is standing on before pushing a new one, so that
    // going back from the first Reader entry lands on a Reader entry rather
    // than on the Verse's Back-seal guard.
    if (!replace && !isReaderHistoryState(window.history.state)) {
      window.history.replaceState(nextHistoryState(window.history.state, true), "", `${window.location.pathname}${window.location.search}${window.location.hash}`);
    }
    const target = writeReaderUrl(window.location.href, normalized);
    window.history[replace ? "replaceState" : "pushState"](nextHistoryState(window.history.state, replace), "", target);
    setNav(normalized);
  }, []);

  const requestTransition = useCallback((run, reason = "Leave the editor?") => {
    if (!dirty) { run(); return true; }
    setDiscard({ reason, run });
    return false;
  }, [dirty]);

  const confirmDiscard = useCallback(() => {
    const run = discard?.run;
    setDiscard(null);
    setCompose(null);
    setDraft(null);
    setDraftBaseline("");
    setDraftError("");
    draftCache.delete(String(verseId));
    if (typeof run === "function") run();
  }, [discard, verseId]);

  const cancelDiscard = useCallback(() => setDiscard(null), []);

  const fetchWork = useCallback(async (workId, signal) => {
    const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(workId)}`, { signal });
    return normalizeWork(response.data?.work);
  }, [verseId]);

  const refreshResources = useCallback(async (signal) => {
    try {
      const output = await resourceClient.listResources(verseId, { scope_type: "verse", limit: 24 }, signal ? { signal } : undefined);
      if (!mounted.current) return [];
      const next = Array.isArray(output?.resources) ? output.resources : [];
      setResources(next);
      setResourceCursor(output?.nextCursor || null);
      setResourceCapabilities({ canManageReferences: output?.viewer?.viewerCanManage === true });
      setResourcesError("");
      setLoaded((value) => ({ ...value, resources: true }));
      return next;
    } catch (err) {
      // A reference outage never removes references that already arrived.
      if (err?.code !== "ERR_CANCELED" && mounted.current) {
        setResourcesError(errorMessage(err, "The reference shelf could not be loaded."));
      }
      return [];
    }
  }, [resourceClient, verseId]);

  const load = useCallback(async () => {
    if (!verseId) return;
    const ticket = requestRef.current.begin();
    const { controller } = ticket;
    setLoading(true);
    // Each dependency clears only its own failure; known content survives until
    // its own replacement arrives.
    setError("");
    setWorksError("");
    setResourcesError("");
    const [runtimeSettled, worksSettled, resourceSettled] = await Promise.allSettled([
      axios.get(`/verses/${encodeURIComponent(verseId)}/reader/runtime`, { signal: controller.signal }),
      axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, {
        params: { lifecycle: "active", limit: 24 }, signal: controller.signal,
      }),
      resourceClient.listResources(
        verseId,
        { scope_type: "verse", limit: 24 },
        { signal: controller.signal },
      ),
    ]);
    if (!mounted.current || !requestRef.current.isCurrent(ticket)) return;

    let nextRuntime = null;
    if (runtimeSettled.status === "fulfilled") {
      nextRuntime = runtimeSettled.value.data?.runtime || null;
      setRuntime(nextRuntime);
      setLoaded((value) => ({ ...value, runtime: true }));
    } else if (runtimeSettled.reason?.code !== "ERR_CANCELED") {
      setError(errorMessage(runtimeSettled.reason, "This archive could not be opened."));
    }

    let nextWorks = [];
    if (worksSettled.status === "fulfilled") {
      nextWorks = normalizeWorks(worksSettled.value.data?.works || []);
      setWorks(nextWorks);
      setNextCursor(worksSettled.value.data?.nextCursor || null);
      setLoaded((value) => ({ ...value, works: true }));
    } else if (worksSettled.reason?.code !== "ERR_CANCELED") {
      setWorksError(errorMessage(worksSettled.reason, "The works index could not be loaded."));
    }

    if (resourceSettled.status === "fulfilled") {
      const output = resourceSettled.value;
      setResources(Array.isArray(output?.resources) ? output.resources : []);
      setResourceCursor(output?.nextCursor || null);
      setResourceCapabilities({ canManageReferences: output?.viewer?.viewerCanManage === true });
      setLoaded((value) => ({ ...value, resources: true }));
    } else if (resourceSettled.reason?.code !== "ERR_CANCELED") {
      setResourcesError(errorMessage(resourceSettled.reason, "The reference shelf could not be loaded."));
    }

    if (nextRuntime?.capabilities?.canManageWorks) {
      try {
        const archivedResponse = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, {
          params: { lifecycle: "archived", limit: 24 }, signal: controller.signal,
        });
        if (!mounted.current || !requestRef.current.isCurrent(ticket)) return;
        setArchivedWorks(normalizeWorks(archivedResponse.data?.works || []));
        setArchivedCursor(archivedResponse.data?.nextCursor || null);
        setLoaded((value) => ({ ...value, archived: true }));
      } catch (archivedError) {
        if (archivedError?.code !== "ERR_CANCELED" && mounted.current) {
          setWorksError((current) => current || errorMessage(archivedError, "Archived works could not be loaded."));
        }
      }
    } else {
      setArchivedWorks([]);
      setArchivedCursor(null);
      setLoaded((value) => ({ ...value, archived: true }));
    }

    const desiredWork = parseReaderUrl(window.location.search).workId;
    if (desiredWork) {
      const local = nextWorks.find((work) => work.id === desiredWork);
      if (local) setActiveWork(local);
      else {
        try {
          const opened = await fetchWork(desiredWork, controller.signal);
          if (mounted.current && requestRef.current.isCurrent(ticket)) setActiveWork(opened);
        } catch (workError) {
          if (workError?.code !== "ERR_CANCELED" && mounted.current) {
            // A denied, missing, cross-Verse, or archived-for-non-owner work
            // yields one indistinguishable outcome and never paints stale body.
            setActiveWork(null);
            applyUrl({ ...parseReaderUrl(window.location.search), workId: null }, { replace: true });
            raiseNotice("That work is not available.");
          }
        }
      }
    }
    if (mounted.current && requestRef.current.isCurrent(ticket)) setLoading(false);
  }, [applyUrl, fetchWork, raiseNotice, resourceClient, verseId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      requestRef.current.abort();
      window.clearTimeout(toastTimer.current);
      if (draft && dirty) draftCache.set(String(verseId), { compose, draft, baseline: draftBaseline });
    };
    // The runtime generation is intentionally keyed only by the exact Verse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verseId]);

  useEffect(() => {
    const cached = draftCache.get(String(verseId));
    if (cached) {
      setCompose(cached.compose);
      setDraft(cached.draft);
      setDraftBaseline(cached.baseline);
    }
  }, [verseId]);

  useEffect(() => {
    if (draft && dirty) draftCache.set(String(verseId), { compose, draft, baseline: draftBaseline });
  }, [compose, dirty, draft, draftBaseline, verseId]);

  useEffect(() => {
    const onPop = () => {
      const target = parseReaderUrl(window.location.search);
      requestTransition(() => {
        setNav(target);
        if (!target.workId) setActiveWork(null);
        else {
          const local = works.find((work) => work.id === target.workId)
            || archivedWorks.find((work) => work.id === target.workId);
          if (local) setActiveWork(local);
          else void fetchWork(target.workId).then(setActiveWork).catch(() => {
            setActiveWork(null);
            applyUrl({ ...target, workId: null }, { replace: true });
            setError("That work is unavailable.");
          });
        }
      }, "Discard this draft and follow browser navigation?");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [applyUrl, archivedWorks, fetchWork, requestTransition, works]);

  useEffect(() => {
    const beforeUnload = (event) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", offlineHandler);
    };
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return undefined;
    const interceptRouteLink = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target?.closest?.("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      event.preventDefault();
      requestTransition(() => window.location.assign(destination.href), "Discard this draft and leave the Reader?");
    };
    document.addEventListener("click", interceptRouteLink, true);
    return () => document.removeEventListener("click", interceptRouteLink, true);
  }, [dirty, requestTransition]);

  const openWork = useCallback((work) => requestTransition(() => {
    setCompose(null);
    setActiveWork(work);
    applyUrl({ section: nav.section, topic: nav.topic, workId: work?.id });
  }, "Discard this draft and open another work?"), [applyUrl, nav, requestTransition]);

  const closeWork = useCallback(() => requestTransition(() => {
    setActiveWork(null);
    applyUrl({ section: nav.section, topic: nav.topic, workId: null });
  }), [applyUrl, nav, requestTransition]);

  const setSection = useCallback((section) => requestTransition(() => {
    setActiveWork(null);
    applyUrl({ section, topic: nav.topic, workId: null });
  }, "Discard this draft and change section?"), [applyUrl, nav.topic, requestTransition]);

  const setTopic = useCallback((topic) => requestTransition(() => {
    applyUrl({ section: "archive", topic, workId: null });
  }, "Discard this draft and change topic?"), [applyUrl, requestTransition]);

  const beginCompose = useCallback((work = null) => {
    if (!capabilities.canManageWorks) return false;
    const start = () => {
      const nextDraft = draftForWork(work);
      setCompose({ mode: work ? "edit" : "create", work: work || null });
      setDraft(nextDraft);
      setDraftBaseline(draftFingerprint(nextDraft));
      setDraftError("");
    };
    if (compose && dirty) return requestTransition(start, "Discard this draft and start another work?");
    start();
    return true;
  }, [capabilities.canManageWorks, compose, dirty, requestTransition]);

  const closeCompose = useCallback(() => requestTransition(() => {
    setCompose(null); setDraft(null); setDraftBaseline(""); setDraftError("");
    draftCache.delete(String(verseId));
  }), [requestTransition, verseId]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && compose && !discard && !confirmAction) closeCompose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeCompose, compose, confirmAction, discard]);

  const replaceWork = useCallback((work) => {
    if (!work) return;
    setWorks((current) => current.map((item) => item.id === work.id ? work : item).filter((item) => !item.archivedAt));
    setArchivedWorks((current) => current.map((item) => item.id === work.id ? work : item).filter((item) => item.archivedAt));
    setActiveWork((current) => current?.id === work.id ? work : current);
  }, []);

  const saveDraft = useCallback(async () => {
    if (!compose || !draft || pending.save || inFlight.current.has("save")) return;
    if (!online) { setDraftError("You are offline. Your draft is still here."); return; }
    const title = String(draft.title || "").trim().slice(0, 200);
    if (!title) { setDraftError("A title is required."); return; }
    inFlight.current.add("save");
    setPending((value) => ({ ...value, save: true }));
    setDraftError("");
    try {
      const topic = String(draft.topic || "").trim().slice(0, 80);
      const reader = {
        title,
        excerpt: String(draft.excerpt || "").trim().slice(0, 1200),
        topic,
        topicKey: topic ? slugifyTopic(topic) : "",
        sourceLabel: String(draft.sourceLabel || "").trim().slice(0, 120),
        resourceIds: (draft.resourceIds || []).map(String).slice(0, 50),
      };
      let saved;
      if (compose.mode === "edit") {
        const retryCoordinate = `edit:${compose.work.id}:${compose.work.updatedAt}:${draftFingerprint(draft)}`;
        if (!mutationKeys.current.has(retryCoordinate)) mutationKeys.current.set(retryCoordinate, generateIdempotencyKey());
        const response = await axios.patch(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(compose.work.id)}`, {
          expectedUpdatedAt: compose.work.updatedAt,
          idempotencyKey: mutationKeys.current.get(retryCoordinate),
          changes: {
            body: String(draft.body || "").trim().slice(0, 2000),
            visibility: draft.visibility,
            reader,
          },
        });
        saved = normalizeWork(response.data?.work);
        mutationKeys.current.delete(retryCoordinate);
        replaceWork(saved);
      } else {
        const form = new FormData();
        form.append("meta", JSON.stringify({
          verseId, verseType,
          caption: String(draft.body || "").trim().slice(0, 2000),
          visibility: draft.visibility,
          hashtags: [], contentFamily: "text_only", layoutFamily: "column", focusMode: "reader",
          reader: { kind: "work", ...reader },
        }));
        const response = await axios.post("/verses/aesthetic/posts/create", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const id = response.data?.postId || response.data?.id || response.data?.post?.id;
        saved = id ? await fetchWork(id) : null;
        if (saved) setWorks((current) => mergeReaderPages([saved], current));
      }
      setCompose(null); setDraft(null); setDraftBaseline("");
      draftCache.delete(String(verseId));
      if (saved) {
        setActiveWork(saved);
        applyUrl({ section: "archive", topic: nav.topic, workId: saved.id }, { replace: true });
      }
      raiseNotice(compose.mode === "edit" ? "Changes saved." : "Work published.", "success");
    } catch (err) {
      // Rejection, conflict, and dependency failure all keep the draft.
      setDraftError(errorMessage(err, "This work could not be saved. Your draft was kept."));
    } finally {
      inFlight.current.delete("save");
      if (mounted.current) setPending((value) => ({ ...value, save: false }));
    }
  }, [applyUrl, compose, draft, fetchWork, nav.topic, online, pending.save, raiseNotice, replaceWork, verseId, verseType]);

  const mutateWork = useCallback(async (work, operation, extra = {}) => {
    if (!work || !capabilities.canManageWorks) return;
    const pendingKey = `${work.id}:${operation}`;
    if (pending[pendingKey] || inFlight.current.has(pendingKey)) return;
    if (!online) { raiseNotice("You are offline. This change was not sent."); return; }
    const semantic = JSON.stringify(extra);
    const retryCoordinate = `${operation}:${work.id}:${work.updatedAt}:${semantic}`;
    if (!mutationKeys.current.has(retryCoordinate)) mutationKeys.current.set(retryCoordinate, generateIdempotencyKey());
    inFlight.current.add(pendingKey);
    setPending((value) => ({ ...value, [pendingKey]: true }));
    setNotice(null);
    try {
      const response = await axios.post(
        `/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(work.id)}/${operation}`,
        { expectedUpdatedAt: work.updatedAt, idempotencyKey: mutationKeys.current.get(retryCoordinate), ...extra },
      );
      mutationKeys.current.delete(retryCoordinate);
      const saved = normalizeWork(response.data?.work);
      if (operation === "archive") {
        setWorks((current) => current.filter((item) => item.id !== work.id));
        setArchivedWorks((current) => mergeReaderPages([saved], current));
        if (activeWork?.id === work.id) closeWork();
        raiseNotice("Work archived. It can be restored from Archived.", "success");
      } else if (operation === "restore") {
        setArchivedWorks((current) => current.filter((item) => item.id !== work.id));
        setWorks((current) => mergeReaderPages([saved], current));
        raiseNotice("Work restored to the published archive.", "success");
      } else {
        replaceWork(saved);
        if (operation === "feature") {
          raiseNotice(saved.featured ? "Work featured." : "Work unfeatured.", "success");
        }
      }
    } catch (err) {
      // A rejected action never blanks the archive: the failure is scoped to
      // the action, and everything already loaded stays on screen.
      raiseNotice(errorMessage(err, "That change could not be applied."));
      if (Number(err?.response?.status) === 403) void load();
    } finally {
      inFlight.current.delete(pendingKey);
      if (mounted.current) setPending((value) => ({ ...value, [pendingKey]: false }));
    }
  }, [activeWork?.id, capabilities.canManageWorks, closeWork, load, online, pending, raiseNotice, replaceWork, verseId]);

  const featureWork = useCallback((work) => mutateWork(work, "feature", { featured: !work.featured }), [mutateWork]);
  const requestArchive = useCallback((work) => setConfirmAction({
    title: `Archive “${work.title}”?`,
    message: "It will leave the published archive, be unfeatured, and remain available to restore.",
    confirmLabel: "Archive work",
    run: () => mutateWork(work, "archive"),
  }), [mutateWork]);
  const requestRestore = useCallback((work) => setConfirmAction({
    title: `Restore “${work.title}”?`,
    message: "Current visibility, Reader metadata, and attached references will be revalidated before it returns.",
    confirmLabel: "Restore work",
    run: () => mutateWork(work, "restore"),
  }), [mutateWork]);
  const acceptConfirm = useCallback(() => {
    const run = confirmAction?.run; setConfirmAction(null); if (run) void run();
  }, [confirmAction]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || paging || inFlight.current.has("page:works")) return;
    inFlight.current.add("page:works");
    setPaging(true);
    const pageGeneration = requestRef.current.generation();
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, {
        params: { lifecycle: "active", limit: 24, cursor: nextCursor },
      });
      if (!mounted.current || requestRef.current.generation() !== pageGeneration) return;
      setWorks((current) => mergeReaderPages(current, normalizeWorks(response.data?.works || [])));
      setNextCursor(response.data?.nextCursor || null);
    } catch (err) {
      if (mounted.current) raiseNotice(errorMessage(err, "More works could not be loaded."));
    } finally {
      inFlight.current.delete("page:works");
      if (mounted.current && requestRef.current.generation() === pageGeneration) setPaging(false);
    }
  }, [nextCursor, paging, raiseNotice, verseId]);

  const loadMoreArchived = useCallback(async () => {
    if (!archivedCursor || archivedPaging || !capabilities.canManageWorks || inFlight.current.has("page:archived")) return;
    inFlight.current.add("page:archived");
    setArchivedPaging(true);
    const pageGeneration = requestRef.current.generation();
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, {
        params: { lifecycle: "archived", limit: 24, cursor: archivedCursor },
      });
      if (!mounted.current || requestRef.current.generation() !== pageGeneration) return;
      setArchivedWorks((current) => mergeReaderPages(current, normalizeWorks(response.data?.works || [])));
      setArchivedCursor(response.data?.nextCursor || null);
    } catch (err) {
      if (mounted.current) raiseNotice(errorMessage(err, "More archived works could not be loaded."));
    } finally {
      inFlight.current.delete("page:archived");
      if (mounted.current && requestRef.current.generation() === pageGeneration) setArchivedPaging(false);
    }
  }, [archivedCursor, archivedPaging, capabilities.canManageWorks, raiseNotice, verseId]);

  const loadMoreResources = useCallback(async () => {
    if (!resourceCursor || resourcesPaging || inFlight.current.has("page:resources")) return;
    inFlight.current.add("page:resources");
    setResourcesPaging(true);
    const pageGeneration = requestRef.current.generation();
    try {
      const output = await resourceClient.listResources(verseId, {
        scope_type: "verse", limit: 24, cursor: resourceCursor,
      });
      if (!mounted.current || requestRef.current.generation() !== pageGeneration) return;
      setResources((current) => mergeReaderPages(current, output?.resources || []));
      setResourceCursor(output?.nextCursor || null);
    } catch (err) {
      if (mounted.current) raiseNotice(errorMessage(err, "More references could not be loaded."));
    } finally {
      inFlight.current.delete("page:resources");
      if (mounted.current && requestRef.current.generation() === pageGeneration) setResourcesPaging(false);
    }
  }, [raiseNotice, resourceClient, resourceCursor, resourcesPaging, verseId]);

  // Scoped retries: one failed dependency is retried on its own, without
  // discarding the content that other dependencies already delivered.
  const retryWorks = useCallback(async () => {
    if (inFlight.current.has("retry:works")) return;
    inFlight.current.add("retry:works");
    setPending((value) => ({ ...value, retryWorks: true }));
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, {
        params: { lifecycle: "active", limit: 24 },
      });
      if (!mounted.current) return;
      setWorks(normalizeWorks(response.data?.works || []));
      setNextCursor(response.data?.nextCursor || null);
      setWorksError("");
      setLoaded((value) => ({ ...value, works: true }));
    } catch (err) {
      if (mounted.current) setWorksError(errorMessage(err, "The works index could not be loaded."));
    } finally {
      inFlight.current.delete("retry:works");
      if (mounted.current) setPending((value) => ({ ...value, retryWorks: false }));
    }
  }, [verseId]);

  const retryResources = useCallback(async () => {
    if (inFlight.current.has("retry:resources")) return;
    inFlight.current.add("retry:resources");
    setPending((value) => ({ ...value, retryResources: true }));
    try {
      await refreshResources();
    } finally {
      inFlight.current.delete("retry:resources");
      if (mounted.current) setPending((value) => ({ ...value, retryResources: false }));
    }
  }, [refreshResources]);

  const retryAll = useCallback(async () => {
    if (inFlight.current.has("retry:all")) return;
    inFlight.current.add("retry:all");
    setPending((value) => ({ ...value, retryAll: true }));
    try {
      await load();
    } finally {
      inFlight.current.delete("retry:all");
      if (mounted.current) setPending((value) => ({ ...value, retryAll: false }));
    }
  }, [load]);

  const openAddReference = useCallback(() => requestTransition(() => {
    setActiveWork(null);
    applyUrl({ section: "references", topic: nav.topic, workId: null });
    emitIntent?.({ type: "OPEN_COMMAND_PANEL", from: "ReaderRuntimeModel", payload: { initialSection: "resources", resourceAction: "create" } });
  }, "Discard this draft and open Resource creation?"), [applyUrl, emitIntent, nav.topic, requestTransition]);

  const shareArchive = useCallback(async () => {
    if (typeof window === "undefined") return false;
    const url = writeReaderUrl(window.location.href, { section: nav.section, topic: nav.topic, workId: null });
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${url}`);
      setShareCompleted(true);
      showToast("Archive link copied");
      return true;
    } catch {
      raiseNotice("The archive link could not be copied. Copy it from your browser's address bar instead.");
      return false;
    }
  }, [nav, raiseNotice, showToast]);

  const shareWork = useCallback((work) => {
    if (String(work?.visibility || "") !== "public") {
      raiseNotice("Only public works can be shared."); return;
    }
    emitIntent?.({ type: "SHARE_POST", from: "ReaderRuntimeModel", payload: {
      postId: work.id, post: work.rawPost, verseType, title: work.title, text: work.excerpt,
    } });
  }, [emitIntent, raiseNotice, verseType]);

  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = String(resource.resource_type || resource.resourceType || "file").toLowerCase();
    if (type === "link") {
      const url = resource.url || resource.link;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This link has no URL.");
      return;
    }
    if (type === "text") {
      setTextNote({ title: resource.title || "Note", body: resource?.metadata?.body || resource.description || "(empty note)" });
      return;
    }
    try {
      const output = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = output?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This reference has no accessible file.");
    } catch {
      showToast("You do not have access to this reference.");
    }
  }, [resourceClient, showToast, verseId]);

  const openIdentityEditor = useCallback(() => {
    if (!capabilities.canEditArchiveIdentity) return;
    setIdentityEditor({
      title: runtime?.identity?.title || "",
      description: runtime?.identity?.description || "",
      error: "", busy: false,
    });
  }, [capabilities.canEditArchiveIdentity, runtime]);

  const saveIdentity = useCallback(async () => {
    if (!identityEditor || identityEditor.busy) return;
    const title = String(identityEditor.title || "").trim().slice(0, 120);
    const description = String(identityEditor.description || "").trim().slice(0, 300);
    if (!title) { setIdentityEditor((value) => ({ ...value, error: "Archive title is required." })); return; }
    setIdentityEditor((value) => ({ ...value, busy: true, error: "" }));
    try {
      if (!identityKey.current) identityKey.current = generateIdempotencyKey();
      if (structuredConfigRoutesEnabled()) {
        await submitOwnerConfigMutation({
          verseId,
          operations: [{ key: "name", value: title }, { key: "tagline", value: description }],
          idempotencyKey: identityKey.current,
        });
      } else {
        await axios.patch(`/verses/${encodeURIComponent(verseId)}/admin/config`, {
          builder_config: { name: title, tagline: description },
          idempotencyKey: identityKey.current,
        });
      }
      identityKey.current = null;
      setRuntime((value) => ({ ...value, identity: { ...value.identity, title, description } }));
      setIdentityEditor(null);
    } catch (err) {
      setIdentityEditor((value) => ({ ...value, busy: false, error: errorMessage(err, "Could not update archive identity.") }));
    }
  }, [identityEditor, verseId]);

  const setupTasks = useMemo(() => deriveReaderSetupState({
    tasks: manifest?.recipe?.firstRunTasks,
    description: runtime?.identity?.description,
    works,
    resources,
    shareCompleted,
  }), [manifest, resources, runtime?.identity?.description, shareCompleted, works]);

  const activateSetupTask = useCallback((task) => {
    if (!task || task.done) return;
    switch (task.key) {
      case "add-archive-description": openIdentityEditor(); break;
      case "choose-topics": beginCompose(null); break;
      case "publish-first-work": beginCompose(null); break;
      case "add-first-reference": openAddReference(); break;
      case "feature-work": setSection("archive"); break;
      case "share-reader": void shareArchive(); break;
      default: break;
    }
  }, [beginCompose, openAddReference, openIdentityEditor, setSection, shareArchive]);

  useEffect(() => registerRecipeRuntimeActions({
    recipeKey: "reader",
    verseId,
    generation,
    actions: {
      "new-work": () => beginCompose(null),
      "open-references": () => setSection("references"),
      "add-reference": openAddReference,
      "edit-profile": openIdentityEditor,
      "share-archive": () => { void shareArchive(); },
      "view-setup": () => { setSection("archive"); setSetupVisible(true); },
    },
  }), [beginCompose, generation, openAddReference, openIdentityEditor, setSection, shareArchive, verseId]);

  // A success confirmation is transient; a failure stays until the reader
  // dismisses it or a newer result replaces it.
  useEffect(() => {
    if (notice?.tone !== "success") return undefined;
    const timer = window.setTimeout(() => setNotice((current) => (current === notice ? null : current)), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onResourcesChanged = () => { void refreshResources(); };
    window.addEventListener("rora:resource-changed", onResourcesChanged);
    return () => window.removeEventListener("rora:resource-changed", onResourcesChanged);
  }, [refreshResources]);

  // One truthful description per asynchronous dependency, derived rather than
  // guessed from an emptiness check.
  const dependencies = useMemo(() => ({
    runtime: readerDependencyState({ loading, loaded: loaded.runtime, error, count: runtime ? 1 : 0 }),
    works: readerDependencyState({ loading, loaded: loaded.works, error: worksError, count: works.length }),
    archived: readerDependencyState({ loading, loaded: loaded.archived, error: worksError, count: archivedWorks.length }),
    resources: readerDependencyState({ loading, loaded: loaded.resources, error: resourcesError, count: resources.length }),
  }), [archivedWorks.length, error, loaded, loading, resources.length, resourcesError, runtime, works.length, worksError]);

  return {
    server: {
      runtime, works, archivedWorks, resources, loading, paging, nextCursor,
      archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
      error, worksError, resourcesError, dependencies, online,
    },
    semantic: { capabilities, topicPresets, setupTasks },
    presentation: {
      nav, activeWork, compose, draft, dirty, draftError, pending, discard, confirmAction,
      identityEditor, setupVisible, textNote, toast, notice,
    },
    actions: {
      load, loadMore, loadMoreArchived, loadMoreResources, retryWorks, retryResources, retryAll,
      setSection, setTopic, openWork, closeWork, beginCompose, closeCompose,
      setDraft, saveDraft, featureWork, requestArchive, requestRestore,
      confirmDiscard, cancelDiscard, acceptConfirm, cancelConfirm: () => setConfirmAction(null),
      setIdentityEditor, openIdentityEditor, saveIdentity,
      setSetupVisible, activateSetupTask, refreshResources, openAddReference, shareArchive, shareWork,
      openResource, closeTextNote: () => setTextNote(null), showToast,
      raiseNotice, clearNotice, clearError: () => setError(""),
    },
  };
}

import { recipeWorkShareTarget } from "../recipeShare.js";
import useRecipeShareGuard from "../useRecipeShareGuard.js";
import { trustedShareUrl } from "../../../platform/sharePolicy.js";
import useResourceImageViewer from "../../../components/media/useResourceImageViewer.js";
import useBackgroundRefresh from '../../../components/discussion/useBackgroundRefresh.js';
import { visibleVerseEngagement } from '../../../main/engagement/visibleVerseEngagement.js';
import { unusableFileMessage } from '../../../platform/mediaRefusal.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { describeAttachment, sameAttachmentSource } from '../../../main/messages/lib/mainAttachmentActions.js';
import { createReaderWorkFileStages, readerFileFailure, saveReaderEditWithFile } from './readerWorkFileStage.js';
import { useVerse } from '../../../verseContext.js';
import useRecipePanelReturn from '../../../commands/useRecipePanelReturn.js';
import useDismissLayer from '../../../platform/useDismissLayer.js';
import useReaderProfileReview from './useReaderProfileReview.js';
import { useContext } from 'react';
import { readerCreateFailure } from './readerCreateFailure.js';
import { curatorSaveOutcome } from './curatorSaveOutcome.js';
import { createReaderWork } from './readerCreateRequest.js';
import { AuthContext } from '../../../authContext.js';
import { recoveryStore, recoveryOwner } from '../../../platform/browserRecovery.js';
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
import { EDIT_OUTCOME, createResponseOutcome, editResponseOutcome } from "../../../main/contracts/editOutcome.js";
import { normalizeWork, normalizeWorks, slugifyTopic } from "./readerWork.js";
import { verseContentCache } from "../../../verses/verseContentCache.js";
import { packReaderDraft, unpackReaderDraft } from './readerDraftRecovery.js';
import {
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


// Mirrors READER_CURATOR_BOUNDS on the server. The client bound is a courtesy
// so an owner is told before they submit; the server remains the authority and
// rejects anything past it regardless of what the client allowed.
export const READER_CURATOR_LIMITS = Object.freeze({
  displayName: 80,
  bio: 400,
  links: 5,
  linkLabel: 48,
});

function errorMessage(err, fallback) {
  return readerErrorMessage(err, fallback);
}

function managedReaderAvatar(value) {
  if (!value?.resourceId || value.renditionKey !== "avatar.sq") return null;
  return { resourceId: String(value.resourceId), renditionKey: "avatar.sq" };
}

function viewerCanManageResources(viewer) {
  // Resource Core's canonical shape is `canManage`; older Reader fixtures and
  // transitional payloads used `viewerCanManage`. Read both, write neither.
  return viewer?.canManage === true || viewer?.viewerCanManage === true;
}

export default function useReaderRuntime({ verseId, verseType, manifest, emitIntent }) {
  const verse = useVerse();
  const accountId = useContext(AuthContext)?.user?.id;
  const draftCache = useMemo(() => {
    const owned = recoveryOwner(accountId), key = `draft:reader:1:${verseId}`;
    return {
      get() {
        const entry = owned() ? recoveryStore.get(accountId, key) : null;
        return entry ? { ...entry, draft: unpackReaderDraft(entry.draft) } : null;
      },
      set(_id, entry) {
        if (!owned()) return;
        const work = entry.compose?.work;
        const draft = { ...entry.draft, workFile: null };
        if (entry.draft?.workFile && !entry.draft?.workFileStage) draft.workFileNote = `Reselect ${entry.draft.workFile.name}. The file is no longer available after a restart.`;
        const saved = recoveryStore.put(accountId, key, { v: 1, compose: { ...entry.compose, work: work ? { id: work.id, updatedAt: work.updatedAt } : null }, draft: packReaderDraft(draft), baseline: '' }, draft.publishAttempt ? 'mutation' : 'draft');
        if (!saved) setDraftError('This draft cannot be saved on this device. Copy your text before leaving.');
        return saved;
      },
      delete(_id, { confirmed = false } = {}) {
        if (owned() && (confirmed || !recoveryStore.get(accountId, key)?.draft?.publishAttempt)) recoveryStore.remove(accountId, key);
      },
    };
  }, [accountId, verseId]);
  const generationRef = useRef({ verseId: null, value: null });
  if (generationRef.current.verseId !== String(verseId)) {
    generationRef.current = {
      verseId: String(verseId),
      value: createRecipeRuntimeGeneration(),
    };
  }
  const generation = generationRef.current.value;
  const captureShare = useRecipeShareGuard(`reader:${accountId}:${verseId}`);
  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  // Refinement list 02 (owner, 22 Nov 2026: "cache as much repetitive data"): an archive opened before in this app
  // session shows what it last read at once (verses/verseContentCache.js); its first read then runs quietly over it.
  const cacheKey = verseId ? `reader:${verseId}` : null;
  const [seed] = useState(() => (cacheKey ? verseContentCache.read("recipe", cacheKey) : undefined) || null);
  const [runtime, setRuntime] = useState(() => seed?.runtime || null);
  const [workListRequest, setWorkListRequest] = useState(0);
  const [works, setWorks] = useState(() => seed?.works || []);
  const [archivedWorks, setArchivedWorks] = useState(() => seed?.archivedWorks || []);
  const [savedWorks, setSavedWorks] = useState([]);
  const [nextCursor, setNextCursor] = useState(() => seed?.nextCursor || null);
  const [archivedCursor, setArchivedCursor] = useState(() => seed?.archivedCursor || null);
  const [archivedPaging, setArchivedPaging] = useState(false);
  const [resources, setResources] = useState(() => seed?.resources || []);
  const [resourceCursor, setResourceCursor] = useState(() => seed?.resourceCursor || null);
  const [resourcesPaging, setResourcesPaging] = useState(false);
  const [resourceCapabilities, setResourceCapabilities] = useState(() => seed?.resourceCapabilities || { canManageReferences: false });
  const [nav, setNav] = useState(() => parseReaderUrl(typeof window === "undefined" ? "" : window.location.search));
  const [activeWork, setActiveWork] = useState(null);
  const resourceImage = useResourceImageViewer(verseId, `${nav.section}:${activeWork?.id || ""}`);
  const [loading, setLoading] = useState(() => !seed);
  const [paging, setPaging] = useState(false);
  // Reader has three independent asynchronous dependencies. They fail
  // independently so one outage can never erase the archive identity or the
  // content that did arrive.
  const [error, setError] = useState("");
  const [worksError, setWorksError] = useState("");
  const [resourcesError, setResourcesError] = useState("");
  const [loaded, setLoaded] = useState(() => seed?.loaded || { runtime: false, works: false, resources: false, archived: false });
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState({});
  const [compose, setCompose] = useState(null);
  const [draft, setDraftState] = useState(null);
  const draftRef = useRef(null);
  const setDraft = useCallback(value => {
    const next = typeof value === 'function' ? value(draftRef.current) : value;
    draftRef.current = next; setDraftState(next);
  }, []);
  const [draftBaseline, setDraftBaseline] = useState("");
  const [draftError, setDraftError] = useState("");
  const [discard, setDiscard] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [identityEditor, setIdentityEditor] = useState(null);
  const [curatorEditor, setCuratorEditor] = useState(null);
  const [profileOverlay, setProfileOverlay] = useState(null);
  const visibleCountWorks = useRef(new Map());
  const signalReads = useRef(new Map());
  const trackCountVisibility = useCallback((token, workId, node) => {
    if (node) visibleCountWorks.current.set(token, { workId, node });
    else visibleCountWorks.current.delete(token);
  }, []);
  const discussion = { verseId, recipeKey: "reader", workId: activeWork?.id };
  const [textNote, setTextNote] = useState(null);
  const [toast, setToast] = useState("");
  const [setupVisible, setSetupVisible] = useState(true);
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

  const composeRef = useRef(compose);
  composeRef.current = compose;
  const fileStages = useMemo(() => {
    const session = nativeSessionBoundary.capture();
    const guard = () => {
      if (!mounted.current || !nativeSessionBoundary.current(session)
        || String(nativeSessionBoundary.account()) !== String(accountId)) throw Error('The saved file belongs to another session.');
    };
    return createReaderWorkFileStages({ http: axios, verseId, guard,
      persist: async stage => {
        guard();
        if (draftRef.current?.workFileStage?.operationId !== stage.operationId) throw Error('The file selection changed.');
        const next = { ...draftRef.current, workFileStage: stage };
        setDraft(next);
        if (!draftCache.set(String(verseId), { compose: composeRef.current, draft: next }) || !await recoveryStore.flush()) {
          throw Error('This device could not keep the file request. Nothing more was sent.');
        }
        guard();
      },
    });
  }, [accountId, draftCache, setDraft, verseId]);
  const fileGuard = useCallback(() => {
    if (!mounted.current || !recoveryOwner(accountId)()) throw Error('Saving was interrupted. Your draft is kept.');
  }, [accountId]);
  const markFileError = useCallback((err, id) => {
    if (draftRef.current?.workFileStage?.operationId !== id) return;
    const failure = readerFileFailure(err);
    // A rolled-back or temporarily unavailable stage route keeps the local
    // selection quietly. Publish checks status again; never use a public upload
    // fallback or interpret a missing route as a proven-absent operation.
    setDraft(current => ({ ...current, workFileError: failure?.message || 'The file upload is not confirmed. Retry Publish or remove the file.',
      workFileRefusal: failure?.code || null, workFileNote: '' }));
  }, [setDraft]);
  const updateDraft = useCallback(async next => {
    if (inFlight.current.has('save') || inFlight.current.has('file-change')) return;
    const current = draftRef.current;
    if (current?.publishAttempt) return;
    const changedFile = next.workFile !== current?.workFile || (current?.workFileStage && next.workFileStage === null);
    if (!changedFile) { setDraft(next); return; }
    inFlight.current.add('file-change');
    setPending(value => ({ ...value, save: true }));
    try {
      let stage = current?.workFileStage;
      const resume = next.workFile && !current.workFile && stage?.source && !current.workFileRefusal
        && sameAttachmentSource(stage.source, await describeAttachment(next.workFile));
      fileGuard();
      if (stage && !resume) {
        const removed = await fileStages.discard(stage);
        if (removed.state === 'consumed') throw Error('This file belongs to a saved work. Check publication first.');
        stage = null;
      }
      next = { ...next, workFileStage: next.workFile ? (stage || { operationId: crypto.randomUUID() }) : null,
        workFileRefusal: null, workFileError: '' };
      setDraft(next);
    } catch (err) { setDraftError(err.message || 'The file could not be changed. Your draft is kept.'); }
    finally { inFlight.current.delete('file-change'); setPending(value => ({ ...value, save: false })); }
  }, [fileGuard, fileStages, setDraft]);
  // Pick starts private staging while composing. Restored drafts read status
  // without the original File. Save shares the same single flight.
  useEffect(() => {
    const current = draftRef.current;
    if (!compose || !current?.workFileStage || current.publishAttempt || current.workFileRefusal) return;
    void fileStages.prepare(current.workFileStage, current.workFile).catch(err => markFileError(err, current.workFileStage.operationId));
  }, [compose, draft?.workFileStage?.operationId, draft?.workFile, fileStages, markFileError]);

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
      canEditCuratorProfile: runtime?.capabilities?.canEditCuratorProfile === true,
    canEditNotes: runtime?.capabilities?.canEditNotes === true,
    canEditFavourites: runtime?.capabilities?.canEditFavourites === true,
    canEditOwnProfile: runtime?.capabilities?.canEditOwnProfile === true,
    canManageReferences: resourceCapabilities.canManageReferences === true,
    canShare: runtime?.capabilities?.canShare === true,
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

  const { panelOrigin, rememberPanel, returnToPanel, completeToContent } = useRecipePanelReturn({ verseId, emitIntent,
    refreshRecipeState: verse.refreshRecipeState, editorOpen: Boolean(compose || identityEditor || curatorEditor) });

  const requestTransition = useCallback((run, reason = "Leave the editor?") => {
    if (!dirty) { run(); return true; }
    setDiscard({ reason, run });
    return false;
  }, [dirty]);

  const confirmDiscard = useCallback(async () => {
    if (inFlight.current.has('save') || inFlight.current.has('file-change')) return;
    const current = draftRef.current;
    if (current?.publishAttempt) { setDiscard(null); setDraftError('Check the saved publication before discarding this draft.'); return; }
    inFlight.current.add('file-change');
    try {
      if (current?.workFileStage) {
        const result = await fileStages.discard(current.workFileStage);
        if (result.state === 'consumed') { setDiscard(null); setDraftError('This file belongs to a saved work. Check publication first.'); return; }
      }
    } catch (err) { setDraftError(err.message); setDiscard(null); return; }
    finally { inFlight.current.delete('file-change'); }
    const run = discard?.run;
    setDiscard(null);
    draftCache.delete(String(verseId));
    setCompose(null);
    setDraft(null);
    setDraftBaseline("");
    setDraftError("");
    if (typeof run === "function") run();
  }, [discard?.run, draftCache, fileStages, setDraft, verseId]);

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
      setResourceCapabilities({ canManageReferences: viewerCanManageResources(output?.viewer) });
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

  // Release 2.2.19k (owner, H1/H2): `quiet` is a refresh over an archive already on screen (a pull, a finished
  // screening). It shows no loading state and raises no error banner: what is shown stays, and a failed runtime or
  // works read is thrown to the caller (the pull says so in a toast). A lost access still ends in the access state.
  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!verseId) return;
    const ticket = requestRef.current.begin();
    const { controller } = ticket;
    let quietFailure = null;
    if (!quiet) {
      setLoading(true);
      // Each dependency clears only its own failure; known content survives until
      // its own replacement arrives.
      setError("");
      setWorksError("");
      setResourcesError("");
    }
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
      if (quiet) quietFailure = runtimeSettled.reason;
      else setError(errorMessage(runtimeSettled.reason, "This archive could not be opened."));
      if ([401, 403, 404].includes(runtimeSettled.reason?.response?.status)) {
        // A definitive access loss wins over concurrent, possibly stale reads.
        // Local drafts/operation evidence remain preserved outside this view.
        if (quiet) setError(errorMessage(runtimeSettled.reason, "This archive could not be opened."));
        setRuntime(null); setActiveWork(null); setWorks([]); setArchivedWorks([]); setSavedWorks([]); setResources([]);
        setLoaded({ runtime: false, works: false, resources: false, archived: false });
        setLoading(false);
        if (quiet) throw runtimeSettled.reason;
        return;
      }
    }

    let nextWorks = [];
    if (worksSettled.status === "fulfilled") {
      nextWorks = normalizeWorks(worksSettled.value.data?.works || []);
      setWorks(nextWorks);
      setNextCursor(worksSettled.value.data?.nextCursor || null);
      setLoaded((value) => ({ ...value, works: true }));
    } else if (worksSettled.reason?.code !== "ERR_CANCELED") {
      if (quiet) quietFailure ||= worksSettled.reason;
      else setWorksError(errorMessage(worksSettled.reason, "The works index could not be loaded."));
    }

    if (resourceSettled.status === "fulfilled") {
      const output = resourceSettled.value;
      setResources(Array.isArray(output?.resources) ? output.resources : []);
      setResourceCursor(output?.nextCursor || null);
      setResourceCapabilities({ canManageReferences: viewerCanManageResources(output?.viewer) });
      setLoaded((value) => ({ ...value, resources: true }));
    } else if (resourceSettled.reason?.code !== "ERR_CANCELED" && !quiet) {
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
        if (archivedError?.code !== "ERR_CANCELED" && mounted.current && !quiet) {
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
    if (quiet && quietFailure) throw quietFailure;
  }, [applyUrl, fetchWork, raiseNotice, resourceClient, verseId]);

  const seeded = useRef(seed);
  useEffect(() => {
    mounted.current = true;
    if (seeded.current) load({ quiet: true }).catch(() => {}).finally(() => { seeded.current = null; });
    else void load();
    return () => {
      mounted.current = false;
      requestRef.current.abort();
      window.clearTimeout(toastTimer.current);
      if (draft && dirty) draftCache.set(String(verseId), { compose, draft, baseline: draftBaseline });
    };
    // The runtime generation is intentionally keyed only by the exact Verse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verseId]);

  // What this visit shows, for the next one (up to 240 works; the saved list is read when it opens).
  useEffect(() => {
    if (!cacheKey || loading || !loaded.runtime || !runtime || works.length > 240) return;
    verseContentCache.write("recipe", cacheKey, { runtime, works, nextCursor, archivedWorks, archivedCursor, resources,
      resourceCursor, resourceCapabilities, loaded });
  }, [archivedCursor, archivedWorks, cacheKey, loaded, loading, nextCursor, resourceCapabilities, resourceCursor, resources, runtime, works]);
  useEffect(() => { if (cacheKey && !loading && !runtime && error) verseContentCache.forget("recipe", cacheKey); }, [cacheKey, error, loading, runtime]);

  useEffect(() => {
    const cached = draftCache.get(String(verseId));
    if (cached?.v === 1) {
      setCompose(cached.compose);
      setDraft(cached.draft);
      setDraftBaseline(cached.baseline);
    }
  }, [draftCache, setDraft, verseId]);

  useEffect(() => {
    if (draft && dirty) draftCache.set(String(verseId), { compose, draft, baseline: draftBaseline });
  }, [compose, dirty, draft, draftBaseline, draftCache, verseId]);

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
    draftCache.delete(String(verseId));
    setCompose(null);
    setActiveWork(work);
    applyUrl({ section: nav.section, topic: nav.topic, workId: work?.id });
  }, "Discard this draft and open another work?"), [applyUrl, draftCache, nav.section, nav.topic, requestTransition, verseId]);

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
    const retained = draftCache.get(String(verseId));
    if (retained?.draft?.publishAttempt) {
      setCompose(retained.compose); setDraft(retained.draft); setDraftBaseline("");
      setDraftError("Check the previous publication before starting another work.");
      return false;
    }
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
  }, [capabilities.canManageWorks, compose, dirty, draftCache, requestTransition, setDraft, verseId]);

  const closeCompose = useCallback(() => requestTransition(() => {
    setCompose(null); setDraft(null); setDraftBaseline(""); setDraftError("");
    draftCache.delete(String(verseId));
  }), [draftCache, requestTransition, setDraft, verseId]);

  // Native Back uses the composer's existing draft guard, just like Cancel.
  // Keep the layer while a save is pending so Back cannot leave the Verse.
  useDismissLayer(Boolean(compose), () => { if (!pending.save) closeCompose(); });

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

  const refreshShareProjection = useCallback((work) => {
    if (!work?.id) return;
    const live = captureShare();
    if (!live()) return;
    void fetchWork(work.id).then(current => {
      if (!live() || current?.id !== work.id || current.updatedAt !== work.updatedAt) return;
      const apply = item => item?.id === work.id && item.updatedAt === work.updatedAt
        ? { ...item, capabilities: current.capabilities, share: current.share } : item;
      setWorks(items => items.map(apply));
      setArchivedWorks(items => items.map(apply));
      setSavedWorks(items => items.map(apply));
      setActiveWork(apply);
    }).catch(() => { /* Accepted content stays visible; sharing remains unavailable. */ });
  }, [captureShare, fetchWork]);

  const saveDraft = useCallback(async () => {
    if (!compose || !draft || pending.save || inFlight.current.has("save") || inFlight.current.has("file-change")) return;
    if (!online) { setDraftError("You are offline. Your draft is still here."); return; }
    if (draft.workFileRefusal) { setDraftError(unusableFileMessage(draft.workFileRefusal)); return; }
    const title = String(draft.title || "").trim().slice(0, 200);
    if (!title) { setDraftError("A title is required."); return; }
    inFlight.current.add("save");
    setPending((value) => ({ ...value, save: true }));
    setDraftError("");
    let effectiveDraft = draft;
    let stagedFile = null;
    let createSent = false;
    try {
      if (effectiveDraft.workFileStage && !effectiveDraft.publishAttempt?.postId) {
        stagedFile = await fileStages.prepare(effectiveDraft.workFileStage, effectiveDraft.workFile, { retry: true });
        fileGuard();
        effectiveDraft = { ...effectiveDraft, workFileStage: stagedFile };
        if (stagedFile.state === 'consumed') {
          const saved = await fetchWork(stagedFile.workId); fileGuard();
          if (!saved) throw Error('The saved work is not available. Your draft is kept.');
          setWorks(current => mergeReaderPages([saved], current));
          completeToContent();
          setCompose(null); setDraft(null); setDraftBaseline('');
          draftCache.delete(String(verseId), { confirmed: true });
          setActiveWork(saved); applyUrl({ section: 'archive', topic: nav.topic, workId: saved.id }, { replace: true });
          raiseNotice('Publication confirmed.', 'success'); return;
        }
      } else if (effectiveDraft.workFile && !effectiveDraft.workFileStage) {
        const stage = { operationId: crypto.randomUUID() };
        effectiveDraft = { ...effectiveDraft, workFileStage: stage }; setDraft(effectiveDraft);
        stagedFile = await fileStages.prepare(stage, effectiveDraft.workFile, { retry: true });
        effectiveDraft = { ...effectiveDraft, workFileStage: stagedFile };
      }
      const resourceIds = [...new Set([...(effectiveDraft.resourceIds || []).map(String), ...(stagedFile?.file?.resourceId ? [stagedFile.file.resourceId] : [])])];
      if (resourceIds.length > 50) throw Error('Remove a reference before adding this file. Your draft is kept.');

      const topic = String(effectiveDraft.topic || "").trim().slice(0, 80);
      const reader = {
        title,
        excerpt: String(effectiveDraft.excerpt || "").trim().slice(0, 1200),
        topic,
        topicKey: topic ? slugifyTopic(topic) : "",
        sourceLabel: String(effectiveDraft.sourceLabel || "").trim().slice(0, 120),
        resourceIds,
      };
      let saved;
      let accepted = null;
      if (compose.mode === "edit") {
        const retryCoordinate = `edit:${compose.work.id}:${compose.work.updatedAt}:${draftFingerprint(effectiveDraft)}`;
        if (!mutationKeys.current.has(retryCoordinate)) mutationKeys.current.set(retryCoordinate, generateIdempotencyKey());
        const send = () => axios.patch(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(compose.work.id)}`, {
          expectedUpdatedAt: compose.work.updatedAt,
          idempotencyKey: mutationKeys.current.get(retryCoordinate),
          changes: {
            body: String(effectiveDraft.body || "").trim().slice(0, 250000),
            visibility: effectiveDraft.visibility,
            reader,
          },
        });
        const response = await saveReaderEditWithFile({ send, stage: stagedFile, stages: fileStages, guard: fileGuard });
        saved = normalizeWork(response.data?.work);
        // Accepted edits complete normally for their author (#286).
        accepted = editResponseOutcome(response.data);
        mutationKeys.current.delete(retryCoordinate);
        replaceWork(saved);
      } else {
        if (effectiveDraft.publishAttempt) {
          const attempt = effectiveDraft.publishAttempt;
          if (attempt.failure?.retryAfterAt > Date.now()) {
            setDraftError(`${attempt.failure.notice} Wait ${Math.ceil((attempt.failure.retryAfterAt - Date.now()) / 1000)} seconds before checking.`);
            return;
          }
          if (attempt.postId) {
            saved = await fetchWork(attempt.postId);
            accepted = attempt.outcome;
          } else {
            const status = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/works`, { params: { lifecycle: "active", limit: 48 } });
            // The current read projection does not expose the intake key.
            // A matching title is a clue for the owner, never a commit receipt.
            const matchingTitle = (status.data?.works || []).some(row => row?.reader?.title === attempt.meta.reader.title);
            setDraftError(`${attempt.failure?.notice || 'Publication is still unconfirmed.'}${matchingTitle ? " A work with this title is visible in the archive." : " No matching title appeared in this page of the archive."} Your original draft and request are kept; nothing was resent.`);
            return;
          }
        } else {
          const meta = {
            verseId, verseType, idempotencyKey: generateIdempotencyKey(),
            caption: String(effectiveDraft.body || "").trim().slice(0, 250000),
            visibility: effectiveDraft.visibility,
            hashtags: [], contentFamily: "text_only", layoutFamily: "column", focusMode: "reader",
            reader: { kind: "work", ...reader, discussionEnabled: effectiveDraft.discussionEnabled === true },
          };
          effectiveDraft = { ...effectiveDraft, publishAttempt: { meta } };
          setDraft(effectiveDraft);
          if (!draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline }) || !await recoveryStore.flush()) {
            effectiveDraft = { ...effectiveDraft, publishAttempt: null };
            setDraft(effectiveDraft);
            draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline });
            setDraftError("This device could not preserve the publication request. Nothing was sent. Keep this editor open.");
            return;
          }
          createSent = true;
          const response = await createReaderWork(axios, meta);
          // Every accepted work completes normally for its author (#286).
          accepted = createResponseOutcome(response.data);
          const id = response.data?.postId || response.data?.id || response.data?.post?.id;
          if (!id) throw new Error("Publication could not be confirmed.");
          effectiveDraft = { ...effectiveDraft, publishAttempt: { meta, postId: id, outcome: accepted } };
          setDraft(effectiveDraft);
          draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline });
          saved = await fetchWork(id);
        }
        if (saved) setWorks((current) => mergeReaderPages([saved], current));
      }
      if (saved) completeToContent();
      setCompose(null); setDraft(null); setDraftBaseline("");
      draftCache.delete(String(verseId), { confirmed: true });
      if (saved) {
        setActiveWork(saved);
        applyUrl({ section: "archive", topic: nav.topic, workId: saved.id }, { replace: true });
      }
      if (compose.mode === "edit" && saved) refreshShareProjection(saved);
      raiseNotice(compose.mode === "edit" ? "Changes saved." : accepted?.outcome === "recovered" ? "Publication confirmed." : "Work published.", "success");
    } catch (err) {
      const fileFailure = readerFileFailure(err);
      const failure = fileFailure ? { editable: true, notice: fileFailure.message } : createSent ? readerCreateFailure(err) : null;
      if (fileFailure) {
        effectiveDraft = { ...effectiveDraft, workFileRefusal: fileFailure.code, workFileError: fileFailure.message, workFileNote: '' };
        setDraft(effectiveDraft);
        draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline });
      }
      // A typed pre-commit rejection permits editing. Ambiguity keeps the
      // exact request; a later click checks, never blindly republishes it.
      if (createSent && effectiveDraft.publishAttempt && !effectiveDraft.publishAttempt.postId
        && (failure ? failure.editable : [400, 401, 403, 404, 413, 422, 429].includes(err?.response?.status))) {
        effectiveDraft = { ...effectiveDraft, publishAttempt: null };
        setDraft(effectiveDraft);
        draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline });
      } else if (failure && effectiveDraft.publishAttempt) {
        effectiveDraft = { ...effectiveDraft, publishAttempt: { ...effectiveDraft.publishAttempt, failure } };
        setDraft(effectiveDraft);
        draftCache.set(String(verseId), { compose, draft: effectiveDraft, baseline: draftBaseline });
      }
      // Rejection, conflict, and dependency failure all keep the draft.
      const fileSaveUnavailable = !createSent && !stagedFile && effectiveDraft.workFileStage && err?.response;
      setDraftError(failure?.notice || (fileSaveUnavailable ? 'The file could not be saved. Your draft is kept. Try again.' : err.message)
        || errorMessage(err, "This work could not be saved. Your draft was kept."));
    } finally {
      inFlight.current.delete("save");
      if (mounted.current) setPending((value) => ({ ...value, save: false }));
    }
  }, [applyUrl, compose, draft, draftBaseline, draftCache, fetchWork, nav.topic, online, pending.save, raiseNotice, replaceWork, fileGuard, fileStages, setDraft, verseId, verseType, completeToContent, refreshShareProjection]);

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
        refreshShareProjection(saved);
        raiseNotice("Work restored to the published archive.", "success");
      } else {
        replaceWork(saved);
        refreshShareProjection(saved);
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
  }, [activeWork?.id, capabilities.canManageWorks, closeWork, load, online, pending, raiseNotice, replaceWork, verseId, refreshShareProjection]);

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
  const deleteWork = useCallback(async (work) => {
    if (!work || !capabilities.canManageWorks) return;
    const pendingKey = `${work.id}:delete`;
    if (pending[pendingKey] || inFlight.current.has(pendingKey)) return;
    if (!online) { raiseNotice("You are offline. This deletion was not sent."); return; }
    inFlight.current.add(pendingKey);
    setPending((value) => ({ ...value, [pendingKey]: true }));
    setNotice(null);
    try {
      await axios.delete(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(work.id)}`, {
        data: { expectedUpdatedAt: work.updatedAt },
      });
      setWorks((current) => current.filter((item) => item.id !== work.id));
      setArchivedWorks((current) => current.filter((item) => item.id !== work.id));
      setSavedWorks((current) => current.filter((item) => item.id !== work.id));
      if (activeWork?.id === work.id) closeWork();
      raiseNotice("Work permanently deleted.", "success");
    } catch (err) {
      raiseNotice(errorMessage(err, "This work could not be deleted."));
      if (Number(err?.response?.status) === 409) void load();
    } finally {
      inFlight.current.delete(pendingKey);
      if (mounted.current) setPending((value) => ({ ...value, [pendingKey]: false }));
    }
  }, [activeWork?.id, capabilities.canManageWorks, closeWork, load, online, pending, raiseNotice, verseId]);
  const requestDelete = useCallback((work) => setConfirmAction({
    title: `Delete “${work.title}” permanently?`,
    message: "This removes the work, its discussion, saves, and activity. It cannot be restored.",
    confirmLabel: "Delete permanently",
    danger: true,
    run: () => deleteWork(work),
  }), [deleteWork]);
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

  // Release 2.2.19k (owner, H2): re-read the works still being checked and put each back where it is, so a finished
  // screening shows without reloading the archive. An older read never replaces a newer copy, and a work that is gone
  // leaves the lists (an open one stays open until its reader leaves it). Other failures are quiet; the watch retries.
  const recheckWorks = useCallback(async (ids) => {
    for (const id of ids || []) {
      let fresh = null;
      try {
        fresh = await fetchWork(id);
      } catch (err) {
        if ([404, 410].includes(err?.response?.status) && mounted.current) {
          const keep = (item) => item?.id !== String(id);
          setWorks((current) => current.filter(keep));
          setArchivedWorks((current) => current.filter(keep));
          setSavedWorks((current) => current.filter(keep));
        }
        continue;
      }
      if (!mounted.current || fresh?.id !== String(id)) continue;
      const newer = (item) => (item?.id === fresh.id
        && !(item.updatedAt && fresh.updatedAt && String(item.updatedAt) > String(fresh.updatedAt)) ? fresh : item);
      setWorks((current) => current.map(newer));
      setArchivedWorks((current) => current.map(newer));
      setSavedWorks((current) => current.map(newer));
      setActiveWork(newer);
    }
  }, [fetchWork]);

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
    const live = captureShare();
    if (!live()) return false;
    const url = capabilities.canShare === true ? trustedShareUrl(runtime?.share?.archiveUrl) : null;
    if (!url) { raiseNotice("The archive link is unavailable. Try again after the archive updates."); return false; }
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: runtime?.identity?.title || "Reader archive", url });
        if (!live()) return false;
        showToast("Archive shared");
      } else {
        await navigator.clipboard.writeText(url);
        if (!live()) return false;
        showToast("Archive link copied");
      }
      if (capabilities.canManageWorks) {
        try {
          await axios.post(`/verses/${encodeURIComponent(verseId)}/setupTasks/share-reader/done`, {});
          const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/runtime`);
          if (live()) setRuntime(response.data?.runtime || response.data);
        } catch { if (live()) raiseNotice("The link was shared, but setup progress could not be confirmed.", "review"); }
      }
      return true;
    } catch (err) {
      if (!live() || err?.name === "AbortError") return false;
      raiseNotice("The archive link could not be shared. Try again.");
      return false;
    }
  }, [captureShare, capabilities.canShare, capabilities.canManageWorks, raiseNotice, runtime?.identity?.title, runtime?.share?.archiveUrl, showToast, verseId]);

  const shareWork = useCallback((work) => {
    if (!captureShare()()) return;
    const target = recipeWorkShareTarget(work);
    if (!target) { raiseNotice("This work cannot be shared right now."); return; }
    emitIntent?.({ type: "SHARE_POST", from: "ReaderRuntimeModel", payload: {
      postId: target.id, canonicalUrl: target.url, post: work.rawPost, verseType, recipeKey: "reader", title: work.title, text: work.excerpt,
    } });
  }, [captureShare, emitIntent, raiseNotice, verseType]);

  const openResourceImage = resourceImage.open;
  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = String(resource.resource_type || resource.resourceType || "file").toLowerCase();
    if (type === "image") { openResourceImage(resource); return; }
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
  }, [resourceClient, showToast, verseId, openResourceImage]);

  const openIdentityEditor = useCallback(() => {
    if (!capabilities.canEditArchiveIdentity) return;
    setIdentityEditor({
      title: runtime?.identity?.title || "",
      description: runtime?.identity?.description || "",
      notes: (runtime?.identity?.notes || []).map((note) => ({ id: note.id, text: note.text })),
      error: "", busy: false,
    });
  }, [capabilities.canEditArchiveIdentity, runtime]);

  const closeIdentityEditor = useCallback(() => {
    if (!identityEditor || identityEditor.busy) return;
    const current = runtime?.identity || {};
    const dirtyIdentity = identityEditor.title !== (current.title || "")
      || identityEditor.description !== (current.description || "")
      || JSON.stringify(identityEditor.notes) !== JSON.stringify((current.notes || []).map(({ id, text }) => ({ id, text })));
    if (!dirtyIdentity) { setIdentityEditor(null); return; }
    setConfirmAction({ title: "Leave archive identity?", message: "Unsaved changes will be discarded. Changes already saved are kept.",
      confirmLabel: "Discard unsaved changes", run: () => setIdentityEditor(null) });
  }, [identityEditor, runtime?.identity]);

  // Edit archive identity writes the ARCHIVE DISPLAY NAME and the archive
  // description — never `name`. The official Verse name is canonical Verse
  // identity and stays with the Command/Verse identity path, so renaming the
  // archive can no longer rename the Verse (owner direction §3.3).
  const saveIdentity = useCallback(async () => {
    if (!identityEditor || identityEditor.busy) return;
    const title = String(identityEditor.title || "").trim().slice(0, 120);
    const description = String(identityEditor.description || "").trim().slice(0, 300);
    if (!title) { setIdentityEditor((value) => ({ ...value, error: "An archive display name is required." })); return; }
    setIdentityEditor((value) => ({ ...value, busy: true, error: "" }));
    const config = { displayName: title, description };
    const notes = (identityEditor.notes || []).map(note => ({ id: note.id || null, text: String(note.text || "").trim() })).filter(note => note.text);
    const configSignature = JSON.stringify(config);
    const notesSignature = JSON.stringify(notes);
    if (identityKey.current?.signature !== configSignature) identityKey.current = { signature: configSignature, key: generateIdempotencyKey() };
    const [configResult, notesResult] = await Promise.allSettled([
      identityEditor.savedConfig === configSignature ? Promise.resolve(null) : structuredConfigRoutesEnabled()
        ? submitOwnerConfigMutation({ verseId, operations: [{ key: "reader", value: config }], idempotencyKey: identityKey.current.key })
        : axios.patch(`/verses/${encodeURIComponent(verseId)}/admin/config`, { builder_config: { reader: config }, idempotencyKey: identityKey.current.key }),
      identityEditor.savedNotes === notesSignature ? Promise.resolve(null) : axios.put(`/verses/${encodeURIComponent(verseId)}/reader/notes`, { notes }),
    ]);
    const configSaved = configResult.status === "fulfilled";
    const notesSaved = notesResult.status === "fulfilled";
    setRuntime(value => value ? { ...value, identity: { ...value.identity,
      ...(configSaved ? { title, description } : {}),
      ...(notesSaved && notesResult.value ? { notes: notesResult.value.data?.notes || notes } : {}),
    } } : value);
    if (configSaved && notesSaved) {
      identityKey.current = null;
      setIdentityEditor(null);
      raiseNotice("Archive identity saved.", "success");
    } else {
      const refusedNote = notesResult.status === "rejected" && notesResult.reason?.response?.status === 422
        && notesResult.reason?.response?.data?.code === "content_refused";
      const refusedId = refusedNote ? notesResult.reason.response.data.details?.noteId : null;
      const refusedIndex = refusedId ? notes.findIndex(note => note.id === refusedId) : -1;
      const configRefused = configResult.status === 'rejected' && configResult.reason?.response?.status >= 400 && configResult.reason?.response?.status < 500;
      const notesRefused = notesResult.status === 'rejected' && notesResult.reason?.response?.status >= 400 && notesResult.reason?.response?.status < 500;
      const configOutcome = configSaved ? 'Name and description saved.' : configRefused ? 'Name and description were not saved.' : 'Name and description could not be confirmed.';
      const message = refusedNote ? `${configOutcome} ${refusedIndex >= 0 ? `Note ${refusedIndex + 1}` : "A note"} was not accepted. No notes were saved; edit that note and try again.`
        : `${configOutcome} ${notesSaved ? 'Notes saved.' : notesRefused ? 'Notes were not saved.' : 'Notes could not be confirmed.'} Your edits are kept.`;
      setIdentityEditor(value => ({ ...value, busy: false, error: message,
        savedConfig: configSaved ? configSignature : value.savedConfig,
        savedNotes: notesSaved ? notesSignature : value.savedNotes,
      }));
    }
  }, [identityEditor, raiseNotice, verseId]);

  const uploadReaderAvatar = useCallback(async (file) => {
    if (!file) throw new Error("Choose an image to upload.");
    const body = new FormData();
    body.append("file", file);
    body.append("idempotencyKey", generateIdempotencyKey());
    const response = await axios.post(
      `/verses/${encodeURIComponent(verseId)}/reader/profile/media`,
      body,
    );
    const descriptor = response.data?.descriptor;
    if (!managedReaderAvatar(descriptor)) throw new Error("The uploaded profile image was unavailable.");
    return descriptor;
  }, [verseId]);

  const discardReaderAvatar = useCallback(async (resourceId) => {
    const id = String(resourceId || "").trim();
    if (!id) return;
    try {
      await axios.delete(`/verses/${encodeURIComponent(verseId)}/reader/profile/media/${encodeURIComponent(id)}`);
    } catch {
      // Best-effort cleanup only. The upload remains staged and can be retried
      // later without changing authoritative profile data.
    }
  }, [verseId]);

  // ── Curator profile (identity + bio + links) ────────────────────────────
  // Profile CONTENT on the owner's own Verse-scoped subaccount, with its own
  // authority and its own editor. Deliberately not folded into archive identity
  // even though the two actions sit near each other in the UI.
  const openCuratorEditor = useCallback(() => {
    if (!capabilities.canEditCuratorProfile) return;
    const current = runtime?.identity?.curator || {};
    setCuratorEditor({
      displayName: String(current.displayName || ""),
      avatar: current.avatar || null,
      avatarChanged: false,
      stagedAvatarResourceId: null,
      avatarBusy: false,
      bio: String(current.bio || ""),
      links: (Array.isArray(current.links) ? current.links : []).map((link) => ({
        label: String(link?.label || ""), url: String(link?.url || ""),
      })),
      favouriteWorkIds: Array.isArray(current.favouriteWorkIds) ? [...current.favouriteWorkIds] : [],
      error: "", busy: false,
    });
  }, [capabilities.canEditCuratorProfile, runtime]);

  const closeCuratorEditor = useCallback(() => {
    if (!curatorEditor || curatorEditor.busy || curatorEditor.avatarBusy) return;
    const finish = () => {
      setCuratorEditor(null);
      // A successful profile half finalized the avatar; never discard it
      // merely because the separate favourites half failed.
      if (curatorEditor.stagedAvatarResourceId) void discardReaderAvatar(curatorEditor.stagedAvatarResourceId);
    };
    const current = runtime?.identity?.curator || {};
    const changed = curatorEditor.avatarChanged || ["displayName", "bio"].some(key => curatorEditor[key] !== (current[key] || ""))
      || ["links", "favouriteWorkIds"].some(key => JSON.stringify(curatorEditor[key] || []) !== JSON.stringify(current[key] || []));
    if (!changed) { finish(); return; }
    setConfirmAction({ title: "Leave curator profile?", message: "Unsaved changes will be discarded. Changes already saved are kept.",
      confirmLabel: "Discard unsaved changes", run: finish });
  }, [curatorEditor, discardReaderAvatar, runtime?.identity?.curator]);

  const selectCuratorAvatar = useCallback(async (file) => {
    if (!curatorEditor || curatorEditor.avatarBusy || curatorEditor.busy) return;
    const priorStaged = curatorEditor.stagedAvatarResourceId;
    setCuratorEditor((value) => value ? { ...value, avatarBusy: true, error: "" } : value);
    try {
      const avatar = await uploadReaderAvatar(file);
      if (priorStaged && priorStaged !== avatar.resourceId) void discardReaderAvatar(priorStaged);
      setCuratorEditor((value) => value ? {
        ...value,
        avatar,
        avatarChanged: true,
        stagedAvatarResourceId: avatar.resourceId,
        avatarBusy: false,
      } : value);
    } catch (err) {
      setCuratorEditor((value) => value ? {
        ...value,
        avatarBusy: false,
        error: errorMessage(err, "Could not upload that profile picture."),
      } : value);
    }
  }, [curatorEditor, discardReaderAvatar, uploadReaderAvatar]);

  const removeCuratorAvatar = useCallback(() => {
    const staged = curatorEditor?.stagedAvatarResourceId;
    setCuratorEditor((value) => value ? {
      ...value,
      avatar: null,
      avatarChanged: true,
      stagedAvatarResourceId: null,
      error: "",
    } : value);
    if (staged) void discardReaderAvatar(staged);
  }, [curatorEditor?.stagedAvatarResourceId, discardReaderAvatar]);

  const saveCuratorProfile = useCallback(async () => {
    if (!curatorEditor || curatorEditor.busy || inFlight.current.has('curator')) return;
    const displayName = String(curatorEditor.displayName || "").trim();
    if (!displayName || displayName.length > READER_CURATOR_LIMITS.displayName) {
      setCuratorEditor((value) => ({ ...value, error: "A shorter display name is required." }));
      return;
    }
    const bio = String(curatorEditor.bio || "").trim();
    if (bio.length > READER_CURATOR_LIMITS.bio) {
      setCuratorEditor((value) => ({ ...value, error: `Keep the biography under ${READER_CURATOR_LIMITS.bio} characters.` }));
      return;
    }
    // An entry with a label but no address is a half-filled row, not an
    // instruction to drop it silently.
    const rows = (curatorEditor.links || []).filter((link) =>
      String(link?.label || "").trim() || String(link?.url || "").trim());
    if (rows.some((link) => !String(link.url || "").trim())) {
      setCuratorEditor((value) => ({ ...value, error: "Every link needs a web address." }));
      return;
    }
    if (rows.length > READER_CURATOR_LIMITS.links) {
      setCuratorEditor((value) => ({ ...value, error: `You can show up to ${READER_CURATOR_LIMITS.links} links.` }));
      return;
    }
    inFlight.current.add('curator');
    const owned = recoveryOwner(accountId);
    const startedGeneration = generationRef.current.value;
    const current = () => mounted.current && owned() && generationRef.current.value === startedGeneration;
    setCuratorEditor((value) => ({ ...value, busy: true, error: "", guidelinesPath: null }));
    try {
      const [response, favouritesResponse] = await Promise.allSettled([
        axios.patch(`/verses/${encodeURIComponent(verseId)}/reader/curator/me`, {
          displayName,
          bio,
          links: rows.map((link) => ({
            label: String(link.label || "").trim().slice(0, READER_CURATOR_LIMITS.linkLabel),
            url: String(link.url || "").trim(),
          })),
          ...(curatorEditor.avatarChanged
            ? { avatar: managedReaderAvatar(curatorEditor.avatar) }
            : {}),
        }),
        axios.put(`/verses/${encodeURIComponent(verseId)}/reader/curator/favourites`, {
          workIds: (curatorEditor.favouriteWorkIds || []).slice(0, 3),
        }),
      ]);
      if (!current()) return;
      const profileOutcome = curatorSaveOutcome(response, { kind: 'profile', subaccountId: runtime?.identity?.curator?.subaccountId });
      const favouritesOutcome = curatorSaveOutcome(favouritesResponse, { kind: 'favourites' });
      const profileSaved = profileOutcome.saved;
      const favouritesSaved = favouritesOutcome.saved;
      const curator = profileSaved ? profileOutcome.value : null;
      const favouriteWorkIds = favouritesSaved ? favouritesOutcome.value : null;
      if (curator) {

        setRuntime((value) => {
          if (!value) return value;
          const sameViewer = String(value.viewer?.subaccountId || "") === String(curator.subaccountId || "");
          return {
            ...value,
            identity: { ...value.identity, curator: { ...curator, favouriteWorkIds: favouriteWorkIds ?? value.identity?.curator?.favouriteWorkIds ?? [] } },
            ...(sameViewer ? { viewer: {
              ...value.viewer,
              displayName: curator.displayName,
              avatar: curator.avatar,
              bio: curator.bio,
              links: curator.links,
            } } : {}),
          };
        });
      }
      if (!curator && favouriteWorkIds) setRuntime(value => ({ ...value, identity: { ...value.identity,
        curator: { ...value.identity?.curator, favouriteWorkIds },
      } }));
      if (profileSaved && favouritesSaved) {
        setCuratorEditor(null);
        raiseNotice("Curator profile saved.", "success");
      } else {
        setCuratorEditor(value => ({ ...value, busy: false,
          ...(profileSaved ? { avatarChanged: false, stagedAvatarResourceId: null } : {}),
          error: `${profileOutcome.message} ${favouritesOutcome.message} Your edits are kept.`,
          guidelinesPath: profileOutcome.guidelinesPath || favouritesOutcome.guidelinesPath || null,
        }));
      }
    } catch (err) {
      if (!current()) return;
      setCuratorEditor((value) => ({
        ...value, busy: false, error: errorMessage(err, "Could not update the curator profile."),
      }));
    } finally {
      inFlight.current.delete('curator');
    }
  }, [curatorEditor, raiseNotice, verseId, accountId, runtime?.identity?.curator?.subaccountId]);

  const loadSavedWorks = useCallback(async () => {
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/saved`, { params: { limit: 48 } });
      if (mounted.current) setSavedWorks(normalizeWorks(response.data?.works || []));
    } catch (err) {
      if (mounted.current) raiseNotice(errorMessage(err, "Saved works could not be loaded."));
    }
  }, [raiseNotice, verseId]);

  useEffect(() => {
    if (nav.section === "saved") void loadSavedWorks();
  }, [loadSavedWorks, nav.section]);

  const toggleSave = useCallback(async (work) => {
    if (!work || inFlight.current.has(`save-work:${work.id}`)) return;
    const key = `save-work:${work.id}`;
    inFlight.current.add(key);
    setPending((value) => ({ ...value, [key]: true }));
    try {
      const nextSaved = !work.saved;
      await axios.put(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(work.id)}/save`, { saved: nextSaved });
      const patchSaved = (item) => item.id === work.id ? { ...item, saved: nextSaved } : item;
      setWorks((current) => current.map(patchSaved));
      setSavedWorks((current) => nextSaved
        ? mergeReaderPages([{ ...work, saved: true }], current)
        : current.filter((item) => item.id !== work.id));
      setActiveWork((current) => current?.id === work.id ? { ...current, saved: nextSaved } : current);
      showToast(nextSaved ? "Work saved" : "Work removed from saved");
    } catch (err) {
      raiseNotice(errorMessage(err, "That saved-work change could not be applied."));
    } finally {
      inFlight.current.delete(key);
      if (mounted.current) setPending((value) => ({ ...value, [key]: false }));
    }
  }, [raiseNotice, showToast, verseId]);

  const profileReview = useReaderProfileReview({ accountId, verseId, overlay: profileOverlay,
    setOverlay: setProfileOverlay, setRuntime, showToast });
  const openProfile = profileReview.open;
  const saveOpenProfile = profileReview.save;

  const editOpenProfile = useCallback(() => {
    setProfileOverlay((value) => value?.canEdit ? {
      ...value, editing: true,
      draft: profileReview.pending?.draft || {
        displayName: value.profile?.displayName || "",
        avatar: value.profile?.avatar || null,
        avatarChanged: false,
        stagedAvatarResourceId: null,
        avatarBusy: false,
        bio: value.profile?.bio || "",
        links: (value.profile?.links || []).map((link) => ({ ...link })),
      },
    } : value);
  }, [profileReview.pending]);

  const selectOpenProfileAvatar = useCallback(async (file) => {
    if (!profileOverlay?.editing || profileOverlay?.draft?.avatarBusy || profileOverlay.busy || profileReview.hasPending()) return;
    const priorStaged = profileOverlay.draft?.stagedAvatarResourceId;
    setProfileOverlay((value) => value?.editing ? {
      ...value,
      error: "",
      draft: { ...value.draft, avatarBusy: true },
    } : value);
    try {
      const avatar = await uploadReaderAvatar(file);
      if (priorStaged && priorStaged !== avatar.resourceId) void discardReaderAvatar(priorStaged);
      setProfileOverlay((value) => value?.editing ? {
        ...value,
        draft: {
          ...value.draft,
          avatar,
          avatarChanged: true,
          stagedAvatarResourceId: avatar.resourceId,
          avatarBusy: false,
        },
      } : value);
    } catch (err) {
      setProfileOverlay((value) => value?.editing ? {
        ...value,
        error: errorMessage(err, "Could not upload that profile picture."),
        draft: { ...value.draft, avatarBusy: false },
      } : value);
    }
  }, [discardReaderAvatar, profileOverlay, uploadReaderAvatar, profileReview]);

  const removeOpenProfileAvatar = useCallback(() => {
    if (profileOverlay?.busy || profileReview.hasPending()) return;
    const staged = profileOverlay?.draft?.stagedAvatarResourceId;
    setProfileOverlay((value) => value?.editing ? {
      ...value,
      error: "",
      draft: {
        ...value.draft,
        avatar: null,
        avatarChanged: true,
        stagedAvatarResourceId: null,
      },
    } : value);
    if (staged) void discardReaderAvatar(staged);
  }, [discardReaderAvatar, profileOverlay, profileReview]);

  const cancelOpenProfileEdit = () => {
    if (profileOverlay?.busy || profileOverlay?.draft?.avatarBusy) return;
    const staged = profileOverlay?.draft?.stagedAvatarResourceId;
    setProfileOverlay(value => value ? { ...value, editing: false, draft: null, error: '' } : value);
    if (staged && !profileReview.hasPending()) void discardReaderAvatar(staged);
  };

  const closeProfile = () => {
    if (profileOverlay?.busy || profileOverlay?.draft?.avatarBusy) return;
    const staged = profileOverlay?.draft?.stagedAvatarResourceId;
    profileReview.retire();
    setProfileOverlay(null);
    if (staged && !profileReview.hasPending()) void discardReaderAvatar(staged);
  };

  const openProfileSavedWork = useCallback(async (workId) => {
    const id = String(workId || "");
    if (!id) return;
    setProfileOverlay(null);
    const local = works.find((work) => work.id === id)
      || savedWorks.find((work) => work.id === id);
    if (local) {
      openWork(local);
      return;
    }
    try {
      const work = await fetchWork(id);
      openWork(work);
    } catch (err) {
      raiseNotice(errorMessage(err, "That saved work is unavailable."));
    }
  }, [fetchWork, openWork, raiseNotice, savedWorks, works]);


  useEffect(() => {
    if (!activeWork?.id || activeWork.archivedAt) return undefined;
    let stopped = false;
    const heartbeat = async () => {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const response = await axios.post(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(activeWork.id)}/presence`, {});
        const presence = response.data?.presence;
        if (presence && mounted.current) setActiveWork((current) => current?.id === activeWork.id ? { ...current, presence } : current);
      } catch { /* presence is supplementary; the work stays readable */ }
    };
    void heartbeat();
    const timer = window.setInterval(heartbeat, 25000);
    const onVisibility = () => { if (document.visibilityState === "visible") void heartbeat(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [activeWork?.archivedAt, activeWork?.id, verseId]);

  const signalOwner = useRef(null);
  const signalScope = `${accountId}:${verseId}`;
  if (signalOwner.current?.scope !== signalScope) signalOwner.current = { scope: signalScope };
  useEffect(() => {
    const owner = signalOwner.current; owner.active = true;
    return () => { owner.active = false; };
  }, [signalScope]);
  const refreshWorkSignal = useCallback(async (id) => {
    if (!id || document.visibilityState === 'hidden') return;
    const owner = signalOwner.current, owned = recoveryOwner(accountId), ticket = {};
    signalReads.current.set(id, ticket);
    try {
      const work = await fetchWork(id);
      if (!owned() || !owner.active || signalOwner.current !== owner || signalReads.current.get(id) !== ticket || document.visibilityState === 'hidden' || work?.id !== id) return;
      const total = work.rawPost?.discussion?.total;
      if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) return;
      const apply = current => current?.id === id
        ? { ...current, presence: work.presence ?? current.presence, discussion: { ...current.discussion, total } } : current;
      setWorks(current => current.map(apply));
      setArchivedWorks(current => current.map(apply));
      setSavedWorks(current => current.map(apply));
      setActiveWork(apply);
    } catch { /* Typed native read; failure retains totals, draft and authority. */ }
  }, [accountId, fetchWork]);
  discussion.onCountChange = () => { void refreshWorkSignal(activeWork?.id); };
  useBackgroundRefresh(async () => {
    const ids = [...new Set([...visibleCountWorks.current.values()]
      .filter(({ node }) => visibleVerseEngagement(node)).map(({ workId }) => workId))];
    // Existing native authority, bounded concurrency, all visible loaded pages.
    for (let index = 0; index < ids.length; index += 4) {
      await Promise.all(ids.slice(index, index + 4).map(refreshWorkSignal));
    }
  }, !activeWork && !compose && ['archive', 'saved', 'archived'].includes(nav.section));

  // The server observes all pages and durable completion, unlike this loaded
  // collection. An unavailable projection is not a false unfinished checklist.
  const setupTasks = Array.isArray(runtime?.setup) ? runtime.setup : [];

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
    actions: Object.fromEntries(Object.entries({
      "new-work": () => beginCompose(null),
      "feature-work": () => requestTransition(() => {
        setSection("archive");
        setWorkListRequest(value => value + 1);
      }),
      "open-references": () => setSection("references"),
      "add-reference": openAddReference,
      "edit-profile": openIdentityEditor,
      "edit-curator": () => { setSection("curator"); openCuratorEditor(); },
      "open-curator": () => setSection("curator"),
      "share-archive": () => { void shareArchive(); },
      "view-setup": () => emitIntent?.({ type: "OPEN_COMMAND_PANEL", from: "ReaderRuntimeModel", payload: { initialSection: "setup" } }),
    }).map(([action, run]) => [action, payload => { rememberPanel(payload, action); return run(payload); }])),
  }), [rememberPanel, requestTransition, beginCompose, emitIntent, generation, openAddReference, openCuratorEditor, openIdentityEditor, setSection, shareArchive, verseId]);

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
      runtime, works, archivedWorks, savedWorks, resources, loading, paging, nextCursor,
      archivedCursor, archivedPaging, resourceCursor, resourcesPaging,
      error, worksError, resourcesError, dependencies, online,
    },
    semantic: { capabilities, topicPresets, setupTasks },
    presentation: {
      nav, panelOrigin, workListRequest, activeWork, compose, draft, dirty, draftError, pending, discard, confirmAction,
      identityEditor, curatorEditor, profileOverlay, profileReview, discussion, setupVisible, textNote, toast, notice, resourceImage: resourceImage.viewerProps,
    },
    actions: {
      trackCountVisibility,
      returnToPanel,
      exitToMain: () => requestTransition(() => emitIntent?.({ type: "EXIT_VERSE", from: "ReaderFrame" }), "Discard this draft and exit the Verse?"),
      load, recheckWorks, loadMore, loadMoreArchived, loadMoreResources, retryWorks, retryResources, retryAll,
      setSection, setTopic, openWork, closeWork, beginCompose, closeCompose,
      setDraft: updateDraft, saveDraft, featureWork, requestArchive, requestRestore, requestDelete,
      confirmDiscard, cancelDiscard, acceptConfirm, cancelConfirm: () => setConfirmAction(null),
      setIdentityEditor, openIdentityEditor, closeIdentityEditor, saveIdentity,
      setCuratorEditor, openCuratorEditor, closeCuratorEditor, selectCuratorAvatar, removeCuratorAvatar, saveCuratorProfile,
      loadSavedWorks, toggleSave,
      openProfile, closeProfile, setProfileOverlay,
      editOpenProfile, selectOpenProfileAvatar, removeOpenProfileAvatar, cancelOpenProfileEdit,
      saveOpenProfile, checkProfileSave: profileReview.check, openProfileSavedWork,
      setSetupVisible, activateSetupTask, refreshResources, openAddReference, shareArchive, shareWork,
      openResource, closeTextNote: () => setTextNote(null), showToast,
      raiseNotice, clearNotice, clearError: () => setError(""),
    },
  };
}

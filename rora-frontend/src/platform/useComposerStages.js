import { useEffect, useRef, useState } from 'react';
import { unusableFileError, unusableFileMessage } from './mediaRefusal.js';
import { POSTING_REFUSED, POSTING_REMOVED, POSTING_UNAVAILABLE } from './postingJobs.js';
import { stageFailure } from './stageTransport.js';
import axios from '../axios.jsx';
import { recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createComposerStages, composerRecoveryError } from './composerStages.js';
import { authoredPosts } from '../verses/authoredPosts.js';
import { versePostingJobs } from './versePostingJobs.js';
import { versePublishedPosts } from './versePublishedPosts.js';

export const composerStages = createComposerStages({ store: recoveryStore, boundary: nativeSessionBoundary, http: axios });
export default function useComposerStages({ scope, target, files, enabled = true, draftSnapshot, onRecovered }) {
  const account = nativeSessionBoundary.account();
  const identity = JSON.stringify(target);
  const previous = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const view = useRef(null);
  const latestDraft = useRef(null); latestDraft.current = { draftSnapshot, onRecovered };
  const lastStatus = useRef(null);
  view.current = { account, scope, identity, enabled };
  const captureView = () => {
    const saved = view.current, generation = nativeSessionBoundary.capture();
    return () => mounted.current && nativeSessionBoundary.current(generation) && view.current
      && Object.keys(saved).every(key => saved[key] === view.current[key]);
  };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const retireDraft = async snapshot => {
    if (snapshot == null) return;
    const key = `draft:${scope}`;
    const saved = recoveryStore.get(account, key);
    if (saved != null && JSON.stringify(saved) === snapshot) {
      await recoveryStore.removeAndFlush(account, key);
    }
  };
  const recovered = async (result, onConfirmed) => {
    const current = captureView();
    const generation = nativeSessionBoundary.capture();
    const canonical = result.receipt?.data;
    // Published slots prove a committed create, but do not identify its post.
    // Keep the frozen journal/draft until the authoritative post receipt can
    // replace the local row. Never report Posted or permit a replacement here.
    if (!(canonical?.post?.id || canonical?.postId || canonical?.id)) throw composerRecoveryError();
    const terminal = ['removed', 'unavailable'].includes(canonical.postState);
    const canonicalPost = canonical?.post || (terminal || canonical?.operation?.state === 'committed_unavailable'
      ? { id: canonical.postId, moderation: { moderationState: 'removed', viewerVisibility: 'removed_notice' } } : null);
    const settled = (canonicalPost || canonical?.postId || canonical?.id) && authoredPosts.settle(
      { account, verseId: target.verseId }, result.operationId, canonicalPost || { id: canonical.postId || canonical.id });
    if (terminal) {
      if (current()) setRecovery(statusCopy({ ...result, state: 'media_refused', postState: canonical.postState }));
      // Keep both the receipt fence and the original draft. Try again may
      // check this outcome but cannot recreate a removed/deleted post.
      throw Object.assign(composerRecoveryError(), { postingOutcome: canonical.postState });
    }
    await composerStages.acknowledged(account, scope, target, result.operationId, result.receipt,
      settled?.subacc_id || canonical?.post?.verse_subaccount_id);
    if (!nativeSessionBoundary.current(generation)) return null;
    if (!settled && canonical?.operation?.state === 'committed' && canonical.post) {
      authoredPosts.rememberCanonical({ account, verseId: target.verseId, persona: canonical.operation.personaId }, canonical.post);
    }
    // Closing on Submit must not leave the acknowledged original as a fresh
    // draft. Only matching durable bytes are retired; newer edits survive.
    await retireDraft(result.draftSnapshot);
    if (!nativeSessionBoundary.current(generation)) return null;
    void versePublishedPosts.refresh();
    onConfirmed?.();
    if (!current()) return null;
    if (result.draftSnapshot != null && result.draftSnapshot === latestDraft.current.draftSnapshot) {
      latestDraft.current.onRecovered?.();
    }
    lastStatus.current = null;
    setRecovery(null);
    return { ...result.receipt, data: { ...result.receipt?.data, composerRecovered: true } };
  };
  const statusCopy = result => {
    lastStatus.current = result;
    if (result.state === 'upload_stored') return null;
    if (result.postState === 'removed') return `${POSTING_REMOVED} Your draft is kept.`;
    if (result.postState === 'unavailable') return `${POSTING_UNAVAILABLE} Your draft is kept.`;
    if (result.fileRefusal) return `${unusableFileMessage(result.fileRefusal)} Your draft is kept. Remove or replace the file to continue.`;
    if (result.state === 'media_refused') return `${POSTING_REFUSED} Your draft is kept.`;
    if (result.state?.startsWith('upload_')) return stageFailure(result.state === 'upload_absent').message;
    if (result.state === 'text_refused') return 'This post cannot be published. Your draft is kept.';
    if (result.state === 'text_expired') return 'This submission can no longer be checked. It may have been published. Your draft is kept.';
    if (result.state === 'published' && result.receiptUnavailable) return 'The earlier post was published, but its details are unavailable. Your draft is kept.';
    return result.state === 'published' ? 'The earlier post was published. Check again to return to the Verse.'
      : result.state === 'stored' ? 'The earlier post has not been confirmed. You can retry with the same files.'
        : result.state === 'expired' ? 'The earlier upload has expired. Your draft is kept; you can post it.'
          : result.state === 'none' ? null : composerRecoveryError().message;
  };
  const check = async () => {
    if (!enabled || running.current) return null;
    running.current = true;
    const current = captureView();
    try {
      const result = await composerStages.reconcile(account, scope, target);
      if (!current()) return null;
      if (result.state === 'published' && result.receipt) {
        const response = await recovered(result);
        return current() ? response : null;
      }
      if (result.state === 'expired') await composerStages.consumed(account, scope, target, result.operationId);
      if (!current()) return null;
      setRecovery(statusCopy(result));
      return null;
    } catch (error) { if (current() && !error.postingOutcome) setRecovery(composerRecoveryError().message); return null; }
    finally { running.current = false; }
  };
  // Pick/edit changes start the upload. No scanner state is presented to the
  // sender. Send awaits upload bookkeeping only, never the L2 verdict.
  useEffect(() => {
    const last = previous.current;
    if (last?.account === account && last.scope === scope && last.identity === identity && last.enabled === enabled
      && last.files.length === files.length && last.files.every((file, i) => file === files[i])) return;
    if (last?.account !== account || last?.scope !== scope || last?.identity !== identity) setRecovery(null);
    previous.current = { account, scope, identity, enabled, files };
    const current = captureView();
    if (enabled && files.length) void composerStages.select(account, scope, JSON.parse(identity), files)
      .then(result => { if (current()) setRecovery(statusCopy(result?.recovered ? result : { state: 'upload_stored' })); })
      .catch(async () => {
        if (!current()) return;
        const result = await composerStages.reconcile(account, scope, JSON.parse(identity)).catch(() => ({ state: 'unknown' }));
        if (current()) setRecovery(statusCopy(result.state === 'none' ? { state: 'upload_unknown' } : result));
      });
    else if (enabled && last?.account === account && last.scope === scope && last.identity === identity && last.files.length) {
      void composerStages.removeUnsubmitted(account, scope, JSON.parse(identity),
        () => previous.current?.account === account && previous.current.scope === scope
          && previous.current.identity === identity && previous.current.files.length === 0).then(async () => {
        if (!current()) return;
        const result = await composerStages.reconcile(account, scope, JSON.parse(identity));
        if (current()) setRecovery(statusCopy(result));
      }).catch(() => { if (current()) setRecovery(stageFailure().message); });
    }
    else if (enabled) void composerStages.reconcile(account, scope, JSON.parse(identity))
      .then(result => { if (current()) setRecovery(statusCopy(result)); }).catch(() => {});
  }, [account, scope, identity, files, enabled]);
  return {
    recovery, check,
    canSeparate: lastStatus.current?.textOnly !== true && lastStatus.current?.receiptUnavailable !== true,
    textRefused: lastStatus.current?.state === 'text_refused',
    mediaRefused: lastStatus.current?.state === 'media_refused',
    async editRefusedMedia() {
      if (!enabled || running.current || lastStatus.current?.state !== 'media_refused') return;
      running.current = true;
      const current = captureView();
      try {
        const result = await composerStages.editRefusedMedia(account, scope, target, lastStatus.current.operationId);
        if (!current()) return;
        versePostingJobs.dismiss(`${account}:${scope}:${result.operationId}`);
        const next = await composerStages.reconcile(account, scope, target);
        if (current()) setRecovery(statusCopy(next));
      } catch { if (current()) setRecovery(composerRecoveryError().message); }
      finally { running.current = false; }
    },
    async editRefusedText() {
      if (!enabled || running.current || lastStatus.current?.state !== 'text_refused') return;
      running.current = true;
      const current = captureView();
      try {
        const result = await composerStages.reconcile(account, scope, target);
        if (!current()) return;
        if (result.state === 'text_refused') {
          await composerStages.consumed(account, scope, target, result.operationId);
          if (current()) { lastStatus.current = null; setRecovery(null); }
        } else setRecovery(statusCopy(result));
      } catch { if (current()) setRecovery(composerRecoveryError().message); }
      finally { running.current = false; }
    },
    uploadRecovery: lastStatus.current?.state?.startsWith('upload_') || false,
    uploadCanRetry: lastStatus.current?.state === 'upload_absent',
    async retryUpload() {
      if (!enabled || running.current || lastStatus.current?.state !== 'upload_absent') return;
      running.current = true;
      const current = captureView();
      try {
        await composerStages.select(account, scope, target, files, { retry: true });
        if (current()) { lastStatus.current = null; setRecovery(null); }
      } catch (error) {
        if (current()) {
          lastStatus.current = { state: error.stageRetryAllowed ? 'upload_absent' : 'upload_unknown' };
          setRecovery(error.message || stageFailure().message);
        }
      } finally { running.current = false; }
    },
    async separate() {
      if (!enabled || running.current || !lastStatus.current?.operationId) return null;
      running.current = true;
      const current = captureView();
      try {
        const result = await composerStages.separate(account, scope, target, lastStatus.current.operationId);
        if (!current()) return null;
        if (result.state === 'published') return await recovered(result);
        lastStatus.current = null;
        setRecovery(null);
        return null;
      } catch { if (current()) setRecovery(composerRecoveryError().message); return null; }
      finally { running.current = false; }
    },
    prepare: selected => composerStages.select(account, scope, target, selected),
    async post(endpoint, form, config, presentation = {}) {
      if (!enabled) return axios.post(endpoint, form, config);
      const current = captureView();
      const generation = nativeSessionBoundary.capture();
      const accountCurrent = () => nativeSessionBoundary.current(generation);
      let presented = false, operationId;
      const present = (id, postedForm = form) => {
        if (!current() || !presentation.onPosted) return;
        operationId = id;
        const meta = JSON.parse(postedForm.get('meta'));
        const post = { ...meta, id: `local:${id}`, composerOperationId: id,
          media: presentation.media || form.getAll('media').map(file => ({ file, kind: 'image' })), author: presentation.author };
        authoredPosts.remember({ account, verseId: target.verseId, persona: presentation.persona }, post);
        presented = true;
        presentation.onPosted({ postId: post.id, post, operationId: id });
      };
      const refuse = () => { if (presented && accountCurrent()) authoredPosts.refuse({ account, verseId: target.verseId }, operationId); };
      const selected = form.getAll('media').filter(file => file instanceof File);

      if (running.current) throw composerRecoveryError();
      running.current = true;
      try {
        if (selected.length && presentation.onPosted) {
          const reservation = await composerStages.reserveMedia(account, scope, target, selected, draftSnapshot, presentation.persona);
          if (!accountCurrent()) return null;
          // Own a copy before closing: a retry must use the original metadata,
          // files, operation and destination, even if another editor opens.
          const original = new FormData(); for (const [name, value] of reservation.fields || form) original.append(name, value);
          const job = versePostingJobs.start({ key: `${account}:${scope}:${reservation.operationId}`, account, file: selected[0],
            submit: async updateProgress => {
              const loaded = new Map(), total = reservation.items.reduce((sum, item) => sum + item.source.size, 0);
              const unsubscribe = composerStages.subscribeProgress(account, scope, event => {
                if (event.operationId !== reservation.operationId || !reservation.items.some(item => item.slot === event.slot)) return;
                loaded.set(event.slot, event.loaded);
                updateProgress(total ? 90 * [...loaded.values()].reduce((sum, value) => sum + value, 0) / total : 0);
              });
              try {
                const result = await composerStages.postMedia(account, scope, target, reservation.operationId,
                  selected, original, endpoint, config, draftSnapshot);
                if (!accountCurrent()) return null;
                return await recovered(result, presentation.onConfirmed);
              } catch (error) {
                if (error.postingRefused || unusableFileError(error)) {
                  refuse();
                }
                throw error;
              } finally { unsubscribe(); }
            } });
          present(reservation.operationId, original);
          await job;
          return null;
        }
        if (!selected.length) {
          let response;
          try { response = await composerStages.postText(account, scope, target, endpoint, form, config, draftSnapshot, present); }
          catch (error) {
            if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') refuse();
            if (accountCurrent()) {
              const result = await composerStages.reconcile(account, scope, target).catch(() => ({ state: 'unknown', receiptUnavailable: true }));
              if (accountCurrent()) {
                if (result.state === 'published') return await recovered(result, presentation.onConfirmed);
                if (result.state === 'text_refused' || error?.response?.status === 422 && error.response.data?.code === 'content_refused') refuse();
                if (presented || !current()) throw error;
                const message = statusCopy(result);
                setRecovery(message);
                if (message && error.composerRecovery) error.message = message;
              }
            }
            throw error;
          }
          if (!accountCurrent()) return null;
          return await recovered({ operationId: response.composerOperationId,
            draftSnapshot: response.composerDraftSnapshot, receipt: response }, presentation.onConfirmed);
        }
        const reservation = presentation.onPosted
          ? await composerStages.reserveMedia(account, scope, target, selected, draftSnapshot) : null;
        if (reservation) present(reservation.operationId);
        const stagedMedia = await composerStages.select(account, scope, target, selected,
          { retry: true, intentId: reservation?.operationId });
        if (stagedMedia.recovered) return await recovered(stagedMedia, presentation.onConfirmed);
        const meta = JSON.parse(form.get('meta'));
        stagedMedia.items = stagedMedia.items.map((item, index) => ({ ...item, alt: meta.mediaMeta?.[index]?.alt || '', isCover: index === (meta.coverIndex || 0) }));
        form.set('meta', JSON.stringify({ ...meta, stagedMedia })); form.delete('media');
        await composerStages.freeze(account, scope, target, stagedMedia.operationId, stagedMedia.items, draftSnapshot);
        if (!presented) present(stagedMedia.operationId);
        // If the response is lost the durable freeze prevents another create.
        let response;
        try { response = await axios.post(endpoint, form, config); }
        catch (error) {
          // The explicit pre-publication text refusal wrote no post. Other
          // errors, including a missing response, retain the submission fence.
          if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
            await composerStages.refused(account, scope, target, stagedMedia.operationId);
            refuse();
            if (current()) setRecovery(null);
            throw error;
          }
          // Includes 429/400/403 and raced 409/503. Read only; NEVER retry
          // Create or allocate a replacement slot from this catch path.
          const result = await composerStages.reconcile(account, scope, target).catch(() => ({ state: 'unknown' }));
          if (current()) lastStatus.current = result;
          if (result.state === 'published') return await recovered(result, presentation.onConfirmed);
          throw composerRecoveryError();
        }
        await composerStages.acknowledged(account, scope, target, stagedMedia.operationId, response, presentation.persona);
        if (accountCurrent() && presented && response?.data?.post) authoredPosts.settle(
          { account, verseId: target.verseId }, stagedMedia.operationId, response.data.post);
        if (accountCurrent()) await retireDraft(draftSnapshot);
        if (accountCurrent()) void versePublishedPosts.refresh();
        if (accountCurrent()) presentation.onConfirmed?.();
        if (current()) setRecovery(null);
        return current() ? response : null;
      } catch (error) {
        if (presented) {
          if (error?.response?.status === 422 && error.response.data?.code === 'content_refused' || unusableFileError(error)) refuse();
          return null;
        }
        if (current() && error.composerRecovery) setRecovery(error.message);
        else if (current() && error.stageRecovery) {
          lastStatus.current = { state: error.stageRetryAllowed ? 'upload_absent' : 'upload_unknown' };
          setRecovery(error.message);
        }
        throw error;
      } finally { running.current = false; }
    },
  };
}

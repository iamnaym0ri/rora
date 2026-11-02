import { useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createComposerStages, composerRecoveryError } from './composerStages.js';

export const composerStages = createComposerStages({ store: recoveryStore, boundary: nativeSessionBoundary, http: axios });
export default function useComposerStages({ scope, target, files, enabled = true }) {
  const account = nativeSessionBoundary.account();
  const identity = JSON.stringify(target);
  const previous = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const view = useRef(null);
  view.current = { account, scope, identity, enabled };
  const captureView = () => {
    const saved = view.current, generation = nativeSessionBoundary.capture();
    return () => mounted.current && nativeSessionBoundary.current(generation) && view.current
      && Object.keys(saved).every(key => saved[key] === view.current[key]);
  };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const recovered = async result => {
    await composerStages.consumed(account, scope, target, result.operationId);
    setRecovery(null);
    return { data: { composerRecovered: true } };
  };
  const check = async () => {
    if (!enabled || running.current) return null;
    running.current = true;
    const current = captureView();
    try {
      const result = await composerStages.reconcile(account, scope, target);
      if (!current()) return null;
      if (result.state === 'published') {
        const response = await recovered(result);
        return current() ? response : null;
      }
      if (result.state === 'expired') await composerStages.consumed(account, scope, target, result.operationId);
      if (!current()) return null;
      setRecovery(result.state === 'stored' ? 'The earlier post has not been confirmed. You can retry with the same files.'
        : result.state === 'expired' ? 'The earlier upload has expired. Your draft is kept; you can post it.'
          : result.state === 'none' ? 'Your draft is kept. You can post it.'
          : composerRecoveryError().message);
      return null;
    } catch { if (current()) setRecovery(composerRecoveryError().message); return null; }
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
      .then(result => { if (current() && result?.recovered) setRecovery('The earlier post was published. Check again to return to the Verse.'); })
      .catch(error => { if (current() && error.composerRecovery) setRecovery(error.message); });
    else if (enabled) void composerStages.reconcile(account, scope, JSON.parse(identity))
      .then(result => { if (current() && result.state !== 'none') setRecovery(composerRecoveryError().message); }).catch(() => {});
  }, [account, scope, identity, files, enabled]);
  return {
    recovery, check,
    prepare: selected => composerStages.select(account, scope, target, selected),
    async post(endpoint, form, config) {
      if (!enabled) return axios.post(endpoint, form, config);
      const selected = form.getAll('media').filter(file => file instanceof File);
      if (!selected.length) return axios.post(endpoint, form, config);
      if (running.current) throw composerRecoveryError();
      running.current = true;
      try {
        const stagedMedia = await composerStages.select(account, scope, target, selected);
        if (stagedMedia.recovered) return await recovered(stagedMedia);
        const meta = JSON.parse(form.get('meta'));
        stagedMedia.items = stagedMedia.items.map((item, index) => ({ ...item, alt: meta.mediaMeta?.[index]?.alt || '', isCover: index === (meta.coverIndex || 0) }));
        form.set('meta', JSON.stringify({ ...meta, stagedMedia })); form.delete('media');
        await composerStages.freeze(account, scope, target, stagedMedia.operationId, stagedMedia.items);
        // If the response is lost the durable freeze prevents another create.
        let response;
        try { response = await axios.post(endpoint, form, config); }
        catch (error) {
          // The explicit pre-publication text refusal wrote no post. Other
          // errors, including a missing response, retain the submission fence.
          if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
            await composerStages.refused(account, scope, target, stagedMedia.operationId);
            setRecovery(null);
            throw error;
          }
          // Includes 429/400/403 and raced 409/503. Read only; NEVER retry
          // Create or allocate a replacement slot from this catch path.
          const result = await composerStages.reconcile(account, scope, target).catch(() => ({ state: 'unknown' }));
          if (result.state === 'published') return await recovered(result);
          throw composerRecoveryError();
        }
        await composerStages.consumed(account, scope, target, stagedMedia.operationId);
        setRecovery(null);
        return response;
      } catch (error) {
        if (error.composerRecovery) setRecovery(error.message);
        throw error;
      } finally { running.current = false; }
    },
  };
}

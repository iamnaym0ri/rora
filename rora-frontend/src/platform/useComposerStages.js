import { useEffect, useRef } from 'react';
import axios from '../axios.jsx';
import { recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createComposerStages } from './composerStages.js';

export const composerStages = createComposerStages({ store: recoveryStore, boundary: nativeSessionBoundary, http: axios });
export default function useComposerStages({ scope, target, files, enabled = true }) {
  const account = nativeSessionBoundary.account();
  const identity = JSON.stringify(target);
  const previous = useRef(null);
  // Pick/edit changes start the upload. No scanner state is presented to the
  // sender. Send awaits upload bookkeeping only, never the L2 verdict.
  useEffect(() => {
    const last = previous.current;
    if (last?.account === account && last.scope === scope && last.identity === identity && last.enabled === enabled
      && last.files.length === files.length && last.files.every((file, i) => file === files[i])) return;
    previous.current = { account, scope, identity, enabled, files };
    if (enabled && files.length) void composerStages.select(account, scope, JSON.parse(identity), files).catch(() => {});
  }, [account, scope, identity, files, enabled]);
  return {
    prepare: selected => composerStages.select(account, scope, target, selected),
    async post(endpoint, form, config) {
      if (!enabled) return axios.post(endpoint, form, config);
      const selected = form.getAll('media').filter(file => file instanceof File);
      if (!selected.length) return axios.post(endpoint, form, config);
      const stagedMedia = await composerStages.select(account, scope, target, selected);
      const meta = JSON.parse(form.get('meta'));
      stagedMedia.items = stagedMedia.items.map((item, index) => ({ ...item, alt: meta.mediaMeta?.[index]?.alt || '', isCover: index === (meta.coverIndex || 0) }));
      form.set('meta', JSON.stringify({ ...meta, stagedMedia })); form.delete('media');
      await composerStages.freeze(account, scope, target, stagedMedia.operationId);
      // If the response is lost the durable freeze prevents another create.
      let response;
      try { response = await axios.post(endpoint, form, config); }
      catch (error) {
        // The explicit pre-publication text refusal wrote no post. Other
        // errors, including a missing response, retain the submission fence.
        if (error?.response?.status === 422 && error.response.data?.code === 'content_refused') {
          await composerStages.refused(account, scope, target, stagedMedia.operationId);
        }
        throw error;
      }
      await composerStages.consumed(account, scope, target, stagedMedia.operationId);
      return response;
    },
  };
}

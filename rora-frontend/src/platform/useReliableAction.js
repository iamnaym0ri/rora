import { useCallback, useContext, useEffect, useState } from 'react';
import { AuthContext } from '../authContext.js';
import axios from '../axios.jsx';
import { recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { createReliableActions } from './reliableActions.js';
import { createMainAttachmentActions, mainAttachmentInput, MAIN_STAGED_ENDPOINT } from '../main/messages/lib/mainAttachmentActions.js';
import { createNativeAttachmentActions, NATIVE_STAGED_ENDPOINT } from '../main/messages/lib/nativeAttachmentActions.js';
import { MESSAGE_ATTACHMENT_RELEASE } from '../main/messages/lib/attachmentRelease.js';
import { createComposingAttachments } from '../main/messages/lib/composingAttachments.js';
export const composingAttachments = createComposingAttachments({ store: recoveryStore, boundary: nativeSessionBoundary, http: axios });
import { createComposingHubAttachments } from '../main/messages/lib/composingHubAttachments.js';
import { createReliableSendTransport } from '../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
const reliableSendTransport = createReliableSendTransport({ client: axios });
export const composingHubAttachments = createComposingHubAttachments({ store: recoveryStore, boundary: nativeSessionBoundary, transport: reliableSendTransport });
const listeners = new Set();
async function fileDescriptor(field, file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return { field, name: file.name, type: file.type, size: file.size, digest: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
}
export async function actionSnapshot(body) {
  if (!(body instanceof FormData)) return { format: 'json', fields: body, files: [] };
  const fields = [], files = [], liveFiles = [];
  for (const [field, value] of body.entries()) {
    if (value instanceof File) { files.push(await fileDescriptor(field, value)); liveFiles.push(value); }
    else fields.push([field, value]);
  }
  return { format: 'form', fields, files, liveFiles };
}
const actions = createReliableActions({
  store: recoveryStore, boundary: nativeSessionBoundary, http: axios,
  notify: () => { for (const callback of listeners) callback(); },
  buildBody: async (snapshot, files = []) => {
    if (snapshot.format === 'json') return snapshot.fields;
    if (typeof files === 'function') files = await files();
    const form = new FormData();
    for (const [field, value] of snapshot.fields) form.append(field, value);
    for (const [index, descriptor] of snapshot.files.entries()) {
      const file = files[index];
      if (!(file instanceof File) || JSON.stringify(await fileDescriptor(descriptor.field, file)) !== JSON.stringify(descriptor)) {
        throw Object.assign(new Error('Reselect the same attachment files, then retry the saved submission. Its text has been kept.'), { code: 'attachment_reselect' });
      }
      form.append(descriptor.field, file, descriptor.name);
    }
    return form;
  },
});
// Default release gate is closed. Current composers keep their released routes
// and caps. Explicit staged handles and existing staged journals share recovery;
// activation requires the matching backend/operator release receipts.
const mainAttachmentActions = createMainAttachmentActions({
  isReleased: () => MESSAGE_ATTACHMENT_RELEASE.enabled,
  store: recoveryStore, boundary: nativeSessionBoundary, http: axios,
  notify: () => { for (const callback of listeners) callback(); },
});
const nativeAttachmentActions = createNativeAttachmentActions({
  store: recoveryStore, boundary: nativeSessionBoundary, http: axios,
  isReleased: () => MESSAGE_ATTACHMENT_RELEASE.enabled,
  notify: () => { for (const callback of listeners) callback(); },
});
export function useReliableAction(scope, kind, endpoint, accountId, { bodyOperationId = false } = {}) {
  const auth = useContext(AuthContext);
  const account = accountId || auth?.user?.id;
  const [, update] = useState(0);
  useEffect(() => { const callback = () => update(value => value + 1); listeners.add(callback); return () => listeners.delete(callback); }, []);
  const submit = useCallback(async body => {
    const generation = nativeSessionBoundary.capture();
    const snapshot = await actionSnapshot(body);
    if (!nativeSessionBoundary.current(generation)) throw new Error('The active account changed.');
    const { liveFiles, ...saved } = snapshot;
    return actions.run(account, scope, { snapshot: saved, files: liveFiles, kind, endpoint, bodyOperationId });
  }, [account, scope, kind, endpoint, bodyOperationId]);
  return {
    pending: actions.get(account, scope), submit,
    retry: files => actions.run(account, scope, { files }),
    check: () => actions.run(account, scope, { checkOnly: true }),
    peek: () => actions.peek(account, scope),
    cancel: () => actions.cancel(account, scope),
    stop: () => actions.stop(account, scope),
    clear: () => actions.clear(account, scope),
    // For a surface that keeps a stopped submission past this render
    // (MessagesSection): the journal's row now, and deleting it unsent.
    saved: () => actions.get(account, scope),
    discard: () => actions.discard(account, scope),
  };
}

// One saved submission among several in a conversation (media-safety contract:
// a text never waits behind a media send). `prepare` saves the submission
// durably before anything is sent; the composer is cleared only after it
// succeeds. `remove` asks the server to cancel before forgetting anything.
export function submissionHandle(account, scope, kind, endpoint, { method = 'post' } = {}) {
  const engine = () => {
    const savedEndpoint = actions.get(account, scope)?.endpoint || endpoint;
    if (savedEndpoint === NATIVE_STAGED_ENDPOINT) return nativeAttachmentActions;
    return savedEndpoint === MAIN_STAGED_ENDPOINT ? mainAttachmentActions : actions;
  };
  return {
    scope,
    get: () => engine().get(account, scope),
    prepare: async (body, composing) => {
      if (endpoint === NATIVE_STAGED_ENDPOINT) return nativeAttachmentActions.prepareAttachments(account, scope, body, composing);
      if (kind === 'main_message' && (endpoint === MAIN_STAGED_ENDPOINT || MESSAGE_ATTACHMENT_RELEASE.enabled
        && body instanceof FormData && body.getAll('attachments').some(file => file instanceof File))) {
        return mainAttachmentActions.prepareAttachments(account, scope, mainAttachmentInput(body), composing);
      }
      const generation = nativeSessionBoundary.capture();
      const snapshot = await actionSnapshot(body);
      if (!nativeSessionBoundary.current(generation)) throw Object.assign(new Error('The active account changed.'), { code: 'account_changed' });
      const { liveFiles, ...saved } = snapshot;
      const row = actions.prepare(account, scope, { snapshot: saved, kind, endpoint, method });
      await actions.persist(account, generation);
      return { row, liveFiles };
    },
    send: files => engine().run(account, scope, { files }),
    retry: files => engine().run(account, scope, { files }),
    check: () => engine().run(account, scope, { checkOnly: true }),
    peek: () => engine().peek(account, scope),
    cancel: () => engine().cancel(account, scope),
    clear: () => engine().clear(account, scope),
    remove: options => engine().cancelOperation(account, scope, options),
  };
}
export function useReliableSubmissions(conversationScope, kind, endpoint, accountId) {
  const auth = useContext(AuthContext);
  const account = accountId || auth?.user?.id;
  const [, update] = useState(0);
  useEffect(() => { const callback = () => update(value => value + 1); listeners.add(callback); return () => listeners.delete(callback); }, []);
  const forSubmission = useCallback(submissionId => submissionHandle(account, `${conversationScope}:${submissionId}`, kind, endpoint), [account, conversationScope, kind, endpoint]);
  const forScope = useCallback(scope => submissionHandle(account, scope, kind, endpoint), [account, kind, endpoint]);
  const saved = account ? actions.list(account, conversationScope).map(entry => entry.row.endpoint === MAIN_STAGED_ENDPOINT
    ? { ...entry, row: mainAttachmentActions.get(account, entry.scope) } : entry.row.endpoint === NATIVE_STAGED_ENDPOINT
      ? { ...entry, row: nativeAttachmentActions.get(account, entry.scope) } : entry) : [];
  return { saved, forSubmission, forScope };
}

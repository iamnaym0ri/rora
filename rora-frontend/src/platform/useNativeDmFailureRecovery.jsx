import { useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryOwner, recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { useReliableSubmissions } from './useReliableAction.js';
import { NATIVE_STAGED_ENDPOINT, nativeAttachmentRefusal, nativeMediaRemoved } from '../main/messages/lib/nativeAttachmentActions.js';
import { nativeRetrySubmission, nativeRetrySource, nativeRetryKey, readFailedNativeDm, deleteNativeFailedCopy, finishNativeDmRetry } from '../main/messages/lib/nativeDmAdmissionRetry.js';
import { attachmentAccept } from '../main/messages/lib/attachmentTypes.js';
import { unusableFileMessage } from './mediaRefusal.js';
import { textScreeningOutcome } from './textScreeningOutcome.js';
import InfoLink from '../pages/legal/InfoLink.jsx';
import './nativeDmFailureRecovery.css';

// The same scope as Look Into: a route/layout change must not create a second
// replacement. Only native UUID DM operations are handled here; rooms have a
// separate transport. Source text and files never replace the current draft.
export default function useNativeDmFailureRecovery({ enabled, account, verseKey, verseId, threadId, self, refresh }) {
  const scope = `message:native:${verseKey || ''}:${verseId || ''}:${threadId || ''}`;
  const submissions = useReliableSubmissions(scope, 'native_message', NATIVE_STAGED_ENDPOINT, account);
  const identity = JSON.stringify([enabled, account, verseKey, verseId, threadId, self]);
  const active = useRef(identity); active.current = identity;
  const mounted = useRef(true), flights = useRef(new Set()), picker = useRef(null), retained = useRef(new Map());
  const [notice, setNotice] = useState(null), [busy, setBusy] = useState(new Set());
  const latestRefresh = useRef(refresh); latestRefresh.current = refresh;
  useEffect(() => {
    mounted.current = true;
    const clear = () => { retained.current.clear(); picker.current?.(); };
    const stop = nativeSessionBoundary.onReset(clear);
    return () => { mounted.current = false; clear(); stop(); };
  }, []);
  useEffect(() => () => { picker.current?.(); retained.current.clear(); }, [identity]);

  const remember = (id, files) => {
    if (!enabled || !id || !files?.length || !mounted.current) return;
    retained.current.set(String(id), files);
    while (retained.current.size > 8 || [...retained.current.values()].flat().reduce((sum, file) => sum + file.size, 0) > 64 * 1024 * 1024) {
      retained.current.delete(retained.current.keys().next().value);
    }
  };
  const choose = sourceId => new Promise(resolve => {
    if (picker.current) { resolve([]); return; }
    const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
    input.accept = attachmentAccept('chat'); input.hidden = true; input.dataset.nativeScanRetryPicker = sourceId;
    let finished = false;
    const done = value => { if (finished) return; finished = true; input.remove(); picker.current = null; resolve(value); };
    picker.current = () => done([]);
    input.addEventListener('cancel', () => done([]), { once: true });
    input.onchange = () => done([...input.files || []]); document.body.appendChild(input); input.click();
  });

  const run = async (sourceId, mode) => {
    const target = { verseKey, verseId, threadId, surfaceKind: 'direct_message' };
    const owned = recoveryOwner(account), started = identity;
    const current = () => enabled && owned() && mounted.current && active.current === started;
    const handle = submissions.forSubmission(nativeRetrySubmission(sourceId));
    if (!current() || flights.current.has(handle.scope)) return;
    flights.current.add(handle.scope); setBusy(previous => new Set(previous).add(handle.scope)); setNotice(null);
    try {
      const key = nativeRetryKey(target, sourceId);
      let result;
      if (!recoveryStore.get(account, key)) {
        if (handle.get()) {
          if (mode === 'remove') throw Error('A replacement is saved. Check its delivery before removing the earlier copy.');
          // `retry` reads the exact operation first. Its lazy file callback is
          // reached only after explicit absence and an absent attachment slot.
          result = mode === 'retry' ? await handle.retry(async () => {
            if (!current()) return [];
            const files = retained.current.get(sourceId) || await choose(sourceId);
            return current() ? files : [];
          }) : await handle.check();
          if (!result?.data) throw Error('No receipt is visible yet. The original submission is still saved.');
        } else {
          const original = await readFailedNativeDm({ http: axios, target, sourceId, self, current });
          if (!current()) return;
          if (mode === 'remove') {
            await deleteNativeFailedCopy(axios, target, sourceId);
            if (current()) { retained.current.delete(sourceId); await latestRefresh.current(); }
            return;
          }
          const files = retained.current.get(sourceId) || await choose(sourceId);
          if (!current() || !files?.length) return;
          const media = original.attachments || [];
          if (!media.length || files.length !== media.length || files.some((file, index) => file.name !== media[index].name
            || media[index].type && file.type !== media[index].type || media[index].size && file.size !== media[index].size)) {
            throw Error('Select the original attachments to retry this message.');
          }
          // Recheck after the picker, which may outlive a moderation change.
          await readFailedNativeDm({ http: axios, target, sourceId, self, current });
          if (!current() || handle.get()) return;
          const text = original.content || original.text || '';
          const reply = original.reply_to_message_id || original.replyToMessageId || original.replyToId;
          const prepared = await handle.prepare({ verseKey, verseId: verseId == null ? null : Number(verseId), threadId,
            ...(text && text !== '[attachment]' ? { text } : {}), ...(reply ? { replyToMessageId: reply } : {}), files });
          if (!current()) return;
          remember(sourceId, files);
          result = await handle.send(prepared.liveFiles);
        }
      }
      // A late acceptance persists its receipt, but never deletes in a new
      // conversation. Reopening offers cleanup only, including after reload.
      if (await finishNativeDmRetry({ http: axios, store: recoveryStore, account, target, sourceId, handle, result, owned, current })) {
        if (current()) {
          remember(result?.data?.operation?.resultId, retained.current.get(sourceId));
          retained.current.delete(sourceId); await latestRefresh.current();
        }
      }
    } catch (error) {
      if (owned() && nativeAttachmentRefusal(handle.get())) retained.current.delete(sourceId);
      if (current()) setNotice({ identity, sourceId, screening: textScreeningOutcome(error),
        text: error?.response ? 'The outcome is not confirmed. Your saved submission is kept.' : error?.message || 'Could not check this message.' });
    } finally {
      flights.current.delete(handle.scope);
      if (mounted.current) setBusy(previous => { const next = new Set(previous); next.delete(handle.scope); return next; });
    }
  };
  const button = (id, label, mode) => <button type="button" disabled={busy.has(submissions.forSubmission(nativeRetrySubmission(id)).scope)}
    onClick={event => { event.stopPropagation(); void run(id, mode); }}>{label}</button>;
  const controls = message => {
    const id = String(message.id);
    const saved = submissions.forSubmission(nativeRetrySubmission(id)).get();
    const cleanup = recoveryStore.get(account, nativeRetryKey({ verseKey, verseId, threadId }, id));
    return <div className="verse-dm-failure" data-native-failed={id}>
      {message.content && message.content !== '[attachment]' ? <p>{message.content}</p> : null}
      <p role="status">Couldn't be sent</p>
      <div>{button(id, cleanup ? 'Finish removal' : saved ? 'Check delivery' : 'Retry', saved || cleanup ? 'check' : 'retry')}{!saved && !cleanup && button(id, 'Remove', 'remove')}</div>
    </div>;
  };
  // Keep orphaned cleanup receipts visible if a successful DELETE lost its
  // response. Missing history is unknown, never permission for a fresh send.
  const entries = new Map(submissions.saved.filter(entry => nativeRetrySource(entry.scope)).map(entry => [nativeRetrySource(entry.scope), entry.row]));
  if (enabled) for (const entry of recoveryStore.entries(account, `native-media-retry:${verseKey}:${verseId || ''}:${threadId}:`)) {
    const id = entry.value?.sourceId;
    if (id && !entries.has(id)) entries.set(id, null);
  }
  const recoveryRows = enabled ? <>
    {[...entries].map(([id, row]) => {
      const target = { verseKey, verseId, threadId }, cleanup = recoveryStore.get(account, nativeRetryKey(target, id));
      const refusal = nativeAttachmentRefusal(row), removed = nativeMediaRemoved(row);
      const uploading = ['pending', 'sending'].includes(row?.state);
      return <section key={id} className="verse-dm-failure" data-native-recovery={id} style={{ opacity: uploading ? .6 : 1 }}>
        {!removed && row?.snapshot?.fields?.text ? <p>{row.snapshot.fields.text}</p> : null}
        {!refusal && row?.snapshot?.files?.map((file, index) => <p key={index}>{file.name}</p>)}
        {removed ? <p>This upload couldn't be posted.</p> : refusal ? <p>{unusableFileMessage(refusal)}</p> : null}
        {cleanup ? button(id, 'Finish removal', 'check') : <>
          {!uploading && button(id, 'Check delivery', 'check')}
          {!uploading && !row?.stopped && !refusal && row?.state !== 'confirmed' && button(id, 'Retry saved message', 'retry')}
          {uploading ? <p role="status">Sending…</p> : row?.state !== 'confirmed' && !removed ? <p>Your original submission is saved.</p> : null}
        </>}
      </section>;
    })}
    {notice?.identity === identity ? <p className="verse-dm-failure" role="status">{notice.screening?.message || notice.text}
      {notice.screening ? <> <InfoLink to="/community-guidelines">Community guidelines</InfoLink></> : null}</p> : null}
  </> : null;
  return { controls, recoveryRows, remember };
}

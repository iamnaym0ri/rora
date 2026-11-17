import { useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryOwner, recoveryStore } from './browserRecovery.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { nativeMessageUuid, readFailedRoom, removeFailedRoom, ROOM_REMOVAL_UNKNOWN } from './roomFailureRemoval.js';
import { createRoomOperations, roomOperationKey, finishRoomReplacement, roomCommittedUnavailable, roomRecoveryText } from './roomOperations.js';
import { attachmentAccept } from '../main/messages/lib/attachmentTypes.js';
import ErrorToast from './ErrorToast.jsx';
import './nativeDmFailureRecovery.css';

const operations = createRoomOperations({ http: axios, store: recoveryStore, boundary: nativeSessionBoundary });
export default function useRoomFailureRemoval({ enabled, account, self, target, refresh }) {
  const identity = JSON.stringify([enabled, account, self, target]);
  const active = useRef(identity); active.current = identity;
  const mounted = useRef(true), flights = useRef(new Set()), latestRefresh = useRef(refresh), retained = useRef(new Map()), picker = useRef(null);
  latestRefresh.current = refresh;
  const [busy, setBusy] = useState(new Set()), [notice, setNotice] = useState(null);
  const [, update] = useState(0);
  useEffect(() => { const files = retained.current; mounted.current = true; return () => { mounted.current = false; picker.current?.(); files.clear(); }; }, []);
  useEffect(() => { const files = retained.current; return () => { picker.current?.(); files.clear(); }; }, [identity]);
  const choose = () => new Promise(resolve => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = attachmentAccept('chat'); input.multiple = true; input.hidden = true;
    let finished = false;
    const done = files => { if (finished) return; finished = true; picker.current = null; input.remove(); resolve(files); };
    picker.current = () => done([]); input.oncancel = () => done([]); input.onchange = () => done([...input.files || []]);
    document.body.appendChild(input); input.click();
  });
  const originalKey = id => roomOperationKey(target, `original:${id}`);
  // Called only after the existing authorized delete acknowledges this UUID.
  const removed = async id => {
    if (!enabled || !nativeMessageUuid(id) || !recoveryOwner(account)()
      || !mounted.current || active.current !== identity) return false;
    const key = originalKey(id), saved = recoveryStore.get(account, key);
    if (saved && saved.self !== Number(self)) return false;
    if (saved && !await recoveryStore.removeAndFlush(account, key)) return false;
    retained.current.delete(id);
    return true;
  };
  const run = async (sourceId, mode) => {
    const owned = recoveryOwner(account), started = identity, flight = `${identity}:${sourceId}`;
    const current = () => enabled && owned() && mounted.current && active.current === started;
    if (!current() || flights.current.has(flight)) return;
    flights.current.add(flight); setBusy(previous => new Set(previous).add(flight)); setNotice(null);
    try {
      const key = roomOperationKey(target, sourceId || 'draft');
      let row = operations.get(account, key);
      if (sourceId && roomCommittedUnavailable(row)) {
        return;
      }
      if (mode === 'dismiss') { await operations.clear(account, key); return; }
      if (sourceId && !row) {
        if (mode === 'remove') {
          if (await removeFailedRoom({ http: axios, target, sourceId, self: Number(self), current })) {
            await removed(sourceId);
            if (current()) await latestRefresh.current?.();
          }
          return;
        }
        const { row: original } = await readFailedRoom({ http: axios, target, sourceId, self: Number(self), current });
        const saved = recoveryStore.get(account, originalKey(sourceId));
        if (!saved || saved.self !== Number(self)) throw Error('The original files are unavailable. Remove this copy and use the composer to send again.');
        const text = original.content === '[attachment]' ? '' : original.content || '';
        if ((saved.fields.content || '') !== text || (saved.fields.replyToId || null) !== (original.reply_to_message_id || null)) throw Error(ROOM_REMOVAL_UNKNOWN);
        const files = retained.current.get(sourceId) || await choose();
        if (!current() || !files.length) return;
        const body = new FormData();
        for (const [field, value] of Object.entries(saved.fields)) if (field !== 'stagedMedia') body.append(field, value);
        body.append('replacesMessageId', sourceId);
        // Saved SHA-256 identities, not filenames, bind reselected bytes.
        const { describeAttachment, sameAttachmentSource } = await import('../main/messages/lib/mainAttachmentActions.js');
        if (files.length !== saved.sources.length) throw Error('Reselect the original files.');
        for (const [index, file] of files.entries()) {
          if (!sameAttachmentSource(await describeAttachment(file), saved.sources[index])) throw Error('Reselect the original files.');
          body.append('attachments', file, file.name);
        }
        await operations.execute(account, key, { body, current });
      } else {
        await operations.execute(account, key, { mode: mode === 'retry' ? 'send' : mode,
          files: () => retained.current.get(sourceId) || choose(), current });
      }
      row = operations.get(account, key);
      if (sourceId && row?.receipt) {
        await finishRoomReplacement({ http: axios, store: recoveryStore, operations, account, key, target, sourceId, current });
        if (current() && !operations.get(account, key)) await removed(sourceId);
      }
      if (current()) await latestRefresh.current?.();
    } catch (error) {
      if (current()) setNotice({ identity, sourceId, text: error?.message || ROOM_REMOVAL_UNKNOWN });
    } finally {
      flights.current.delete(flight);
      if (mounted.current) { update(value => value + 1); setBusy(previous => { const next = new Set(previous); next.delete(flight); return next; }); }
    }
  };
  const button = (id, label, mode) => <button type="button" disabled={busy.has(`${identity}:${id}`)}
    onClick={event => { event.stopPropagation(); void run(id, mode); }}>{label}</button>;
  const render = message => {
    const saved = operations.get(account, roomOperationKey(target, message.id));
    const original = recoveryStore.get(account, originalKey(message.id));
    const unavailable = roomCommittedUnavailable(saved);
    return <div className="verse-dm-failure" data-room-failed={message.id}>
      {message.content && message.content !== '[attachment]' ? <p>{message.content}</p> : null}
      <p role="status">Couldn't be sent</p>
      {unavailable && <p role="status">The replacement message is no longer available.</p>}
      {enabled && nativeMessageUuid(message.id) && !unavailable && <div>
        {(saved || original) && button(message.id, saved?.receipt ? 'Finish removal' : saved ? 'Check delivery' : 'Retry', saved ? 'check' : 'retry')}
        {saved && !saved.receipt && ['unknown', 'saved'].includes(saved.state) && button(message.id, 'Retry saved message', 'retry')}
        {saved && !saved.receipt && !['cancelled', 'refused', 'operation_expired'].includes(saved.state) && button(message.id, 'Cancel saved send', 'cancel')}
        {saved && ['cancelled', 'refused', 'operation_expired'].includes(saved.state) && button(message.id, 'Dismiss saved message', 'dismiss')}
        {!saved && button(message.id, 'Remove', 'remove')}
      </div>}
      {notice?.identity === identity && notice.sourceId === String(message.id) && <p role="status">{notice.text}</p>}
    </div>;
  };
  render.send = async (body, current) => {
    const key = roomOperationKey(target);
    const response = await operations.execute(account, key, { body, current });
    const row = operations.get(account, key);
    if (row?.receipt && row.sources.length) {
      if (!recoveryStore.put(account, originalKey(row.receipt.message.id), { fields: row.fields, sources: row.sources, self: Number(self) }, 'draft') || !await recoveryStore.flush()) throw Error(ROOM_REMOVAL_UNKNOWN);
      retained.current.set(row.receipt.message.id, body instanceof FormData ? body.getAll('attachments') : []);
      while (retained.current.size > 8) retained.current.delete(retained.current.keys().next().value);
    }
    if (mounted.current) update(value => value + 1);
    return response;
  };
  render.ack = () => operations.clear(account, roomOperationKey(target));
  render.removed = removed;
  render.stage = async files => {
    if (!enabled) return;
    const owned = recoveryOwner(account), started = identity;
    try { return await operations.stage(account, roomOperationKey(target), target, files); }
    catch (error) {
      if (owned() && mounted.current && active.current === started) setNotice({ identity, sourceId: '', stage: true,
        text: error.message || 'The file upload is not confirmed. Send checks its status; you can also remove the file.' });
      throw error;
    }
  };
  const saved = operations.get(account, roomOperationKey(target));
  render.recoveryRows = enabled && saved ? <section className="verse-dm-failure">
    {roomRecoveryText(saved) && <p>{roomRecoveryText(saved)}</p>}
    {roomCommittedUnavailable(saved) ? <><p role="status">This message is no longer available.</p>
      <div>{button('', 'Dismiss saved message', 'dismiss')}</div></> : <>
    {saved.state === 'refused' ? <p>Couldn't be sent</p> : null}
    <div>{button('', 'Check delivery', 'check')}{!saved.receipt && !saved.held && saved.state === 'unknown' && button('', 'Retry saved message', 'retry')}
      {!saved.receipt && saved.state !== 'operation_expired' && button('', 'Cancel saved send', 'cancel')}
      {['committed', 'cancelled', 'refused', 'operation_expired'].includes(saved.state) && button('', 'Dismiss saved message', 'dismiss')}</div></>}
    {notice?.identity === identity && !notice.sourceId && <p role="status">{notice.text}</p>}
  </section> : enabled && notice?.identity === identity && notice.stage
    ? <ErrorToast message={`${notice.text} Send checks the upload again. You can remove the file or keep your draft.`} id="verse-room-upload-error" />
    : null;
  return render;
}

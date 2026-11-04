import { useEffect, useRef, useState } from 'react';
import axios from '../../../../../axios.jsx';
import { recoveryOwner, recoveryStore } from '../../../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../../../platform/sessionBoundary.js';
import { attachmentAccept, checkAttachment } from '../../../../../main/messages/lib/attachmentTypes.js';
import { unusableFileMessage } from '../../../../../platform/mediaRefusal.js';
import InfoLink from '../../../../../pages/legal/InfoLink.jsx';
import HubUnknownChoice from './HubUnknownChoice.jsx';
import { hubTerminalState } from './hubTerminalRecovery.js';
import { reliableSendTransport } from './browserReliableSendTransport.js';
import { channelRetryPrefix, channelRetryKey, recoverFailedChannel, channelReleasedWithoutReceipt } from './channelAdmissionRetry.js';
import '../../../../../platform/nativeDmFailureRecovery.css';

export default function useChannelFailureRecovery({ enabled, account, verseId, roomId, channelId, self, refresh, restoreDraft }) {
  enabled = Boolean(enabled && [account, verseId, roomId, channelId, self].every(value => Number.isSafeInteger(value) && value > 0));
  const target = { verseType: 'channel_hub', verseId, roomId, channelId };
  const identity = JSON.stringify([enabled, account, verseId, roomId, channelId, self]);
  const active = useRef(identity); active.current = identity;
  const mounted = useRef(true), picker = useRef(null), flights = useRef(new Set());
  const latestRefresh = useRef(refresh); latestRefresh.current = refresh;
  const latestRestore = useRef(restoreDraft); latestRestore.current = restoreDraft;
  const [revision, setRevision] = useState(0), [busy, setBusy] = useState(new Set()), [notice, setNotice] = useState(null);
  void revision;
  useEffect(() => {
    mounted.current = true;
    const clear = () => picker.current?.();
    const stop = nativeSessionBoundary.onReset(clear);
    return () => { mounted.current = false; clear(); stop(); };
  }, []);
  useEffect(() => () => picker.current?.(), [identity]);
  const chooseFiles = sourceId => new Promise(resolve => {
    if (picker.current) { resolve([]); return; }
    const input = document.createElement('input'); input.type = 'file'; input.multiple = true;
    input.accept = attachmentAccept('channelHub'); input.hidden = true; input.dataset.channelScanRetryPicker = sourceId;
    let finished = false;
    const done = value => { if (finished) return; finished = true; input.remove(); picker.current = null; resolve(value); };
    picker.current = () => done([]);
    input.addEventListener('cancel', () => done([]), { once: true });
    input.onchange = () => done([...input.files || []].map(file => checkAttachment(file, 'channelHub')).filter(item => item.ok).map(item => item.file));
    document.body.appendChild(input); input.click();
  });
  const run = async (sourceId, mode) => {
    const started = identity, owned = recoveryOwner(account), flight = `${identity}:${sourceId}`;
    const current = () => enabled && owned() && mounted.current && active.current === started;
    if (!current() || flights.current.has(flight)) return;
    flights.current.add(flight); setBusy(previous => new Set(previous).add(flight)); setNotice(null);
    try {
      const complete = await recoverFailedChannel({ http: axios, transport: reliableSendTransport, store: recoveryStore, account, target, sourceId, self,
        owned, current, mode, restoreDraft: draft => current() && latestRestore.current?.(draft),
        chooseFiles: () => chooseFiles(sourceId), onChange: () => { if (current()) setRevision(value => value + 1); } });
      if (current() && complete && mode === 'discard') setNotice({ identity, text: 'The earlier message may still appear. Your text is in the draft. The failed original can be removed separately.' });
      if (current() && complete && mode === 'dismiss') setNotice({ identity, text: 'Saved message dismissed. The failed original can be removed separately.' });
      if (current() && complete) await latestRefresh.current?.();
    } catch (error) {
      if (current()) setNotice({ identity, text: error?.code || error?.response ? 'The outcome is not confirmed. Your saved submission is kept.' : error.message });
    } finally {
      flights.current.delete(flight);
      if (mounted.current) { setBusy(previous => { const next = new Set(previous); next.delete(flight); return next; }); setRevision(value => value + 1); }
    }
  };
  const button = (id, label, mode) => <button type="button" disabled={busy.has(`${identity}:${id}`)}
    onClick={event => { event.stopPropagation(); void run(id, mode); }}>{label}</button>;
  const controls = message => {
    const id = String(message.id), actionable = enabled && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
    const row = actionable ? recoveryStore.get(account, channelRetryKey(target, id)) : null;
    return <div className="verse-dm-failure" data-channel-failed={id}>
      {message.safeText && <p>{message.safeText}</p>}<p role="status">Not sent</p>
      {actionable && <div>{<>
        {hubTerminalState(row) ? button(id, 'Dismiss saved message', 'dismiss') : button(id, row?.receipt ? 'Finish removal' : row ? 'Check delivery' : 'Not sent · Tap to try again', row ? 'check' : 'retry')}
        {!row && button(id, 'Remove', 'remove')}</>}</div>}
    </div>;
  };
  const recoveryRows = enabled ? <>
    {recoveryStore.entries(account, channelRetryPrefix(target)).map(({ value: row }) => <section className="verse-dm-failure" key={row.sourceId} data-channel-recovery={row.sourceId}>
      {row.stopped !== 'committed_unavailable' && row.body && <p>{row.body}</p>}
      {row.stopped !== 'committed_unavailable' && !row.refusal && row.files?.map((file, index) => <p key={index}>{file.name}</p>)}
      {row.refusal ? <p>{row.refusal === 'invalid_media_bytes' ? "This upload couldn't be posted." : unusableFileMessage(row.refusal)}</p>
        : row.stopped === 'committed_unavailable' ? <p>This message is no longer available.</p>
        : row.stopped === 'content_refused' ? <p>This message can't be sent. <InfoLink to="/community-guidelines">Community guidelines</InfoLink></p>
          : hubTerminalState(row) ? <p>This message couldn't be sent. Dismiss to restore the text to your draft.</p>
          : channelReleasedWithoutReceipt(row) ? <p>Your submission is saved.</p>
            : row.review ? <p>This saved message needs a delivery check.</p> : <p>Your original submission is saved.</p>}
      {hubTerminalState(row) ? <div>{button(row.sourceId, 'Dismiss saved message', 'dismiss')}</div> : <div>{row.receipt ? button(row.sourceId, 'Finish removal', 'check') : <>
        {button(row.sourceId, 'Check delivery', 'check')}
        {!row.action && !row.refusal && !row.stopped && !row.review && button(row.sourceId, 'Retry saved message', 'retry')}
      </>}</div>}
      {restoreDraft && row.action && !row.receipt && !row.review && !row.stopped && !row.refusal && <HubUnknownChoice
        disabled={busy.has(`${identity}:${row.sourceId}`)} onDiscard={() => void run(row.sourceId, 'discard')} />}
    </section>)}
    {notice?.identity === identity && <p className="verse-dm-failure" role="status">{notice.text}</p>}
  </> : null;
  return { controls, recoveryRows };
}

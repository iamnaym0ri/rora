import { useEffect, useRef, useState } from 'react';
import { composingHubAttachments } from '../../../platform/useReliableAction.js';
import { recoveryOwner } from '../../../platform/browserRecovery.js';
import InfoLink from '../../../pages/legal/InfoLink.jsx';
import HubUnknownChoice from '../../../blocks/features/channel-hub/runtime/send/HubUnknownChoice.jsx';
import { hubTerminalState, hubTerminalMessage } from '../../../blocks/features/channel-hub/runtime/send/hubTerminalRecovery.js';

export default function HubComposerRecovery({ account, scope, target, sending, restoreDraft, refresh }) {
  const identity = JSON.stringify([account, scope, target]);
  const active = useRef(identity); active.current = identity;
  useEffect(() => { active.current = identity; return () => { active.current = null; }; }, [identity]);
  const latest = useRef({ restoreDraft, refresh }); latest.current = { restoreDraft, refresh };
  const flight = useRef(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(null);
  let row;
  try { row = target && composingHubAttachments.saved(account, scope, target); } catch { row = null; }
  const terminal = hubTerminalState(row);
  const run = async mode => {
    if (flight.current || sending) return;
    flight.current = true; setBusy(true);
    const owned = recoveryOwner(account), current = () => owned() && active.current === identity;
    try {
      const restore = draft => current() && latest.current.restoreDraft(draft);
      const discarded = mode === 'discard' && await composingHubAttachments.discardUnknown(account, scope, target, restore);
      const dismissed = mode === 'dismiss' && await composingHubAttachments.dismissTerminal(account, scope, target, restore);
      if (mode === 'check') await composingHubAttachments.check(account, scope, target);
      if (!current()) return;
      const saved = composingHubAttachments.saved(account, scope, target);
      if (saved?.receipt) {
        await composingHubAttachments.consumed(account, scope);
        if (!current()) return;
        setNotice({ identity, text: 'The earlier message was sent. Your current draft was kept.' });
        await latest.current.refresh();
      } else setNotice({ identity, text: dismissed ? terminal === 'committed_unavailable' ? 'This message is no longer available.' : 'Saved message dismissed. Your draft is kept; pick attachments again before sending.'
        : discarded ? 'Text restored to draft. Pick attachments again. The earlier message may still appear.'
        : saved?.stopped === 'committed_unavailable' ? 'This message is no longer available.'
          : 'Delivery was not confirmed. The earlier message may still appear.' });
    } catch (error) {
      if (current()) setNotice({ identity, text: error?.response ? 'Could not check delivery. Your saved message is kept.' : error.message });
    } finally { flight.current = false; setBusy(false); }
  };
  return <>
    {(terminal || row?.action && !row.held && !row.stopped) && !sending && <section className="verse-dm-failure" aria-label="Saved Hub message">
      {terminal !== 'committed_unavailable' && <p>{row.action?.body}</p>}
      {terminal ? <><p role="status">{hubTerminalMessage(terminal)}</p>
        {['refused', 'content_refused'].includes(terminal) && <InfoLink to="/community-guidelines">Community guidelines</InfoLink>}
        <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={busy} onClick={() => void run('dismiss')}>Dismiss saved message</button></> : <>
      <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={busy} onClick={() => void run('check')}>Check delivery</button>
      {!row.receipt && <HubUnknownChoice disabled={busy} onDiscard={() => void run('discard')} />}</>}
    </section>}
    {notice?.identity === identity && <p className="verse-dm-failure" role="status">{notice.text}</p>}
  </>;
}

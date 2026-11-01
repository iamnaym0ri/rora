import { useEffect, useRef, useState } from 'react';
import { composingHubAttachments } from '../../../platform/useReliableAction.js';
import { recoveryOwner } from '../../../platform/browserRecovery.js';
import HubUnknownChoice from '../../../blocks/features/channel-hub/runtime/send/HubUnknownChoice.jsx';

export default function HubComposerRecovery({ account, scope, target, sending, restoreDraft, refresh }) {
  const identity = JSON.stringify([account, scope, target]);
  const active = useRef(identity); active.current = identity;
  useEffect(() => { active.current = identity; return () => { active.current = null; }; }, [identity]);
  const latest = useRef({ restoreDraft, refresh }); latest.current = { restoreDraft, refresh };
  const flight = useRef(false);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(null);
  let row;
  try { row = target && composingHubAttachments.saved(account, scope, target); } catch { row = null; }
  const run = async discard => {
    if (flight.current || sending) return;
    flight.current = true; setBusy(true);
    const owned = recoveryOwner(account), current = () => owned() && active.current === identity;
    try {
      const discarded = discard && await composingHubAttachments.discardUnknown(account, scope, target,
        draft => current() && latest.current.restoreDraft(draft));
      if (!discard) await composingHubAttachments.check(account, scope, target);
      if (!current()) return;
      const saved = composingHubAttachments.saved(account, scope, target);
      if (saved?.receipt) {
        await composingHubAttachments.consumed(account, scope);
        if (!current()) return;
        setNotice({ identity, text: 'The earlier message was sent. Your current draft was kept.' });
        await latest.current.refresh();
      } else setNotice({ identity, text: discarded ? 'Text restored to draft. Pick attachments again. The earlier message may still appear.'
        : saved?.stopped === 'committed_unavailable' ? 'This message is no longer available.'
          : 'Delivery was not confirmed. The earlier message may still appear.' });
    } catch (error) {
      if (current()) setNotice({ identity, text: error?.response ? 'Could not check delivery. Your saved message is kept.' : error.message });
    } finally { flight.current = false; setBusy(false); }
  };
  return <>
    {row?.action && !row.held && !row.stopped && !sending && <section className="verse-dm-failure" aria-label="Saved Hub message">
      <p>{row.action.body}</p>
      <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={busy} onClick={() => void run(false)}>Check delivery</button>
      {!row.receipt && <HubUnknownChoice disabled={busy} onDiscard={() => void run(true)} />}
    </section>}
    {notice?.identity === identity && <p className="verse-dm-failure" role="status">{notice.text}</p>}
  </>;
}

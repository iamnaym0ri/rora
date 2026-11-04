import MessageDelivery from './MessageDelivery.jsx';
import HubUnknownChoice from '../../../blocks/features/channel-hub/runtime/send/HubUnknownChoice.jsx';
import { useRef, useState } from 'react';

export default function LookIntoSendRecovery({ guard, sending, check, retry, discard }) {
  const flight = useRef(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  if (!guard || sending) return null;
  return <article className="main-chat-row is-self is-failed" aria-label="Saved message">
    <div className="main-chat-row-body">
      {guard.text && <p className="main-chat-text">{guard.text}</p>}
      <MessageDelivery unknown={guard.unknown} check={check} retry={retry}
        message={guard.hasMedia ? 'Your draft is kept. Attachments may need to be selected again.' : null} />
      {guard.unknown ? <HubUnknownChoice disabled={busy} onDiscard={async () => {
        if (flight.current) return;
        flight.current = true; setBusy(true); setNotice('');
        try { if (!await discard()) setNotice('Your saved message is kept. Clear or save a newer draft before discarding.'); }
        catch { setNotice('Could not save the draft. Your message is kept.'); }
        finally { flight.current = false; setBusy(false); }
      }} /> : null}
      {notice && <p role="status">{notice}</p>}
    </div>
  </article>;
}

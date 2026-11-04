import { useRef, useState } from 'react';
import './messageDelivery.css';

// Presentation only: the supplied handler owns receipt checks and replay.
// Unknown delivery is never presented as a definite failure or a new send.
export default function MessageDelivery({ pending, message, unknown = false, retry, check, disabled = false, report }) {
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (pending) return null;
  const action = unknown ? check : retry;
  const label = unknown ? 'Delivery not confirmed · Check delivery' : 'Not sent · Tap to try again';
  const run = async handler => {
    if (!handler || disabled || flight.current) return;
    flight.current = true; setBusy(true); setError('');
    try { await handler(); } catch { setError('Could not complete this action. Your message is kept.'); }
    finally { flight.current = false; setBusy(false); }
  };
  return <div className="rora-message-delivery">
    {action ? <button type="button" disabled={disabled || busy} onClick={() => void run(action)}>{label}</button>
      : <span role="status">{unknown ? 'Delivery not confirmed' : 'Not sent'}</span>}
    {message && message !== 'Not sent' && message !== 'Delivery not confirmed' ? <small role="status">{message}</small> : null}
    {report ? <button type="button" disabled={disabled || busy} onClick={() => void run(report)}>Report bug</button> : null}
    {error ? <small role="status">{error}</small> : null}
  </div>;
}

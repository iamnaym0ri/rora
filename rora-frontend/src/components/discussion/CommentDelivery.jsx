import { useRef, useState } from 'react';
import ErrorToast from '../../platform/ErrorToast.jsx';

// UI adapter only. Retry belongs to the resource controller and never mints
// an operation. Report transport will be supplied by the B5 server contract.
export default function CommentDelivery({ pending, message, retry, retryLabel = 'Retry', report, cancel }) {
  const [reportError, setReportError] = useState('');
  const flight = useRef(false);
  if (pending) return <span className="rora-sr-only" role="status">Sending</span>;
  return <div className="rora-comment-delivery" role="status">
    {message ? <small>{message}</small> : null}
    <div>
      {retry ? <button type="button" onClick={retry}>{retryLabel}</button> : null}
      <button type="button" onClick={async () => {
        if (flight.current) return;
        setReportError('');
        if (!report) { setReportError('Bug reporting is not available yet. Your change is kept.'); return; }
        flight.current = true;
        try { await report(); } catch { setReportError('Could not report this problem. Try again.'); }
        finally { flight.current = false; }
      }}>Report bug</button>
      {cancel ? <button type="button" onClick={cancel}>Cancel</button> : null}
    </div>
    <ErrorToast message={reportError} id="comment-delivery-report-error" />
  </div>;
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import axios from '../../axios.jsx';
import InfoLink from '../../pages/legal/InfoLink.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import useDismissLayer from '../../platform/useDismissLayer.js';
import { exitMs } from '../../platform/motionPreference.js';
import { confirmRora } from '../../platform/confirmRora.js';
import useModalFocus from '../mobile/useModalFocus.js';
import useBodyScrollLock from '../mobile/useBodyScrollLock.js';
import { submitContentReport, reportFailureMessage } from './reportSubmission.js';
import { REPORT_REASONS, REPORT_SUBJECT_TYPES, describeReportSubject } from './reportCatalog.js';

// Provider-owned: portal to body, never depend on a Main shell ancestor for
// positioning. The old phone sheet locked Main while rendering below it.
export default function ReportUserModal({ subject, onClose, onResolved }) {
  const subjectType = subject?.subjectType || REPORT_SUBJECT_TYPES.USER;
  const subjectLabel = subject?.callSessionId != null
    ? (subject?.displayName || subject?.username || 'this participant')
    : describeReportSubject(subjectType, subject?.displayName || subject?.username);
  const [reasonCode, setReasonCode] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);
  const sending = useRef(false);
  const mounted = useRef(true);
  const closeTimer = useRef(null);
  const cardRef = useRef(null);
  const layerRef = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; window.clearTimeout(closeTimer.current); };
  }, []);
  const requestClose = () => {
    if (sending.current || closeTimer.current) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(onClose, exitMs(160));
  };
  useDismissLayer(true, requestClose);
  useBodyScrollLock(true);
  useModalFocus({ active: true, containerRef: cardRef, layerRef, onEscape: requestClose });
  const detailsRequired = reasonCode === 'other';
  // Retain the server's four-character minimum until C5-6 supersedes it.
  const missingDetails = detailsRequired && details.trim().length < 4;
  const canSubmit = !!reasonCode && !missingDetails && !busy && !closing;
  const submit = async () => {
    if (!canSubmit || sending.current) return;
    sending.current = true;
    const session = nativeSessionBoundary.capture();
    const owns = () => mounted.current && nativeSessionBoundary.current(session);
    setBusy(true); setError('');
    try {
      const result = await submitContentReport(axios, { ...subject, subjectType }, reasonCode, details);
      if (!owns()) return;
      onResolved?.({ ...result, reasonCode, subjectType, subjectId: subject.subjectId });
      confirmRora(result.action === 'already_reported' ? 'Already reported' : 'Report sent');
      sending.current = false;
      requestClose();
    } catch (err) {
      if (owns()) {
        const message = reportFailureMessage(err);
        setError(message);
      }
    } finally {
      sending.current = false;
      if (owns()) setBusy(false);
    }
  };
  return createPortal(
    <div ref={layerRef} className={`rora-mod-overlay rora-report-overlay${closing ? ' is-closing' : ''}`}
      onMouseDown={event => { if (event.target === event.currentTarget && !details.trim()) requestClose(); }}>
      <section ref={cardRef} className="rora-mod-card is-report" role="dialog" aria-modal="true"
        aria-labelledby="rora-report-title" aria-describedby="rora-report-subject" tabIndex={-1}>
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy"><h3 id="rora-report-title">Report</h3><p id="rora-report-subject">{subjectLabel}</p></div>
          <button type="button" className="rora-mod-close" aria-label="Close report" disabled={busy || closing} onClick={requestClose}><X size={16} /></button>
        </header>
        <div className="rora-mod-body">
          {subject?.callSessionId != null ? <p className="rora-mod-note">Calls are encrypted in transit and not recorded. Reports can include participant and call details.</p> : null}
          <div className="rora-mod-reasons" role="radiogroup" aria-label="Reason for reporting">
            {REPORT_REASONS.map(option => (
              <label key={option.code} className={`rora-mod-reason${reasonCode === option.code ? ' is-on' : ''}`}>
                <input type="radio" name="rora-report-reason" value={option.code} checked={reasonCode === option.code}
                  onChange={() => setReasonCode(option.code)} disabled={busy || closing} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
          <label className="rora-mod-field">
            <span>Additional information{detailsRequired ? ' (required)' : ' (optional)'}</span>
            <textarea value={details} onChange={event => setDetails(event.target.value.slice(0, 2000))}
              rows={3} maxLength={2000} required={detailsRequired} aria-describedby={missingDetails ? 'rora-report-required' : undefined}
              placeholder="Add context for the reviewer" disabled={busy || closing} />
            {missingDetails ? <small id="rora-report-required">Add at least 4 characters to report Other.</small> : null}
          </label>
          <p className="rora-mod-note"><span>For an intimate image shared without consent, <InfoLink to="/contact#intimate-image-removal" onClick={onClose}>request removal here</InfoLink>. <InfoLink to="/contact#privacy-requests" onClick={onClose}>Privacy and account eligibility requests</InfoLink> are also available without an account. Do not send copies of illegal imagery.</span></p>
          {/* 2.2.19h review: a report that did not go through (child-safety reports included) stays said in the
              dialog, as the Verse report sheet does: the dialog makes the app behind it inert, so a toast there is
              never announced. */}
          {error ? <p className="rora-mod-error" role="alert">{error}</p> : null}
        </div>
        <footer className="rora-mod-foot"><button type="button" className="rora-mod-btn is-primary is-danger" disabled={!canSubmit}
          aria-describedby={missingDetails ? 'rora-report-required' : undefined} onClick={submit}>{busy ? 'Sending…' : 'Report'}</button></footer>
      </section>
    </div>, document.body,
  );
}

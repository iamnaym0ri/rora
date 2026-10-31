import { useRef, useState } from 'react';
import axios from '../axios.jsx';
import InfoPageFrame from './legal/InfoPageFrame.jsx';
import InfoLink from './legal/InfoLink.jsx';
import { deliverNotice, GOOD_FAITH_STATEMENT, noticeFailure, noticePayload, TAKEDOWN_STORAGE_KEY } from './legal/takedownSubmission.js';
import './legal/takedown-request.css';

const empty = { requesterRole: 'depicted_person', signatureName: '', contactEmail: '', contactPhone: '', contentLocations: '', description: '', goodFaithConfirmed: false };
function readPending() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(TAKEDOWN_STORAGE_KEY) || 'null');
    if (!saved || typeof saved.clientRequestId !== 'string' || !Array.isArray(saved.contentLocations)) return null;
    return saved;
  } catch { return null; }
}
function dateLabel(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Check your request reference with Rora';
}

export default function TakedownRequest() {
  const [pending, setPending] = useState(readPending);
  const [values, setValues] = useState(() => pending ? { ...empty, ...pending, contentLocations: pending.contentLocations.join('\n') } : empty);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const flight = useRef(false);
  const feedback = useRef(null);
  const change = event => setValues(current => ({ ...current, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (flight.current) return;
    flight.current = true;
    setBusy(true); setError('');
    let payload = pending;
    let stored = Boolean(pending);
    try {
      if (!payload) {
        payload = noticePayload(values, crypto.randomUUID());
        // Save before POST. Storage failure means nothing is sent. This tab's
        // snapshot is removed on receipt; no notice is put in account storage.
        sessionStorage.setItem(TAKEDOWN_STORAGE_KEY, JSON.stringify(payload));
        stored = true;
        setPending(payload);
      }
      const received = await deliverNotice(axios, payload, { recover: Boolean(pending) });
      setResult(received);
      setValues(empty); setPending(null);
      try { sessionStorage.removeItem(TAKEDOWN_STORAGE_KEY); } catch { /* Receipt remains authoritative. */ }
    } catch (failure) {
      if (!stored) setError(payload ? 'This tab could not keep the request. Nothing was sent. Keep this form open and try again.' : failure.message);
      else {
        const outcome = noticeFailure(failure);
        setError(outcome.message);
        if (outcome.editable) {
          sessionStorage.removeItem(TAKEDOWN_STORAGE_KEY);
          setPending(null);
        }
      }
    } finally {
      flight.current = false; setBusy(false);
      requestAnimationFrame(() => feedback.current?.focus());
    }
  }

  return <InfoPageFrame title="Request intimate image removal" className="takedown-page">
    <main className="takedown-content">
      <p>You or your authorized representative can request removal of intimate imagery shared without your consent, including altered or AI-generated imagery. No account is needed.</p>
      <p><strong>Do not upload or attach the imagery.</strong> Give its Rora link or describe where it appears. Read the <InfoLink to="/contact#intimate-image-removal">removal instructions</InfoLink> and <InfoLink to="/privacy">Privacy Policy</InfoLink>.</p>
      {result ? <section className="takedown-receipt" aria-labelledby="receipt-heading" ref={feedback} tabIndex={-1}>
        <h2 id="receipt-heading">Request received</h2>
        <p>Save this reference: <strong>{result.reference}</strong></p>
        <dl><dt>Received</dt><dd>{dateLabel(result.receivedAt)}</dd><dt>Removal deadline</dt><dd>{dateLabel(result.dueAt)}</dd></dl>
        <p>This receipt confirms your request was recorded. It does not mean the content has already been removed.</p>
        <p>For follow-up, email <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a> with your reference.</p>
      </section> : <form onSubmit={submit} className="takedown-form">
        <fieldset disabled={busy || Boolean(pending)}>
          <legend>Your request</legend>
          <label>I am<select name="requesterRole" value={values.requesterRole} onChange={change}><option value="depicted_person">The depicted person</option><option value="authorized_representative">Their authorized representative</option></select></label>
          <label>Content locations (one per line)<textarea name="contentLocations" rows={4} required value={values.contentLocations} onChange={change} aria-describedby="locations-help" /></label>
          <p id="locations-help">1–20 Rora links or descriptions, up to 2,048 characters each.</p>
          <label>Description<textarea name="description" rows={5} required maxLength={4000} value={values.description} onChange={change} aria-describedby="description-help" /></label>
          <p id="description-help">Explain why you believe it was shared without consent. Representatives: include your relationship and authority to act. Tell us if contacting you could put you at risk.</p>
          <label>Safe contact email<input name="contactEmail" type="email" required maxLength={320} autoComplete="email" value={values.contactEmail} onChange={change} /></label>
          <label>Phone (optional)<input name="contactPhone" type="tel" minLength={3} maxLength={40} autoComplete="tel" value={values.contactPhone} onChange={change} /></label>
          <label>Electronic signature — type your full name<input name="signatureName" required minLength={2} maxLength={200} autoComplete="name" value={values.signatureName} onChange={change} /></label>
          <label className="takedown-confirm"><input type="checkbox" name="goodFaithConfirmed" required checked={values.goodFaithConfirmed} onChange={change} /><span>{GOOD_FAITH_STATEMENT}</span></label>
        </fieldset>
        <p>After you submit, this tab keeps the request until a receipt is confirmed so you can check it without filing twice. Keep the tab open if the connection fails.</p>
        {pending && !busy && <p>Your submitted details are kept unchanged while we check for a receipt.</p>}
        <p ref={feedback} tabIndex={-1} role={error ? 'alert' : 'status'}>{error || (busy ? 'Checking your request…' : '')}</p>
        <button className="info-action" type="submit" disabled={busy}>{busy ? 'Checking…' : pending ? 'Check and retry request' : 'Submit removal request'}</button>
      </form>}
    </main>
  </InfoPageFrame>;
}

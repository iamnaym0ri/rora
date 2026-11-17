import { useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { HELD_TEXT_PATH } from '../../platform/heldText.js';
import { mainProfileHeldScope, mainProfileHeldStatus, PROFILE_FIELD_LABELS } from '../../platform/profileHeldSave.js';
import InfoLink from '../../pages/legal/InfoLink.jsx';
import ErrorToast from '../../platform/ErrorToast.jsx';
import './ProfileSaveReview.css';

export default function ProfileSaveReview({ accountId, model, saveError }) {
  const [checking, setChecking] = useState(null), [error, setError] = useState('');
  const flight = useRef(null);
  useEffect(() => {
    const abort = () => { flight.current?.abort(); flight.current = null; };
    const release = nativeSessionBoundary.onReset(() => { abort(); setChecking(null); setError(''); });
    return () => { release(); abort(); };
  }, [accountId]);
  const check = async item => {
    if (flight.current || String(nativeSessionBoundary.account()) !== String(accountId)) return;
    const abort = new AbortController(), generation = nativeSessionBoundary.capture();
    const current = () => flight.current === abort && nativeSessionBoundary.current(generation);
    flight.current = abort; setChecking(item.heldId); setError('');
    try {
      const response = await axios.get(`${HELD_TEXT_PATH}/${encodeURIComponent(item.heldId)}`, { signal: abort.signal });
      if (!current()) return;
      const held = mainProfileHeldStatus(response.data, mainProfileHeldScope(accountId), item.heldId);
      if (held) model.accept(held);
      else {
        await model.refresh();
        if (current() && response.data.item.state === 'unresolved') setError('This profile change could not be confirmed. Check your profile before saving again.');
      }
    } catch {
      if (current()) setError('Couldn’t confirm the review status. Your changes are kept.');
    } finally {
      if (current()) { flight.current = null; setChecking(null); }
    }
  };
  // Release 2.2.19h: a failed save or status check is a 5-second toast, not a line in this box; the box itself shows
  // only while there is something waiting for review (or the review list could not be read).
  const failure = <ErrorToast message={saveError || error} id="profile-save-review-error" />;
  if (!model.items.length && !model.error) return <>{failure}</>;
  return <>{failure}<section className="main-profile-save-review" aria-label="Your profile changes waiting for review">
    {model.error ? <><p role="status">{model.error}</p><button type="button" onClick={model.refresh} disabled={model.loading}>Check review status</button></> : null}
    {model.items.map(item => <div key={item.heldId} data-held-id={item.heldId}>
      <strong>Your profile change is waiting for review</strong>
      <p>{item.deliveryUnconfirmed ? 'This profile change could not be confirmed. Check your profile before saving again.' : 'Your profile has not been confirmed as updated.'}</p>
      <p>Waiting for review: {item.heldFields.map(field => PROFILE_FIELD_LABELS[field]).join(', ')}.</p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.text}</p>
      {item.notApplied.length ? <p>Not applied by this review: {item.notApplied.map(field => PROFILE_FIELD_LABELS[field]).join(', ')}. These need a separate save after review.</p> : null}
      <p><InfoLink to="/community-guidelines">Community guidelines</InfoLink></p>
      <button type="button" onClick={() => void check(item)} disabled={Boolean(checking) || model.loading}>{checking === item.heldId ? 'Checking…' : 'Check review status'}</button>
    </div>)}
  </section></>;
}

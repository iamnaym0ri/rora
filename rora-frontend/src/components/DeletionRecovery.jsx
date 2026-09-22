import useDismissLayer from "../platform/useDismissLayer.js";
import { useState } from 'react';
import axios from '../axios.jsx';
import InfoLink from '../pages/legal/InfoLink.jsx';
export default function DeletionRecovery({ pending, onRestored, onExit }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A gate, not a layer: hardware back neither dismisses it nor passes through.
  useDismissLayer(true, () => {});
  const eligibilityClosure = pending.eligibilityClosure === true;
  const canRestore = !pending.forced && !eligibilityClosure && pending.status === 'pending' && new Date(pending.purge_after).getTime() > Date.now();
  return <div className="legal-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="recovery-title">
    <div className="legal-gate-card">
      <h1 id="recovery-title">{eligibilityClosure ? 'Your account is restricted for closure' : 'Your account is scheduled for deletion'}</h1>
      {eligibilityClosure ? <>
        <p>Your account is restricted following an eligibility review. This is separate from voluntary deletion and its recovery period.</p>
        <p>If there is a mistake, <InfoLink to="/contact#privacy-requests">request reconsideration</InfoLink> promptly. Restriction does not mean your data has already been erased. The operator can check whether correction is still possible; completed erasure cannot be undone.</p>
      </> : <>
        <p>Your content is hidden from ordinary Rora access. The recovery deadline is {new Date(pending.purge_after).toLocaleString()}.</p>
        <p>Signing in does not cancel deletion. Restore your account explicitly to resume using Rora before that deadline.</p>
      </>}
      {canRestore && <button className="legal-gate-accept-btn" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try { await axios.delete('/rora/main/account/deletion'); await onRestored(); }
        catch (e) { setError(e.response?.data?.message || 'Restoration could not be completed. Try again or contact us.'); }
        finally { setBusy(false); }
      }}>{busy ? 'Restoring…' : 'Restore my account'}</button>}
      {!canRestore && !eligibilityClosure && <p>The recovery window has closed. Contact us for help with your rights or a mistake.</p>}
      <div className="legal-gate-links"><InfoLink to="/privacy">Privacy</InfoLink><InfoLink to="/terms">Terms</InfoLink><InfoLink to="/contact">Help and requests</InfoLink></div>
      <button className="legal-gate-inline-btn" disabled={busy} onClick={async () => { try { await onExit(); } catch { setError('Logout failed. Please try again.'); } }}>Log out</button>
      {error && <p role="alert">{error}</p>}
    </div>
  </div>;
}

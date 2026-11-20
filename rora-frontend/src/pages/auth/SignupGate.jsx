import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import SignupLayout from './SignupLayout.jsx';
import InfoLink from '../legal/InfoLink.jsx';
import { withNextQuery } from '../../main/utils/authNext.js';
import { COUNTRY_UNAVAILABLE, REGION_REQUIRES_ADULT, US_REGIONS } from './signupGates.js';

// `loginTo` (release 2.2.19n, N10): the Log in link a screen builds itself, so an add-account flow keeps its way back.
export default function SignupGate({ code, nextPath, loginTo = '', busy = false, stopped = false, notice = '', onRegionSubmit, onReturn }) {
  const heading = useRef(null);
  const [region, setRegion] = useState('');
  const [error, setError] = useState('');
  const needsRegion = code === 'region_required';
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [code]);
  return <SignupLayout><div className="auth-entry-card signup-gate">
    <div className="auth-entry-header">
      <p className="auth-entry-kicker">{needsRegion ? 'One more detail' : 'Account availability'}</p>
      <h1 ref={heading} tabIndex={-1}>{needsRegion ? 'Choose your state to continue' : code === 'country_not_available' ? COUNTRY_UNAVAILABLE : REGION_REQUIRES_ADULT}</h1>
    </div>
    {needsRegion ? <form className="auth-entry-form signup-region" noValidate onSubmit={event => {
      event.preventDefault();
      if (busy || stopped) return;
      if (!US_REGIONS.some(([value]) => value === region)) { setError('Choose your state to continue.'); return; }
      setError('');
      void onRegionSubmit(region);
    }}>
      <p>Choose the U.S. state or territory where you are now. We use this for this account check and do not save it to your profile.</p>
      <div className="auth-entry-field">
        <label htmlFor="signup-region">State or territory</label>
        <select id="signup-region" value={region} disabled={busy || stopped} required aria-invalid={Boolean(error)} aria-describedby={error ? 'signup-region-error' : undefined} onChange={event => { setRegion(event.target.value); setError(''); }}>
          <option value="">Select your state or territory</option>
          {US_REGIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {error && <p id="signup-region-error" className="auth-entry-field-error" role="alert">{error}</p>}
      </div>
      {notice && <p className="auth-entry-field-error" role="alert">{notice}</p>}
      <button type="submit" className="auth-entry-submit" disabled={busy || stopped}>{busy ? 'Checking…' : 'Continue'}</button>
    </form> : <p><InfoLink to="/contact#privacy-requests">Contact support</InfoLink> if you need help with this account check.</p>}
    <p className="auth-entry-footer-copy"><Link to={loginTo || withNextQuery('/login', nextPath)} onClick={onReturn}>Go to sign in</Link></p>
  </div></SignupLayout>;
}

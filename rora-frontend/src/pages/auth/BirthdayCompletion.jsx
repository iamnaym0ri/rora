import InfoLink from "../legal/InfoLink.jsx";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import { useAuth } from "../../useAuth.js";
import { normalizeNextPath } from "../../main/utils/authNext.js";
import SignupLayout from "./SignupLayout.jsx";
import BirthdayFields from "./BirthdayFields.jsx";
import { birthDateInputError } from "./birthdayPolicy.js";
import { currentPrivacyDocumentId, loadLegalSelection } from '../legal/currentLegal.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { birthdayAlreadyCompleted } from './signupGates.js';
import { syncStoreAgeSignal } from '../../platform/storeAgeSignals.js';

export default function BirthdayCompletion() {
  const { user } = useAuth();
  return <BirthdayCompletionForm key={user?.id ?? 'signed-out'} />;
}

function BirthdayCompletionForm() {
  const { user, setAuthedUser, logout, refreshUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [birthDate, setBirthDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(user?.eligibilityReviewRequired === true);
  const [leaving, setLeaving] = useState(false);
  const storePending = user?.ageSignalPending === true && user?.eligibilityReviewRequired === true;
  // This flow fills a missing date only. A saved/unknown birthday never turns
  // into an editable field when this component survives an account refresh.
  const canComplete = user?.birthdayRequired === true;

  async function submit(event) {
    event.preventDefault();
    if (busy || leaving || storePending || reviewRequired || !canComplete) return;
    const generation = nativeSessionBoundary.capture();
    const invalid = birthDateInputError(birthDate);
    if (invalid) { setError(invalid); return; }
    setBusy(true);
    setError("");
    const finish = () => {
      setAuthedUser({ ...user, birthdayRequired: false }, "birthday-complete");
      if (/^\/(?:login|register(?:\/complete)?)?\/?$/.test(location.pathname)) {
        const next = normalizeNextPath(new URLSearchParams(location.search).get("next"), "/app");
        navigate(next || "/app", { replace: true });
      }
    };
    try {
      // REFINEMENT 2.2.19z (#2700): the Privacy Policy the server has in force (currentLegal.js).
      const privacy = await currentPrivacyDocumentId();
      if (!nativeSessionBoundary.current(generation)) return;
      const { data } = await axios.post("/rora/main/auth/complete-birthday", { birthDate }, { headers: { 'X-Rora-Privacy-Document': privacy } });
      if (!nativeSessionBoundary.current(generation)) return;
      if (data?.birthdayRequired !== false) throw new Error("incomplete response");
      finish();
    } catch (failure) {
      if (!nativeSessionBoundary.current(generation)) return;
      if (birthdayAlreadyCompleted(failure)) { finish(); return; }
      if (failure.response?.data?.code === "eligibility_review_required") setReviewRequired(true);
      if (failure.response?.data?.code === "legal_version_stale") void loadLegalSelection({ refresh: true });
      setError(failure.response?.data?.details?.find(detail => detail.path === "birthDate")?.message
        || failure.response?.data?.message || "We couldn't save your birthday. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <SignupLayout>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">{storePending ? 'Account setup' : reviewRequired ? 'Account review' : 'One last detail'}</p>
          <h1>{storePending ? 'Confirm your age information' : reviewRequired ? 'Let’s review your birthday' : canComplete ? 'When’s your birthday?' : 'Birthday corrections'}</h1>
          <p>{storePending ? 'Your account was created, but your app store’s age information still needs to be recorded. Your account stays restricted until this is confirmed.' : reviewRequired ? 'An eligibility restriction is separate from a confirmed age finding or account deletion.' : canComplete ? `Welcome back${user?.name ? `, ${user.name}` : ''}. Add your birthday to finish setting up your account and continue to Rora.` : 'A saved birthday cannot be edited here. Contact support if you need to correct a mistake.'}</p>
        </div>
        {storePending ? <>
          <button type="button" className="auth-entry-submit" disabled={busy || leaving} onClick={async () => {
            if (busy || leaving) return;
            const generation = nativeSessionBoundary.capture();
            setBusy(true); setError('');
            try {
              const result = await syncStoreAgeSignal(() => refreshUser({ clearOnError: false }));
              if (!nativeSessionBoundary.current(generation)) return;
              if (result !== 'reported') setError('We couldn’t confirm your age information. Try again, or contact us for help.');
            } finally { setBusy(false); }
          }}>{busy ? 'Checking…' : 'Try again'}</button>
          <p><InfoLink to="/contact#privacy-requests">Contact us for help</InfoLink></p>
        </> : reviewRequired ? <p role="alert">Your account eligibility needs review. <InfoLink to="/contact#privacy-requests">Contact us about your birthday</InfoLink>. Your account stays restricted while we review it.</p> : !canComplete ? <p><InfoLink to="/contact#privacy-requests">Request a birthday correction</InfoLink></p> : <form noValidate className="auth-entry-form" onSubmit={submit}>
          <BirthdayFields registration={false} value={birthDate} onChange={value => { setBirthDate(value); setError(""); }} error={error} disabled={busy || leaving} />
          <button type="submit" className="auth-entry-submit" disabled={busy || leaving}>{busy ? "Saving your birthday…" : "Save and continue"}</button>
        </form>}
        <button type="button" className="signup-text-button" disabled={busy || leaving} onClick={async () => {
          setLeaving(true);
          try { await logout(); navigate("/login", { replace: true }); }
          catch { setError("We couldn't log you out. Please try again."); }
          finally { setLeaving(false); }
        }}>{leaving ? "Logging out…" : "Log out"}</button>
        {(reviewRequired || storePending) && error && <p className="auth-entry-field-error" role="alert">{error}</p>}
      </div>
    </SignupLayout>
  );
}

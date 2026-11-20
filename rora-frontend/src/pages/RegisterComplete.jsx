import { screenBirthday, birthdayScreenMessage } from "./auth/screenBirthday.js";
import { signupAgeSignal, retainSignupAgeSignal } from '../platform/storeAgeSignals.js';
import { shownLegalSubmission } from "./legal/currentLegal.js";
import { createIdempotencyKey } from "../main/utils/createIdempotencyKey.js";
import InfoLink from "./legal/InfoLink.jsx";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import SignupLayout from "./auth/SignupLayout.jsx";
import SignupProgress from "./auth/SignupProgress.jsx";
import BirthdayFields from "./auth/BirthdayFields.jsx";
import { birthDateError } from "./auth/birthdayPolicy.js";
import SignupGate from './auth/SignupGate.jsx';
import { signupCountryUnavailable, signupGateFailure } from './auth/signupGates.js';
import { loadSignupAvailability } from './auth/signupAvailability.js';
import { nativeSessionBoundary } from '../platform/sessionBoundary.js';
import { isAddingAccount, rememberDeviceLinkNotice, withAddAccount } from '../platform/accountSwitch.js';
import AuthAlert from "./auth/AuthAlert.jsx";

const LEGAL_REQUIRED_MESSAGE = "Agree to the Terms of Service and acknowledge the Privacy Policy to create an account.";
const REGISTER_COMPLETE_DRAFT_STORAGE_KEY = "rora:signup:register-complete:draft:v1";
const REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY = "rora:signup:register-complete:draft-local:v1";
// Form state and verification credentials live only in this tab's JavaScript
// memory. Purge both historical stores without reading or migrating secrets.
let volatileRegisterCompleteDraft = null;
function clearLegacyRegisterCompleteDraft() {
  if (typeof window === "undefined") return;
  for (const [storeName, key] of [["sessionStorage", REGISTER_COMPLETE_DRAFT_STORAGE_KEY], ["localStorage", REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY]]) {
    try { window[storeName].removeItem(key); } catch { /* Storage can be disabled. */ }
  }
}
function readRegisterCompleteDraft() {
  clearLegacyRegisterCompleteDraft();
  return volatileRegisterCompleteDraft;
}
function writeRegisterCompleteDraft(draft) {
  clearLegacyRegisterCompleteDraft();
  volatileRegisterCompleteDraft = draft;
}
function clearRegisterCompleteDraft() {
  clearLegacyRegisterCompleteDraft();
  volatileRegisterCompleteDraft = null;
}

function providerLabel(via) {
  const clean = String(via || "").trim().toLowerCase();
  if (clean === "google") return "Google";
  if (clean === "discord") return "Discord";
  if (clean === "apple") return "Apple";
  // Never show the word "OAuth" to someone finishing a signup.
  return "Provider";
}

export default function RegisterComplete() {
  const legalSubmissionKey = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setAuthedUser } = useAuth();
  const [signupGate, setSignupGate] = useState(() => {
    const code = new URLSearchParams(location.search).get('error');
    return ['country_not_available', 'region_requires_adult'].includes(code) ? code : null;
  });
  const [regionPayload, setRegionPayload] = useState(null);
  const completionBusy = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    void loadSignupAvailability().then(payload => {
      if (live.current && signupCountryUnavailable(payload)) setSignupGate('country_not_available');
    });
    return () => { live.current = false; };
  }, []);

  const [initialDraft] = useState(readRegisterCompleteDraft);
  const [signupParams] = useState(() => {
    const draft = initialDraft;
    const search = new URLSearchParams(location.search);
    const tokenFromSearch = String(search.get("token") || "").trim();
    const viaFromSearch = String(search.get("via") || "").trim().toLowerCase();
    const nextFromSearch = normalizeNextPath(search.get("next"), "");
    const fallbackToken = String(draft?.token || "").trim();
    const fallbackVia = String(draft?.via || "").trim().toLowerCase();
    const fallbackNext = normalizeNextPath(draft?.next, "");

    return {
      token: tokenFromSearch || fallbackToken,
      via: viaFromSearch || fallbackVia,
      next: nextFromSearch || fallbackNext,
    };
  });

  const token = signupParams.token;
  const via = signupParams.via;
  const nextPath = signupParams.next;
  const hasToken = !!token;
  // Release 2.2.19n (owner, 20 Nov: N10/N11): profile setup reached while adding an account keeps the flow (and its
  // way back) on its links to Create account and Log in.
  const addingAccount = isAddingAccount(location, user);
  const registerPath = withAddAccount(withNextQuery("/register", nextPath), { adding: addingAccount });
  const loginPath = withAddAccount(withNextQuery("/login", nextPath), { adding: addingAccount });
  const hiddenProviderFlow = (via === "google" && !AUTH_PROVIDER_FLAGS.google)
    || (via === "apple" && !AUTH_PROVIDER_FLAGS.apple);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    let changed = false;
    for (const key of ["token", "via", "error"]) {
      if (!params.has(key)) continue;
      params.delete(key);
      changed = true;
    }
    if (!changed) return;

    const nextSearch = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: nextSearch ? `?${nextSearch}` : "",
      },
      { replace: true }
    );
  }, [location.pathname, location.search, navigate]);

  // Release 2.2.17 (owner item 2): a provider sign-up goes straight to the profile step, and the birthday (when the
  // server still needs one) is asked on that step, not on a separate "Your account" step before it.
  // Release 2.2.16 (owner brief 2): profile setup asks the server whether it still needs a birthday. `null` while
  // asking; false when the provider supplied a complete one (the age check already passed on the server); true
  // otherwise. The provider's birthday itself never reaches this page.
  const [birthdayNeeded, setBirthdayNeeded] = useState(null);
  const headingRef = useRef(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);
  const formRef = useRef(null);
  const submitFlight = useRef(false);
  // An error appears in place, at its field; bring the first one into view (the birthday sits above the button).
  const revealFirstError = () => requestAnimationFrame(() => {
    formRef.current?.querySelector(".auth-entry-field-error")?.scrollIntoView({ block: "center" });
  });
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthdayError, setBirthdayError] = useState("");
  const [eligibilityBlocked, setEligibilityBlocked] = useState(false);
  const [backerKey, setBackerKey] = useState("");
  const [backerExpanded, setBackerExpanded] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [setupExpired, setSetupExpired] = useState(false);
  const [errors, setErrors] = useState({
    username: "",
    backerKey: "",
    form: "",
  });

  useEffect(() => {
    const draft = initialDraft;
    if (!draft) return;
    if (typeof draft.username === "string") setUsername(draft.username);
    if (typeof draft.displayName === "string") setDisplayName(draft.displayName);
    if (typeof draft.backerKey === "string") setBackerKey(draft.backerKey);
    if (typeof draft.legalAccepted === "boolean") setLegalAccepted(draft.legalAccepted);
  }, [initialDraft]);

  useEffect(() => {
    if (!token || signupGate) return undefined;
    let active = true;
    axios.post("/rora/main/auth/oauth/pending-signup", { signupToken: token }, { withCredentials: true })
      .then(({ data }) => {
        if (!active) return;
        setBirthdayNeeded(data?.birthdayNeeded !== false);
      })
      .catch((error) => {
        if (!active) return;
        const gate = signupGateFailure(error);
        if (gate && gate !== "region_required") { setSignupGate(gate); return; }
        const code = String(error?.response?.data?.code || "");
        const message = String(error?.response?.data?.message || "");
        setBirthdayNeeded(true);
        if (code === "token_expired" || code === "token_not_found") {
          setSetupExpired(true);
          clearRegisterCompleteDraft();
          setErrors({ username: "", backerKey: "", form: "This setup link expired. Start again from Register." });
          return;
        }
        // Under the minimum age (the provider's own birthday, or this session's earlier answer): the existing
        // refusal, in place. The server has already deleted the signup and every provider detail.
        if (code === "eligibility_review_required") { setBirthdayError(message); setEligibilityBlocked(true); return; }
        if (code.startsWith("eligibility_") && message) setErrors({ username: "", backerKey: "", form: message });
        // Anything else (offline, a server hiccup): the selector is shown, and completion still decides.
      });
    return () => { active = false; };
  }, [token, signupGate]);

  useEffect(() => {
    if (!token) return;
    writeRegisterCompleteDraft({
      token,
      via,
      next: nextPath,
      username,
      displayName,
      backerKey,
      legalAccepted,
      updatedAt: Date.now(),
    });
  }, [token, via, nextPath, username, displayName, backerKey, legalAccepted]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || submitFlight.current || completionBusy.current || !hasToken || setupExpired || signupGate || eligibilityBlocked || birthdayNeeded === null) return;

    // Every problem shows at once, each at its own field.
    const usernameCheck = validateUsername(String(username || ""));
    const invalidBirthday = birthdayNeeded === false ? "" : birthDateError(birthDate);
    setBirthdayError(invalidBirthday);
    setErrors({ username: usernameCheck.ok ? "" : usernameCheck.message, backerKey: "", form: legalAccepted ? "" : LEGAL_REQUIRED_MESSAGE });
    if (!usernameCheck.ok || invalidBirthday || !legalAccepted) { revealFirstError(); return; }

    submitFlight.current = true;
    try {
      // The server needs this session's eligibility answer before completion (eligibility_session_required).
      if (birthdayNeeded !== false) {
        setSubmitting(true);
        try { await screenBirthday(birthDate); }
        catch (error) {
          setSubmitting(false);
          const gate = signupGateFailure(error);
          if (gate && gate !== 'region_required') { setSignupGate(gate); return; }
          // Under the minimum age: the existing refusal, in place at the birthday.
          setBirthdayError(birthdayScreenMessage(error));
          if (error?.response?.data?.code === "eligibility_review_required") setEligibilityBlocked(true);
          revealFirstError();
          return;
        }
      }
      await completeProfile();
    } finally {
      submitFlight.current = false;
    }
  };

  // Retain the exact signup/consent request across the server's state fallback.
  const completeProfile = async (continuation = null, generation = nativeSessionBoundary.capture()) => {
    if (completionBusy.current || signupGate || !live.current) return;
    if (!nativeSessionBoundary.current(generation)) {
      setRegionPayload(previous => previous && ({ ...previous, stopped: true, notice: 'This signup session changed. Go to sign in to continue.' }));
      return;
    }
    completionBusy.current = true;
    let payload = continuation;
    setSubmitting(true);
    setErrors({ username: "", backerKey: "", form: "" });

    try {
      legalSubmissionKey.current ??= createIdempotencyKey();
      if (!payload) {
        const storeAge = await signupAgeSignal();
        payload = {
          signupToken: token,
          username: String(username || "").trim(),
          name: String(displayName || "").trim() || undefined,
          // Only when profile setup asked for it (release 2.2.16): a provider-supplied birthday stays on the server.
          ...(birthdayNeeded === false ? {} : { birthDate }),
          ...storeAge,
          backerKey: String(backerKey || "").trim() || undefined,
          acceptedTerms: legalAccepted,
          acceptedPrivacy: legalAccepted,
          shownLegal: shownLegalSubmission(legalSubmissionKey.current),
          next: nextPath || null,
        };
      }
      if (!live.current || !nativeSessionBoundary.current(generation)) return;
      const response = await axios.post('/rora/main/auth/oauth/complete-profile', payload, { withCredentials: true });
      if (!live.current || !nativeSessionBoundary.current(generation)) return;

      const nextUser = response?.data?.user;
      if (!nextUser?.id) throw new Error("Signup did not return a session.");
      // 2.2.19n (N11): an account this device could not add says so once it shows.
      rememberDeviceLinkNotice(response.data);
      setAuthedUser({ ...nextUser, ageSignalPending: response.data.ageSignalPending === true }, "oauth");
      retainSignupAgeSignal(response, payload.ageSignal);
      clearRegisterCompleteDraft();
      const returnedNext = normalizeNextPath(response?.data?.next, nextPath || "/app");
      navigate(returnedNext || "/app", { replace: true });
    } catch (error) {
      if (!live.current || !nativeSessionBoundary.current(generation)) return;
      const gate = signupGateFailure(error);
      if (gate === 'region_required') { setRegionPayload({ body: payload, generation }); return; }
      if (continuation && (!error.response || error.response.status >= 500)) {
        setRegionPayload(previous => ({ ...previous, stopped: true, notice: "We couldn't confirm account setup. Go to sign in to check your account." }));
        return;
      }
      setRegionPayload(null);
      if (gate) { setSignupGate(gate); return; }
      const code = String(error?.response?.data?.code || "").trim();
      const message = String(error?.response?.data?.message || "Unable to finish account setup.");
      const birthdayIssue = error?.response?.data?.details?.find(detail => detail.path === "birthDate");
      if (birthdayIssue || code === "invalid_birth_date" || code === "age_requirement_not_met" || code.startsWith("eligibility_")) {
        if (code === "eligibility_review_required") setEligibilityBlocked(true);
        // With no birthday on the form (the provider supplied it), the sentence shows in place at the top.
        if (birthdayNeeded === false) setErrors({ username: "", backerKey: "", form: birthdayIssue?.message || message });
        else setBirthdayError(birthdayIssue?.message || message);
        revealFirstError();
        return;
      }

      if (code === "username_taken" || code.startsWith("invalid_username_")) {
        setErrors({ username: message, backerKey: "", form: "" });
        revealFirstError();
        return;
      }
      if (code === "invalid_backer_key" || code === "backer_key_unavailable") {
        setBackerExpanded(true);
        setErrors({ username: "", backerKey: message, form: "" });
        revealFirstError();
        return;
      }
      if (code === "token_expired" || code === "token_not_found") {
        setSetupExpired(true);
        clearRegisterCompleteDraft();
        setErrors({ username: "", backerKey: "", form: "This setup link expired. Start again from Register." });
        return;
      }

      setErrors({ username: "", backerKey: "", form: message });
      toast.error(message);
    } finally {
      completionBusy.current = false;
      setSubmitting(false);
    }
  };

  if (signupGate || regionPayload) return <SignupGate code={signupGate || 'region_required'} nextPath={nextPath} loginTo={loginPath} busy={submitting}
    stopped={regionPayload?.stopped} notice={regionPayload?.notice}
    onRegionSubmit={region => completeProfile({ ...regionPayload.body, region }, regionPayload.generation)} />;

  if (!hasToken) {
    return (
      <SignupLayout>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>This setup link expired</h1>
            <p>Setup links only last a short while, and this one is no longer valid.</p>
          </div>
          <p className="auth-entry-alert is-error">Nothing was created. Go back to Create account and sign up again — it only takes a moment.</p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate(registerPath, { replace: true })}>
            Back to Register
          </button>
        </div>
      </SignupLayout>
    );
  }

  if (hiddenProviderFlow) {
    return (
      <SignupLayout>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>Signup Unavailable</h1>
            <p>This signup method is currently unavailable.</p>
          </div>
          <p className="auth-entry-alert is-neutral">
            Please continue with email signup or Discord signup.
          </p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate(registerPath, { replace: true })}>
            Back to Register
          </button>
        </div>
      </SignupLayout>
    );
  }

  return (
    <SignupLayout>
      <div className="auth-entry-card">
        <SignupProgress step={2} provider={providerLabel(via)} />
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">{providerLabel(via)} Signup</p>
          <h1 ref={headingRef} tabIndex={-1}>Make it yours</h1>
          <p className="signup-intro-copy">Choose how you show up in Rora.</p>
        </div>

        {errors.form && errors.form !== LEGAL_REQUIRED_MESSAGE ? <AuthAlert as="p" variant="is-error" onDismiss={() => setErrors((previous) => ({ ...previous, form: "" }))}>{errors.form}</AuthAlert> : null}
        {setupExpired ? <Link className="auth-entry-secondary-btn" to={registerPath}>Start signup again</Link> : null}

        {/* Until the server says whether it still needs a birthday, hold the form: the birthday fields would otherwise
            show and then vanish when the provider supplied one (the page would jump). */}
        {hasToken && !setupExpired && !signupGate && birthdayNeeded === null ? <p className="auth-entry-alert is-neutral" role="status">One moment…</p>
        : <form ref={formRef} noValidate className="auth-entry-form signup-profile-form" onSubmit={handleSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-username">Username</label>
            <input
              id="oauth-complete-username"
              aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? "oauth-complete-username-error" : undefined}
              type="text"
              autoComplete="username"
              maxLength={64}
              placeholder="Your unique username"
              className={errors.username ? "is-error" : ""}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setErrors((prev) => ({ ...prev, username: "" }));
              }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
            />
            <p className="auth-entry-helper-copy signup-username-hint">3–30 letters, numbers, underscores or periods.</p>
            {errors.username ? <p className="auth-entry-field-error" id="oauth-complete-username-error" role="alert">{errors.username}</p> : null}
          </div>

          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-name">Display Name (optional)</label>
            <input
              id="oauth-complete-name"
              type="text"
              autoComplete="nickname"
              maxLength={120}
              placeholder="What should people call you?"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>

          {birthdayNeeded === false ? null : (
            <BirthdayFields compact value={birthDate} onChange={value => { setBirthDate(value); setBirthdayError(""); }} error={birthdayError} disabled={submitting || eligibilityBlocked} idPrefix="oauth-birthday" />
          )}

          <details className="signup-backer" open={backerExpanded || Boolean(errors.backerKey)} onToggle={event => setBackerExpanded(event.currentTarget.open)}>
            <summary>Have a backer key?</summary>
          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-backer-key">Backer key (optional)</label>
            <input
              id="oauth-complete-backer-key"
              aria-invalid={Boolean(errors.backerKey)}
              aria-describedby={errors.backerKey ? "oauth-complete-backer-key-error" : undefined}
              type="text"
              className={errors.backerKey ? "is-error" : ""}
              value={backerKey}
              onChange={(event) => {
                setBackerKey(event.target.value);
                setErrors((prev) => ({ ...prev, backerKey: "" }));
              }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Thank you for your support :)"
            />
            <p className="auth-entry-helper-copy">
              Claim your early supporter badge.
            </p>
            {errors.backerKey ? <p className="auth-entry-field-error" id="oauth-complete-backer-key-error" role="alert">{errors.backerKey}</p> : null}
          </div>
          </details>

          <div className={`auth-entry-legal-check${!legalAccepted && errors.form === LEGAL_REQUIRED_MESSAGE ? " has-error" : ""}`}>
            <label className="auth-entry-legal-label" htmlFor="oauth-legal-check">
              <input
                id="oauth-legal-check"
                aria-invalid={!legalAccepted && errors.form === LEGAL_REQUIRED_MESSAGE}
                aria-describedby={errors.form === LEGAL_REQUIRED_MESSAGE ? "oauth-legal-error" : undefined}
                type="checkbox"
                checked={legalAccepted}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setLegalAccepted(checked);
                  if (checked) {
                    setErrors((prev) => (
                      prev.form === LEGAL_REQUIRED_MESSAGE ? { ...prev, form: "" } : prev
                    ));
                  }
                }}
              />
              <span>
                I agree to the <InfoLink to="/terms">Terms of Service</InfoLink> and acknowledge the{" "}
                <InfoLink to="/privacy">Privacy Policy</InfoLink>.
              </span>
            </label>
            {errors.form === LEGAL_REQUIRED_MESSAGE && <p id="oauth-legal-error" className="auth-entry-field-error" role="alert">Agree to the Terms and acknowledge the Privacy Policy.</p>}
          </div>

          <button
            type="submit"
            className={`auth-entry-submit${!legalAccepted ? " is-blocked" : ""}`}
            aria-disabled={submitting || setupExpired || eligibilityBlocked}
            disabled={submitting || setupExpired || eligibilityBlocked}
          >
            {submitting ? (
              <>
                <span className="auth-entry-inline-spinner" aria-hidden="true" />
                Finishing...
              </>
            ) : "Create account and join Rora"}
          </button>
        </form>}

        <p className="auth-entry-footer-copy">
          Changed your mind? <Link to={loginPath}>Log in</Link>
        </p>
      </div>
    </SignupLayout>
  );
}

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import AuthShell from "./auth/AuthShell.jsx";

const LEGAL_REQUIRED_MESSAGE = "You must agree to the Terms of Service and Privacy Policy to create an account.";
const REGISTER_COMPLETE_DRAFT_STORAGE_KEY = "rora:signup:register-complete:draft:v1";
const REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY = "rora:signup:register-complete:draft-local:v1";
const REGISTER_COMPLETE_DRAFT_TTL_MS = 1000 * 60 * 60 * 6;

function readJsonStorage(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(storage, key, value) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value || {}));
  } catch {
    // ignore storage errors
  }
}

function removeStorageKey(storage, key) {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function readRegisterCompleteDraft() {
  if (typeof window === "undefined") return null;
  const sessionDraft = readJsonStorage(window.sessionStorage, REGISTER_COMPLETE_DRAFT_STORAGE_KEY);
  if (sessionDraft) return sessionDraft;

  const localDraft = readJsonStorage(window.localStorage, REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY);
  if (!localDraft) return null;

  const updatedAt = Number(localDraft.updatedAt);
  if (!Number.isFinite(updatedAt) || (Date.now() - updatedAt) > REGISTER_COMPLETE_DRAFT_TTL_MS) {
    removeStorageKey(window.localStorage, REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY);
    return null;
  }

  writeJsonStorage(window.sessionStorage, REGISTER_COMPLETE_DRAFT_STORAGE_KEY, localDraft);
  return localDraft;
}

function writeRegisterCompleteDraft(draft) {
  if (typeof window === "undefined") return;
  writeJsonStorage(window.sessionStorage, REGISTER_COMPLETE_DRAFT_STORAGE_KEY, draft);
  writeJsonStorage(window.localStorage, REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY, draft);
}

function clearRegisterCompleteDraft() {
  if (typeof window === "undefined") return;
  removeStorageKey(window.sessionStorage, REGISTER_COMPLETE_DRAFT_STORAGE_KEY);
  removeStorageKey(window.localStorage, REGISTER_COMPLETE_DRAFT_LOCAL_STORAGE_KEY);
}

function providerLabel(via) {
  const clean = String(via || "").trim().toLowerCase();
  if (clean === "google") return "Google";
  if (clean === "discord") return "Discord";
  return "OAuth";
}

export default function RegisterComplete() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthedUser } = useAuth();

  const [signupParams] = useState(() => {
    const draft = readRegisterCompleteDraft();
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
  const hiddenProviderFlow = via === "google" && !AUTH_PROVIDER_FLAGS.google;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    let changed = false;
    for (const key of ["token", "via"]) {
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

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [backerKey, setBackerKey] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({
    username: "",
    backerKey: "",
    form: "",
  });

  useEffect(() => {
    const draft = readRegisterCompleteDraft();
    if (!draft) return;
    if (typeof draft.username === "string") setUsername(draft.username);
    if (typeof draft.displayName === "string") setDisplayName(draft.displayName);
    if (typeof draft.backerKey === "string") setBackerKey(draft.backerKey);
    if (typeof draft.legalAccepted === "boolean") setLegalAccepted(draft.legalAccepted);
  }, []);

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
    if (submitting || !hasToken) return;

    const usernameCheck = validateUsername(String(username || ""));
    if (!usernameCheck.ok) {
      setErrors({ username: usernameCheck.message, backerKey: "", form: "" });
      return;
    }
    if (!legalAccepted) {
      setErrors({ username: "", backerKey: "", form: LEGAL_REQUIRED_MESSAGE });
      toast.error(LEGAL_REQUIRED_MESSAGE, { id: "signup-legal-required-oauth" });
      return;
    }

    setSubmitting(true);
    setErrors({ username: "", backerKey: "", form: "" });

    try {
      const response = await axios.post(
        "/rora/main/auth/oauth/complete-profile",
        {
          signupToken: token,
          username: String(username || "").trim(),
          name: String(displayName || "").trim() || undefined,
          backerKey: String(backerKey || "").trim() || undefined,
          acceptedTerms: legalAccepted,
          acceptedPrivacy: legalAccepted,
          next: nextPath || null,
        },
        { withCredentials: true }
      );

      const nextUser = response?.data?.user;
      if (nextUser && typeof nextUser === "object") {
        setAuthedUser(nextUser, "oauth");
      }
      clearRegisterCompleteDraft();
      const returnedNext = normalizeNextPath(response?.data?.next, nextPath || "/app");
      navigate(returnedNext || "/app", { replace: true });
    } catch (error) {
      const code = String(error?.response?.data?.code || "").trim();
      const message = String(error?.response?.data?.message || "Unable to finish account setup.");

      if (code === "username_taken" || code.startsWith("invalid_username_")) {
        setErrors({ username: message, backerKey: "", form: "" });
        return;
      }
      if (code === "invalid_backer_key" || code === "backer_key_unavailable") {
        setErrors({ username: "", backerKey: message, form: "" });
        return;
      }
      if (code === "token_expired" || code === "token_not_found") {
        setErrors({ username: "", backerKey: "", form: "This setup link expired. Start again from Register." });
        return;
      }

      setErrors({ username: "", backerKey: "", form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasToken) {
    return (
      <AuthShell>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>Signup Session Expired</h1>
            <p>This setup token is missing or expired.</p>
          </div>
          <p className="auth-entry-alert is-error">Start over from Register to request a new OAuth signup session.</p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate(withNextQuery("/register", nextPath), { replace: true })}>
            Back to Register
          </button>
        </div>
      </AuthShell>
    );
  }

  if (hiddenProviderFlow) {
    return (
      <AuthShell>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>Signup Unavailable</h1>
            <p>This signup method is currently unavailable.</p>
          </div>
          <p className="auth-entry-alert is-neutral">
            Please continue with email signup or Discord signup.
          </p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate(withNextQuery("/register", nextPath), { replace: true })}>
            Back to Register
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">{providerLabel(via)} Signup</p>
          <h1>Finish Account Setup</h1>
          <p>Choose your username to complete signup.</p>
        </div>

        {errors.form ? <p className="auth-entry-alert is-error">{errors.form}</p> : null}

        <form className="auth-entry-form" onSubmit={handleSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-username">Username</label>
            <input
              id="oauth-complete-username"
              type="text"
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
            <p className="auth-entry-helper-copy">
              3-30 chars. Letters, numbers, underscores, periods. Cannot start or end with a period.
            </p>
            {errors.username ? <p className="auth-entry-field-error">{errors.username}</p> : null}
          </div>

          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-name">Display Name (optional)</label>
            <input
              id="oauth-complete-name"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>

          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-backer-key">Backer key (optional)</label>
            <input
              id="oauth-complete-backer-key"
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
              If you&apos;re an early backer, enter your backer key to claim your supporter badge.
            </p>
            {errors.backerKey ? <p className="auth-entry-field-error">{errors.backerKey}</p> : null}
          </div>

          <div className={`auth-entry-legal-check${!legalAccepted && errors.form === LEGAL_REQUIRED_MESSAGE ? " has-error" : ""}`}>
            <label className="auth-entry-legal-label" htmlFor="oauth-legal-check">
              <input
                id="oauth-legal-check"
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
                I agree to the <Link to="/terms?from=register-complete" target="_blank" rel="noopener noreferrer">Terms of Service</Link> and{" "}
                <Link to="/privacy?from=register-complete" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.
              </span>
            </label>
          </div>

          <button
            type="submit"
            className={`auth-entry-submit${!legalAccepted ? " is-blocked" : ""}`}
            aria-disabled={submitting || !legalAccepted}
            onClick={() => {
              if (!legalAccepted) {
                toast.error(LEGAL_REQUIRED_MESSAGE, { id: "signup-legal-required-oauth" });
              }
            }}
            disabled={submitting}
          >
            {submitting ? (
              <>
                <span className="auth-entry-inline-spinner" aria-hidden="true" />
                Finishing...
              </>
            ) : "Finish"}
          </button>
        </form>

        <p className="auth-entry-footer-copy">
          Changed your mind? <Link to={withNextQuery("/login", nextPath)}>Log in</Link>
        </p>
      </div>
    </AuthShell>
  );
}

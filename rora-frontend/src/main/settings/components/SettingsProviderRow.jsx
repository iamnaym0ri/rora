import { useEffect, useRef, useState } from "react";
import SettingsRow from "./SettingsRow.jsx";
import ErrorToast from "../../../platform/ErrorToast.jsx";

/**
 * One connected-account row: Google or Discord.
 *
 * Disconnecting asks for the password inline rather than in a modal, because
 * the password is not a confirmation gesture here — it is the safety check. An
 * account created through a provider has a random hash nobody has ever seen, so
 * being unable to supply a password is exactly the signal that unlinking would
 * lock this person out. The server enforces it; this just makes the reason
 * visible before they commit to anything.
 */
export default function SettingsProviderRow({
  provider,
  label,
  description,
  connected,
  connectedAt,
  accountId,
  loading = false,
  statusError = "",
  known = true,
  email,
  connecting,
  disconnecting,
  disabled,
  onConnect,
  onDisconnect,
}) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (confirming) inputRef.current?.focus();
  }, [confirming]);

  // Never leave a typed password sitting in state once the row is done with it.
  const close = () => {
    setConfirming(false);
    setPassword("");
    setError("");
  };

  useEffect(() => {
    if (!connected) close();
  }, [connected]);

  const submit = async (event) => {
    event.preventDefault();
    if (!password || disconnecting) return;
    setError("");
    const result = await onDisconnect(provider, password);
    if (result?.ok) {
      close();
      return;
    }
    setError(result?.message || "Couldn't disconnect that account.");
    setPassword("");
    inputRef.current?.focus();
  };

  return (
    <SettingsRow label={label} description={description}>
      {/* SettingsRow renders children into `.main-settings-row-control`, which
          is `display: flex` in the default ROW direction. Three siblings would
          sit side by side, squashing the password form against the button.
          One wrapper, stacked, keeps the row layout intact. */}
      <div className="main-settings-provider-cell">
        <div className="main-settings-connected-control">
          <span className={`main-settings-connected-status${connected ? " is-on" : ""}`}>
            {loading ? "Checking…" : !known && statusError ? "Unavailable" : connected ? "Connected" : "Not connected"}
          </span>

          {connected ? (
            <button
              type="button"
              className="main-settings-connected-btn"
              onClick={() => (confirming ? close() : setConfirming(true))}
              disabled={disabled || disconnecting}
              aria-expanded={confirming}
            >
              {disconnecting ? "Disconnecting..." : confirming ? "Cancel" : "Disconnect"}
            </button>
          ) : (
            <button
              type="button"
              className="main-settings-connected-btn"
              onClick={() => onConnect(provider)}
              disabled={disabled || connecting}
            >
              {connecting ? "Redirecting..." : "Connect"}
            </button>
          )}
        </div>

        <ErrorToast message={statusError ? `${statusError}${known ? " Showing the last saved status." : ""}` : ""} id="settings-connected-accounts-status-error" />
        {connected && (email || accountId || connectedAt) ? (
          <p className="main-settings-connected-meta">
            {email ? <span>{email}</span> : accountId ? <span>{label} account {accountId}</span> : null}
            {connectedAt ? <span>Connected {new Date(connectedAt).toLocaleDateString()}</span> : null}
          </p>
        ) : null}

        {confirming ? (
          <form className="main-settings-disconnect-form" onSubmit={submit}>
            <label htmlFor={`disconnect-${provider}-password`}>
              Enter your password to disconnect {label}
            </label>
            <p className="main-settings-disconnect-hint">
              This removes {label} sign-in. It does not delete your account, and you can reconnect at any time.
            </p>
            <div className="main-settings-disconnect-actions">
              <input
                ref={inputRef}
                id={`disconnect-${provider}-password`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Your password"
              />
              <button type="submit" className="main-settings-disconnect-confirm" disabled={!password || disconnecting}>
                {disconnecting ? "Disconnecting..." : `Disconnect ${label}`}
              </button>
            </div>
            {error ? <p className="main-settings-disconnect-error" role="alert">{error}</p> : null}
          </form>
        ) : null}
      </div>
    </SettingsRow>
  );
}

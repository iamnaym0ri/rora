import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordStrength } from "./passwordStrength.js";

// 2.2.19n addendum (owner, 20 Nov: "remove the show password button in the confirm password input field when creating
// an account, to make sure the user really knows the password they typed"): `revealable={false}` is a plain password
// input with no eye, laid out as any other field (no room kept for the button).
export default function SignupPasswordField({ id, label, value, onChange, onBlur, error = "", hint = "", showStrength = false, revealable = true }) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? passwordStrength(value) : null;
  const shown = revealable && visible;
  const input = (
    <input id={id} type={shown ? "text" : "password"} value={value} onChange={onChange} onBlur={onBlur}
      className={error ? "is-error" : ""} autoComplete="new-password" minLength={8} maxLength={128} required
      aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : hint || strength?.score ? `${id}-hint` : undefined} />
  );
  return (
    <div className="auth-entry-field">
      <label htmlFor={id}>{label}</label>
      {revealable ? (
        <div className="auth-entry-password-shell">
          {input}
          <button type="button" className="auth-entry-password-toggle" onClick={() => setVisible(current => !current)}
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible}>
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      ) : input}
      {!error && (strength?.score ? (
        <div id={`${id}-hint`} className={`signup-password-strength strength-${strength.score}`}>
          <span>{strength.label}</span>
          <span className="signup-strength-meter" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4}
            aria-valuenow={strength.score} aria-valuetext={strength.label}>
            {[1, 2, 3, 4].map(segment => <span key={segment} className={segment <= strength.score ? "is-filled" : ""} aria-hidden="true" />)}
          </span>
        </div>
      ) : hint && <p className="auth-entry-helper-copy" id={`${id}-hint`}>{hint}</p>)}
      {error && <p className="auth-entry-field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

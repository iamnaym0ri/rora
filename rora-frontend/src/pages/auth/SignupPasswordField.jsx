import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordStrength } from "./passwordStrength.js";

export default function SignupPasswordField({ id, label, value, onChange, onBlur, error = "", hint = "", showStrength = false }) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? passwordStrength(value) : null;
  return (
    <div className="auth-entry-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-entry-password-shell">
        <input id={id} type={visible ? "text" : "password"} value={value} onChange={onChange} onBlur={onBlur}
          className={error ? "is-error" : ""} autoComplete="new-password" minLength={8} maxLength={128} required
          aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : hint || strength?.score ? `${id}-hint` : undefined} />
        <button type="button" className="auth-entry-password-toggle" onClick={() => setVisible(current => !current)}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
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

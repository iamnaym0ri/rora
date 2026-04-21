import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordInput({
  value,
  onChange,
  autoComplete = "current-password",
  required = false,
  disabled = false,
  id,
  name,
  className = "",
  inputProps = {},
  ...rest
}) {
  const [visible, setVisible] = useState(false);
  const shellClass = className ? `portal-password-shell ${className}` : "portal-password-shell";

  return (
    <div className={shellClass} {...rest}>
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        {...inputProps}
      />
      <button
        type="button"
        className="portal-password-toggle"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        tabIndex={-1}
      >
        {visible ? <EyeOff size={15} strokeWidth={2} /> : <Eye size={15} strokeWidth={2} />}
      </button>
    </div>
  );
}

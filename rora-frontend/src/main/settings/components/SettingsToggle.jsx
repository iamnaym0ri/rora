import { useSettingsRowDescribedBy } from "./settingsRowContext.js";

export default function SettingsToggle({ checked, disabled = false, onChange, ariaLabel, ariaDescribedBy }) {
  const describedBy = useSettingsRowDescribedBy(ariaDescribedBy);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      disabled={disabled}
      className={`main-settings-toggle-switch${checked ? " is-on" : ""}`}
      onClick={() => {
        if (disabled) return;
        onChange(!checked);
      }}
    >
      <span className="main-settings-toggle-thumb" />
    </button>
  );
}

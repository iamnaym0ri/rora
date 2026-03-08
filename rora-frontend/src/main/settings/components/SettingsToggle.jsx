export default function SettingsToggle({ checked, disabled = false, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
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

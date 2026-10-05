import { useSettingsRowDescribedBy } from "./settingsRowContext.js";

export default function SettingsTextInput({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  onChange,
  ariaLabel,
}) {
  const describedBy = useSettingsRowDescribedBy();
  return (
    <input
      className="main-settings-input"
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => {
        if (readOnly) return;
        onChange(event.target.value);
      }}
    />
  );
}

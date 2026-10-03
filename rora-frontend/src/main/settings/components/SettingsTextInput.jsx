export default function SettingsTextInput({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  onChange,
  ariaLabel,
}) {
  return (
    <input
      className="main-settings-input"
      aria-label={ariaLabel}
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

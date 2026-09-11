export default function SettingsTextInput({
  value,
  placeholder,
  disabled = false,
  readOnly = false,
  onChange,
}) {
  return (
    <input
      className="main-settings-input"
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

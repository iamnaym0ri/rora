export default function SettingsSelect({ value, options, disabled = false, onChange }) {
  return (
    <select
      className="main-settings-select"
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={String(option.value)} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

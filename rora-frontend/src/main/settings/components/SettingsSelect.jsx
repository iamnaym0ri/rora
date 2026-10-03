// `ariaLabel`: the row's visible label is a plain paragraph, so the select
// carries the name a screen reader announces (TalkBack: "Theme", not "drop-down").
export default function SettingsSelect({ value, options, disabled = false, onChange, ariaLabel }) {
  return (
    <select
      className="main-settings-select"
      aria-label={ariaLabel}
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

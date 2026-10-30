// `ariaLabel`: the row's visible label is a plain paragraph, so the select
// carries the name a screen reader announces (TalkBack: "Theme", not "drop-down").
import { useSettingsRowDescribedBy } from "./settingsRowContext.js";

export default function SettingsSelect({ value, options, disabled = false, onChange, ariaLabel }) {
  const describedBy = useSettingsRowDescribedBy();
  return (
    <select
      className="main-settings-select"
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={String(option.value)} value={option.value} disabled={option.disabled === true}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

const OPTIONS = [
  { value: "public", label: "Public" },
  { value: "friends", label: "Friends" },
  { value: "private", label: "Private" },
];

export default function PrivacySelector({ value = "public", onChange, disabled = false }) {
  return (
    <div className="main-composer-setting-block">
      <p>Visibility</p>
      <select
        className="main-composer-select"
        value={String(value || "public")}
        onChange={(event) => onChange?.(event.target.value)}
        disabled={disabled}
        aria-label="Choose who can see this content"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

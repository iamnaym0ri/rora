const OPTIONS = [
  { value: "public", label: "Public" },
  { value: "friends", label: "Friends" },
  { value: "private", label: "Private" },
];

export default function PrivacySelector({ value = "public", onChange, disabled = false }) {
  return (
    <div className="main-composer-setting-block">
      <p>Visibility</p>
      <div className="main-composer-segmented">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`main-composer-segment-btn${String(value) === option.value ? " is-active" : ""}`}
            onClick={() => onChange(option.value)}
            disabled={disabled}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

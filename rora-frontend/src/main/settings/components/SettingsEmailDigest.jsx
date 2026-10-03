import SettingsToggle from "./SettingsToggle.jsx";
import SettingsSelect from "./SettingsSelect.jsx";

const FREQUENCIES = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
];

function formatSent(value) {
  if (!value) return "Not sent yet.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not sent yet.";
  return `Last sent ${date.toLocaleDateString()}.`;
}

/**
 * The email digest control.
 *
 * One object, two visible choices — on/off and how often. `lastSentAt` is
 * written by the digest runner and passed through untouched; showing it is
 * how a person can tell the thing is actually working.
 */
export default function SettingsEmailDigest({ value, disabled = false, onChange }) {
  const digest = value && typeof value === "object" ? value : {};
  const enabled = digest.enabled === true;

  return (
    <div className="main-settings-digest">
      <div className="main-settings-digest-row">
        <SettingsToggle
          checked={enabled}
          disabled={disabled}
          ariaLabel="Email digest"
          onChange={(next) => onChange({ ...digest, enabled: next })}
        />
        <span className="main-settings-digest-state">{enabled ? "On" : "Off"}</span>
      </div>

      {enabled ? (
        <>
          <SettingsSelect
            value={digest.frequency || "daily"}
            disabled={disabled}
            options={FREQUENCIES}
            ariaLabel="Email digest frequency"
            onChange={(next) => onChange({ ...digest, frequency: next })}
          />
          <p className="main-settings-connected-note">{formatSent(digest.lastSentAt)}</p>
        </>
      ) : null}
    </div>
  );
}

import { useId } from "react";
import SettingsBadge from "./SettingsBadge.jsx";
import { SettingsRowContext } from "./settingsRowContext.js";

export default function SettingsRow({
  label,
  description,
  helper,
  badges = [],
  error,
  children,
}) {
  // The row's own text describes its control (settingsRowContext.js); an
  // error is also announced as it appears.
  const ids = useId();
  const describedBy = [
    description ? `${ids}-description` : null,
    helper ? `${ids}-helper` : null,
    error ? `${ids}-error` : null,
  ].filter(Boolean).join(" ") || null;
  return (
    <div className={`main-settings-row${error ? " has-error" : ""}`}>
      <div className="main-settings-row-copy">
        <div className="main-settings-row-label-line">
          <p className="main-settings-row-label">{label}</p>
          {badges.length > 0 ? (
            <div className="main-settings-row-badges">
              {badges.map((badge) => (
                <SettingsBadge key={`${label}-${badge.label}`} variant={badge.variant}>
                  {badge.label}
                </SettingsBadge>
              ))}
            </div>
          ) : null}
        </div>

        {description ? <p id={`${ids}-description`} className="main-settings-row-description">{description}</p> : null}
        {helper ? <p id={`${ids}-helper`} className="main-settings-row-helper">{helper}</p> : null}
        {error ? <p id={`${ids}-error`} className="main-settings-row-error" role="alert">{error}</p> : null}
      </div>

      <div className="main-settings-row-control">
        <SettingsRowContext.Provider value={describedBy}>{children}</SettingsRowContext.Provider>
      </div>
    </div>
  );
}

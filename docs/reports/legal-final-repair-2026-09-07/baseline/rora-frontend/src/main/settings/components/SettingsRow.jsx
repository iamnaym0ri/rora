import SettingsBadge from "./SettingsBadge.jsx";

export default function SettingsRow({
  label,
  description,
  helper,
  badges = [],
  error,
  children,
}) {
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

        {description ? <p className="main-settings-row-description">{description}</p> : null}
        {helper ? <p className="main-settings-row-helper">{helper}</p> : null}
        {error ? <p className="main-settings-row-error">{error}</p> : null}
      </div>

      <div className="main-settings-row-control">{children}</div>
    </div>
  );
}

import { settingRestriction } from "../../settings/settingRestrictions.js";
import SettingsToggle from "../../settings/components/SettingsToggle.jsx";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

export default function VerseSystemSection({
  groups = [],
  draftVerseSystem,
  meta,
  errorByKeyPath,
  saving = false,
  onFieldChange,
  onResetRecommendations,
  registerSectionRef,
}) {
  const recommendationsEnabled = Boolean(draftVerseSystem?.recommendations?.enabled ?? true);

  return (
    <>
      {groups.map((group) => (
        <VerseSettingsSectionCard
          key={group.key}
          id={`verse-settings-${group.key}`}
          sectionKey={group.key}
          title={group.label}
          description={group.description}
          innerRef={(node) => registerSectionRef(group.key, node)}
        >
          {group.key === "recommendations" ? (
            <div className="main-verse-settings-note">
              <p>This affects Verse Hub recommendations.</p>
              <button
                type="button"
                className="main-verse-settings-inline-btn"
                disabled={saving}
                onClick={() => {
                  if (typeof onResetRecommendations === "function") {
                    onResetRecommendations();
                  }
                }}
              >
                Reset to defaults
              </button>
            </div>
          ) : null}

          {group.fields.map((field) => {
            const keyPath = `verseSystem.${group.key}.${field.key}`;
            const restriction = settingRestriction(meta, keyPath);
            const helperId = `setting-limit-${group.key}-${field.key}`;
            const value = Boolean(draftVerseSystem?.[group.key]?.[field.key]);
            const disabledByParent = group.key === "recommendations"
              && field.key !== "enabled"
              && !recommendationsEnabled;
            return (
              <div key={keyPath} className={`main-verse-root-row${errorByKeyPath.get(keyPath) ? " has-error" : ""}`}>
                <div className="main-verse-root-row-copy">
                  <p>{field.label}</p>
                  {field.description ? <small>{field.description}</small> : null}
                  {restriction.message ? <small id={helperId}>{restriction.message}</small> : null}
                  {errorByKeyPath.get(keyPath) ? (
                    <span className="main-verse-root-row-error">{errorByKeyPath.get(keyPath)}</span>
                  ) : null}
                </div>
                <div className="main-settings-row-control">
                  <SettingsToggle
                    checked={value}
                    disabled={saving || disabledByParent || !restriction.permits(!value)}
                    ariaLabel={field.label}
                    ariaDescribedBy={restriction.message ? helperId : undefined}
                    onChange={(next) => {
                      if (typeof onFieldChange === "function") {
                        onFieldChange(group.key, field.key, next);
                      }
                    }}
                  />
                </div>
              </div>
            );
          })}
        </VerseSettingsSectionCard>
      ))}
    </>
  );
}

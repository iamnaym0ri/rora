import SettingsToggle from "../../settings/components/SettingsToggle.jsx";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

// Release 2.2.19 (owner item 19): a switch the server ignores while another is off is shown off-limits, as the server
// applies it (recommendationService): Taste and Co-occurrence learning only run with Personalization on, every signal
// waits on Enable Recommendations, and the taste, similarity and friend signals only rank with the learning they read.
// A parent in the same section sits just above, so the dimmed row says enough; a parent in the other section is named.
function dependencyOf(groupKey, fieldKey, valueOf) {
  const personalization = valueOf("data", "allowPersonalization");
  if (groupKey === "data") {
    return { blocked: fieldKey !== "allowPersonalization" && !personalization, reason: "" };
  }
  if (groupKey !== "recommendations" || fieldKey === "enabled") return { blocked: false, reason: "" };
  if (!valueOf("recommendations", "enabled")) return { blocked: true, reason: "" };
  if (fieldKey === "useTaste" || fieldKey === "useSimilarity" || fieldKey === "useFriendSignals") {
    if (!personalization) return { blocked: true, reason: "Needs Allow Personalization in Data & Learning." };
    if (fieldKey === "useTaste" && !valueOf("data", "allowTasteLearning")) {
      return { blocked: true, reason: "Needs Allow Taste Learning in Data & Learning." };
    }
    if (fieldKey === "useSimilarity" && !valueOf("data", "allowCooccurrenceLearning")) {
      return { blocked: true, reason: "Needs Allow Co-occurrence Learning in Data & Learning." };
    }
  }
  return { blocked: false, reason: "" };
}

export default function VerseSystemSection({
  group,
  loadState,
  onRetry,
  valueOf,
  restrictionOf,
  errorOf,
  saving = false,
  onFieldChange,
  onResetRecommendations,
  innerRef,
}) {
  return (
    <VerseSettingsSectionCard
      id={`verse-settings-${group.key}`}
      sectionKey={group.key}
      title={group.label}
      description={group.description}
      innerRef={innerRef}
      loadState={loadState}
      onRetry={onRetry}
    >
      {group.key === "recommendations" ? (
        <div className="main-verse-settings-note">
          <p>This affects Verse Hub recommendations.</p>
          <button
            type="button"
            className="main-verse-settings-inline-btn"
            disabled={saving}
            onClick={() => onResetRecommendations?.()}
          >
            Reset to defaults
          </button>
        </div>
      ) : null}

      {group.fields.map((field) => {
        const keyPath = `verseSystem.${group.key}.${field.key}`;
        const restriction = restrictionOf(group.key, field.key);
        const helperId = `setting-limit-${group.key}-${field.key}`;
        const value = valueOf(group.key, field.key);
        const dependency = dependencyOf(group.key, field.key, valueOf);
        const limited = !restriction.permits(!value);
        const reason = restriction.message || dependency.reason;
        const error = errorOf(group.key, field.key);
        return (
          <div
            key={keyPath}
            className={`main-verse-root-row${error ? " has-error" : ""}${dependency.blocked || limited ? " is-disabled" : ""}`}
          >
            <div className="main-verse-root-row-copy">
              <p>{field.label}</p>
              {field.description ? <small>{field.description}</small> : null}
              {reason ? <small id={helperId} className="main-verse-root-row-reason">{reason}</small> : null}
              {error ? <span className="main-verse-root-row-error">{error}</span> : null}
            </div>
            <div className="main-settings-row-control">
              <SettingsToggle
                checked={value}
                disabled={saving || dependency.blocked || limited}
                ariaLabel={field.label}
                ariaDescribedBy={reason ? helperId : undefined}
                onChange={(next) => onFieldChange?.(group.key, field.key, next)}
              />
            </div>
          </div>
        );
      })}
    </VerseSettingsSectionCard>
  );
}

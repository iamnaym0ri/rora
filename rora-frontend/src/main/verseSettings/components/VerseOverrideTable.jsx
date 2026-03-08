import { useState } from "react";

export default function VerseOverrideTable({
  joinedVerses,
  draftOverrides,
  isOverrideActive,
  onEdit,
  onResetAll,
  saving = false,
}) {
  const [expanded, setExpanded] = useState(() => new Set());

  if (!Array.isArray(joinedVerses) || joinedVerses.length === 0) {
    return (
      <div className="main-verse-root-empty">
        <p>Join a verse to manage per-verse overrides.</p>
      </div>
    );
  }

  return (
    <div className="main-verse-override-table">
      {joinedVerses.map((row) => {
        const verseKey = row.verseKey;
        const active = isOverrideActive(verseKey);
        const override = draftOverrides?.[verseKey] || {};
        const overrideEntries = Object.entries(override || {});
        const isExpanded = expanded.has(verseKey);

        return (
          <div key={`override-${verseKey}`} className="main-verse-override-row">
            <div className="main-verse-override-main">
              <div className="main-verse-override-copy">
                <p>{row.label}</p>
                <small>{verseKey}</small>
              </div>
              <div className="main-verse-override-actions">
                <span className={`main-verse-override-badge${active ? " is-active" : ""}`}>
                  {active ? "Override active" : "Using defaults"}
                </span>
                <button
                  type="button"
                  className="main-verse-override-edit-btn"
                  onClick={() => onEdit(verseKey, override)}
                >
                  Edit overrides
                </button>
                <button
                  type="button"
                  className="main-verse-override-edit-btn"
                  disabled={saving || !active || typeof onResetAll !== "function"}
                  onClick={() => {
                    if (!window.confirm(`Reset all overrides for ${row.label || verseKey}?`)) return;
                    void onResetAll(verseKey);
                  }}
                >
                  Reset all
                </button>
                <button
                  type="button"
                  className="main-verse-override-edit-btn"
                  onClick={() => {
                    setExpanded((prev) => {
                      const next = new Set(prev);
                      if (next.has(verseKey)) next.delete(verseKey);
                      else next.add(verseKey);
                      return next;
                    });
                  }}
                >
                  {isExpanded ? "Hide details" : "Show details"}
                </button>
              </div>
            </div>

            {isExpanded ? (
              <div className="main-verse-override-details">
                {overrideEntries.length > 0 ? (
                  overrideEntries.map(([key, value]) => (
                    <p key={`${verseKey}-${key}`}>
                      <span>{key}</span>
                      <strong>{value ? "On" : "Off"}</strong>
                    </p>
                  ))
                ) : (
                  <p className="main-verse-override-default-note">Using system default values.</p>
                )}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

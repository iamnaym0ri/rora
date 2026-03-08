import { useEffect, useState } from "react";
import SettingsToggle from "../../settings/components/SettingsToggle.jsx";

export default function VerseOverrideEditorModal({
  open,
  verseKey,
  verseLabel,
  fields,
  initialOverride,
  fallbackOverride,
  saving = false,
  errorByKeyPath = new Map(),
  onClose,
  onSave,
  onResetField,
  onReset,
}) {
  const [draft, setDraft] = useState({});

  useEffect(() => {
    if (!open) return;
    setDraft({ ...(fallbackOverride || {}), ...(initialOverride || {}) });
  }, [open, initialOverride, fallbackOverride]);

  if (!open) return null;

  return (
    <div className="main-verse-override-modal-overlay">
      <div className="main-verse-override-modal">
        <div className="main-verse-override-modal-head">
          <h3>Edit Overrides</h3>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <p className="main-verse-override-modal-subtitle">
          {verseLabel} ({verseKey})
        </p>

        <div className="main-verse-override-modal-body">
          {fields.map((field) => {
            const keyPath = `verseOverrides.${verseKey}.${field.key}`;
            return (
              <div key={field.key} className={`main-verse-override-field${errorByKeyPath.get(keyPath) ? " has-error" : ""}`}>
                <div className="main-verse-override-field-copy">
                  <p>{field.label}</p>
                  {field.description ? <small>{field.description}</small> : null}
                  {errorByKeyPath.get(keyPath) ? (
                    <span className="main-verse-override-field-error">{errorByKeyPath.get(keyPath)}</span>
                  ) : null}
                </div>
                <SettingsToggle
                  checked={Boolean(draft?.[field.key])}
                  disabled={saving}
                  ariaLabel={field.label}
                  onChange={(next) => {
                    setDraft((prev) => ({ ...(prev || {}), [field.key]: next }));
                  }}
                />
                {typeof onResetField === "function" ? (
                  <button
                    type="button"
                    className="main-verse-override-field-reset-btn"
                    disabled={saving || draft?.[field.key] === fallbackOverride?.[field.key]}
                    onClick={() => {
                      void onResetField(field.key);
                    }}
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="main-verse-override-modal-actions">
          {typeof onReset === "function" ? (
            <button
              type="button"
              className="main-verse-override-modal-btn is-subtle"
              disabled={saving}
              onClick={() => {
                if (!window.confirm(`Reset all overrides for ${verseLabel || verseKey}?`)) return;
                void onReset();
              }}
            >
              Reset all overrides
            </button>
          ) : null}
          <button
            type="button"
            className="main-verse-override-modal-btn is-primary"
            disabled={saving}
            onClick={() => {
              void onSave(draft);
            }}
          >
            {saving ? "Saving..." : "Save overrides"}
          </button>
        </div>
      </div>
    </div>
  );
}

import { RotateCcw, Save } from "lucide-react";

export default function SettingsFooterBar({
  visible,
  saving,
  dirtyCount,
  onDiscard,
  onSave,
}) {
  if (!visible) return null;

  return (
    <div className="main-settings-footer" role="region" aria-label="Pending settings actions">
      <p>
        {dirtyCount} section{dirtyCount === 1 ? "" : "s"} changed
      </p>

      <div className="main-settings-footer-actions">
        <button
          type="button"
          className="main-settings-footer-btn is-subtle"
          disabled={saving}
          onClick={onDiscard}
        >
          <RotateCcw size={14} />
          <span>Discard changes</span>
        </button>

        <button
          type="button"
          className="main-settings-footer-btn is-primary"
          disabled={saving}
          onClick={onSave}
        >
          <Save size={14} />
          <span>{saving ? "Saving..." : "Save changes"}</span>
        </button>
      </div>
    </div>
  );
}

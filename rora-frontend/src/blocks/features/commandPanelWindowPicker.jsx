import { OPERATIONAL_TELEMETRY_WINDOWS } from "../../commands/operationalTelemetry.js";
import { RotateCcw } from "lucide-react";

const WINDOW_LABELS = Object.freeze({
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "Retained history",
});

export default function CommandPanelWindowPicker({ value, onChange, onReload, label }) {
  return (
    <div className="v-command-panel-section-actions" data-role={`${label}-controls`}>
      <label className="v-command-panel-window-select">
        <span>History window</span>
        <select value={value} onChange={(event) => onChange(event.target.value)} data-role={`${label}-window`}>
          {OPERATIONAL_TELEMETRY_WINDOWS.map((option) => (
            <option key={option} value={option}>{WINDOW_LABELS[option] || option}</option>
          ))}
        </select>
      </label>
      <button type="button" className="v-command-panel-insights-refresh v-command-panel-utility" onClick={onReload} aria-label="Refresh readings">
        <RotateCcw className="v-command-panel-phone-icon" size={18} aria-hidden="true" /><span className="v-command-panel-utility-label">Refresh</span>
      </button>
    </div>
  );
}

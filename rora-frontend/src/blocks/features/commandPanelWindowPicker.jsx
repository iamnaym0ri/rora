import { OPERATIONAL_TELEMETRY_WINDOWS } from "../../commands/operationalTelemetry.js";
import { Funnel, RotateCcw } from "lucide-react";
import CommandChoice from "../../commands/pages/CommandChoice.jsx";

const WINDOW_LABELS = Object.freeze({
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "Retained history",
});

// The history window, chosen in a Verse-coloured sheet with a filter icon
// (owner, 28 Oct). A page that puts its own refresh beside its title passes
// no onReload, and the picker draws no refresh of its own.
export default function CommandPanelWindowPicker({ value, onChange, onReload, label }) {
  return (
    <div className="v-command-panel-section-actions" data-role={`${label}-controls`}>
      <div className="v-command-panel-window-select">
        <span>History window</span>
        <CommandChoice label="History window" value={value} icon={Funnel} data-role={`${label}-window`}
          options={OPERATIONAL_TELEMETRY_WINDOWS.map((option) => ({ value: option, label: WINDOW_LABELS[option] || option }))}
          onChange={onChange} />
      </div>
      {onReload && <button type="button" className="v-command-panel-insights-refresh v-command-panel-utility" onClick={onReload} aria-label="Refresh readings">
        <RotateCcw className="v-command-panel-phone-icon" size={18} aria-hidden="true" /><span className="v-command-panel-utility-label">Refresh</span>
      </button>}
    </div>
  );
}

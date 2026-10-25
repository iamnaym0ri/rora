import { X } from "lucide-react";
import { resultNeedsAttention } from "./commandResult.js";
import { isSilentCommandOutcome } from "./commandOutcome.js";

export default function CommandTerminalResult({ result, onClear }) {
  if (!result?.state || result.surfaced === true || isSilentCommandOutcome(result)) return null;
  const attention = resultNeedsAttention(result);
  return <section className={`v-command-panel-terminal-result is-${result.state}`}
    data-role="command-panel-terminal-result" data-state={result.state} data-outcome={result.outcomeState}
    role={attention ? "alert" : "status"}>
    <div className="v-command-panel-terminal-result-head">
      <span className="v-command-panel-terminal-message">{result.message}</span>
      <button type="button" onClick={onClear} aria-label="Dismiss result" data-role="command-panel-terminal-clear"
        style={{ minWidth: 44, minHeight: 44, flexShrink: 0 }}><X size={20} aria-hidden="true" /></button>
    </div>
  </section>;
}

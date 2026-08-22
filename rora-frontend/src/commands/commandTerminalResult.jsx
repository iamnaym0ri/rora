import { COMMAND_RESULT_STATE } from "./commandResult.js";

const ATTENTION_STATES = new Set([
  COMMAND_RESULT_STATE.FAILED,
  COMMAND_RESULT_STATE.UNAVAILABLE,
  COMMAND_RESULT_STATE.PARTIALLY_APPLIED,
]);

function stateLabel(state) {
  return String(state || "result").replaceAll("_", " ");
}

export default function CommandTerminalResult({ result, onClear }) {
  if (!result?.state || result.surfaced === true) return null;
  const attention = ATTENTION_STATES.has(result.state);
  const applied = Array.isArray(result.applied) ? result.applied : [];
  const notApplied = Array.isArray(result.notApplied) ? result.notApplied : [];
  return (
    <section
      className={`v-command-panel-terminal-result is-${result.state}`}
      data-role="command-panel-terminal-result"
      data-command-id={result.commandId || ""}
      data-intent={result.intent || ""}
      data-state={result.state}
      data-reason={result.reason || ""}
      data-correlation-id={result.correlationId || ""}
      role={attention ? "alert" : "status"}
      aria-live={attention ? "assertive" : "polite"}
    >
      <div className="v-command-panel-terminal-result-head">
        <span className="v-command-panel-terminal-prompt" aria-hidden="true">$</span>
        <span className="v-command-panel-terminal-state">{stateLabel(result.state)}</span>
        {result.reason && <code>{result.reason}</code>}
        <button type="button" onClick={onClear} data-role="command-panel-terminal-clear">
          Clear
        </button>
      </div>
      {result.terminalInput && (
        <div className="v-command-panel-terminal-input-copy">
          <span aria-hidden="true">›</span> {result.terminalInput}
        </div>
      )}
      <div className="v-command-panel-terminal-message">{result.message}</div>
      {(applied.length > 0 || notApplied.length > 0) && (
        <div className="v-command-panel-terminal-lists">
          {applied.length > 0 && (
            <div><strong>Applied</strong><ul>{applied.map((item) => <li key={item}>{item}</li>)}</ul></div>
          )}
          {notApplied.length > 0 && (
            <div><strong>Not applied</strong><ul>{notApplied.map((item) => <li key={item}>{item}</li>)}</ul></div>
          )}
        </div>
      )}
    </section>
  );
}

// COLLECTION ATLAS — owner SETUP STRIP + full setup panel.
//
// Shows the seven compiled first-run tasks. Completion is DATA-BACKED (derived
// from real entries/resources), never faked from a click — the block computes the
// `done` map and this component only renders it. Acknowledgement-only tasks
// (description / share) flip via the block's COMPLETE_SETUP_TASK path on the action.

import { Ico } from "./atlasKit.jsx";

// human hint of what each task is completed BY (shown in the full panel).
const TASK_BACKING = {
  "add-atlas-description": "ack / config",
  "add-first-entry": "≥1 entry exists",
  "create-first-section": "an entry in a named section",
  "add-first-source": "≥1 source or attachment",
  "pin-or-feature-entry": "any entry pinned or featured",
  "import-starter-kit": "import history",
  "share-atlas": "ack on share",
};

export function SetupStrip({ tasks = [], done = {}, onTaskClick, onDismiss }) {
  if (!tasks.length) return null;
  const completed = tasks.filter((t) => done[t.key]).length;
  if (completed >= tasks.length) return null;
  const pct = Math.round((completed / tasks.length) * 100);
  return (
    <div className="ca-setup" data-role="atlas-setup">
      <div className="sh">
        <span className="t"><Ico name="compass" size={13} />Chart the atlas</span>
        <span className="pg">{completed} / {tasks.length} · {pct}%</span>
        {onDismiss ? <button type="button" className="x" onClick={onDismiss} aria-label="Dismiss setup"><Ico name="x" size={13} /></button> : null}
      </div>
      <div className="bar"><i style={{ width: `${pct}%` }} /></div>
      <div className="ca-tasks">
        {tasks.map((t) => {
          const isDone = !!done[t.key];
          return (
            <button key={t.key} type="button" className={`ca-task ${isDone ? "done" : ""}`} data-task-key={t.key}
              onClick={() => !isDone && onTaskClick && onTaskClick(t)} disabled={isDone} title={t.hint || ""}>
              <span className="cb">{isDone ? <Ico name="check" size={11} /> : null}</span>
              <span className="lab">{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SetupPanel({ tasks = [], done = {}, onTaskClick, onDismiss }) {
  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="ca-secbar"><span className="h">Chart the atlas</span></div>
      <p className="ca-state" style={{ marginTop: -8, paddingTop: 0 }}>
        Seven first-run tasks. Each completes from real data — not a checkbox you tick to feel productive.
      </p>
      <SetupStrip tasks={tasks} done={done} onTaskClick={onTaskClick} onDismiss={onDismiss} />
      <div className="ca-setup-list">
        {tasks.map((t) => {
          const isDone = !!done[t.key];
          return (
            <div key={t.key} className={`ca-setup-row ${isDone ? "done" : ""}`}>
              <span className="st"><Ico name={isDone ? "check" : "clock"} size={15} /></span>
              <span className="lab">{t.label}</span>
              <span className="back">{TASK_BACKING[t.key] || ""}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

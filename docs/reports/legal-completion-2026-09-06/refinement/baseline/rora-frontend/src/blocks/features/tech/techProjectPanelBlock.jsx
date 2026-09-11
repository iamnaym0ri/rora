import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

/**
 * TechProjectPanelBlock (tech)
 * Intents:
 * - OPEN_TECH_PROJECT { projectId }
 * - CREATE_TECH_PROJECT {}
 */
export default function TechProjectPanelBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "TechProjectPanelBlock", payload, meta });

  const projects = useMemo(() => data?.projects || [], [data?.projects]);

  return (
    <div className="tech-project-panel">
      <div className="panel-top">
        <h3>{ui?.title || "Projects"}</h3>
        <button type="button" onClick={() => handleIntent("CREATE_TECH_PROJECT")}>+</button>
      </div>

      {projects.length === 0 ? (
        <p className="muted">No projects yet. Start one.</p>
      ) : (
        projects.map(p => (
          <button key={p.id} type="button" className="project-row" onClick={() => handleIntent("OPEN_TECH_PROJECT", { projectId: p.id })}>
            <strong>{p.title}</strong>
            <span className="muted">{p.status || ""}</span>
          </button>
        ))
      )}
    </div>
  );
}

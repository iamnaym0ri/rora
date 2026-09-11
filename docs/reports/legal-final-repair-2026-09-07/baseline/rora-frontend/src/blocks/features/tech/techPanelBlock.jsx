import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";

export default function TechPanelBlock({ variant = "compact", data }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "TechPanelBlock", payload, meta });

  const items = useMemo(() => data?.items || [], [data]);

  return (
    <div className={`tech-panel ${variant}`}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h3>Tech Panel</h3>
        <button type="button" onClick={() => handleIntent("CREATE_TECH_ITEM")}>+</button>
      </div>

      {items.length === 0 ? (
        <p>Projects • Tools • Ideas</p>
      ) : (
        items.map(it => (
          <button key={it.id} type="button" onClick={() => handleIntent("OPEN_TECH_ITEM", { itemId: it.id })}>
            {it.title}
          </button>
        ))
      )}
    </div>
  );
}

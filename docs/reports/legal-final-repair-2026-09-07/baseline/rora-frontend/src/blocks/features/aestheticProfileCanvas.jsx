import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

/**
 * Intents emitted:
 * - OPEN_AESTHETIC_CANVAS {}
 * - CANVAS_ADD_ITEM_REQUEST { sectionId }
 * - CANVAS_REMOVE_ITEM_REQUEST { sectionId, aestheticId }
 * - FOCUS_AESTHETIC { aestheticId }
 */
export default function AestheticProfileCanvasBlock({
  mode = "view",
  sections,
  density = "normal",
  editable = false,
  data,
}) {
  const { userSubAccount, emitIntent } = useVerse();

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "AestheticProfileCanvasBlock", payload, meta });
  };

  const resolvedSections = useMemo(() => (
    sections || [
      { id: "fashion", label: "Fashion", type: "grid" },
      { id: "music", label: "Music", type: "row" },
      { id: "objects", label: "Objects", type: "grid" },
      { id: "vibe", label: "Vibe", type: "free" },
    ]
  ), [sections]);

  // Prefer payload-driven pinned items
  const pinned = data?.pinned || { fashion: [], music: [], objects: [], vibe: [] };
  // Canvas mutation intents currently navigate but do not persist. Keep this
  // surface honest until a real write capability is supplied by its payload.
  const canEdit = editable && data?.capabilities?.persistentMutations === true;

  return (
    <div className={`aesthetic-canvas mode-${mode} density-${density}`}>
      <div className="canvas-header">
        <div>
          <h2>@{userSubAccount?.username || "unknown"}</h2>
          <p className="canvas-subtitle">Curating a personal aesthetic</p>
        </div>

        <div className="canvas-actions">
          <button type="button" onClick={() => handleIntent("OPEN_AESTHETIC_CANVAS")}>
            Open
          </button>
        </div>
      </div>

      {resolvedSections.map(section => (
        <CanvasSection
          key={section.id}
          section={section}
          items={pinned[section.id] || []}
          editable={canEdit}
          onAdd={() => handleIntent("CANVAS_ADD_ITEM_REQUEST", { sectionId: section.id })}
          onRemove={(aestheticId) => handleIntent("CANVAS_REMOVE_ITEM_REQUEST", { sectionId: section.id, aestheticId })}
          onFocus={(aestheticId) => handleIntent("FOCUS_AESTHETIC", { aestheticId })}
        />
      ))}
    </div>
  );
}

function CanvasSection({ section, items, editable, onAdd, onRemove, onFocus }) {
  return (
    <div className={`canvas-section type-${section.type}`}>
      <div className="canvas-section-header">
        <h3>{section.label}</h3>
        {editable && (
          <button type="button" onClick={onAdd}>+</button>
        )}
      </div>

      <div className="canvas-section-body">
        {items.length === 0 ? (
          <div className="canvas-empty">
            <p>Add aesthetics to define this space.</p>
          </div>
        ) : (
          items.map(item => (
            <div key={item.id} className="canvas-item">
              <button type="button" onClick={() => onFocus(item.id)}>
                <img src={item.image} alt={item.label || ""} />
              </button>
              {editable && (
                <button type="button" onClick={() => onRemove(item.id)}>
                  Remove
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

import { useRef, useState } from "react";
import { History, X } from "lucide-react";

function RecentSearchRow({ row, mobile, revealed, onReveal, onSelect, onDelete }) {
  const gestureRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [dragOffset, setDragOffset] = useState(null);
  const offset = dragOffset ?? (revealed ? -76 : 0);

  const cancelDrag = () => {
    gestureRef.current = null;
    setDragOffset(null);
  };

  return (
    <li className={`main-recent-search-item${revealed ? " is-revealed" : ""}`}>
      <button
        type="button"
        className="main-recent-search-delete"
        aria-label="Remove recent search"
        title={`Remove ${row.query}`}
        aria-hidden={mobile && !revealed ? true : undefined}
        tabIndex={mobile && !revealed ? -1 : 0}
        onClick={() => onDelete(row)}
      >
        <span className="main-recent-search-delete-icon" aria-hidden="true"><X size={16} /></span>
      </button>
      <button
        type="button"
        className="main-recent-search-row"
        aria-label={`Search again for ${row.query}`}
        style={mobile ? { transform: `translateX(${offset}px)`, transition: dragOffset === null ? undefined : "none" } : undefined}
        onPointerDown={(event) => {
          suppressClickRef.current = false;
          if (!mobile || event.pointerType === "mouse") return;
          gestureRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, offset, horizontal: false };
        }}
        onPointerMove={(event) => {
          const gesture = gestureRef.current;
          if (!gesture || gesture.id !== event.pointerId) return;
          const dx = event.clientX - gesture.x;
          const dy = event.clientY - gesture.y;
          if (!gesture.horizontal) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
            if (Math.abs(dy) >= Math.abs(dx)) { cancelDrag(); return; }
            gesture.horizontal = true;
            try {
              event.currentTarget.setPointerCapture?.(event.pointerId);
            } catch {
              // A cancelled touch may no longer be available for capture.
            }
          }
          suppressClickRef.current = true;
          event.preventDefault();
          setDragOffset(Math.max(-76, Math.min(0, gesture.offset + dx)));
        }}
        onPointerUp={(event) => {
          const gesture = gestureRef.current;
          if (gesture?.horizontal) {
            const dx = event.clientX - gesture.x;
            onReveal(dx < -24 ? true : dx > 24 ? false : gesture.offset + dx < -38);
          }
          cancelDrag();
        }}
        onPointerCancel={cancelDrag}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" && mobile) { event.preventDefault(); onReveal(true); }
          if (event.key === "Escape" && revealed) { event.stopPropagation(); onReveal(false); }
          if (event.key === "Delete") { event.preventDefault(); onDelete(row); }
        }}
        onClick={() => {
          if (suppressClickRef.current) { suppressClickRef.current = false; return; }
          if (revealed) { onReveal(false); return; }
          onSelect(row);
        }}
      >
        <History size={17} aria-hidden="true" />
        <span>{row.query}</span>
      </button>
    </li>
  );
}

export default function RecentSearches({ rows, mobile = false, onSelect, onDelete, onClear }) {
  const [revealedKey, setRevealedKey] = useState(null);
  return (
    <section className={`main-recent-searches${mobile ? " is-mobile" : ""}`} aria-label="Recent searches">
      <div className="main-recent-search-head">
        <h3>Recent searches</h3>
        {rows.length > 0 ? <button type="button" onClick={onClear}>Clear all</button> : null}
      </div>
      {rows.length > 0 ? (
        <ul className="main-recent-search-list">
          {rows.map((row) => {
            const key = `${row.mode}:${row.query.toLowerCase()}`;
            return (
              <RecentSearchRow
                key={key}
                row={row}
                mobile={mobile}
                revealed={key === revealedKey}
                onReveal={(reveal) => setRevealedKey(reveal ? key : null)}
                onSelect={onSelect}
                onDelete={onDelete}
              />
            );
          })}
        </ul>
      ) : <p className="main-recent-search-empty">No recent searches.</p>}
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";
import useDismissLayer from "../../platform/useDismissLayer.js";

/**
 * A post's secondary actions behind one button in its top corner, opening a
 * small black menu under it (phone feed cards: Save and Report, so the action
 * row keeps only like, comment, share and Enter; owner, 2026-10-01).
 *
 * A tap anywhere outside, Escape or Android's Back closes it; choosing an item
 * closes it first, then runs the item.
 */
export default function PostMoreMenu({ items = [], label = "More post actions" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const visible = items.filter(Boolean);
  useDismissLayer(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (visible.length === 0) return null;
  return (
    <div className={`main-post-more${open ? " is-open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="main-post-more-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={event => { event.stopPropagation(); setOpen((current) => !current); }}
      >
        <MoreVertical size={15} aria-hidden="true" />
      </button>
      {open ? (
        <div className="main-post-more-menu" role="menu">
          {visible.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={`main-post-more-item${item.active ? " is-active" : ""}${item.destructive ? " is-destructive" : ""}`}
              disabled={item.disabled}
              title={item.title}
              onClick={event => { event.stopPropagation(); rootRef.current?.querySelector(".main-post-more-btn")?.focus({ preventScroll: true }); setOpen(false); item.onClick?.(); }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// FINAL UI REALIGNMENT — Global self-verse Command Launcher.
//
// A shell-level (NOT recipe-level) floating affordance mounted once per
// self-verse runtime (see Verse.jsx). It replaces the old grey identity
// "Manage" banner button with a compact, draggable, collapsible launcher that
// opens the existing role-aware Command Panel (OPEN_COMMAND_PANEL → the
// `commandPanel` sheet, also reachable via ⌘/Ctrl+K).
//
// Requirements honored:
//   • applies to ALL user-created verses, every archetype/recipe/mode/variant
//   • default top-right, inside the viewport safe area; draggable; snaps in-bounds
//   • collapsible/minimizable; persists position + collapsed state per device
//   • does NOT push layout down (position: fixed); never a banner
//   • role-aware: owner / co-host / mod / admin / support only — ordinary
//     members do not see it (and the panel itself still gates every command)
//   • respects mobile safe areas; keyboard/focus accessible; z-index safe
import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal, X } from "lucide-react";
import { useVerse } from "../../verseContext.js";
import "../../selfVerseCommandLauncher.css";

const POS_KEY = "rora:selfVerseCmdLauncher:pos:v2";
const COLLAPSED_KEY = "rora:selfVerseCmdLauncher:collapsed:v2";
const EDGE = 12; // keep this far from the viewport edge
const DRAG_THRESHOLD = 4; // px of movement before a press becomes a drag

// Roles that may steward / control a self-verse. Ordinary members are excluded
// so they never see owner analytics/moderation/design controls.
const PRIVILEGED_ROLES = new Set([
  "owner", "co-host", "cohost", "host", "mod", "moderator", "admin", "support", "steward",
]);

function readPos() {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if (raw && typeof raw.x === "number" && typeof raw.y === "number") return raw;
  } catch { /* ignore */ }
  return null;
}

function clampToViewport(pos, el) {
  if (typeof window === "undefined") return pos;
  const w = el?.offsetWidth || 150;
  const h = el?.offsetHeight || 40;
  const maxX = Math.max(EDGE, window.innerWidth - w - EDGE);
  const maxY = Math.max(EDGE, window.innerHeight - h - EDGE);
  return {
    x: Math.min(Math.max(EDGE, pos.x), maxX),
    y: Math.min(Math.max(EDGE, pos.y), maxY),
  };
}

export default function SelfVerseCommandLauncher() {
  const { emitIntent, currentUserRole, verseManifest } = useVerse();

  const role = String(currentUserRole || "").toLowerCase();
  const allowedRole = PRIVILEGED_ROLES.has(role);
  // A manifest may opt out of the command panel entirely.
  const panelEnabled = verseManifest?.runtime?.commandPanel?.enabled !== false;

  const btnRef = useRef(null);
  const dragState = useRef(null);
  const [pos, setPos] = useState(() => readPos());
  const [collapsed, setCollapsed] = useState(() => {
    // Default to the compact icon puck so it stays out of the way of the
    // verse's own topbar identity; the user can expand it.
    try { const v = localStorage.getItem(COLLAPSED_KEY); return v == null ? true : v === "1"; } catch { return true; }
  });
  const [dragging, setDragging] = useState(false);

  // On mount (and on resize) make sure a persisted position is still on-screen;
  // reset offscreen positions back into the safe area.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const reclamp = () => {
      setPos((prev) => (prev ? clampToViewport(prev, btnRef.current) : prev));
    };
    reclamp();
    window.addEventListener("resize", reclamp);
    return () => window.removeEventListener("resize", reclamp);
  }, [collapsed]);

  const openPanel = useCallback(() => {
    emitIntent?.({ type: "OPEN_COMMAND_PANEL", from: "SelfVerseCommandLauncher", payload: {} });
  }, [emitIntent]);

  const onPointerDown = useCallback((e) => {
    if (e.button != null && e.button !== 0) return;
    const rect = btnRef.current?.getBoundingClientRect();
    const startX = rect ? rect.left : (pos?.x ?? EDGE);
    const startY = rect ? rect.top : (pos?.y ?? EDGE);
    dragState.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: startX,
      originY: startY,
      moved: false,
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }, [pos]);

  const onPointerMove = useCallback((e) => {
    const ds = dragState.current;
    if (!ds) return;
    const dx = e.clientX - ds.pointerX;
    const dy = e.clientY - ds.pointerY;
    if (!ds.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    ds.moved = true;
    setDragging(true);
    setPos(clampToViewport({ x: ds.originX + dx, y: ds.originY + dy }, btnRef.current));
  }, []);

  const endDrag = useCallback((e) => {
    const ds = dragState.current;
    dragState.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    setDragging(false);
    if (ds && ds.moved) {
      // Persist the dragged position; suppress the click that follows a drag.
      setPos((prev) => {
        const next = prev ? clampToViewport(prev, btnRef.current) : prev;
        try { if (next) localStorage.setItem(POS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    } else if (ds) {
      // A clean press (no drag) → open the panel.
      openPanel();
    }
  }, [openPanel]);

  const toggleCollapsed = useCallback((e) => {
    e.stopPropagation();
    setCollapsed((c) => {
      const next = !c;
      try { localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  }, []);

  if (!allowedRole || !panelEnabled) return null;

  // Default anchor (top-right) when no persisted position exists. CSS provides
  // the safe-area-aware default via the `data-default-pos` attribute.
  const style = pos ? { left: `${pos.x}px`, top: `${pos.y}px`, right: "auto", bottom: "auto" } : undefined;

  return (
    <div
      className="rora-cmd-launcher"
      data-dragging={dragging ? "true" : "false"}
      data-collapsed={collapsed ? "true" : "false"}
      data-default-pos={pos ? "false" : "true"}
      style={style}
    >
      <button
        ref={btnRef}
        type="button"
        className="rora-cmd-launcher__button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPanel(); }
        }}
        aria-label="Open Verse Command Panel"
        aria-haspopup="dialog"
        title="Open Verse Command Panel · ⌘K"
      >
        <span className="rora-cmd-launcher__glyph" aria-hidden="true">
          <Terminal size={20} strokeWidth={2} />
        </span>
        {!collapsed && (
          <>
            <span className="rora-cmd-launcher__label">Command</span>
            <kbd className="rora-cmd-launcher__kbd" aria-hidden="true">⌘K</kbd>
          </>
        )}
      </button>
      {!collapsed && (
        <button
          type="button"
          className="rora-cmd-launcher__collapse"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={toggleCollapsed}
          aria-label="Minimize command launcher"
          title="Minimize"
        >
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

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
//   • visible to every active self-verse user so the Command Panel can host
//     universal chrome such as Exit Verse; command rows remain role-gated
//   • respects mobile safe areas; keyboard/focus accessible; z-index safe
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FoundingBadge from "../../components/FoundingBadge.jsx";
import { foundingAtOf } from "../../components/foundingMarker.js";
import { X } from "lucide-react";
import VerseCommandIcon from "./verseCommandIcon.jsx";
import { useVerse } from "../../verseContext.js";
import { readLayoutViewport, toLayoutLength, toLayoutRect } from "../../displayScale/displayScale.js";
import {
  PANEL_TIER,
  launcherLabelForTier,
  resolvePanelTier,
  resolveVerseActor,
} from "../../commands/verseAuthority.js";
import "../../selfVerseCommandLauncher.css";

const POS_KEY = "rora:selfVerseCmdLauncher:pos:v2";
const COLLAPSED_KEY = "rora:selfVerseCmdLauncher:collapsed:v2";
const EDGE = 12; // keep this far from the viewport edge
const DRAG_THRESHOLD = 4; // px of movement before a press becomes a drag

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
  // offsetWidth/Height are layout pixels; measure the viewport the same way.
  const viewport = readLayoutViewport();
  const maxX = Math.max(EDGE, viewport.width - w - EDGE);
  const maxY = Math.max(EDGE, viewport.height - h - EDGE);
  return {
    x: Math.min(Math.max(EDGE, pos.x), maxX),
    y: Math.min(Math.max(EDGE, pos.y), maxY),
  };
}

export default function SelfVerseCommandLauncher() {
  const { emitIntent, verseActor, rawPayload } = useVerse();

  // COMMAND PANEL V2 — Phase 6. TIERED, NOT HIDDEN.
  //
  // The owner's framing for this phase is that "a normal user won't even see any
  // command panel button". Removing the button is the one thing this control
  // must not do, and the reason is structural rather than editorial:
  //
  //   * a self-verse SEALS the browser Back button (`verseNav.jsx` parks a
  //     history guard and re-parks it on every popstate), and
  //   * the panel's header holds the only `EXIT_VERSE` control, which is chrome
  //     rather than a role-gated command row.
  //
  // So a member without this button is a member with no way out of the Verse.
  // Hiding it would not even close the surface — Cmd/Ctrl+K opens the same panel
  // from `Verse.jsx` — it would only remove the exit.
  //
  // What the tier changes is what the control is CALLED. An actor holding no
  // operational capability is not offered a "Command" terminal; they are offered
  // the Verse menu, which is what the panel is for them. Access is unchanged:
  // `resolvePanelTier` reads only capabilities the actor already holds, and the
  // rows inside stay gated exactly as Phase 1 left them.
  const tier = useMemo(
    () => resolvePanelTier(verseActor || resolveVerseActor({})),
    [verseActor],
  );
  const label = launcherLabelForTier(tier);
  const isOperator = tier === PANEL_TIER.OPERATOR;

  const btnRef = useRef(null);
  const dragState = useRef(null);
  // A drag ends with a pointerup and often a click: that click is not a press.
  const suppressClickUntil = useRef(0);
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
    const rect = toLayoutRect(btnRef.current?.getBoundingClientRect());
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
    // Pointer deltas are viewport pixels; the position is a layout length.
    const dx = toLayoutLength(e.clientX - ds.pointerX);
    const dy = toLayoutLength(e.clientY - ds.pointerY);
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
      suppressClickUntil.current = performance.now() + 500;
      setPos((prev) => {
        const next = prev ? clampToViewport(prev, btnRef.current) : prev;
        try { if (next) localStorage.setItem(POS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }
  }, []);

  // The button's own click opens the panel: a tap (pointerup then click), Enter
  // or Space (a button's native activation), and a screen reader's activation
  // (VoiceOver and TalkBack send a click with no pointer events) each open it
  // exactly once. Opening on pointerup instead left screen-reader users unable
  // to open the panel, and with it the only Exit Verse (Back is sealed).
  const onClick = useCallback(() => {
    if (performance.now() < suppressClickUntil.current) return;
    openPanel();
  }, [openPanel]);

  const toggleCollapsed = useCallback((e) => {
    e.stopPropagation();
    setCollapsed((c) => {
      const next = !c;
      try { localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Default anchor (top-right) when no persisted position exists. CSS provides
  // the safe-area-aware default via the `data-default-pos` attribute.
  const style = pos ? { left: `${pos.x}px`, top: `${pos.y}px`, right: "auto", bottom: "auto" } : undefined;

  return (
    <div
      className="rora-cmd-launcher"
      data-dragging={dragging ? "true" : "false"}
      data-collapsed={collapsed ? "true" : "false"}
      data-default-pos={pos ? "false" : "true"}
      data-tier={tier}
      style={style}
    >
      <button
        ref={btnRef}
        data-role="verse-command-launcher"
        type="button"
        className="rora-cmd-launcher__button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
        aria-label={isOperator ? "Open Verse Command Panel" : "Open Verse menu"}
        aria-haspopup="dialog"
        title={isOperator ? "Open Verse Command Panel · ⌘K" : "Open Verse menu · ⌘K"}
      >
        <span className="rora-cmd-launcher__glyph" aria-hidden="true">
          {/* One Command Panel icon on every Verse and tier (owner, 23 Oct). */}
          <VerseCommandIcon />
        </span>
        {!collapsed && (
          <>
            <span className="rora-cmd-launcher__label">{label}</span>
            {/* Track A / A2c — the Verse's founding marker, if it has one.
                Display only: the panel's rows stay gated exactly as before. */}
            <FoundingBadge foundingAt={foundingAtOf(rawPayload?.verse)} variant="mark" />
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
          aria-label={isOperator ? "Minimize command launcher" : "Minimize Verse menu"}
          title="Minimize"
        >
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

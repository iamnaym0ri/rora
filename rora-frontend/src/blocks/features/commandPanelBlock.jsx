// PHASE 11UX Phase 4 — Adaptive Verse Command Panel UI.
//
// Renders the command palette overlay. Mounted by Verse.jsx as the
// `overlayOverride.type === "actionSheet" && sheet === "commandPanel"`
// path so it reuses the action-sheet host primitives (focus trap,
// backdrop, close-on-escape). Commands come from commandRegistry —
// the panel is a pure consumer of that data.
//
// Permissions: the registry already marks owner-only commands with
// `enabled: false` + `requiredRole: 'owner'`. The panel never executes
// disabled commands; it just renders them dimmed with the reason so a
// member sees what would be possible if they had the role. Backend
// remains the authority — even if the panel were spoofed, the
// underlying intent handler (e.g. CREATE_ROOM) hits owner-checked
// endpoints.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVerse } from "../../verseContext.js";
import {
  filterCommands,
  getVerseCommands,
  groupCommands,
} from "../../commandRegistry.js";
import "../../verse.css";

export default function CommandPanelBlock({ payload }) {
  const {
    emitIntent,
    verseManifest,
    rawPayload,
    routeState,
    recipeState,
    verseRooms,
    currentUserRole,
  } = useVerse();

  const [query, setQuery] = useState(String(payload?.initialQuery || ""));
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  const role = String(currentUserRole || "").toLowerCase();

  const allCommands = useMemo(
    () => getVerseCommands({
      manifest: verseManifest,
      rawPayload,
      routeState,
      recipeState,
      verseRooms,
      role,
    }),
    [verseManifest, rawPayload, routeState, recipeState, verseRooms, role],
  );

  const filtered = useMemo(() => filterCommands(allCommands, query), [allCommands, query]);
  const grouped = useMemo(() => groupCommands(filtered), [filtered]);

  // Flat ordered list for keyboard navigation (matches render order).
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  // Reset selection when filter changes.
  useEffect(() => { setActiveIndex(0); }, [query]);

  // Autofocus input on mount.
  useEffect(() => {
    const t = setTimeout(() => {
      try { inputRef.current?.focus(); } catch (_e) { /* swallow */ }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const close = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "CommandPanelBlock" });
  }, [emitIntent]);

  const runCommand = useCallback((cmd) => {
    if (!cmd || !cmd.enabled || !cmd.intent) return;
    // Close the panel BEFORE firing the underlying intent. React state
    // batches both `setRouteState` calls; if we fire the intent first
    // (which sets a new overlayOverride) and then CLOSE_OVERLAY, the
    // CLOSE wins and the sheet never paints. Emitting CLOSE_OVERLAY
    // first means: (a) for intents that set a new overlay (REQUEST_*,
    // OPEN_*, ENTER_CHAT_ROOM, etc.), the new overlay replaces null
    // and shows correctly; (b) for intents that don't touch overlay
    // (FOCUS_COMPOSER, SELECT_CHANNEL), the panel still closes.
    close();
    emitIntent({
      type: cmd.intent,
      from: "CommandPanelBlock",
      payload: cmd.payload || {},
    });
  }, [emitIntent, close]);

  const onKeyDown = useCallback((event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(flat.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const cmd = flat[activeIndex];
      if (cmd) runCommand(cmd);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }, [flat, activeIndex, runCommand, close]);

  return (
    <div
      className="v-command-panel"
      data-role="command-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Verse command panel"
    >
      <div className="v-command-panel-head">
        <input
          ref={inputRef}
          type="text"
          className="v-command-panel-input"
          data-role="command-panel-input"
          placeholder="Search commands…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="button"
          className="v-command-panel-close"
          onClick={close}
          aria-label="Close command panel"
          data-role="command-panel-close"
        >
          ×
        </button>
      </div>
      <div className="v-command-panel-body" data-role="command-panel-body">
        {flat.length === 0 && (
          <div className="v-command-panel-empty" data-role="command-panel-empty">
            No commands match "{query}".
          </div>
        )}
        {grouped.map((group) => (
          <div className="v-command-panel-group" key={group.label} data-group={group.label}>
            <div className="v-command-panel-group-label">{group.label}</div>
            {group.items.map((cmd) => {
              const flatIdx = flat.indexOf(cmd);
              const isActive = flatIdx === activeIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className={`v-command-panel-item ${isActive ? "is-active" : ""} ${cmd.enabled ? "" : "is-disabled"}`}
                  data-role="command-panel-item"
                  data-command-id={cmd.id}
                  data-enabled={cmd.enabled ? "true" : "false"}
                  disabled={!cmd.enabled}
                  onMouseEnter={() => setActiveIndex(flatIdx)}
                  onClick={() => runCommand(cmd)}
                  title={cmd.disabledReason || cmd.label}
                >
                  <span className="v-command-panel-item-label">{cmd.label}</span>
                  {!cmd.enabled && cmd.disabledReason && (
                    <span className="v-command-panel-item-reason">{cmd.disabledReason}</span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="v-command-panel-foot" data-role="command-panel-foot">
        <span className="v-command-panel-hint">↑ ↓ navigate · ⏎ run · Esc close</span>
      </div>
    </div>
  );
}

// PHASE 11UX command-panel-upgrade — Admin-portal command palette.
//
// parking2 §2 + §5 — the panel renders as a dense, black, command-center
// surface: thin grouped section headings, single-row commands with metadata
// chips (source / role / status / badge), keyboard-first navigation. The UI
// shell is the only shell — recipes contribute commands, not new chrome.
//
// Permissions: providers mark owner-only commands with `enabled: false`
// + `requiredRole: 'owner'`. The panel never runs disabled commands; it
// renders them dimmed with a reason so a member can see what would be
// possible if they had the role. Backend remains the authority for the
// underlying intent handler.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVerse } from "../../verseContext.js";
import {
  filterCommands,
  getGroupConfig,
  getVerseCommands,
  groupCommands,
  isCommandPanelEnabled,
} from "../../commandRegistry.js";
import "../../verse.css";

function badgeForSource(source) {
  switch (source) {
    case "global":    return "G";
    case "archetype": return "A";
    case "recipe":    return "R";
    case "manifest":  return "M";
    case "runtime":   return "T";
    case "context":   return "C";
    default:          return null;
  }
}

function commandStatusLabel(cmd) {
  if (!cmd) return null;
  if (cmd.status === "degraded") return "degraded";
  if (cmd.status === "deferred") return "deferred";
  if (cmd.enabled === false)     return "disabled";
  return null;
}

function commandRoleLabel(cmd) {
  if (!cmd) return null;
  if (cmd.requiredRole === "owner") return "owner";
  if (cmd.requiredRole === "mod" || cmd.requiredRole === "moderator") return "mod";
  return null;
}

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

  // parking2 §3.3 — When the compiled manifest disables the panel,
  // render a minimal honest notice instead of a header + empty body.
  const panelEnabled = useMemo(
    () => isCommandPanelEnabled({ manifest: verseManifest }),
    [verseManifest],
  );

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

  const groupConfig = useMemo(
    () => getGroupConfig({ manifest: verseManifest }),
    [verseManifest],
  );

  const filtered = useMemo(() => filterCommands(allCommands, query), [allCommands, query]);
  const grouped  = useMemo(() => groupCommands(filtered, groupConfig), [filtered, groupConfig]);

  // Flat ordered list for keyboard navigation (matches render order).
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  // Reset selection when filter changes.
  useEffect(() => { setActiveIndex(0); }, [query]);

  // Autofocus input on mount.
  useEffect(() => {
    const t = setTimeout(() => {
      try { inputRef.current?.focus(); } catch { /* swallow */ }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const close = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "CommandPanelBlock" });
  }, [emitIntent]);

  const runCommand = useCallback((cmd) => {
    if (!cmd || !cmd.enabled || !cmd.intent) return;
    // Close BEFORE firing so intents that set a new overlay (REQUEST_*,
    // OPEN_*, ENTER_CHAT_ROOM, etc.) don't get instantly displaced by the
    // panel's own CLOSE_OVERLAY. parking2 §7 — telemetry hook fires once
    // per execution; we keep it lightweight and additive.
    close();
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      try {
        window.dispatchEvent(new CustomEvent("rora:command-panel:execute", {
          detail: {
            commandId: cmd.id,
            source:    cmd.source,
            role,
            enabled:   cmd.enabled,
            surface:   "commandPanel",
            telemetryKey: cmd.telemetryKey || null,
          },
        }));
      } catch {
        // Telemetry must never break command execution.
      }
    }
    emitIntent({
      type: cmd.intent,
      from: "CommandPanelBlock",
      payload: cmd.payload || {},
    });
  }, [emitIntent, close, role]);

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

  if (!panelEnabled) {
    return (
      <div
        className="v-command-panel v-command-panel--admin v-command-panel--disabled"
        data-role="command-panel"
        data-disabled="true"
        role="dialog"
        aria-modal="true"
        aria-label="Verse command panel disabled"
      >
        <div className="v-command-panel-head">
          <span className="v-command-panel-head-glyph" aria-hidden="true">⌘</span>
          <span className="v-command-panel-input" aria-live="polite">
            Command panel is disabled for this Verse.
          </span>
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
        <div className="v-command-panel-body" data-role="command-panel-disabled-body">
          <div className="v-command-panel-empty">
            This recipe opts out of the command panel via
            <code> runtime.commandPanel.enabled = false</code>.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="v-command-panel v-command-panel--admin"
      data-role="command-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Verse command panel"
    >
      <div className="v-command-panel-head">
        <span className="v-command-panel-head-glyph" aria-hidden="true">⌘</span>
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
        <span className="v-command-panel-head-hint" aria-hidden="true">Esc</span>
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
          <div className="v-command-panel-group" key={group.key} data-group={group.key}>
            <div className="v-command-panel-group-label">{group.label}</div>
            {group.items.map((cmd) => {
              const flatIdx    = flat.indexOf(cmd);
              const isActive   = flatIdx === activeIndex;
              const isDisabled = !cmd.enabled;
              const statusBadge = commandStatusLabel(cmd);
              const roleBadge   = commandRoleLabel(cmd);
              const sourceTag   = badgeForSource(cmd.source);
              const describedBy = cmd.disabledReason ? `cmd-reason-${cmd.id}` : undefined;
              const classes = [
                "v-command-panel-item",
                isActive ? "is-active" : "",
                isDisabled ? "is-disabled" : "",
                cmd.danger ? "is-danger" : "",
                cmd.status ? `is-status-${cmd.status}` : "",
              ].filter(Boolean).join(" ");
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className={classes}
                  data-role="command-panel-item"
                  data-command-id={cmd.id}
                  data-source={cmd.source || ""}
                  data-status={cmd.status || ""}
                  data-required-role={cmd.requiredRole || ""}
                  data-enabled={cmd.enabled ? "true" : "false"}
                  disabled={isDisabled}
                  aria-describedby={describedBy}
                  onMouseEnter={() => setActiveIndex(flatIdx)}
                  onClick={() => runCommand(cmd)}
                  title={cmd.disabledReason || cmd.description || cmd.label}
                >
                  <span className="v-command-panel-item-main">
                    {sourceTag && (
                      <span
                        className="v-command-panel-item-source"
                        data-source={cmd.source}
                        aria-hidden="true"
                        title={cmd.source}
                      >
                        {sourceTag}
                      </span>
                    )}
                    <span className="v-command-panel-item-label">{cmd.label}</span>
                    {cmd.badge != null && (
                      <span className="v-command-panel-item-badge" aria-hidden="true">
                        {cmd.badge}
                      </span>
                    )}
                    <span className="v-command-panel-item-tags">
                      {roleBadge && (
                        <span className={`v-command-panel-item-tag tag-role tag-${roleBadge}`}>
                          {roleBadge}
                        </span>
                      )}
                      {statusBadge && (
                        <span className={`v-command-panel-item-tag tag-status tag-${statusBadge}`}>
                          {statusBadge}
                        </span>
                      )}
                    </span>
                  </span>
                  {(cmd.description || cmd.disabledReason) && (
                    <span
                      id={describedBy}
                      className="v-command-panel-item-reason"
                    >
                      {cmd.disabledReason || cmd.description}
                    </span>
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

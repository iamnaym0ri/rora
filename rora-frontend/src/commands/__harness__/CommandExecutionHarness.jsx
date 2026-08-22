// Command Panel V2 — Phase 0. FIXTURE_ONLY execution harness.
//
// WHY THIS EXISTS. Phase 0a named three gaps its freeze could not cover, and
// they are precisely the three properties Phase 0 changes:
//
//   1. Live listener presence — the freeze proves a window event is dispatched
//      and that a listener exists in SOURCE. It cannot prove the listener is
//      MOUNTED when the event fires, which is the actual defect for 34 rows.
//   2. Focus — `runCommand` restored focus nowhere, and no offline suite can
//      observe `document.activeElement`.
//   3. Close-then-navigate ordering — the freeze runs with no browser at all.
//
// A full end-to-end Playwright run cannot reach these cleanly: a substantial
// number of the existing specs are red for fixture reasons unrelated to the
// panel (Creator entry not mounting, a Channel Hub runtime reporting
// unavailable), so a failure there would prove nothing about this phase. This
// harness mounts the REAL modules — the real result contract, registry,
// terminal resolver/renderer, global reporter, trigger registry, and event
// bridge — in a real DOM, and drives them the way the panel does. Nothing is
// re-implemented; the executor's exact sequence is replayed against the same
// functions the panel calls.
//
// FIXTURE_ONLY: reached from `command-execution-harness.html`, which is not a
// `vite build` input, so neither this file nor anything it imports enters the
// production bundle.

import { useCallback, useEffect, useRef, useState } from "react";

import {
  COMMAND_FOCUS,
  COMMAND_REASON,
  accepted,
  cancelled,
  completed,
  failed,
  mintCorrelationId,
  normalizeCommandResult,
  unavailable,
} from "../commandResult.js";
import {
  handlerFor,
  isPanelExecutable,
  isRegisteredIntent,
  resolveConfirmation,
} from "../commandHandlerRegistry.js";
import {
  completeTerminalResult,
  resolveTerminalInput,
  shouldKeepCommandPanelOpen,
  terminalSuggestions,
} from "../commandTerminal.js";
import CommandTerminalResult from "../commandTerminalResult.jsx";
import ConfirmDestructiveDialog from "../ConfirmDestructiveDialog.jsx";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../commandConfirmation.js";
import { reportCommandResult } from "../commandResultReporter.jsx";
import {
  captureCommandTrigger,
  clearCommandTrigger,
  focusCommandLauncher,
  restoreCommandTrigger,
} from "../commandTriggerRegistry.js";
import {
  acknowledgeRuntimeAction,
  dispatchRuntimeWindowAction,
} from "../runtimeEventBridge.js";

const EVENT = "rora:harness-runtime-action";

const TERMINAL_COMMANDS = Object.freeze([
  Object.freeze({
    id: "resources:add",
    label: "Add resource",
    description: "Open the resource library.",
    keywords: ["resource", "library"],
    group: "resources",
    intent: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "resources" },
    enabled: true,
  }),
  Object.freeze({
    id: "resources:add-link",
    label: "Add resource link",
    description: "Open the link resource form.",
    keywords: ["resource", "link"],
    group: "resources",
    intent: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "resources", resourceAction: "add-link" },
    enabled: true,
  }),
  Object.freeze({
    id: "members:open-directory",
    label: "Open member directory",
    description: "Find a member.",
    keywords: ["member", "roster"],
    group: "communication",
    intent: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "members" },
    enabled: true,
  }),
  Object.freeze({
    id: "nav:channel:31",
    label: "Go to channel: #general",
    description: "Switch to General.",
    keywords: ["channel", "general"],
    group: "navigation",
    intent: "SELECT_CHANNEL",
    payload: {
      channelId: 31,
      channelSlug: "general",
      channel: { id: 31, name: "General", slug: "general" },
    },
    enabled: true,
  }),
  Object.freeze({
    id: "design:reset",
    label: "Reset design",
    description: "Reset the design profile.",
    keywords: ["design", "reset"],
    group: "design",
    intent: "RESET_DESIGN_TO_DEFAULT",
    payload: {},
    enabled: true,
  }),
  Object.freeze({
    id: "members:moderate",
    label: "Moderate a member",
    description: "Unavailable fixture row.",
    keywords: ["member", "moderate"],
    group: "communication",
    intent: "OPEN_COMMAND_PANEL",
    payload: { initialSection: "members" },
    enabled: false,
    disabledReason: "Member moderation is not available for this access level.",
  }),
]);

const TERMINAL_MEMBERS = Object.freeze([
  Object.freeze({ id: 41, username: "wren", display_name: "Wren Vale", role: "member", status: "active" }),
  Object.freeze({ id: 42, username: "wrenfield", display_name: "Wren Field", role: "member", status: "active" }),
  Object.freeze({ id: 43, username: "mora", display_name: "Mora Lane", role: "mod", status: "active" }),
]);

// The executor's sequence, replayed against the real modules. Kept in one
// function so the harness cannot drift into testing a different order than the
// panel uses.
async function runLikePanel({ cmd, handler, onClose, setLastResult, terminalInput = "" }) {
  captureCommandTrigger();
  const correlationId = mintCorrelationId();
  const identity = { commandId: cmd.id, intent: cmd.intent, correlationId };
  const registryHandler = handlerFor(cmd.intent);

  const settle = (raw, { keepOpen = false } = {}) => {
    const result = completeTerminalResult(normalizeCommandResult(raw, identity), {
      command: cmd,
      input: terminalInput || cmd.label || cmd.id,
      handler: registryHandler,
    });
    const staysInPanel = keepOpen || shouldKeepCommandPanelOpen(result, registryHandler);
    if (!staysInPanel && !result.ownsOverlay) onClose();
    setLastResult(result);
    if (!staysInPanel) reportCommandResult(result, { announceHandoff: true });
    if (result.focus === COMMAND_FOCUS.RESTORE) {
      // Deferred one frame, exactly as the panel does — see the comment on
      // `settle` in `commandPanelBlock.jsx`. Restoring synchronously succeeds
      // onto a row React is about to unmount, and focus ends on `document.body`.
      const restore = () => { if (!restoreCommandTrigger()) focusCommandLauncher(); };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(restore);
      else setTimeout(restore, 0);
    } else {
      clearCommandTrigger();
    }
    return result;
  };

  if (!isPanelExecutable(cmd.intent)) {
    return settle(isRegisteredIntent(cmd.intent)
      ? failed(COMMAND_REASON.NOT_PANEL_EXECUTABLE, "Not allowed from the panel.")
      : failed(COMMAND_REASON.UNKNOWN_INTENT, "No such command."));
  }
  const confirmation = resolveConfirmation(cmd);
  if (confirmation.required) {
    // The REAL boundary, not a stand-in. The hardening pass replaced the widget
    // behind `confirmDestructive` with a panel-native dialog, and the browser
    // properties that replacement has to hold — focus containment, focus
    // restoration to the exact trigger, Escape resolving `cancelled` without
    // closing the panel, and a second command being impossible while one is
    // open — cannot be observed by any offline suite.
    const proceed = await confirmDestructive(
      confirmation.action || DESTRUCTIVE_ACTION.DESIGN_RESET,
      { name: cmd.label || "this command" },
    );
    if (!proceed) return settle(cancelled({ message: null }), { keepOpen: true });
  }
  try {
    return settle(await handler());
  } catch {
    return settle(failed(COMMAND_REASON.HANDLER_THREW, "Handler threw."));
  }
}

export default function CommandExecutionHarness() {
  // `runtimeMounted` is the whole point of scenario 1: the SAME command runs
  // against a mounted and an unmounted listener, and the two must differ.
  const [runtimeMounted, setRuntimeMounted] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [lastResult, setLastResult] = useState(null);
  const [regionPresent, setRegionPresent] = useState(false);
  const [log, setLog] = useState([]);
  const [terminalInput, setTerminalInput] = useState("");
  const [terminalIndex, setTerminalIndex] = useState(0);
  const [terminalSelectionExplicit, setTerminalSelectionExplicit] = useState(false);
  const launcherRef = useRef(null);

  const suggestions = terminalSuggestions({
    input: terminalInput,
    commands: TERMINAL_COMMANDS,
    members: TERMINAL_MEMBERS,
  });

  useEffect(() => {
    if (!runtimeMounted) return undefined;
    const handler = (event) => {
      if (event?.detail?.action === "known-action") {
        acknowledgeRuntimeAction(event, "HarnessRuntime");
        setLog((l) => [...l, "runtime handled known-action"]);
      }
      // `unknown-action` is deliberately NOT acknowledged: "mounted but cannot
      // do this" must read as unavailable, not as success.
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [runtimeMounted]);

  const close = useCallback(() => setPanelOpen(false), []);

  // Scenario 1 — THE EXIT-TEST CASE. Dispatch a runtime command and show the
  // user learns whether it ran.
  const runRuntimeCommand = useCallback((action) => runLikePanel({
    cmd: { id: `harness:runtime:${action}`, intent: "SHOWCASE_RUNTIME_ACTION" },
    handler: async () => {
      const ack = dispatchRuntimeWindowAction(EVENT, { action });
      return ack.handled
        ? accepted({ message: null })
        : unavailable(COMMAND_REASON.RUNTIME_NOT_MOUNTED, "The wall isn't open, so that couldn't run.");
    },
    onClose: close,
    setLastResult,
  }), [close]);

  // Scenario 2 — focus-inline with a real DOM postcondition.
  const runFocusCommand = useCallback(() => runLikePanel({
    cmd: { id: "harness:focus", intent: "FOCUS_COMPOSER" },
    handler: async () => {
      const el = document.querySelector('[data-role="harness-region"] input');
      if (!el) return unavailable(COMMAND_REASON.REGION_ABSENT, "No composer on this screen.");
      setTimeout(() => el.focus(), 0);
      return completed({ focus: COMMAND_FOCUS.DESTINATION, message: null });
    },
    onClose: close,
    setLastResult,
  }), [close]);

  // Scenario 3 — an unregistered intent, the manifest-injection seam.
  const runUnknownCommand = useCallback(() => runLikePanel({
    cmd: { id: "harness:forged", intent: "FORGED_MANIFEST_INTENT" },
    handler: async () => completed(),
    onClose: close,
    setLastResult,
  }), [close]);

  // Scenario 4 — a destructive row. Declining must leave the panel OPEN.
  const runDestructiveCommand = useCallback(() => runLikePanel({
    cmd: { id: "harness:reset", intent: "RESET_DESIGN_TO_DEFAULT", label: "Reset design" },
    handler: async () => completed({ message: "Design reset." }),
    onClose: close,
    setLastResult,
  }), [close]);

  // Scenario 5 — `ownsOverlay`: an embedded destination must NOT be closed over.
  const runEmbeddedCommand = useCallback(() => runLikePanel({
    cmd: { id: "harness:embedded", intent: "OPEN_COMMAND_PANEL" },
    handler: async () => accepted({ ownsOverlay: true, message: null }),
    onClose: close,
    setLastResult,
  }), [close]);

  const runTerminal = useCallback(async (selectedSuggestion = null) => {
    setLastResult(null);
    const resolution = resolveTerminalInput({
      input: terminalInput,
      commands: TERMINAL_COMMANDS,
      members: TERMINAL_MEMBERS,
      membersStatus: "ready",
      selectedSuggestion,
    });
    if (!resolution.ok) {
      const result = completeTerminalResult(normalizeCommandResult(resolution.result, {
        commandId: null,
        intent: null,
        correlationId: mintCorrelationId(),
      }), { input: terminalInput });
      setPanelOpen(true);
      setLastResult(result);
      return result;
    }

    const command = resolution.command;
    return runLikePanel({
      cmd: command,
      handler: async () => {
        if (command.intent === "RESET_DESIGN_TO_DEFAULT") {
          return completed({ message: "Design reset." });
        }
        if (command.intent === "SELECT_CHANNEL") {
          return completed({ focus: COMMAND_FOCUS.DESTINATION, message: "Channel selected." });
        }
        return accepted({ ownsOverlay: true, focus: COMMAND_FOCUS.RESTORE, message: "Panel section ready." });
      },
      onClose: close,
      setLastResult,
      terminalInput,
    });
  }, [terminalInput, close]);

  const onTerminalKeyDown = useCallback((event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setTerminalSelectionExplicit(true);
      setTerminalIndex((index) => Math.min(suggestions.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setTerminalSelectionExplicit(true);
      setTerminalIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      void runTerminal(terminalSelectionExplicit ? suggestions[terminalIndex] || null : null);
    }
  }, [runTerminal, suggestions, terminalIndex, terminalSelectionExplicit]);

  return (
    <div className="cx" data-role="command-execution-harness">
      <h1>Command execution — FIXTURE_ONLY</h1>

      <div className="cx-controls">
        <label>
          <input
            type="checkbox"
            data-role="toggle-runtime"
            checked={runtimeMounted}
            onChange={(e) => setRuntimeMounted(e.target.checked)}
          />
          Runtime mounted
        </label>
        <label>
          <input
            type="checkbox"
            data-role="toggle-region"
            checked={regionPresent}
            onChange={(e) => setRegionPresent(e.target.checked)}
          />
          Composer region present
        </label>
        <button type="button" data-role="reopen-panel" onClick={() => setPanelOpen(true)}>
          Reopen panel
        </button>
      </div>

      {/* The launcher is the named focus fallback when the trigger is gone. */}
      <button type="button" ref={launcherRef} data-role="verse-command-launcher">
        Command
      </button>

      {regionPresent && (
        <div data-role="harness-region">
          <input type="text" data-role="harness-composer" aria-label="Composer" />
        </div>
      )}

      <div
        className="cx-panel v-command-panel"
        data-role="harness-panel"
        data-open={panelOpen ? "true" : "false"}
        style={{ display: panelOpen ? "block" : "none", position: "relative" }}
      >
        <label>
          Terminal input
          <input
            type="text"
            data-role="terminal-input"
            value={terminalInput}
            onChange={(event) => {
              setTerminalInput(event.target.value);
              setTerminalIndex(0);
              setTerminalSelectionExplicit(false);
            }}
            onKeyDown={onTerminalKeyDown}
          />
        </label>
        <div data-role="terminal-suggestions">
          {suggestions.map((suggestion, index) => (
            <button
              type="button"
              key={suggestion.terminalSuggestionKey || suggestion.id}
              data-role="terminal-suggestion"
              data-command-id={suggestion.id}
              data-enabled={suggestion.enabled ? "true" : "false"}
              data-active={index === terminalIndex ? "true" : "false"}
              onMouseEnter={() => {
                setTerminalIndex(index);
                setTerminalSelectionExplicit(true);
              }}
              onClick={() => { void runTerminal(suggestion); }}
            >
              {suggestion.label}
            </button>
          ))}
        </div>
        <CommandTerminalResult result={lastResult} onClear={() => setLastResult(null)} />
        <div data-role="harness-embedded-surface">Existing embedded panel body</div>
        <button type="button" data-role="cmd-runtime-known" onClick={() => void runRuntimeCommand("known-action")}>
          Runtime command (known action)
        </button>
        <button type="button" data-role="cmd-runtime-unknown" onClick={() => void runRuntimeCommand("unknown-action")}>
          Runtime command (action the runtime does not implement)
        </button>
        <button type="button" data-role="cmd-focus" onClick={() => void runFocusCommand()}>
          Focus composer
        </button>
        <button type="button" data-role="cmd-unknown" onClick={() => void runUnknownCommand()}>
          Forged manifest intent
        </button>
        <button type="button" data-role="cmd-destructive" onClick={() => void runDestructiveCommand()}>
          Reset design (destructive)
        </button>
        <button type="button" data-role="cmd-embedded" onClick={() => void runEmbeddedCommand()}>
          Open embedded section
        </button>
        {/* A SECOND destructive trigger. `window.confirm` blocked the main
            thread, so "issue another command while one is open" was not
            expressible; a React dialog does not, so it is, and the single-flight
            guard has to be attempted rather than asserted. */}
        <button type="button" data-role="cmd-destructive-second" onClick={() => void runDestructiveCommand()}>
          Reset design again (second destructive)
        </button>
        {/* A DIRECT CHILD OF THE PANEL, the same as in the real panel: the
            dialog marks its own siblings inert, and "siblings" is only the
            panel's contents if it is mounted here. */}
        <ConfirmDestructiveDialog />
      </div>

      <div
        data-role="harness-result"
        data-state={lastResult?.state || ""}
        data-reason={lastResult?.reason || ""}
        data-command-id={lastResult?.commandId || ""}
        data-focus={lastResult?.focus || ""}
        data-owns-overlay={lastResult?.ownsOverlay ? "true" : "false"}
      >
        {lastResult
          ? `${lastResult.state}${lastResult.reason ? ` / ${lastResult.reason}` : ""} — ${lastResult.message}`
          : "(no command run yet)"}
      </div>

      <pre data-role="harness-log">{log.join("\n")}</pre>
    </div>
  );
}

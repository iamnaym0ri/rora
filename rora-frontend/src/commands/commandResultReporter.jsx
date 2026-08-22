// Command Panel V2 — Phase 0. WHERE A RESULT BECOMES VISIBLE.
//
// The result contract decides what happened. This is the global reporter for
// a result whose panel is leaving; Phase 8's mounted terminal receipt handles
// results that stay inside the panel. Together they keep reporting centralized
// at the settlement boundary rather than scattered through handler arms.
//
// DELIVERY. `react-hot-toast` is already the platform's notification channel
// and its `<Toaster />` is mounted once in `main.jsx`, above every Verse
// runtime — which matters, because most commands close the panel and several
// navigate away. A surface that lives inside the panel could not report the
// outcome of the command that dismissed the panel.
//
// PERSISTENCE. `failed`, `unavailable` and `partially_applied` do not
// auto-dismiss. A partial write in particular must survive until the operator
// reads it: it is the one outcome where the system's state and the operator's
// belief have diverged, and a four-second toast is not a receipt.
//
// The `data-` attributes are not decoration. They are how a browser test asserts
// that a specific command produced a specific state — the evidence the freeze
// cannot supply because it never opens a browser.

import toast from "react-hot-toast";

import { COMMAND_RESULT_STATE, resultNeedsAttention } from "./commandResult.js";

const DEFAULT_MESSAGE = Object.freeze({
  [COMMAND_RESULT_STATE.COMPLETED]: "Done.",
  [COMMAND_RESULT_STATE.ACCEPTED]: "Handed off to the surface now in view.",
  [COMMAND_RESULT_STATE.CANCELLED]: "Cancelled. Nothing was changed.",
  [COMMAND_RESULT_STATE.FAILED]: "That command didn't run. Nothing was changed.",
  [COMMAND_RESULT_STATE.UNAVAILABLE]: "That isn't available here right now.",
  [COMMAND_RESULT_STATE.PARTIALLY_APPLIED]: "Part of that command was applied and part was not.",
});

function partialText(result) {
  const applied = Array.isArray(result.applied) ? result.applied : [];
  const notApplied = Array.isArray(result.notApplied) ? result.notApplied : [];
  const lines = [result.message || DEFAULT_MESSAGE[COMMAND_RESULT_STATE.PARTIALLY_APPLIED]];
  if (applied.length) lines.push(`Applied: ${applied.join("; ")}`);
  if (notApplied.length) lines.push(`Not applied: ${notApplied.join("; ")}`);
  return lines.filter(Boolean).join("\n");
}

function resultBody(result, text) {
  return (
    <span
      data-role="command-result"
      data-command-id={result.commandId || ""}
      data-intent={result.intent || ""}
      data-state={result.state}
      data-reason={result.reason || ""}
      data-correlation-id={result.correlationId || ""}
      style={{ whiteSpace: "pre-line" }}
    >
      {text}
    </span>
  );
}

/**
 * Render one command result.
 *
 * @param {object} result  a normalized CommandResult
 * @param {object} options
 * @param {boolean} options.announceHandoff  announce accepted/cancelled when
 *                                            the panel is no longer present
 * @returns {boolean} true when something was shown to the user
 */
export function reportCommandResult(result, { announceHandoff = false } = {}) {
  if (!result?.state) return false;

  // The correlation id is the toast id, so a command run twice replaces its own
  // notice instead of stacking two identical receipts.
  const id = `command-result:${result.correlationId}`;

  if (result.state === COMMAND_RESULT_STATE.ACCEPTED
    || result.state === COMMAND_RESULT_STATE.CANCELLED) {
    if (announceHandoff && result.surfaced !== true) {
      const text = result.message || DEFAULT_MESSAGE[result.state];
      toast(resultBody(result, text), {
        id,
        ariaProps: { role: "status", "aria-live": "polite" },
        className: `v-command-result v-command-result--${result.state}`,
      });
      emitResultSignal(result);
      return true;
    }
    // Nothing to say — but the outcome is still stamped for a test to read, so
    // "reported nothing" and "reported a silent state" stay distinguishable.
    emitResultSignal(result);
    return false;
  }

  // The handler already told the user. Several arms are reached from recipe UI
  // as well as from the panel, and that UI has no result contract — it depends
  // on the arm's own toast. Stripping those toasts to give the panel sole
  // ownership of the notice would have made every non-panel caller silent, so
  // the arm keeps its toast and says so here. The signal still fires: a
  // surfaced result is reported, not skipped.
  if (result.surfaced === true) {
    emitResultSignal(result);
    return true;
  }

  const text = result.state === COMMAND_RESULT_STATE.PARTIALLY_APPLIED
    ? partialText(result)
    : (result.message || DEFAULT_MESSAGE[result.state]);

  // The body is rendered rather than passed as a string so the outcome carries
  // its own `data-` stamps. `react-hot-toast` does not forward unknown options
  // to the DOM node, so an attribute set in the options object would silently
  // never appear — and a browser assertion written against it would silently
  // never match.
  const body = resultBody(result, text);

  if (result.state === COMMAND_RESULT_STATE.COMPLETED) {
    toast.success(body, {
      id,
      ariaProps: { role: "status", "aria-live": "polite" },
      className: "v-command-result v-command-result--completed",
    });
    emitResultSignal(result);
    return true;
  }

  toast.error(body, {
    id,
    // Attention states never auto-dismiss: the operator must be able to read a
    // partial write after the surface that caused it has gone.
    duration: Infinity,
    ariaProps: { role: "alert", "aria-live": "assertive" },
    className: `v-command-result v-command-result--${result.state}`,
  });
  emitResultSignal(result);
  return true;
}

/**
 * Emit the result as a window event.
 *
 * `rora:command-panel:execute` fired before dispatch, said only "a command was
 * clicked", and had no listener anywhere in the repository. This fires AFTER
 * the outcome is known and carries the outcome, so a Phase 3 telemetry sink has
 * something worth persisting and a browser test has something to await.
 *
 * Emission is best-effort and never affects the result.
 */
export function emitResultSignal(result) {
  if (typeof window === "undefined" || typeof CustomEvent !== "function") return;
  try {
    window.dispatchEvent(new CustomEvent("rora:command-panel:result", {
      detail: {
        commandId: result.commandId || null,
        intent: result.intent || null,
        correlationId: result.correlationId || null,
        state: result.state,
        reason: result.reason || null,
        needsAttention: resultNeedsAttention(result),
        surface: "commandPanel",
      },
    }));
  } catch {
    // Reporting the result must never be able to break the result.
  }
}

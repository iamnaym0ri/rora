// Channel Hub — the setup checklist's read model.
//
// PURE. No React, no DOM, no transport: the same shape Reader's
// `readerRuntimeModel.js` has, so the contract suite can exercise it without a
// renderer. What it does NOT do is decide whether a step is finished — the
// server does that (`channelHub/context/setupProgress.js`), because the panel
// and the Verse must never disagree about a step, and two derivations are two
// chances to disagree.
//
// What lives here is the MERGE, and its rule is the load-bearing part:
//
//   derived truth  >  persisted click  >  manifest default
//
// in that order, with one deliberate asymmetry — a key the server did not
// observe is not "not done", it is unanswered, and the persisted record answers
// it instead. `copy-invite` is that key: creating a link leaves no trace on the
// Verse, so nothing can observe it after the fact.

const MAX_TASKS = 12;

function text(value, max) {
  const cleaned = String(value ?? "").trim();
  return max ? cleaned.slice(0, max) : cleaned;
}

/**
 * Task keys the server derived, as `key -> boolean`. A key missing from the
 * array is missing from the map — that distinction is the whole point.
 */
export function derivedDoneMap(recipeState) {
  const map = new Map();
  const rows = Array.isArray(recipeState?.setup_progress) ? recipeState.setup_progress : [];
  for (const row of rows) {
    const key = text(row?.key, 128);
    if (!key || map.has(key)) continue;
    map.set(key, row?.done === true);
  }
  return map;
}

/** Task keys the owner completed by clicking, from the persisted record. */
export function persistedDoneKeys(recipeState) {
  const keys = new Set();
  const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
  for (const row of rows) {
    const key = text(row?.task_key ?? row?.taskKey ?? row?.key, 128);
    if (!key) continue;
    if (row?.completed_at != null || row?.completedAt != null || row?.done === true) keys.add(key);
  }
  return keys;
}

/**
 * The checklist, in declaration order, each row carrying its resolved state.
 *
 * `tasks` is the compiled manifest's `recipe.firstRunTasks` — the manifest is
 * the authority on WHICH steps exist and what they are called, exactly as it is
 * for Reader and Showcase. This function never invents a step, so a Verse
 * compiled before a step existed simply does not show it.
 */
export function deriveChannelHubSetupTasks({ tasks, recipeState, pending } = {}) {
  const derived = derivedDoneMap(recipeState);
  const persisted = persistedDoneKeys(recipeState);
  const optimistic = pending instanceof Set ? pending : new Set(pending || []);
  const seen = new Set();

  return (Array.isArray(tasks) ? tasks : [])
    .slice(0, MAX_TASKS)
    .flatMap((raw) => {
      const key = text(raw?.key, 128);
      const label = text(raw?.label, 200);
      if (!key || !label || seen.has(key)) return [];
      seen.add(key);
      const done = derived.has(key)
        // A derived FALSE still loses to the persisted record, because an owner
        // who marked a step done deserves it to stay done — the observer is
        // there to catch work the record missed, not to un-finish it.
        ? (derived.get(key) === true || persisted.has(key))
        : (persisted.has(key) || raw?.done === true);
      return [{
        key,
        label,
        hint: text(raw?.hint, 500) || null,
        intent: text(raw?.intent, 64) || null,
        commandId: text(raw?.commandId, 128) || null,
        done: done || optimistic.has(key),
        // How the row was answered. Rendered nowhere; read by the contract
        // suite and by anyone debugging a step that will not tick.
        source: derived.has(key) && derived.get(key) === true
          ? "observed"
          : persisted.has(key) ? "recorded" : (optimistic.has(key) ? "pending" : "open"),
      }];
    });
}

/** Completed / total, for the bubble's counter. */
export function summarizeSetupTasks(rows) {
  const list = Array.isArray(rows) ? rows : [];
  return { completed: list.filter((row) => row.done === true).length, total: list.length };
}

/**
 * Should the checklist be on screen at all?
 *
 * Owner-only, and gone the moment every step is finished — the same predicate
 * Showcase's host uses, so a finished Verse never carries a permanent badge
 * telling its owner there is homework left.
 */
export function shouldShowSetupChecklist({ isOwner, rows, dismissed }) {
  if (isOwner !== true) return false;
  if (dismissed === true) return false;
  const { completed, total } = summarizeSetupTasks(rows);
  return total > 0 && completed < total;
}

/**
 * Steps sorted for display: unfinished first, declaration order preserved
 * inside each half. Showcase sorts done-first; this sorts done-LAST, because
 * the Channel Hub rail is vertical and the next thing to do should be the first
 * thing under the pointer rather than the last.
 */
export function orderSetupTasks(rows) {
  return [...(Array.isArray(rows) ? rows : [])]
    .sort((a, b) => Number(a?.done === true) - Number(b?.done === true));
}

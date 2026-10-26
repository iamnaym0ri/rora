// VERSE-B6S2 turn 29 (LG-ALL-SETUP-02, S8): the one true Setup count.
//
// "Continue setup (N remaining)" counted `setup_tasks` rows that lacked a
// `done` flag. Those rows are recorded COMPLETIONS (`task_key`, `completed_at`)
// with no such flag, so N was the number of finished steps (A16: "5 remaining"
// with 2 left). The server already holds the three inputs that decide it:
//   - the declared steps (the stored manifest's `firstRunTasks`);
//   - its own reading of the Verse (`setup_progress`, owner-only): `done` true
//     or false is an observation, `null` means it couldn't be read;
//   - the recorded completions (`setup_tasks`), for a step nobody observes
//     (Channel Hub's copy-invite).
// A step is done when its reading says so; with no reading it falls back to
// the recorded completion. A reading of `null` is unknown, never "to do".

const key = (value) => String(value || "").trim();

/**
 * @returns {null | {total, done, remaining, unknown, steps: Array<{key, label, commandId, done, basis}>}}
 *   null when the Verse declares no steps.
 */
export function summarizeSetup({ declared, progress, recorded } = {}) {
  const seen = new Set();
  const tasks = (Array.isArray(declared) ? declared : []).filter((task) => {
    const k = key(task?.key);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!tasks.length) return null;
  const observed = new Map((Array.isArray(progress) ? progress : []).filter((row) => key(row?.key)).map((row) => [key(row.key), row]));
  const completed = new Set((Array.isArray(recorded) ? recorded : [])
    .filter((row) => key(row?.task_key) && row?.completed_at).map((row) => key(row.task_key)));
  const steps = tasks.map((task) => {
    const k = key(task.key);
    const reading = observed.get(k);
    const done = reading ? (reading.done === true ? true : reading.done === false ? false : null) : completed.has(k);
    return {
      key: k,
      label: reading?.label || task.label || k,
      commandId: reading?.commandId || task.commandId || null,
      done,
      basis: reading ? "observed" : "recorded",
    };
  });
  const done = steps.filter((step) => step.done === true).length;
  const unknown = steps.filter((step) => step.done === null).length;
  return { total: steps.length, done, remaining: steps.length - done - unknown, unknown, steps };
}

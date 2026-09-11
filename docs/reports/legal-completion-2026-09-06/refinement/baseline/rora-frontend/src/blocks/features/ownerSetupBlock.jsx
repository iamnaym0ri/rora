// PHASE 11UX v2 — Channel Hub: owner setup checklist.
// Core spec contract: owner posture is consistent + the recipe ships a
// pre-furnished feel. Per gap report §8.1, this is a 96px-tall strip
// pinned ABOVE the message list (not a modal) carrying three tasks
// from `manifest.recipe.firstRunTasks`. Auto-dismisses at 3/3 with a
// 200ms fade.
//
// PHASE 11UX Phase 4 — Server-backed done state.
// `recipeState.setup_tasks` (from /verses/:id/recipeState) is the
// authority for which tasks are complete. The COMPLETE_SETUP_TASK
// intent persists server-side and refreshes recipeState. localStorage
// is demoted to a transient offline cache so reload still surfaces an
// optimistic completed state if the network round-trip is in flight or
// if the recipeState fetch failed; it never overrides server truth.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createVerseTaskWatcher } from "../../utils/verseTaskCelebration.js";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";
import { acknowledgeRuntimeAction } from "../../commands/runtimeEventBridge.js";

function localStorageKey(verseId) {
  return `rora.channel_hub.setup_tasks.${verseId || "anon"}`;
}

function readLocalDone(verseId) {
  try {
    const raw = window.localStorage.getItem(localStorageKey(verseId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (_e) {
    return {};
  }
}

function writeLocalDone(verseId, doneMap) {
  try {
    window.localStorage.setItem(localStorageKey(verseId), JSON.stringify(doneMap));
  } catch (_e) {
    /* swallow — localStorage may be unavailable */
  }
}

export default function OwnerSetupBlock({ ui }) {
  const {
    emitIntent,
    currentUserRole,
    verseId,
    verseManifest,
    rawPayload,
    recipeState,
  } = useVerse();

  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const tasks = useMemo(() => {
    const fromRuntime = rawPayload?.verse?.firstRunTasks;
    if (Array.isArray(fromRuntime) && fromRuntime.length) return fromRuntime;
    const fromManifest = verseManifest?.recipe?.firstRunTasks;
    if (Array.isArray(fromManifest) && fromManifest.length) return fromManifest;
    return [];
  }, [rawPayload?.verse?.firstRunTasks, verseManifest?.recipe?.firstRunTasks]);

  // Server-side done map. recipeState.setup_tasks rows look like
  // { verse_id, user_id, task_key, completed_at } — presence in the
  // array (with a non-null completed_at) means the task is done.
  const serverDone = useMemo(() => {
    const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : null;
    if (!rows) return null; // recipeState not yet loaded
    const map = {};
    for (const row of rows) {
      const key = row && (row.task_key || row.taskKey || row.key);
      if (!key) continue;
      const completed = row.completed_at != null || row.completedAt != null || row.done === true;
      if (completed) map[key] = true;
    }
    return map;
  }, [recipeState?.setup_tasks]);

  // Pending overlay tracks tasks the user just clicked but whose server
  // ack hasn't landed yet, so the UI doesn't bounce back to "not done"
  // between optimistic click and the next recipeState refresh.
  const [pending, setPending] = useState({});
  const [dismissed, setDismissed] = useState(false);
  const [fading, setFading] = useState(false);

  // Merge manifest-baked done flags (rarely used) once tasks resolve.
  const manifestDone = useMemo(() => {
    const m = {};
    if (Array.isArray(tasks)) {
      for (const t of tasks) {
        if (t && t.key && t.done === true) m[t.key] = true;
      }
    }
    return m;
  }, [tasks]);

  // Effective done map: server is authority. Pending overlay covers the
  // in-flight gap. localStorage is a last-resort cache used only when the
  // server slice hasn't loaded at all (offline / first paint before fetch).
  // The SHARED Verse celebration — the same one Reader, Collection Atlas and
  // Showcase use, so finishing a step feels identical across every recipe.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();

  const doneMap = useMemo(() => {
    if (serverDone) return { ...manifestDone, ...serverDone, ...pending };
    const cached = readLocalDone(verseId);
    return { ...manifestDone, ...cached, ...pending };
  }, [serverDone, manifestDone, pending, verseId]);

  // Mirror the effective done state into localStorage so a hard reload
  // can render a sensible first paint before recipeState comes back.
  useEffect(() => {
    if (!verseId) return;
    writeLocalDone(verseId, doneMap);
  }, [doneMap, verseId]);

  useEffect(() => {
    celebrateRef.current((tasks || []).map((task) => ({
      key: task.key, label: task.label || task.title, done: doneMap[task.key] === true,
    })));
  }, [tasks, doneMap]);

  // Drop pending entries once the server has confirmed them.
  useEffect(() => {
    if (!serverDone) return;
    setPending((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of Object.keys(prev)) {
        if (serverDone[key]) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [serverDone]);

  const allDone = useMemo(() => {
    if (!tasks.length) return false;
    return tasks.every((t) => t && doneMap[t.key]);
  }, [tasks, doneMap]);

  // Auto-dismiss at 3/3 with 200ms fade.
  useEffect(() => {
    if (allDone && !dismissed) {
      setFading(true);
      const t = setTimeout(() => setDismissed(true), 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [allDone, dismissed]);

  const onTaskClick = useCallback((task) => {
    if (!task || !task.key) return;
    if (task.intent) {
      emitIntent({ type: task.intent, from: "OwnerSetupBlock", payload: { taskKey: task.key } });
    }
    setPending((prev) => ({ ...prev, [task.key]: true }));
    emitIntent({
      type: "COMPLETE_SETUP_TASK",
      from: "OwnerSetupBlock",
      payload: { taskKey: task.key },
    });
  }, [emitIntent]);

  const onManualDismiss = useCallback(() => {
    setFading(true);
    setTimeout(() => setDismissed(true), 220);
  }, []);

  // H05 — "Open setup" has to be able to bring this back.
  //
  // `OPEN_OWNER_SETUP` used to clear the overlay and stop, which does nothing
  // at all once the owner has dismissed the checklist: this component unmounts
  // itself and no amount of overlay-clearing re-renders it. The reveal listener
  // is what makes the command able to keep its promise, and the command reads
  // the DOM afterwards to check that it did — so a Verse with no remaining
  // setup tasks reports `unavailable` rather than closing onto nothing.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handler = (event) => {
      setDismissed(false);
      setFading(false);
      acknowledgeRuntimeAction(event, "OwnerSetupBlock");
    };
    window.addEventListener("rora:owner-setup:reveal", handler);
    return () => window.removeEventListener("rora:owner-setup:reveal", handler);
  }, []);

  if (!isOwner) return null;
  if (dismissed) return null;
  if (!tasks.length) return null;

  const completedCount = tasks.filter((t) => doneMap[t.key]).length;
  const stateSource = serverDone ? "server" : "cache";

  return (
    <div
      className={`v-owner-setup ${fading ? "is-fading" : ""}`}
      data-role="owner-setup-checklist"
      data-completed={completedCount}
      data-total={tasks.length}
      data-state-source={stateSource}
    >
      <div className="v-owner-setup-head">
        <div className="v-owner-setup-title">
          {ui?.title || "Make this Verse feel lived-in"}
        </div>
        <div className="v-owner-setup-progress">
          {completedCount} / {tasks.length}
        </div>
        <button
          type="button"
          className="v-owner-setup-dismiss"
          onClick={onManualDismiss}
          title="Dismiss"
          aria-label="Dismiss setup checklist"
        >
          ×
        </button>
      </div>

      <div className="v-owner-setup-tasks">
        {tasks.map((task) => {
          const isDone = !!doneMap[task.key];
          return (
            <button
              key={task.key}
              type="button"
              className={`v-owner-setup-task ${isDone ? "is-done" : ""}`}
              data-role="owner-setup-task"
              data-task-key={task.key}
              onClick={() => onTaskClick(task)}
              disabled={isDone}
            >
              <span className="v-owner-setup-check" aria-hidden="true">
                {isDone ? "✓" : "○"}
              </span>
              <span className="v-owner-setup-label">{task.label}</span>
              {task.hint && (
                <span className="v-owner-setup-hint">{task.hint}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

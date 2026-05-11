// PHASE 11UX v2 — Channel Hub: owner setup checklist.
// Core spec contract: owner posture is consistent + the recipe ships a
// pre-furnished feel. Per gap report §8.1, this is a 96px-tall strip
// pinned ABOVE the message list (not a modal) carrying three tasks
// from `manifest.recipe.firstRunTasks`. Auto-dismisses at 3/3 with a
// 200ms fade.
//
// Persistence: reads from `verse_setup_tasks` via the runtime payload
// when available; falls back to localStorage keyed by verseId so a
// dismissed checklist doesn't resurrect on reload (honest fallback —
// real server-side state lands with the channel-CRUD + setup-task
// endpoints; documented in completion plan §13).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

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
  } = useVerse();

  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const tasks = useMemo(() => {
    const fromRuntime = rawPayload?.verse?.firstRunTasks;
    if (Array.isArray(fromRuntime) && fromRuntime.length) return fromRuntime;
    const fromManifest = verseManifest?.recipe?.firstRunTasks;
    if (Array.isArray(fromManifest) && fromManifest.length) return fromManifest;
    return [];
  }, [rawPayload?.verse?.firstRunTasks, verseManifest?.recipe?.firstRunTasks]);

  const [doneMap, setDoneMap] = useState(() => readLocalDone(verseId));
  const [dismissed, setDismissed] = useState(false);
  const [fading, setFading] = useState(false);

  // Merge server-side done flags (when present) with local state.
  useEffect(() => {
    if (!Array.isArray(tasks) || !tasks.length) return;
    const merged = { ...readLocalDone(verseId) };
    let changed = false;
    tasks.forEach((t) => {
      if (t && t.done === true && !merged[t.key]) {
        merged[t.key] = true;
        changed = true;
      }
    });
    if (changed) setDoneMap(merged);
  }, [tasks, verseId]);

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
    setDoneMap((prev) => {
      const next = { ...prev, [task.key]: true };
      writeLocalDone(verseId, next);
      return next;
    });
    emitIntent({
      type: "COMPLETE_SETUP_TASK",
      from: "OwnerSetupBlock",
      payload: { taskKey: task.key },
    });
  }, [emitIntent, verseId]);

  const onManualDismiss = useCallback(() => {
    setFading(true);
    setTimeout(() => setDismissed(true), 220);
  }, []);

  if (!isOwner) return null;
  if (dismissed) return null;
  if (!tasks.length) return null;

  const completedCount = tasks.filter((t) => doneMap[t.key]).length;

  return (
    <div
      className={`v-owner-setup ${fading ? "is-fading" : ""}`}
      data-role="owner-setup-checklist"
      data-completed={completedCount}
      data-total={tasks.length}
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

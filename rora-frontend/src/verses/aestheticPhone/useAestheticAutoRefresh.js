import { useCallback, useEffect, useRef, useState } from "react";

// Release 2.2.17 (owner item 11): after the member saves their profile, the
// profile refreshes itself with the same spinner a pull to refresh shows
// (useProfilePullRefresh drives the gesture; this drives the same CSS state
// without one). Timings match the gesture hook so both read as one motion.
const HOLD = 52, MIN_SPIN_MS = 600, FADE_MS = 160, SPRING_MS = 380;

export default function useAestheticAutoRefresh(rootRef, refresh) {
  const [running, setRunning] = useState(false);
  const latest = useRef(refresh);
  latest.current = refresh;
  const busy = useRef(false);
  const alive = useRef(true);
  const timers = useRef(new Set());

  useEffect(() => {
    alive.current = true;
    const pending = timers.current;
    return () => {
      alive.current = false;
      for (const id of pending) clearTimeout(id);
      pending.clear();
      busy.current = false;
    };
  }, []);

  const wait = (ms) => new Promise((resolve) => {
    const id = setTimeout(() => { timers.current.delete(id); resolve(); }, ms);
    timers.current.add(id);
  });

  const run = useCallback(async () => {
    const root = rootRef.current;
    if (!root || busy.current) return;
    busy.current = true;
    setRunning(true);
    root.classList.add("is-pull-active");
    root.style.setProperty("--profile-pull", `${HOLD}px`);
    root.style.setProperty("--profile-pull-opacity", "1");
    const started = Date.now();
    try { await latest.current?.(); } catch { /* the profile explains its own load errors in place */ }
    await wait(Math.max(0, MIN_SPIN_MS - (Date.now() - started)));
    if (!alive.current) return;
    root.style.setProperty("--profile-pull-opacity", "0");
    await wait(FADE_MS);
    if (!alive.current) return;
    root.style.setProperty("--profile-pull", "0px");
    await wait(SPRING_MS);
    if (!alive.current) return;
    root.classList.remove("is-pull-active");
    busy.current = false;
    setRunning(false);
  }, [rootRef]);

  return { running, run };
}

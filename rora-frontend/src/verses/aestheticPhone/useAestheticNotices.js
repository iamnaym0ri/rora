import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { subscribeToInbox, subscribeToMessageSignals } from "../../main/lib/roraRealtimeAdapter.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { noticeHaptic } from "../../platform/haptics.js";
import { activityCopy } from "./aestheticPhoneUtils.js";
import { isTrackerActivity, trackerActivityCopy } from "../aestheticTrackerDisplay.js";
import {
  activityNoticeView,
  dmUnreadSummary,
  isDmActivity,
  nextNotice,
  NOTICE_POLL_MS,
} from "./aestheticNotices.js";

// Release 2.2.18 (owner item 17): the bell's count, the Messages badge and the notice island while you are in the
// Aesthetic Verse (aestheticNotices.js says why). The numbers are re-read when the server rings a doorbell (the
// Messages doorbell or the inbox one, whichever it rings for this persona), every half minute while the screen is
// on, and when the app comes back. A new DM or a new activity taps the phone once and shows the island.
export default function useAestheticNotices({ verseType, verseId, activeThreadId = null, viewingActivity = false, refreshNonce = 0 }) {
  const [counts, setCounts] = useState({ activity: 0, dm: 0 });
  const [notice, setNotice] = useState(null);
  const lastRef = useRef(null);
  const flightRef = useRef(null);
  const contextRef = useRef({});
  contextRef.current = { activeThreadId, viewingActivity };
  const scopeKey = `${verseType || ""}:${verseId ?? ""}`;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;

  const refresh = useCallback(() => {
    if (flightRef.current) return flightRef.current;
    const scope = scopeKey;
    const generation = nativeSessionBoundary.capture();
    const current = () => scopeRef.current === scope && nativeSessionBoundary.current(generation);
    const params = { verseType, verseId };
    const run = (async () => {
      const [countAnswer, threadsAnswer] = await Promise.allSettled([
        axios.get("/verses/activity/unread-count", { params }),
        axios.get("/verses/dm/threads", { params }),
      ]);
      if (!current()) return;
      const before = lastRef.current;
      const activity = countAnswer.status === "fulfilled"
        ? Number(countAnswer.value?.data?.unread || 0) || 0
        : before?.activity ?? 0;
      const dm = threadsAnswer.status === "fulfilled"
        ? dmUnreadSummary(threadsAnswer.value?.data?.threads)
        : before?.dm ?? { total: 0, newest: null };
      const snapshot = { activity, dm };
      const decided = nextNotice(before, snapshot, contextRef.current);
      lastRef.current = snapshot;
      setCounts({ activity, dm: dm.total });
      if (decided?.kind === "dm") {
        setNotice(decided);
        noticeHaptic();
        return;
      }
      if (decided?.kind === "activity") {
        try {
          const answer = await axios.get("/verses/activity", { params: { ...params, unreadOnly: "1", limit: 5 } });
          if (!current() || contextRef.current.viewingActivity) return;
          const item = (Array.isArray(answer?.data?.items) ? answer.data.items : []).find((row) => !isDmActivity(row));
          if (!item) return;
          // 2.2.19: a tracker update reads as the tracker words it (and in its aesthetic's colour), as in the inbox.
          setNotice(activityNoticeView(item, isTrackerActivity(item) ? trackerActivityCopy(item) : activityCopy(item)));
          noticeHaptic();
        } catch {
          /* the bell still went up; the island just doesn't show this one */
        }
      }
    })().catch(() => {}).finally(() => {
      if (flightRef.current === run) flightRef.current = null;
    });
    flightRef.current = run;
    return run;
  }, [scopeKey, verseId, verseType]);

  // A new Verse (or account) starts from a fresh baseline: nothing old pops up.
  useEffect(() => {
    lastRef.current = null;
    setNotice(null);
  }, [scopeKey]);

  useEffect(() => {
    if (!verseType) return undefined;
    void refresh();
    return undefined;
  }, [refresh, refreshNonce, verseType]);

  // Closing a chat reads it: the badge follows straight away.
  useEffect(() => {
    if (!verseType || activeThreadId) return;
    void refresh();
  }, [activeThreadId, refresh, verseType]);

  useEffect(() => {
    if (!verseType) return undefined;
    let timer = null;
    const ring = () => {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        void refresh();
      }, 400);
    };
    const messages = subscribeToMessageSignals({ onSignal: ring });
    const inbox = subscribeToInbox({ onInsert: ring });
    const visible = () => {
      if (document.visibilityState === "visible") ring();
    };
    document.addEventListener("visibilitychange", visible);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, NOTICE_POLL_MS);
    const reset = nativeSessionBoundary.onReset?.(() => {
      lastRef.current = null;
      setNotice(null);
      setCounts({ activity: 0, dm: 0 });
    });
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", visible);
      messages?.unsubscribe?.();
      inbox?.unsubscribe?.();
      reset?.();
    };
  }, [refresh, verseType]);

  const dismiss = useCallback(() => setNotice(null), []);

  return { activityUnread: counts.activity, dmUnread: counts.dm, notice, dismiss, refresh };
}

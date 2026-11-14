import { useEffect, useRef } from "react";
import axios from "../axios.jsx";

export { personaPresenceLabel } from "./personaPresenceLabel.js";

// Release 2.2.18 (owner item 20: "Activity such as active, idle or offline in aesthetic verse doesn't function very
// well ... fix the logic to show appropriate activity when messaging someone", and Look Into: "receiver can't tell the
// difference and activity also shows in look into for the receiver").
//
// A Verse persona's activity is its own: while you are in a Verse (or reading one of its conversations through Look
// Into, which the other person can't tell apart from the Verse) Rora says so every 45 seconds, and "idle" after five
// minutes without a touch or a key. The server keeps the persona's last activity and answers each DM member's
// `presence: { status, lastActiveAt }`; no heartbeat for two minutes reads as offline there.
export const HEARTBEAT_MS = 45_000;
export const IDLE_AFTER_MS = 5 * 60_000;

let unsupported = false;

export function usePersonaHeartbeat({ verseType, verseId = null, enabled = true }) {
  const lastInputRef = useRef(Date.now());
  useEffect(() => {
    if (!enabled || !verseType || unsupported || typeof document === "undefined") return undefined;
    let stopped = false;
    const touched = () => { lastInputRef.current = Date.now(); };
    const beat = async () => {
      if (stopped || unsupported || document.visibilityState !== "visible") return;
      const state = Date.now() - lastInputRef.current >= IDLE_AFTER_MS ? "idle" : "active";
      try {
        await axios.post("/verses/presence/heartbeat", { verseType, verseId, state });
      } catch (error) {
        // A server without the heartbeat yet: stop asking for this session.
        if (error?.response?.status === 404) unsupported = true;
      }
    };
    const visible = () => {
      if (document.visibilityState === "visible") { touched(); void beat(); }
    };
    const events = ["pointerdown", "keydown", "touchstart", "wheel"];
    for (const name of events) window.addEventListener(name, touched, { passive: true, capture: true });
    document.addEventListener("visibilitychange", visible);
    const timer = setInterval(() => { void beat(); }, HEARTBEAT_MS);
    void beat();
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      for (const name of events) window.removeEventListener(name, touched, { capture: true });
    };
  }, [enabled, verseId, verseType]);
}

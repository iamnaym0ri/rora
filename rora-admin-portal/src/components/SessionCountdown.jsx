import { useEffect, useState } from "react";
import { formatCountdown } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

// R6 — THE COUNTDOWN OWNS ITS OWN TICK.
//
// This lived in `PortalShell`, which meant a `setNow(Date.now())` every second
// re-rendered the entire shell: the workspace tabs, every navigation link, the
// account block and the routed screen inside the outlet. Sixty full-shell
// renders a minute to move one clock, on a portal whose screens hold review
// state, open forms and a scrolled table.
//
// Moving the timer here changes nothing about ENFORCEMENT — the server decides
// when a session is over, and this is a display of an expiry it was told. It
// changes only how much of the tree redraws to show it.
export default function SessionCountdown() {
  const { sessionExpiresAt } = usePortal();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!sessionExpiresAt) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sessionExpiresAt]);

  const remaining = sessionExpiresAt ? Math.max(0, sessionExpiresAt - now) : 0;
  const warning = remaining > 0 && remaining <= 30 * 60 * 1000;

  return (
    <span className={`portal-account-block__meta${warning ? " is-warning" : ""}`}>
      Session expiry {sessionExpiresAt ? formatCountdown(remaining) : "server-managed"}
    </span>
  );
}

// AESTHETIC DESKTOP/TABLET refinement — phone-landscape preservation
// (2026-10-10).
import { useLayoutEffect } from "react";

// Portaled tablet chrome (dock, tracker rail, drawers, hide menu) lives under
// <body>, outside the runtime root that carries `data-aesthetic-large`. This
// component mirrors the marker onto <body> so the stylesheet can scope those
// rules as `body[data-aesthetic-large="tablet"] .aest-tablet-*`. It mounts
// only when the new tablet presentation is active, so neither the phone nor
// a phone held in landscape ever runs it.
export default function AestheticLargeBodyScope({ mode }) {
  useLayoutEffect(() => {
    if (typeof document === "undefined" || !mode) return undefined;
    const body = document.body;
    body.setAttribute("data-aesthetic-large", mode);
    return () => {
      if (body.getAttribute("data-aesthetic-large") === mode) {
        body.removeAttribute("data-aesthetic-large");
      }
    };
  }, [mode]);
  return null;
}

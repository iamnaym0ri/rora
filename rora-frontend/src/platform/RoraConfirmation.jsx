import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./roraConfirmation.css";
export default function RoraConfirmation({ item, message, error = false, celebrate = false, animationKey }) {
  const [visibleTop, setVisibleTop] = useState(() => window.visualViewport?.offsetTop || 0);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => setVisibleTop(viewport?.offsetTop || 0);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => { viewport?.removeEventListener("resize", update); viewport?.removeEventListener("scroll", update); };
  }, []);
  return createPortal(<div className={`rora-confirmation-pill${item.visible ? " is-visible" : ""}${error ? " is-error" : ""}${celebrate ? " is-celebrating" : ""}`} style={{ "--notice-viewport-top": `${visibleTop}px` }}
    role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'} aria-atomic="true">
    <span className="rora-confirmation-icon" key={animationKey} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {error ? <><path pathLength="1" d="m6 6 12 12" /><path pathLength="1" d="M18 6 6 18" /></> : <path pathLength="1" d="m5 12 4 4L19 6" />}
      </svg>
      {celebrate ? <span className="rora-confirmation-rays" /> : null}
    </span><span>{message}</span></div>, document.body);
}

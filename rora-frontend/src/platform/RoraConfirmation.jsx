import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./roraConfirmation.css";
export default function RoraConfirmation({ item, message }) {
  const [visibleTop, setVisibleTop] = useState(() => window.visualViewport?.offsetTop || 0);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => setVisibleTop(viewport?.offsetTop || 0);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => { viewport?.removeEventListener("resize", update); viewport?.removeEventListener("scroll", update); };
  }, []);
  return createPortal(<div className={`rora-confirmation-pill${item.visible ? " is-visible" : ""}`} style={{ "--notice-viewport-top": `${visibleTop}px` }}
    role="status" aria-live="polite" aria-atomic="true">{message}</div>, document.body);
}

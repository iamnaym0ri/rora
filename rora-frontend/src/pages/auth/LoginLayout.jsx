import { useLayoutEffect, useRef, useState } from "react";
import { toLayoutLength, toLayoutRect } from "../../displayScale/displayScale.js";
import roraLogo from "../../assets/RoraSM.png";
import Galaxy from "./Galaxy.jsx";
import LoginShowcase from "./LoginShowcase.jsx";
import AuthFooter from "./AuthFooter.jsx";
import "./login-layout.css";

export default function LoginLayout({ children }) {
  const [exploring, setExploring] = useState(false);
  const pageRef = useRef(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const form = page.querySelector(".auth-card");
    const formSide = page.querySelector(".login-form-side");
    const showcase = page.querySelector(".login-showcase");
    const carousel = page.querySelector(".login-carousel-viewport");

    const reset = () => {
      page.style.removeProperty("--login-card-requested-growth");
      page.style.removeProperty("--login-form-base-height");
      page.style.removeProperty("--login-showcase-height");
      page.style.removeProperty("--login-showcase-trim");
    };
    const align = () => {
      reset();
      if (!window.matchMedia("(min-width: 900px) and (min-height: 601px)").matches) return;
      // Rects are viewport pixels; the custom properties below are layout
      // lengths. Convert once so the fit survives large-display root zoom.
      const cardRect = toLayoutRect(form.getBoundingClientRect());
      const imageRect = toLayoutRect(carousel.getBoundingClientRect());
      const showcaseRect = toLayoutRect(showcase.getBoundingClientRect());
      if (!cardRect.height || !imageRect.height) return;

      const cardMiddle = cardRect.top + cardRect.height / 2;
      const imageMiddle = imageRect.top + imageRect.height / 2;
      // Offset the extra height in the grid so the logo and form top stay put.
      page.style.setProperty("--login-form-base-height", `${toLayoutLength(form.parentElement.getBoundingClientRect().height)}px`);
      page.style.setProperty("--login-card-requested-growth", `${Math.max(0, 2 * (imageMiddle - cardMiddle))}px`);
      const growth = toLayoutLength(form.getBoundingClientRect().height) - cardRect.height;
      // When growth is limited by the footer, shorten the preview from below.
      // Its compensating margin keeps the headline and image top in place.
      const trim = Math.max(0, 2 * (imageMiddle - cardMiddle) - growth);
      page.style.setProperty("--login-showcase-height", `${showcaseRect.height - trim}px`);
      page.style.setProperty("--login-showcase-trim", `${trim}px`);
    };
    const observer = new ResizeObserver(align);
    [formSide, ...page.querySelectorAll(".login-showcase-side, .login-showcase-copy, .login-carousel-caption, .login-carousel-controls, .auth-brand, .auth-entry-card, .login-footer")]
      .forEach(node => observer.observe(node));
    window.addEventListener("resize", align);
    align();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      reset();
    };
  }, []);

  return (
    <div ref={pageRef} className={`auth-shell login-page${exploring ? " is-exploring" : ""}`}>
      <div className="login-galaxy" aria-hidden="true"><Galaxy /></div>
      <nav className="login-view-switch" aria-label="Homepage view">
        <button type="button" aria-label="Show log in" aria-pressed={!exploring} aria-controls="login-form-panel" onClick={() => setExploring(false)}>Log in</button>
        <button type="button" aria-pressed={exploring} aria-controls="login-preview-panel" onClick={() => setExploring(true)}>Explore Rora</button>
      </nav>
      <main className="login-layout">
        <section id="login-form-panel" className="login-form-side" aria-label="Log in to Rora">
          <div className="auth-content login-form-content">
            <div className="auth-brand"><img src={roraLogo} alt="Rora" className="auth-brand-logo" /></div>
            <p className="login-mobile-intro">Discover or create a Verse for your niche!</p>
            <div className="auth-card">{children}</div>
          </div>
        </section>
        <div id="login-preview-panel" className="login-showcase-side"><LoginShowcase /></div>
      </main>
      <AuthFooter />
    </div>
  );
}

import Reveal from "../Reveal.jsx";
import { LANDING_CONTENT } from "../../lib/landingContent.js";

function RoraStar() {
  return (
    <svg
      className="cta-star"
      width="48"
      height="48"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M24 3L31.5 18.5L47 24L31.5 29.5L24 45L16.5 29.5L1 24L16.5 18.5L24 3Z"
        fill="#d4367a"
      />
      <path
        d="M31.5 18.5L47 24L31.5 29.5L24 45L24 3L31.5 18.5Z"
        fill="#6c2a75"
        opacity="0.72"
      />
    </svg>
  );
}

export default function CTA() {
  const { cta } = LANDING_CONTENT;

  return (
    <section className="cta-section">
      <div className="container">
        <Reveal>
          <div className="cta-inner">
            <RoraStar />
            <h2 className="cta-title">{cta.title}</h2>
            <p className="cta-body">{cta.body}</p>
            <div className="cta-actions">
              <a href="https://rorasocial.com" className="btn btn--primary">
                {cta.primary}
              </a>
              <a href="#what-is-rora" className="btn btn--ghost">
                {cta.secondary}
              </a>
            </div>
            <p className="cta-note">{cta.note}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

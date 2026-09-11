import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import InfoPageFrame from "./InfoPageFrame.jsx";

export default function LegalDocument({ title, updated, policyKey, sections, documentNotice }) {
  const location = useLocation();
  const navigate = useNavigate();
  const body = useRef(null);
  const activeIndex = Math.max(0, sections.findIndex(section => `#${section.id}` === location.hash));
  const active = sections[activeIndex];

  function select(index) {
    navigate({ pathname: location.pathname, search: location.search, hash: `#${sections[index].id}` }, { replace: true, state: location.state });
  }
  useEffect(() => {
    body.current?.scrollTo(0, 0);
    if (location.hash && window.matchMedia("(max-width: 1199px)").matches) {
      document.getElementById(active.id)?.scrollIntoView({ block: "start" });
    }
  }, [active.id, location.hash]);

  return <InfoPageFrame title={title} updated={updated} policyKey={policyKey} documentNotice={documentNotice} className="legal-reader">
    <details className="legal-mobile-contents">
      <summary>Contents · {sections.length} sections</summary>
      <nav aria-label={`${title} mobile contents`}>
        {sections.map((section, index) => <a key={section.id} href={`#${section.id}`} onClick={event => {
          event.preventDefault();
          event.currentTarget.closest("details").open = false;
          select(index);
          requestAnimationFrame(() => document.getElementById(`${section.id}-title`)?.focus({ preventScroll: true }));
        }}>{String(index + 1).padStart(2, "0")} · {section.title}</a>)}
      </nav>
    </details>
    <main className="legal-workspace">
      <nav className="legal-section-rail" aria-label={`${title} sections`}>
        <p className="info-eyebrow">On this page <span>{sections.length} sections</span></p>
        {sections.map((section, index) => <button key={section.id} type="button"
          aria-current={index === activeIndex ? "true" : undefined} aria-controls={section.id} onClick={() => select(index)}>
          <span className="legal-section-number">{String(index + 1).padStart(2, "0")}</span><span>{section.title}</span>
        </button>)}
      </nav>
      <article className="legal-reading-pane" ref={body} aria-label={`${title} content`} tabIndex={0}>
        {sections.map((section, index) => <section id={section.id} key={section.id} className={`legal-section${index === activeIndex ? " is-active" : ""}`} aria-labelledby={`${section.id}-title`}>
          <p className="info-eyebrow">Section {String(index + 1).padStart(2, "0")} / {String(sections.length).padStart(2, "0")}</p>
          <h2 id={`${section.id}-title`} tabIndex={-1}>{section.title}</h2>
          <div className="legal-prose">{section.body}</div>
        </section>)}
        <nav className="legal-section-pagination" aria-label="Section navigation">
          <button type="button" disabled={activeIndex === 0} onClick={() => select(activeIndex - 1)}><ArrowLeft size={16} aria-hidden="true" /> Previous section</button>
          <button type="button" disabled={activeIndex === sections.length - 1} onClick={() => select(activeIndex + 1)}>Next section <ArrowRight size={16} aria-hidden="true" /></button>
        </nav>
        <p className="legal-reading-end">You’ve reached the end of the {title}.</p>
      </article>
    </main>
  </InfoPageFrame>;
}

import Reveal from "./components/Reveal.jsx";
import MagneticLink from "./components/MagneticLink.jsx";
import SiteHeader from "./components/SiteHeader.jsx";
import HeroShowcase from "./components/HeroShowcase.jsx";
import SpotlightCard from "./components/SpotlightCard.jsx";
import { LANDING_CONTENT } from "./lib/landingContent.js";

function SignalStrip() {
  return (
    <div className="signal-strip" aria-label="Landing page goals">
      {LANDING_CONTENT.signalStrip.map((item, index) => (
        <Reveal
          as="article"
          className="signal-strip__card"
          delay={index * 90}
          key={item.label}
        >
          <p>{item.label}</p>
          <strong>{item.value}</strong>
          <span>{item.detail}</span>
        </Reveal>
      ))}
    </div>
  );
}

function PillarsSection() {
  return (
    <section className="content-section" id="what-is-rora" aria-labelledby="what-is-rora-heading">
      <Reveal className="section-copy">
        <p className="section-copy__eyebrow">{LANDING_CONTENT.whatIsRora.eyebrow}</p>
        <h2 id="what-is-rora-heading">{LANDING_CONTENT.whatIsRora.title}</h2>
        <p>{LANDING_CONTENT.whatIsRora.body}</p>
      </Reveal>

      <div className="spotlight-grid">
        {LANDING_CONTENT.pillars.map((pillar, index) => (
          <Reveal delay={index * 110} key={pillar.title}>
            <SpotlightCard {...pillar} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function ArchitectureSection() {
  return (
    <section
      className="content-section content-section--split"
      id="architecture"
      aria-labelledby="architecture-heading"
    >
      <Reveal className="section-copy">
        <p className="section-copy__eyebrow">{LANDING_CONTENT.architecture.eyebrow}</p>
        <h2 id="architecture-heading">{LANDING_CONTENT.architecture.title}</h2>
        <p>{LANDING_CONTENT.architecture.body}</p>
        <p className="section-copy__note">{LANDING_CONTENT.architecture.note}</p>
      </Reveal>

      <Reveal className="architecture-panel" delay={140}>
        <div className="architecture-panel__grid" aria-hidden="true" />
        {LANDING_CONTENT.architecture.steps.map((step, index) => (
          <article className="architecture-step" key={step.label}>
            <p>{step.label}</p>
            <div>
              <h3>{step.title}</h3>
              <span>{step.copy}</span>
            </div>
            <strong>{`0${index + 1}`}</strong>
          </article>
        ))}
      </Reveal>
    </section>
  );
}

function PotentialSection() {
  return (
    <section
      className="content-section content-section--stacked"
      id="potential"
      aria-labelledby="potential-heading"
    >
      <Reveal className="section-copy">
        <p className="section-copy__eyebrow">{LANDING_CONTENT.potential.eyebrow}</p>
        <h2 id="potential-heading">{LANDING_CONTENT.potential.title}</h2>
        <p>{LANDING_CONTENT.potential.body}</p>
      </Reveal>

      <div className="potential-grid">
        {LANDING_CONTENT.potential.cards.map((card, index) => (
          <Reveal as="article" className="potential-card" delay={index * 100} key={card.title}>
            <h3>{card.title}</h3>
            <p>{card.copy}</p>
          </Reveal>
        ))}
      </div>

      <Reveal className="rail-band" delay={180}>
        <div className="rail-band__track">
          {[...LANDING_CONTENT.potential.rails, ...LANDING_CONTENT.potential.rails].map(
            (item, index) => (
              <span key={`${item}-${index}`}>{item}</span>
            )
          )}
        </div>
      </Reveal>
    </section>
  );
}

function FutureSection() {
  return (
    <section className="content-section" id="future" aria-labelledby="future-heading">
      <Reveal className="section-copy">
        <p className="section-copy__eyebrow">{LANDING_CONTENT.future.eyebrow}</p>
        <h2 id="future-heading">{LANDING_CONTENT.future.title}</h2>
        <p>{LANDING_CONTENT.future.body}</p>
        <p className="section-copy__note">{LANDING_CONTENT.future.note}</p>
      </Reveal>
    </section>
  );
}

function CTASection() {
  return (
    <Reveal className="cta-panel">
      <div className="cta-panel__copy">
        <p className="section-copy__eyebrow">{LANDING_CONTENT.cta.eyebrow}</p>
        <h2>{LANDING_CONTENT.cta.title}</h2>
        <p>{LANDING_CONTENT.cta.body}</p>
        <p className="cta-panel__note">{LANDING_CONTENT.cta.note}</p>
      </div>

      <div className="cta-panel__actions">
        <MagneticLink href="https://rorasocial.com">
          {LANDING_CONTENT.cta.primary}
        </MagneticLink>
        <MagneticLink href="#architecture" variant="secondary">
          {LANDING_CONTENT.cta.secondary}
        </MagneticLink>
      </div>
    </Reveal>
  );
}

export default function App() {
  const year = new Date().getFullYear();

  return (
    <div className="landing-app" id="top">
      <div className="landing-app__noise" aria-hidden="true" />
      <div className="landing-app__glow landing-app__glow--one" aria-hidden="true" />
      <div className="landing-app__glow landing-app__glow--two" aria-hidden="true" />

      <SiteHeader />

      <main className="landing-main">
        <section className="hero-section" aria-labelledby="hero-heading">
          <Reveal className="hero-copy">
            <p className="hero-copy__eyebrow">{LANDING_CONTENT.hero.eyebrow}</p>
            <h1 id="hero-heading">{LANDING_CONTENT.hero.title}</h1>
            <p className="hero-copy__body">{LANDING_CONTENT.hero.body}</p>
            <p className="hero-copy__support">{LANDING_CONTENT.hero.supporting}</p>

            <div className="hero-copy__actions">
              <MagneticLink href="https://rorasocial.com">
                {LANDING_CONTENT.hero.primaryCta}
              </MagneticLink>
              <MagneticLink href="#what-is-rora" variant="secondary">
                {LANDING_CONTENT.hero.secondaryCta}
              </MagneticLink>
            </div>
            <p className="hero-copy__note">{LANDING_CONTENT.hero.entryNote}</p>

            <ul className="hero-copy__highlights" aria-label="Rora highlights">
              {LANDING_CONTENT.hero.highlights.map((item, index) => (
                <li key={item} style={{ "--item-index": index }}>
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal className="hero-visual" delay={110}>
            <HeroShowcase
              cards={LANDING_CONTENT.hero.cards}
              orbitLabels={LANDING_CONTENT.hero.orbitLabels}
            />
          </Reveal>
        </section>

        <SignalStrip />
        <PillarsSection />
        <ArchitectureSection />
        <PotentialSection />
        <FutureSection />
        <CTASection />
      </main>

      <footer className="site-footer">
        <p>© {year} Rora. All rights reserved.</p>
        <a href="https://rorasocial.com">rorasocial.com</a>
      </footer>
    </div>
  );
}

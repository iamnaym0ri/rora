import Reveal from "../Reveal.jsx";
import { LANDING_CONTENT } from "../../lib/landingContent.js";

function HeroVerses() {
  return (
    <div className="hero-verses">
      {LANDING_CONTENT.hero.verses.map((verse, index) => (
        <Reveal key={verse.name} delay={360 + index * 80}>
          <div className="vcard">
            <div className="vcard__top">
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span className="vcard__name">{verse.name}</span>
                <span className="vcard__meta">{verse.members}</span>
              </div>
              <span className={`vcard__tag vcard__tag--${verse.tagStyle}`}>
                {verse.type}
              </span>
            </div>
            <div className="vcard__body">
              {verse.pills.map((pill, pillIndex) => (
                <span
                  key={pill}
                  className={`vcard__pill${
                    pillIndex === verse.activePill ? " vcard__pill--active" : ""
                  }`}
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

export default function Hero() {
  const { hero } = LANDING_CONTENT;

  return (
    <section className="hero" id="top">
      <div className="container">
        <div className="hero__inner">
          <Reveal>
            <div className="hero__label">
              <span className="hero__label-line" />
              {hero.label}
            </div>
          </Reveal>
          <Reveal delay={60}>
            <h1 className="hero__title">
              {hero.title} <em>{hero.titleEmphasis}</em>
            </h1>
          </Reveal>
          <Reveal delay={140}>
            <p className="hero__sub">{hero.body}</p>
          </Reveal>
          <Reveal delay={200}>
            <div className="hero__actions">
              <a href="https://rorasocial.com" className="btn btn--primary">
                {hero.primaryCta}
              </a>
              <a href="#verse" className="btn btn--ghost">
                {hero.secondaryCta}
              </a>
            </div>
            <p className="hero__note">{hero.note}</p>
          </Reveal>
          <HeroVerses />
        </div>
      </div>
    </section>
  );
}

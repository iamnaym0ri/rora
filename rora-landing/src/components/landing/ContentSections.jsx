import { useState } from "react";
import Reveal from "../Reveal.jsx";
import { LANDING_CONTENT } from "../../lib/landingContent.js";

export function WhatIsRora() {
  const { whatIsRora } = LANDING_CONTENT;

  return (
    <section className="section" id="what-is-rora">
      <div className="container">
        <Reveal>
          <div className="section-label">{whatIsRora.label}</div>
          <h2 className="section-title">{whatIsRora.title}</h2>
          <p className="section-body">{whatIsRora.body}</p>
        </Reveal>
        <Reveal delay={80}>
          <div className="what-grid">
            {whatIsRora.items.map((item, index) => (
              <div key={item.title} className="what-item">
                <div className="what-item__num">0{index + 1}</div>
                <div className="what-item__title">{item.title}</div>
                <div className="what-item__body">{item.body}</div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function WhatIsVerse() {
  const { verse } = LANDING_CONTENT;

  return (
    <section className="section" id="verse" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <div className="verse-split">
          <div>
            <Reveal>
              <div className="section-label">{verse.label}</div>
              <h2 className="section-title">{verse.title}</h2>
              <p className="section-body">{verse.body}</p>
            </Reveal>
            <div className="verse-features">
              {verse.features.map((feature, index) => (
                <Reveal key={feature.title} delay={index * 60}>
                  <div className="vf-item">
                    <span className="vf-num">0{index + 1}</span>
                    <div>
                      <div className="vf-item__title">{feature.title}</div>
                      <div className="vf-item__body">{feature.body}</div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
          <Reveal delay={120}>
            <div className="verse-panel">
              <div className="verse-panel__header">
                <span className="verse-panel__name">{verse.panel.name}</span>
                <span className="verse-panel__tag">
                  <span className="verse-panel__tag-dot" />
                  {verse.panel.tag}
                </span>
              </div>
              <div className="verse-panel__tabs">
                {verse.panel.tabs.map((tab, index) => (
                  <div
                    key={tab}
                    className={`verse-panel__tab${index === 0 ? " active" : ""}`}
                  >
                    {tab}
                  </div>
                ))}
              </div>
              <div className="verse-panel__feed">
                {verse.panel.feed.map((card) => (
                  <div key={card.who} className="vpf-card">
                    <div className="vpf-card__who">{card.who}</div>
                    <div className="vpf-card__text">{card.text}</div>
                  </div>
                ))}
              </div>
              <div className="verse-panel__members">
                {verse.panel.members.map((member) => (
                  <div key={member.name} className="vpm-row">
                    <div className="vpm-avatar" />
                    <span className="vpm-name">{member.name}</span>
                    <span className="vpm-role">{member.role}</span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function WhyRora() {
  const { whyRora } = LANDING_CONTENT;

  return (
    <section className="section" id="why-rora" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <Reveal>
          <div className="section-label">{whyRora.label}</div>
          <h2 className="section-title">{whyRora.title}</h2>
          <p className="section-body">{whyRora.body}</p>
        </Reveal>
        <Reveal delay={80}>
          <div className="why-table">
            <div className="why-table__head">
              <div className="why-table__head-cell">The question</div>
              <div className="why-table__head-cell">Other platforms</div>
              <div className="why-table__head-cell highlight">Rora</div>
            </div>
            {whyRora.rows.map((row) => (
              <div key={row.label} className="why-table__row">
                <div className="why-table__cell why-table__cell--label">
                  {row.label}
                </div>
                <div className="why-table__cell">{row.others}</div>
                <div className="why-table__cell why-table__cell--rora">
                  {row.rora}
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Archetypes() {
  const { archetypes } = LANDING_CONTENT;

  return (
    <section className="section" id="archetypes" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <Reveal>
          <div className="section-label">{archetypes.label}</div>
          <h2 className="section-title">{archetypes.title}</h2>
          <p className="section-body">{archetypes.body}</p>
        </Reveal>
        <Reveal delay={80}>
          <div className="arch-grid">
            {archetypes.cards.map((card) => (
              <div key={card.title} className="arch-card">
                <div className="arch-card__tag">{card.tag}</div>
                <div className="arch-card__title">{card.title}</div>
                <div className="arch-card__body">{card.body}</div>
                <div className="arch-card__features">
                  {card.features.map((feature) => (
                    <div key={feature} className="arch-card__feat">
                      {feature}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function UnderTheHood() {
  const { underTheHood } = LANDING_CONTENT;

  return (
    <section className="section" id="under-the-hood" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <div
          className="under-hood-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "5fr 4fr",
            gap: 80,
            alignItems: "start",
          }}
        >
          <Reveal>
            <div className="section-label">{underTheHood.label}</div>
            <h2 className="section-title">{underTheHood.title}</h2>
            {underTheHood.body.map((copy) => (
              <p className="section-body" style={{ marginBottom: 28 }} key={copy}>
                {copy}
              </p>
            ))}
            <p
              style={{
                fontSize: "0.86rem",
                color: "var(--text-2)",
                lineHeight: 1.72,
                borderLeft: "2px solid var(--accent)",
                paddingLeft: 18,
                marginTop: 8,
                opacity: 0.85,
              }}
            >
              <strong style={{ color: "var(--text)", fontWeight: 600 }}>
                For the technically curious —
              </strong>{" "}
              {underTheHood.technical}
            </p>
          </Reveal>
          <Reveal delay={80}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 600,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: "var(--text-3)",
                  marginBottom: 16,
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <span
                  style={{
                    width: 16,
                    height: 1,
                    background: "var(--accent)",
                    flexShrink: 0,
                  }}
                />
                Verse archetypes
              </div>
              {underTheHood.archetypes.map((archetype) => (
                <div
                  key={archetype.name}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    padding: "14px 16px",
                    background: "var(--bg-1)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.86rem",
                      fontWeight: 600,
                      color: "var(--text)",
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {archetype.name}
                  </div>
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: "var(--text-2)",
                      lineHeight: 1.55,
                    }}
                  >
                    {archetype.desc}
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
        <Reveal delay={100}>
          <div
            style={{
              marginTop: 56,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "18px 28px",
                borderBottom: "1px solid var(--border)",
                background: "var(--bg-1)",
                display: "flex",
                alignItems: "center",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 600,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: "var(--text-3)",
                }}
              >
                Rora support layer
              </span>
              <span
                style={{
                  fontSize: "0.78rem",
                  color: "var(--text-3)",
                  marginLeft: "auto",
                }}
              >
                Your Verse is independent. Rora keeps the environment around it alive,
                safe, and scalable.
              </span>
            </div>
            <div
              className="support-grid-inner"
              style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)" }}
            >
              {underTheHood.support.map((item, index) => (
                <div
                  key={item.label}
                  style={{
                    padding: "20px 22px",
                    background: "var(--bg-1)",
                    borderRight:
                      index < underTheHood.support.length - 1
                        ? "1px solid var(--border)"
                        : "none",
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.82rem",
                      fontWeight: 600,
                      color: "var(--text)",
                      marginBottom: 6,
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    style={{
                      fontSize: "0.76rem",
                      color: "var(--text-2)",
                      lineHeight: 1.55,
                    }}
                  >
                    {item.desc}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function GetStarted() {
  const { getStarted } = LANDING_CONTENT;

  return (
    <section className="section" id="get-started" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <div
          className="started-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 64,
            alignItems: "start",
          }}
        >
          <Reveal>
            <div className="section-label">{getStarted.label}</div>
            <h2 className="section-title">{getStarted.title}</h2>
            <p className="section-body">{getStarted.body}</p>
            <div className="how-banner" style={{ marginTop: 36 }}>
              <div className="how-banner__icon">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="8" cy="8" r="6" />
                  <line x1="8" y1="5" x2="8" y2="8.5" />
                  <circle cx="8" cy="11" r="0.5" fill="currentColor" stroke="none" />
                </svg>
              </div>
              <div>
                <div className="how-banner__title">{getStarted.bannerTitle}</div>
                <div className="how-banner__body">{getStarted.bannerBody}</div>
              </div>
            </div>
          </Reveal>
          <Reveal delay={80}>
            <div className="steps">
              {getStarted.steps.map((step, index) => (
                <div key={step.title} className="step">
                  <div className="step__num">{index + 1}</div>
                  <div>
                    <div className="step__title">{step.title}</div>
                    <div className="step__body">{step.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function FAQ() {
  const [open, setOpen] = useState(null);
  const { faq } = LANDING_CONTENT;

  return (
    <section className="section" id="faq" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="rule" style={{ marginBottom: 96 }} />
        <div
          className="faq-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 2fr",
            gap: 64,
            alignItems: "start",
          }}
        >
          <Reveal>
            <div className="section-label">{faq.label}</div>
            <h2 className="section-title">{faq.title}</h2>
          </Reveal>
          <Reveal delay={80}>
            <div className="faq">
              {faq.items.map((item, index) => (
                <div key={item.q} className={`faq-item${open === index ? " open" : ""}`}>
                  <div
                    className="faq-q"
                    onClick={() => setOpen(open === index ? null : index)}
                  >
                    <span>{item.q}</span>
                    <svg
                      className="faq-icon"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    >
                      <line x1="10" y1="4" x2="10" y2="16" />
                      <line x1="4" y1="10" x2="16" y2="10" />
                    </svg>
                  </div>
                  <div className="faq-a">
                    <div className="faq-a-inner">{item.a}</div>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

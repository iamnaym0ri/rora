export default function HeroShowcase({ cards, orbitLabels }) {
  return (
    <div className="hero-showcase" aria-hidden="true">
      <div className="hero-showcase__glow" />
      <div className="hero-showcase__frame">
        <div className="hero-showcase__header">
          <span className="hero-showcase__pill">Rora social system</span>
          <span className="hero-showcase__meta">Built for identity and worlds</span>
        </div>

        <div className="hero-showcase__stack">
          {cards.map((card, index) => (
            <div
              key={card.title}
              className="hero-showcase__card"
              style={{ "--card-index": index }}
            >
              <p>{card.kicker}</p>
              <strong>{card.title}</strong>
              <span>{card.copy}</span>
            </div>
          ))}
        </div>

        <div className="hero-showcase__orbit">
          <div className="hero-showcase__orbit-core">Rora</div>
          {orbitLabels.map((label, index) => (
            <div
              key={label}
              className="hero-showcase__orbit-node"
              style={{ "--node-index": index }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

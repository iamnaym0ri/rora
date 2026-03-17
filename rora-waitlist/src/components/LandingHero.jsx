export default function LandingHero({ content }) {
  return (
    <section className="hero-panel" aria-label="Rora introduction">
      <div className="hero-panel__mast">
        <span className="hero-panel__brand">Rora</span>
        <span className="hero-panel__signal" />
      </div>

      <h1>{content.headline}</h1>
      <p className="hero-panel__lede">{content.subheadline}</p>
      <p className="hero-panel__support">{content.supportLine}</p>

      <p className="hero-panel__note">
        Designed for people who miss the feeling of discovering something real
        online.
      </p>
    </section>
  );
}

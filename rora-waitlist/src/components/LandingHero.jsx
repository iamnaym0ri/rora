import roraLogo from "../assets/rora-logo.png";

export default function LandingHero({ content }) {
  return (
    <section className="hero-panel" aria-label="Rora brand and introduction">
      <div className="hero-panel__logo-wrap" aria-hidden="true">
        <img className="hero-panel__logo" src={roraLogo} alt="Rora logo" />
      </div>
      <div className="hero-panel__content">
        <p className="hero-panel__eyebrow">Rora waitlist</p>
        <h1 className="hero-panel__headline">{content.headline}</h1>
        <p className="hero-panel__lede">{content.subheadline}</p>
        <p className="hero-panel__support">
          {content.supportLine}{" "}
          <a href={content.signInUrl}>{content.signInLabel}</a>
        </p>
        <div className="hero-panel__rule" aria-hidden="true" />
        <p className="hero-panel__note">{content.heroNote}</p>
      </div>
    </section>
  );
}

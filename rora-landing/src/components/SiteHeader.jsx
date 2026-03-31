import roraLogo from "../assets/rora-logo.png";
import MagneticLink from "./MagneticLink.jsx";
import { LANDING_CONTENT } from "../lib/landingContent.js";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <a className="site-header__brand" href="#top" aria-label="Rora landing top">
        <div className="site-header__logo-wrap" aria-hidden="true">
          <img className="site-header__logo" src={roraLogo} alt="Rora logo" />
        </div>
      </a>

      <nav className="site-header__nav" aria-label="Primary">
        <a href="#what-is-rora">What is Rora</a>
        <a href="#architecture">Architecture</a>
        <a href="#potential">Potential</a>
      </nav>

      <MagneticLink
        href="https://rorasocial.com"
        aria-label="Enter Rora, best experienced on larger screens"
      >
        {LANDING_CONTENT.hero.primaryCta}
      </MagneticLink>
    </header>
  );
}

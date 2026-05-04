import roraLogo from "../assets/rora-logo.png";
import { LANDING_CONTENT } from "../lib/landingContent.js";

export default function SiteHeader() {
  return (
    <div className="nav-wrap" style={{ marginTop: 12 }}>
      <nav className="nav">
        <a href="#top">
          <img src={roraLogo} className="nav__logo" alt="Rora" />
        </a>
        <div className="nav__links">
          {LANDING_CONTENT.navLinks.map((link) => (
            <a href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </div>
        <a href="https://rorasocial.com" className="nav__cta">
          Enter Rora
        </a>
      </nav>
    </div>
  );
}

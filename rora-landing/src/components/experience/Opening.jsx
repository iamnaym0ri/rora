import { Icon, Logo, Media, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
import { rectOf } from "../../lib/transitionView.js";
export function Header({ motionControl }) {
  return (
    <header className="site-header">
      <a href="#top" className="wordmark" aria-label="Rora home">
        <Logo />
      </a>
      <nav aria-label="Main navigation">
        <a href="#places">Look around</a>
        <a href="#make">Make a place</a>
        <a href="#connected">Your Rora</a>
      </nav>
      <div className="header-actions">
        <button
          className="motion-toggle"
          onClick={motionControl.toggle}
          disabled={motionControl.reduced}
          aria-label={
            motionControl.reduced
              ? "Animations reduced by your device"
              : motionControl.paused
                ? "Play animations"
                : "Pause animations"
          }
          aria-pressed={motionControl.paused}
          title={
            motionControl.reduced
              ? "Your reduced motion preference is active"
              : undefined
          }
        >
          <Icon name={motionControl.paused ? "play" : "pause"} size={16} />
          <span>Motion</span>
        </button>
        <a className="login-link" href={LINKS.home}>
          Log in
        </a>
        <a className="button button-small" href={LINKS.start}>
          Get started <Icon name="diagonal" size={16} />
        </a>
      </div>
    </header>
  );
}
export default function Opening({ onInspect }) {
  const inspect = (name) => (event) =>
    onInspect(name, rectOf(event.currentTarget));
  return (
    <section className="opening" id="top" data-motion-scene data-scroll-scene>
      <div className="opening-copy">
        <p className="eyebrow">
          <span className="pink-dot" /> A SOCIAL WORLD, A LITTLE MORE YOURS
        </p>
        <h1>
          Your people.
          <br />
          Your place.
          <br />
          <em>
            Your kind of
            <br className="mobile-break" /> <span>different.</span>
          </em>
        </h1>
        <p className="opening-description">
          A social home for your people, your words, and your work. Find a
          place—or make one.
        </p>
        <div className="opening-actions">
          <a className="button button-pink" href={LINKS.home}>
            Find your place <Icon name="diagonal" />
          </a>
          <a href="#places" className="text-link">
            Take a look <Icon name="down" size={18} />
          </a>
        </div>
        <ul className="opening-facts" aria-label="What a place on Rora comes with">
          <li>Your own address</li>
          <li>Choose who can enter</li>
          <li>Your joined Verses, together</li>
        </ul>
      </div>
      <div className="opening-universe" aria-label="A glimpse inside Rora">
        <div className="universe-orbit" aria-hidden="true" />
        <Star className="universe-star" />
        <button
          className="floating-piece piece-photo"
          onClick={inspect("aesthetics")}
          aria-label="Look inside the Aesthetic Verse"
        >
          <Media
            name="portrait-blue"
            alt="Blue hair and pink light, from Rora’s Aesthetic Verse"
            eager
            fetchPriority="high"
          />
          <span className="photo-caption">
            <span className="script">Find your people.</span>
            <span className="round-arrow">
              <Icon name="diagonal" />
            </span>
          </span>
        </button>
        <button
          className="floating-piece piece-reader"
          onClick={inspect("reader")}
          aria-label="Inspect Rora’s Reader"
        >
          <span className="snapshot-label">
            <span className="script">Rora.Reader</span>
            <Icon name="diagonal" size={14} />
          </span>
          <Media
            name="reader-mast"
            alt="Quiet Machines, a real Reader archive in Rora"
            eager
          />
        </button>
        <button
          className="floating-piece piece-main"
          onClick={inspect("main")}
          aria-label="Inspect the real Rora Main feed"
        >
          <span className="snapshot-label">
            <span className="script">Rora.Feed</span>
            <span>YOUR PLACES, TOGETHER</span>
          </span>
          <Media
            name="main-detail"
            alt="Rora Main showing image posts from a joined Verse"
            eager
          />
        </button>
        <button
          className="floating-piece piece-phone"
          onClick={inspect("profile")}
          aria-label="Inspect Rora’s Aesthetic profile on a phone"
        >
          <Media
            name="phone-profile"
            alt="A personal Aesthetic Verse profile on mobile"
            eager
          />
          <span className="piece-tag">
            Aesthetic · your profile <Icon name="diagonal" size={12} />
          </span>
        </button>
        <span className="universe-note">
          Real places. Room to be you.
          <svg viewBox="0 0 90 40" aria-hidden="true">
            <path d="M4 8q25 32 68 12m-14-8 18 6-10 13" />
          </svg>
        </span>
      </div>
      <div className="opening-bottom">
        <a href="#places">
          <span className="scroll-circle">
            <Icon name="down" size={20} />
          </span>{" "}
          A few places to start
        </a>
        <span>
          THINK SMALL. MAKE IT PERSONAL. <Star />
        </span>
      </div>
    </section>
  );
}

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
        <a href="#places">Verses</a>
        <a href="#make">Build one</a>
        <a href="#messages">Messages &amp; calls</a>
        <a href="#safety">Safety</a>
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
        <a className="login-link" href={LINKS.login}>
          Sign in
        </a>
        <a className="button button-small" href="#get">
          Get Rora <Icon name="down" size={16} />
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
          <span className="pink-dot" aria-hidden="true" /> COMMUNITIES, CHATS
          AND CALLS
        </p>
        <h1>
          Create a world
          <br />
          <em>
            for your <span>world.</span>
          </em>
        </h1>
        <p className="opening-description">
          Rora is a social app made of Verses: communities that each look and
          work their own way. Join the ones that feel like you, build your own,
          and stay close to friends with messages and calls.
        </p>
        <div className="opening-actions">
          <a className="button button-pink" href="#get">
            Get Rora <Icon name="down" />
          </a>
          <a href={LINKS.web} className="text-link">
            Use Rora on the web <Icon name="diagonal" size={18} />
          </a>
        </div>
        <ul className="opening-facts" aria-label="Good to know">
          <li>No ads. No purchases.</li>
          <li>For ages 16 and up.</li>
          <li>iPhone and web · Android in testing</li>
        </ul>
      </div>
      <div
        className="opening-universe"
        role="group"
        aria-label="A glimpse inside Rora"
      >
        <div className="universe-orbit" aria-hidden="true" />
        <Star className="universe-star" />
        <button
          className="floating-piece piece-photo"
          onClick={inspect("profile")}
          aria-label="See a subaccount in the Aesthetic Verse"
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
          aria-label="Look inside a Reader Verse"
        >
          <span className="snapshot-label">
            <span className="script">Rora.Reader</span>
            <Icon name="diagonal" size={14} />
          </span>
          <Media
            name="piece-reader"
            alt="Paper Lanterns, a Reader Verse in the Rora app"
            eager
          />
        </button>
        <button
          className="floating-piece piece-main"
          onClick={inspect("feed")}
          aria-label="Look at your feed in Rora"
        >
          <span className="snapshot-label">
            <span className="script">Rora.Feed</span>
            <span>YOUR VERSES, TOGETHER</span>
          </span>
          <Media
            name="piece-feed"
            alt="The Rora feed showing new work from a joined Showcase Wall"
            eager
          />
        </button>
        <button
          className="floating-piece piece-phone"
          onClick={inspect("aesthetic")}
          aria-label="Look inside the Aesthetic Verse"
        >
          <Media
            name="piece-phone"
            alt="The Aesthetic Verse’s For you feed in the Rora app"
            eager
          />
          <span className="piece-tag">
            Aesthetic · For you <Icon name="diagonal" size={12} />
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
          <span className="scroll-circle" aria-hidden="true">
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

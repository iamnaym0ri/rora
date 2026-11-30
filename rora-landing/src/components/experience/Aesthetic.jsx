import { useState } from "react";
import { Icon, Media, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
import { transitionView } from "../../lib/transitionView.js";
// The three phone views: screens from the Rora app (the official account), except Explore, kept from September.
const SCREENS = {
  feed: "store-aesthetic-feed",
  explore: "phone-explore",
  profile: "store-aesthetic-you",
};
const VIEWS = [
  {
    id: "feed",
    label: "Find your next fascination",
    caption: "An image feed to get lost in.",
  },
  {
    id: "explore",
    label: "Explore a different mood",
    caption: "Browse named styles and visual worlds.",
  },
  {
    id: "profile",
    label: "Make a corner of it yours",
    caption: "Your subaccount, your posts, your boards.",
  },
];
export default function Aesthetic({ motion = true }) {
  const [view, setView] = useState("explore");
  const choose = (id) => transitionView(motion, () => setView(id));
  return (
    <section
      className="aesthetic-section"
      id="aesthetic"
      data-motion-scene
      data-scroll-scene
    >
      <div className="aesthetic-copy">
        <p className="eyebrow">
          <Star /> A VERSE MADE BY RORA
        </p>
        <h2>
          Follow
          <br />
          your <em>curiosity.</em>
        </h2>
        <p>
          A little visual rabbit hole.
          <br />A whole lot of “that’s so me.”
        </p>
        <p className="aesthetic-description">
          Browse pictures and moods, save what you love to boards, follow
          people, and watch a taste profile learn your style.
        </p>
        <ul className="beta-facts" aria-label="What the Aesthetic Verse holds">
          <li>Named aesthetics to explore</li>
          <li>Boards for what you save</li>
          <li>A taste tracker that tells you when it’s still forming</li>
        </ul>
        <a className="button" href={LINKS.aesthetics}>
          Open the Aesthetic Verse <Icon name="diagonal" size={17} />
        </a>
        <span className="aesthetic-entry-note">Sign in to enter</span>
      </div>
      <div className="aesthetic-visual">
        <div className="aesthetic-backdrop" aria-hidden="true" />
        <div className="aesthetic-phone">
          <span className="phone-notch" aria-hidden="true" />
          <Media
            key={view}
            name={SCREENS[view]}
            className={`aesthetic-screen aesthetic-screen-${view}`}
            alt={`The Aesthetic Verse’s ${view === "profile" ? "subaccount" : view} screen in the Rora app`}
            style={{ viewTransitionName: "beta-screen" }}
          />
        </div>
        <span className="aesthetic-annotation">
          a place to find
          <br />
          <em>your kind of beautiful.</em>
        </span>
        <Star className="aesthetic-star" />
      </div>
      <div className="aesthetic-controls">
        <div role="group" aria-label="Aesthetic Verse mobile views">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              aria-label={v.label}
              aria-pressed={view === v.id}
              onClick={() => choose(v.id)}
            >
              {v.id === "feed" ? (
                <Icon name="grid" size={16} />
              ) : v.id === "explore" ? (
                <Star />
              ) : (
                <Icon name="person" size={16} />
              )}
              <span>{v.id[0].toUpperCase() + v.id.slice(1)}</span>
            </button>
          ))}
        </div>
        <p aria-live="polite">{VIEWS.find((v) => v.id === view).caption}</p>
      </div>
      <p className="verse-hub-line">
        Find more in the Verse Hub. Look inside any public Verse before you
        join, or ask to join an invite-only one.
      </p>
    </section>
  );
}

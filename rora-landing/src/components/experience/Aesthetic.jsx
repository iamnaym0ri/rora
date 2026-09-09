import { useState } from "react";
import { Icon, Media, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
import { rectOf, transitionView } from "../../lib/transitionView.js";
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
    caption: "Your profile, your posts, your boards.",
  },
];
export default function Aesthetic({ motion = true, onInspect }) {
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
          <Star /> A RORA-MADE VERSE · BETA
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
          Explore the Aesthetic Verse’s seeded image library, save to boards,
          and watch your taste take shape.
        </p>
        <ul className="beta-facts" aria-label="What the Aesthetic Verse holds">
          <li>Thousands of licensed images</li>
          <li>124 named aesthetics</li>
          <li>Boards, and a taste tracker that says when it’s still forming</li>
        </ul>
        <a className="button" href={LINKS.aesthetics}>
          Explore the Aesthetic Verse <Icon name="diagonal" size={17} />
        </a>
        <span className="aesthetic-entry-note">Log in to enter</span>
      </div>
      <div className="aesthetic-visual">
        <div className="aesthetic-backdrop" aria-hidden="true">
          <Media name="aesthetics" alt="" />
          <Media name="explore" alt="" />
        </div>
        <div className="aesthetic-phone">
          <span className="phone-notch" aria-hidden="true" />
          <Media
            key={view}
            name={`phone-${view}`}
            alt={`Real Aesthetic Verse mobile ${view} screen`}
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
        <button
          className="text-link"
          onClick={(event) => onInspect("explore", rectOf(event.currentTarget))}
        >
          See the desktop view <Icon name="diagonal" size={15} />
        </button>
      </div>
    </section>
  );
}

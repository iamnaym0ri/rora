import { useLayoutEffect, useRef, useState } from "react";
import {
  CONTEXTS,
  ESSAYS,
  PLACES,
  WORKS,
} from "../../lib/experienceContent.js";
import { Icon, Media, Star } from "./Primitives.jsx";
import { rectOf, transitionView } from "../../lib/transitionView.js";
export default function Connected({ motion = true, onEnter, onInspect }) {
  const [arrived, setArrived] = useState(false),
    [kind, setKind] = useState("photo"),
    [persona, setPersona] = useState(0);
  const mainRef = useRef(null);
  const bridgeRef = useRef(null);
  useLayoutEffect(() => {
    const bridge = bridgeRef.current;
    const main = mainRef.current;
    const slot = main.querySelector(".arrival-slot");
    // Measure the real destination so wrapped text can never be covered by the work.
    const measure = () => {
      const base = bridge.getBoundingClientRect();
      const destination = slot.getBoundingClientRect();
      const frame = main.getBoundingClientRect();
      bridge.style.setProperty(
        "--arrival-left",
        `${destination.left - base.left + 16}px`,
      );
      bridge.style.setProperty(
        "--arrival-top",
        `${destination.top - base.top + 10}px`,
      );
      bridge.style.setProperty(
        "--arrival-width",
        `${destination.width - 32}px`,
      );
      bridge.style.setProperty(
        "--arrival-height",
        `${destination.height - 20}px`,
      );
      bridge.style.setProperty(
        "--connection-height",
        `${frame.bottom - base.top + 42}px`,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    observer.observe(main.querySelector(".main-demo-content"));
    measure();
    return () => observer.disconnect();
  }, [kind]);
  function carry() {
    setArrived((value) => !value);
    if (window.matchMedia("(max-width: 800px)").matches) {
      requestAnimationFrame(() =>
        (arrived ? bridgeRef.current : mainRef.current)?.scrollIntoView({
          block: arrived ? "start" : "center",
          behavior: "instant",
        }),
      );
    }
  }
  const setMode = (value) =>
    transitionView(motion, () => {
      setKind(value);
      setArrived(false);
    });
  const choosePersona = (index) =>
    transitionView(motion, () => setPersona(index));
  const room = kind === "room";
  const enterOrigin = (event) =>
    kind === "photo"
      ? onEnter(PLACES[2], WORKS[0], rectOf(event.currentTarget))
      : onEnter(PLACES[kind === "story" ? 1 : 0], null, rectOf(event.currentTarget));
  const origin =
    kind === "photo"
      ? "Soft Focus"
      : kind === "story"
        ? "Side Notes"
        : "After Hours";
  const context = CONTEXTS[persona];
  return (
    <section
      className="connected-section"
      id="connected"
      data-motion-scene
      data-scroll-scene
    >
      <div className="connected-heading">
        <p className="eyebrow">ALL YOUR LITTLE WORLDS</p>
        <h2>
          Different places.
          <br />
          One <em>way home.</em>
        </h2>
        <p className="lead">
          Main keeps your people and places close.
          <br />
          <span>Your posts, the work you joined for, and a way back in.</span>
        </p>
      </div>
      <div
        className={`main-bridge ${arrived ? "has-arrived" : "at-origin"}`}
        data-kind={kind}
        ref={bridgeRef}
      >
        <div className="bridge-instruction">
          <span className="mini-label">NEW IN A PLACE YOU’RE IN</span>
          <div
            className="bridge-options"
            role="group"
            aria-label="Explore connections to Main"
          >
            <button
              aria-pressed={kind === "photo"}
              onClick={() => setMode("photo")}
            >
              A photo
            </button>
            <button
              aria-pressed={kind === "story"}
              onClick={() => setMode("story")}
            >
              A story
            </button>
            <button
              aria-pressed={kind === "room"}
              onClick={() => setMode("room")}
            >
              A conversation
            </button>
          </div>
          <div className="bridge-direction">
            <span>FROM</span>
            <strong>{origin}</strong>
            <Icon name="arrow" size={30} />
            <span>TO</span>
            <strong>{room ? "Main Messages" : "Main Feed"}</strong>
          </div>
          {arrived ? (
            <button className="bridge-action" onClick={enterOrigin}>
              {room ? "Enter After Hours" : `Open ${origin}`}
              <Icon name="diagonal" />
            </button>
          ) : (
            <button className="bridge-action" onClick={carry}>
              {room ? "Find it in Messages" : "See it on Main"}
              <Icon name="arrow" />
            </button>
          )}
          <p>
            {arrived
              ? room
                ? "One tap from your messages, straight back into the room."
                : kind === "photo"
                  ? "Same work, its own shape, the Verse still attached. Open it and you’re back inside."
                  : "A story arrives as a story. Open it and you’re back in the archive."
              : room
                ? "Rooms don’t post to the feed. Main Messages keeps a door into every room you’re in."
                : kind === "photo"
                  ? "You’re in Soft Focus, so what’s new there shows up on Main by itself. No reposting."
                  : "You’re in Side Notes. New writing shows up on Main as writing, not as a scrap of text."}
          </p>
          {arrived && (
            <button className="text-button bridge-replay" onClick={carry}>
              <Icon name="reset" size={14} /> Watch it again
            </button>
          )}
        </div>
        <div className="main-demo-shell" ref={mainRef}>
          <header>
            <span className="script">Rora.{room ? "Messages" : "Feed"}</span>
            <span className="main-search">
              <Icon name="search" size={15} />
              {room ? "Search conversations" : "Search users"}
            </span>
            <span className="main-mail" aria-hidden="true">
              <Icon name="mail" size={15} /> 0
            </span>
          </header>
          <div className="main-demo-content">
            {room ? (
              <div className="messages-intro">
                <Icon name="chat" size={24} />
                <div>
                  <strong>Your conversations</strong>
                  <p>Your messages and a way into your Room Networks.</p>
                </div>
              </div>
            ) : (
              <div className="native-post">
                <span className="avatar avatar-pink">J</span>
                <div>
                  <strong>
                    Jules <small>MAIN POST · TODAY</small>
                  </strong>
                  <p>
                    Found a little corner of the internet that feels like home.
                  </p>
                  <span className="post-actions" aria-hidden="true">
                    <Icon name="heart" size={15} />
                    <Icon name="chat" size={15} />
                    <Icon name="bookmark" size={15} />
                  </span>
                </div>
              </div>
            )}
            <div className="joined-header">
              <div>
                <small>
                  {room ? "LOOK INTO YOUR VERSES" : "FROM A VERSE YOU JOINED"}
                </small>
                <strong>{origin}</strong>
                <span>
                  {room
                    ? "Room Network · 3 rooms"
                    : kind === "photo"
                      ? "Showcase Wall · Photography"
                      : "Reader · Writing"}
                </span>
              </div>
              <button
                className="joined-open"
                onClick={enterOrigin}
                aria-label={room ? "Enter After Hours" : `Open ${origin}`}
              >
                {room ? "Enter" : "Open Verse"}
                <Icon name={room ? "arrow" : "diagonal"} size={14} />
              </button>
            </div>
            <div
              className={`arrival-slot${arrived ? " is-filled" : ""}`}
              aria-hidden="true"
            >
              <Star />
              <span>
                {arrived
                  ? ""
                  : room
                    ? "Your rooms are one tap away."
                    : `What’s new in ${origin} shows up here.`}
              </span>
            </div>
          </div>
          <div className="main-demo-dock" aria-hidden="true">
            <span>
              <Icon name="grid" />
            </span>
            <span>
              <Icon name="chat" />
            </span>
            <span className="dock-verse">
              <Star />
            </span>
            <span>
              <Icon name="tune" />
            </span>
            <span>
              <Icon name="person" />
            </span>
          </div>
        </div>
        <div
          className={`carried-piece carried-kind-${kind}`}
          aria-live="polite"
        >
          {kind === "photo" ? (
            <button
              onClick={(event) =>
                onEnter(PLACES[2], WORKS[0], rectOf(event.currentTarget))
              }
              className="carried-photo"
            >
              <Media
                name="portrait-blue"
                alt="Blue hour, carried from Soft Focus into the example Main feed"
              />
              <span>
                <small>SOFT FOCUS · PHOTOGRAPHY</small>
                <strong>
                  Blue hour <Icon name="diagonal" size={17} />
                </strong>
                <span className="verse-pill">✦ Soft Focus ✦</span>
              </span>
            </button>
          ) : kind === "story" ? (
            <button
              className="carried-story"
              onClick={(event) =>
                onEnter(PLACES[1], null, rectOf(event.currentTarget))
              }
            >
              <span className="mini-label">SIDE NOTES · READER</span>
              <span className="carried-story-title">{ESSAYS[0].title}</span>
              <p>{ESSAYS[0].text[0]}</p>
              <span className="text-link">
                Read in Side Notes <Icon name="arrow" size={17} />
              </span>
            </button>
          ) : (
            <button
              className="carried-room"
              onClick={(event) =>
                onEnter(PLACES[0], null, rectOf(event.currentTarget))
              }
            >
              <span className="mini-label">ROOM NETWORK</span>
              <strong>
                After
                <br />
                <em>Hours.</em>
              </strong>
              <span className="room-peek">
                <span className="avatar avatar-blue">E</span>Pick up where you
                left off.
              </span>
              <span className="text-link">
                Enter After Hours <Icon name="arrow" size={17} />
              </span>
            </button>
          )}
        </div>
        <span className="bridge-example-label">
          ILLUSTRATIVE MAIN EXPERIENCE
        </span>
      </div>
      <ul className="main-map" aria-label="What Main is made of">
        <li>
          <span className="map-icon">
            <Icon name="grid" />
          </span>
          <strong>Feed</strong>
          <p>
            Published work from your joined Verses, each in its own style.
            Discovery can use your preferences and activity.
          </p>
        </li>
        <li>
          <span className="map-icon">
            <Icon name="chat" />
          </span>
          <strong>Messages</strong>
          <p>Your people, and a doorway into your Room Networks.</p>
        </li>
        <li>
          <span className="map-icon map-icon-star">
            <Star />
          </span>
          <strong>Verses</strong>
          <p>
            The ones you made, the ones you joined, and a Library to browse.
          </p>
        </li>
        <li>
          <span className="map-icon">
            <Icon name="person" />
          </span>
          <strong>Overview</strong>
          <p>Every version of you, at a glance.</p>
        </li>
      </ul>
      <div className="persona-story">
        <div>
          <h3>
            All you.
            <br />
            <em>In your own way.</em>
          </h3>
          <p>
            One account, a profile for each place.
            <br />
            Choose the name, image, and bio that fit.
          </p>
        </div>
        <div className="persona-switcher">
          <div
            className={`persona-card persona-${context.tone}`}
            key={persona}
            style={{ viewTransitionName: "persona-card" }}
          >
            <span className={`avatar avatar-${context.tone}`}>J</span>
            <div>
              <small>{context.note}</small>
              <strong>{context.name}</strong>
              <span className="persona-handle">{context.handle}</span>
              <span className="persona-bio">{context.bio}</span>
            </div>
            <Star />
          </div>
          <div
            className="persona-options"
            role="group"
            aria-label="Example profile context"
          >
            {CONTEXTS.map((c, i) => (
              <button
                key={c.label}
                aria-pressed={persona === i}
                onClick={() => choosePersona(i)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p>Example profiles for the same person.</p>
        </div>
      </div>
      <div className="connected-proof">
        <button
          className="text-link"
          onClick={(event) => onInspect("main", rectOf(event.currentTarget))}
        >
          See Main in Rora <Icon name="diagonal" size={15} />
        </button>
        <button
          className="text-link"
          onClick={(event) =>
            onInspect("overview", rectOf(event.currentTarget))
          }
        >
          A look at your Overview <Icon name="diagonal" size={15} />
        </button>
      </div>
    </section>
  );
}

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
          behavior: motion ? "smooth" : "auto",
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
          Your feed brings you a little of every Verse you’ve joined, plus a
          Friends Corner with what your friends post.{" "}
          <span>One tap takes you back inside.</span>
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
            aria-label="Choose what’s new"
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
            <strong>{room ? "Messages" : "Your feed"}</strong>
          </div>
          {arrived ? (
            <button className="bridge-action" onClick={enterOrigin}>
              {room ? "Enter After Hours" : `Open ${origin}`}
              <Icon name="diagonal" />
            </button>
          ) : (
            <button className="bridge-action" onClick={carry}>
              {room ? "Find it in Messages" : "See it in your feed"}
              <Icon name="arrow" />
            </button>
          )}
          <p>
            {arrived
              ? room
                ? "One tap from your messages, straight back into the room."
                : kind === "photo"
                  ? "Same work, its own shape, the Verse still attached. Open it and you’re back inside."
                  : "A story arrives as a story. Open it and you’re back in Side Notes."
              : room
                ? "Chat rooms don’t post to the feed. Look Into brings your Verse conversations into Messages, so you can answer without opening each Verse."
                : kind === "photo"
                  ? "You’re in Soft Focus, so what’s new there shows up in your feed by itself. No reposting."
                  : "You’re in Side Notes, so new writing there shows up in your feed too."}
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
                  <p>Your chats, and Look Into for your Verse conversations.</p>
                </div>
              </div>
            ) : (
              <div className="friends-corner">
                <span className="avatar avatar-blue">E</span>
                <div>
                  <strong>
                    Friends Corner <small>FROM YOUR FRIENDS</small>
                  </strong>
                  <p>Ellis posted in Side Notes.</p>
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
                    ? "Channel Hub · 3 rooms"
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
                alt="Blue hour, carried from Soft Focus into the example feed"
              />
              <span>
                <small>SOFT FOCUS · PHOTOGRAPHY</small>
                <strong>
                  Blue hour <Icon name="diagonal" size={17} />
                </strong>
                <span className="verse-pill">
                  <span aria-hidden="true">✦</span> Soft Focus{" "}
                  <span aria-hidden="true">✦</span>
                </span>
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
              <span className="mini-label">CHANNEL HUB</span>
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
      </div>
      <ul className="main-map" aria-label="Rora’s five tabs">
        <li>
          <span className="map-icon">
            <Icon name="grid" />
          </span>
          <strong>Feed</strong>
          <p>
            New posts from every Verse you’ve joined, each in its own style,
            plus Friends Corner.
          </p>
        </li>
        <li>
          <span className="map-icon">
            <Icon name="chat" />
          </span>
          <strong>Messages</strong>
          <p>
            Chats one to one or in groups, voice and video calls, and Look Into
            for your Verse conversations.
          </p>
        </li>
        <li>
          <span className="map-icon map-icon-star">
            <Star />
          </span>
          <strong>Verse Hub</strong>
          <p>
            The Verses you made, the ones you joined, and the Library to find
            more.
          </p>
        </li>
        <li>
          <span className="map-icon">
            <Icon name="tune" />
          </span>
          <strong>Overview</strong>
          <p>Every subaccount, side by side.</p>
        </li>
        <li>
          <span className="map-icon">
            <Icon name="person" />
          </span>
          <strong>Profile</strong>
          <p>
            You across Rora: your subaccounts, your Verses and what you’ve
            posted in them.
          </p>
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
            One Rora account, and a subaccount in every Verse you join, each
            with its own name, picture, banner and bio. Be a photographer in one
            Verse and a gamer in the next. Overview keeps them side by side.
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
            aria-label="Example subaccount"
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
          <p>One person, three subaccounts. The @handle stays the same.</p>
        </div>
      </div>
      <div className="connected-proof">
        <button
          className="text-link"
          onClick={(event) => onInspect("feed", rectOf(event.currentTarget))}
        >
          See your feed in the app <Icon name="diagonal" size={15} />
        </button>
        <button
          className="text-link"
          onClick={(event) =>
            onInspect("overview", rectOf(event.currentTarget))
          }
        >
          See Overview in the app <Icon name="diagonal" size={15} />
        </button>
      </div>
    </section>
  );
}

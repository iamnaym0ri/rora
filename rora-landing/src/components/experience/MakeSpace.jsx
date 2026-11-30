import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Gallery, WorkDetail } from "./Places.jsx";
import { Dialog, Icon, Media, Star } from "./Primitives.jsx";
import { WORKS } from "../../lib/experienceContent.js";
import { rectOf } from "../../lib/transitionView.js";
import { transitionView } from "../../lib/transitionView.js";
const LAYOUTS = [
  {
    id: "rail",
    label: "Home Rail",
    hint: "A standing index. A featured work.",
  },
  {
    id: "promenade",
    label: "Exhibition Promenade",
    hint: "Let the art lead. Walk through the collection.",
  },
  {
    id: "cabinet",
    label: "Catalogue Cabinet",
    hint: "An indexed catalogue. Every work in context.",
  },
];
const PRESETS = [
  { id: "ink", label: "Ink Monochrome", color: "#161616" },
  { id: "paper", label: "Paper Archive", color: "#e9dfc9" },
  { id: "lilac", label: "Lilac Exhibition", color: "#3a2d4e" },
];
const STAGES = [
  "Choosing a Showcase Wall",
  "Arranging the space",
  "Setting the mood",
];
const PARTS = ["Featured", "Works", "Series"];

export default function MakeSpace({ motion, onInspect }) {
  const [phase, setPhase] = useState("idea"),
    [stage, setStage] = useState(0);
  const [access, setAccess] = useState("invite_only"),
    [cover, setCover] = useState(false);
  const [works, setWorks] = useState([]),
    [layout, setLayout] = useState("rail"),
    [preset, setPreset] = useState("ink");
  const [viewer, setViewer] = useState("owner"),
    [focusWork, setFocusWork] = useState(null);
  const stageRef = useRef(null),
    beforeRects = useRef(new Map()),
    timer = useRef([]),
    emptyRef = useRef(null);
  const ready = phase === "ready";
  useEffect(() => () => timer.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (phase === "building" && !motion) {
      timer.current.forEach(clearTimeout);
      setPhase("ready");
    }
  }, [motion, phase]);
  useEffect(() => {
    if (ready && works.length === 0) {
      emptyRef.current?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 800px)").matches) {
        stageRef.current?.scrollIntoView({
          block: "start",
          behavior: "instant",
        });
      }
    }
  }, [ready, works.length]);
  useLayoutEffect(() => {
    if (!motion || beforeRects.current.size === 0) return;
    stageRef.current
      ?.querySelectorAll("[data-work], .gallery-mast, .gallery-identity")
      .forEach((el) => {
        const key = el.dataset.work || el.className,
          old = beforeRects.current.get(key),
          next = el.getBoundingClientRect();
        if (!old || !next.width || !next.height) return;
        el.getAnimations().forEach((a) => a.cancel());
        el.animate(
          [
            {
              transformOrigin: "top left",
              transform: `translate(${old.left - next.left}px,${old.top - next.top}px) scale(${old.width / next.width},${old.height / next.height})`,
            },
            { transformOrigin: "top left", transform: "none" },
          ],
          { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" },
        );
      });
    beforeRects.current.clear();
  }, [layout, motion]);
  function changeLayout(next) {
    const positions = new Map();
    stageRef.current
      ?.querySelectorAll("[data-work], .gallery-mast, .gallery-identity")
      .forEach((el) =>
        positions.set(
          el.dataset.work || el.className,
          el.getBoundingClientRect(),
        ),
      );
    beforeRects.current = positions;
    setLayout(next);
  }
  const changeViewer = (next) => transitionView(motion, () => setViewer(next));
  function assemble() {
    timer.current.forEach(clearTimeout);
    setPhase(motion ? "building" : "ready");
    setStage(0);
    if (motion) {
      timer.current = [
        setTimeout(() => setStage(1), 700),
        setTimeout(() => setStage(2), 1400),
        setTimeout(() => setPhase("ready"), 2150),
      ];
    }
  }
  function addWork() {
    setWorks([WORKS[0]]);
    requestAnimationFrame(() =>
      stageRef.current
        ?.querySelector("[data-work]")
        ?.focus({ preventScroll: true }),
    );
  }
  function reset() {
    timer.current.forEach(clearTimeout);
    setPhase("idea");
    setStage(0);
    setWorks([]);
    setLayout("rail");
    setPreset("ink");
    setViewer("owner");
    setAccess("invite_only");
    setCover(false);
    setFocusWork(null);
  }
  return (
    <section
      className="make-section"
      id="make"
      data-motion-scene
      data-scroll-scene
    >
      <div className="make-heading">
        <div>
          <p className="eyebrow">ROOM FOR YOUR NEXT LITTLE OBSESSION</p>
          <h2>
            An idea.
            <br />
            Then <em>a place.</em>
          </h2>
        </div>
        <div>
          <p className="lead">
            Describe what you have in mind.{" "}
            <br />
            Rora builds the space.{" "}
            <br />
            <span>You bring it to life.</span>
          </p>
          <span className="handwritten">
            Try it. It’s your turn.
            <svg viewBox="0 0 80 45" aria-hidden="true">
              <path d="M8 5q-3 32 55 23m-10-9 14 8-12 13" />
            </svg>
          </span>
        </div>
      </div>
      <ol className="how-strip" aria-label="How a Verse happens">
        <li>
          <span className="how-step">01</span>
          <strong>Describe it.</strong>
          <p>
            A name, an address, who can come in, and a few lines about what
            it’s for. Add a cover, background and banner if you like.
          </p>
        </li>
        <li>
          <span className="how-step">02</span>
          <strong>Rora builds it.</strong>
          <p>
            Rora’s AI picks the kind of Verse (Reader, Showcase Wall or Channel
            Hub), the layout and the look, then tells you what it chose and why.
            It usually takes under a minute.
          </p>
        </li>
        <li>
          <span className="how-step">03</span>
          <strong>You bring it to life.</strong>
          <p>
            Post, write or hang your work, invite your people, and change the
            look whenever you like. Rora sets up the space; what you post is
            yours.
          </p>
        </li>
      </ol>
      <p className="ai-line">
        Rora asks before it uses AI for the first time. It uses an AI tool from
        Anthropic, and only what you describe is shared: your name, messages and
        photos aren’t sent, and Anthropic doesn’t use your words to train its
        AI.
      </p>
      <div className="creation-lab" data-phase={phase}>
        <header className="lab-topbar">
          <span>
            <Star /> THE START OF SOFT FOCUS
          </span>
          <button className="text-button" onClick={reset}>
            <Icon name="reset" size={14} /> Reset
          </button>
        </header>
        <div className="lab-body">
          <aside className="idea-sheet">
            <p className="mini-label">01 / THE IDEA</p>
            <h3>
              A little place{" "}
              <br />
              for <em>your point of view.</em>
            </h3>
            <div className="idea-form">
              <div className="identity-fields">
                <label>
                  Name
                  <input
                    value="Soft Focus"
                    readOnly
                    aria-label="Example Verse name"
                  />
                </label>
                <label>
                  Address
                  <input
                    value="soft-focus"
                    readOnly
                    aria-label="Example Verse address"
                  />
                </label>
              </div>
              <label className="access-label">
                Who can enter?
                <select
                  aria-label="Example Verse access"
                  value={access}
                  onChange={(e) => setAccess(e.target.value)}
                  disabled={phase !== "idea"}
                >
                  <option value="invite_only">Invite only</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
              </label>
              <p className="access-hint">
                {access === "invite_only"
                  ? "Only people you invite."
                  : access === "unlisted"
                    ? "Anyone with the link. Not listed in the Library."
                    : "Listed in the Library and open to everyone."}
              </p>
              <button
                className="cover-input"
                onClick={() => setCover((v) => !v)}
                disabled={phase !== "idea"}
                aria-pressed={cover}
              >
                {cover ? (
                  <Media name="portrait-light" alt="Optional example cover" />
                ) : (
                  <Icon name="plus" size={20} />
                )}
                <span>
                  {cover
                    ? "Cover added · tap to remove"
                    : "Add a cover, if you like"}
                </span>
              </button>
              <label>
                Description
                <textarea
                  readOnly
                  value="A photographic diary for portraits and little moments in the city. A wall for my work, with room to linger."
                  aria-label="Prepared example description"
                />
              </label>
            </div>
            {phase === "idea" ? (
              <button className="button button-pink" onClick={assemble}>
                See what Rora prepares <Icon name="arrow" />
              </button>
            ) : (
              <div className="setup-result" role="status">
                <Icon name={ready ? "check" : "tune"} size={18} />
                <span>
                  {ready ? "Your space is ready." : STAGES[stage]}
                  <small>
                    {ready
                      ? "Structure, look, and framing. The work comes from you."
                      : "Playing a prepared setup example."}
                  </small>
                </span>
              </div>
            )}
          </aside>
          <div className="lab-preview" ref={stageRef}>
            <div className="preview-label">
              <span>
                02 / {works.length ? "BRING IT TO LIFE" : "THE SPACE"}
              </span>
              <span>
                {ready
                  ? `${works.length} ${works.length === 1 ? "work" : "works"} · ${viewer === "owner" ? "Owner view" : "Member view"}`
                  : "SHOWCASE WALL"}
              </span>
            </div>
            {!ready ? (
              <div
                className={`assembly-preview ${phase === "building" ? "is-building" : ""}`}
                data-stage={stage}
              >
                {cover && (
                  <Media
                    name="portrait-light"
                    className="assembly-cover"
                    alt="Optional cover, separate from published works"
                  />
                )}
                <div className="assembly-wordmark">
                  Soft
                  <br />
                  <em>Focus.</em>
                </div>
                <div className="assembly-structure">
                  {PARTS.map((part) => (
                    <span key={part}>
                      <i>{part}</i>
                    </span>
                  ))}
                </div>
                <span className="assembly-caption">
                  {phase === "building"
                    ? STAGES[stage]
                    : "Every place starts with a little possibility."}
                </span>
                <Star className="assembly-star" />
              </div>
            ) : (
              <>
                <div className="preview-perspective" aria-live="polite">
                  {viewer === "member" ? (
                    <>
                      <span className="avatar avatar-blue">E</span>
                      <span>
                        Ellis is here.
                        <small>Member · here to look, read, and explore.</small>
                      </span>
                      <button
                        className="text-button"
                        onClick={() => changeViewer("owner")}
                      >
                        Back to owner <Icon name="back" size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="avatar avatar-pink">J</span>
                      <span>
                        You’re Jules.
                        <small>Owner · your work, your space.</small>
                      </span>
                      {works.length > 0 && (
                        <button
                          className="text-button"
                          onClick={() => changeViewer("member")}
                        >
                          {access === "invite_only"
                            ? "Preview an invited member"
                            : "Preview a member"}
                          <Icon name="arrow" size={14} />
                        </button>
                      )}
                    </>
                  )}
                </div>
                <Gallery
                  key={phase}
                  works={works}
                  layout={layout}
                  preset={preset}
                  cover={cover}
                  onWork={(work, origin) => setFocusWork({ work, origin })}
                  owner={viewer === "owner"}
                  motion={motion}
                  scope="lab"
                  emptyAction={
                    <button
                      ref={emptyRef}
                      className="button button-pink"
                      onClick={addWork}
                    >
                      Add “Blue hour” <Icon name="plus" size={17} />
                    </button>
                  }
                />
                {works.length === 1 && viewer === "owner" && (
                  <div className="add-more">
                    <Media
                      name="portrait-alley"
                      alt="Side streets, another example photo study"
                    />
                    <Media
                      name="portrait-light"
                      alt="A moment, kept, another example photo study"
                    />
                    <button
                      className="text-button"
                      onClick={() => setWorks(WORKS)}
                    >
                      Add two more studies <Icon name="plus" size={16} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        <div className="studio-controls">
          <div className="control-intro">
            <Icon name="tune" size={20} />
            <span>
              Make it feel
              <br />
              <em>like you.</em>
            </span>
          </div>
          <fieldset disabled={!ready || viewer !== "owner"}>
            <legend>Arrangement</legend>
            <div className="layout-choices">
              {LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  aria-pressed={layout === l.id}
                  onClick={() => changeLayout(l.id)}
                  title={l.hint}
                >
                  <span
                    className={`layout-glyph glyph-${l.id}`}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>{l.label}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={!ready || viewer !== "owner"}>
            <legend>Finish</legend>
            <div className="preset-choices">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  aria-label={p.label}
                  title={p.label}
                  aria-pressed={preset === p.id}
                  onClick={() => setPreset(p.id)}
                >
                  <span style={{ background: p.color }} />
                  {preset === p.id && <Icon name="check" size={12} />}
                </button>
              ))}
            </div>
          </fieldset>
          {ready && viewer === "member" ? (
            <p className="controls-lock" aria-live="polite">
              <Icon name="lock" size={15} />
              <span>
                Owner controls
                <small>
                  Publishing and appearance stay with Jules. Ellis is here to
                  look.
                </small>
              </span>
            </p>
          ) : (
            <p className="selected-finish" aria-live="polite">
              {PRESETS.find((p) => p.id === preset).label}
              <small>
                {ready
                  ? "Same Verse. Your arrangement."
                  : "Set up the example to try the controls."}
              </small>
            </p>
          )}
        </div>
      </div>
      <ul className="owner-strip" aria-label="Once it’s yours">
        <li>
          <Icon name="tune" size={18} />
          <span>
            Restyle it whenever you like, and undo what you don’t love.
          </span>
        </li>
        <li>
          <Icon name="users" size={18} />
          <span>
            Run it from the Command Panel: invites, join requests, roles and
            moderators, reports and bans, design and insights.
          </span>
        </li>
        <li>
          <Icon name="clock" size={18} />
          <span>Need a break? Archive a Verse and bring it back later.</span>
        </li>
      </ul>
      <div className="make-afterword">
        <p>Pick a layout. Find your finish. Keep your point of view.</p>
        <button
          className="text-link"
          onClick={(event) => onInspect("panel", rectOf(event.currentTarget))}
        >
          See the Command Panel <Icon name="diagonal" size={16} />
        </button>
        <a className="button button-pink" href="#get">
          Make your Verse <Icon name="down" size={17} />
        </a>
      </div>
      {focusWork && (
        <Dialog
          title="Soft Focus · Example work"
          onClose={() => setFocusWork(null)}
          motion={motion}
          origin={focusWork.origin}
          backLabel="Back to your wall"
        >
          <WorkDetail
            work={focusWork.work}
            works={works}
            onBack={() => setFocusWork(null)}
            onSelect={(work) => setFocusWork({ work, origin: null })}
            scope="lab-detail"
          />
        </Dialog>
      )}
    </section>
  );
}

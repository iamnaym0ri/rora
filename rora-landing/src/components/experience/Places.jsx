import { useEffect, useRef, useState } from "react";
import { Dialog, Icon, Media, Star } from "./Primitives.jsx";
import {
  CONVERSATIONS,
  ESSAYS,
  HELLO,
  PLACES,
  ROOMS,
  WORKS,
  readingMinutes,
} from "../../lib/experienceContent.js";
import { rectOf, transitionView } from "../../lib/transitionView.js";
import { imageUrl } from "../../lib/asset.js";
export function Gallery({
  works = WORKS,
  layout = "rail",
  preset = "ink",
  onWork,
  owner = false,
  cover = false,
  emptyAction,
  motion = true,
  scope = "place",
}) {
  const [series, setSeries] = useState("All works");
  const names = [...new Set(works.map((w) => w.series))];
  const active = names.includes(series) ? series : "All works";
  const shown =
    active === "All works" ? works : works.filter((w) => w.series === active);
  const pick = (name) => transitionView(motion, () => setSeries(name));
  const featured = shown[0];
  return (
    <div
      className={`gallery gallery-layout-${layout} palette-${preset}`}
      data-testid="gallery"
      data-layout={layout}
      data-preset={preset}
    >
      <aside className="gallery-rail">
        <div className="gallery-identity">
          Soft Focus
          <Star />
        </div>
        <span className="mini-label">SHOWCASE WALL</span>
        <nav aria-label="Soft Focus series">
          <button
            aria-pressed={active === "All works"}
            className={active === "All works" ? "selected" : ""}
            onClick={() => pick("All works")}
          >
            <Icon name="grid" size={16} />{" "}
            <span className="series-name">All works</span>{" "}
            <span className="series-count">{works.length}</span>
          </button>
          {names.map((name) => (
            <button
              aria-pressed={active === name}
              className={active === name ? "selected" : ""}
              key={name}
              onClick={() => pick(name)}
            >
              <Icon name="layers" size={16} />{" "}
              <span className="series-name">{name}</span>{" "}
              <span className="series-count">
                {works.filter((w) => w.series === name).length}
              </span>
            </button>
          ))}
        </nav>
        <div className="gallery-curator">
          <span className="avatar avatar-pink">J</span>
          <span>
            Jules
            <br />
            <small>{owner ? "You · Owner" : "Artist"}</small>
          </span>
        </div>
      </aside>
      <div className="gallery-canvas">
        <header className="gallery-mast">
          {cover && (
            <Media
              name="portrait-light"
              className="gallery-cover"
              alt="The cover chosen for this example Verse"
            />
          )}
          <span className="mini-label">A PHOTOGRAPHIC DIARY</span>
          <h3>Soft Focus</h3>
          <p>People, places, and the light between.</p>
        </header>
        {works.length === 0 ? (
          <div className="empty-gallery">
            <Star />
            <h4>A wall waiting for you.</h4>
            <p>Your space is ready. Add the first work.</p>
            {emptyAction}
          </div>
        ) : (
          <>
            <div className="gallery-works">
              {shown.map((work, i) => (
                <button
                  className="gallery-work"
                  onClick={(event) =>
                    onWork?.(work, rectOf(event.currentTarget))
                  }
                  key={work.id}
                  data-work={work.id}
                  style={{ "--i": i }}
                >
                  <Media
                    name={work.image}
                    alt={work.title}
                    style={{ viewTransitionName: `${scope}-${work.id}` }}
                  />
                  <span className="work-caption">
                    <span>
                      <small>
                        {work.id === "blue"
                          ? "FEATURED WORK"
                          : work.series.toUpperCase()}
                      </small>
                      <strong>{work.title}</strong>
                    </span>
                    <span>
                      <small>
                        {work.medium} · {work.year}
                      </small>
                      <Icon name="diagonal" />
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <footer className="gallery-status">
              <span className="mini-label">NOW SHOWING</span>
              <strong>{featured.title}</strong>
              <span>
                {featured.medium} · {featured.year}
              </span>
              <span className="gallery-status-count">
                {shown.length} of {works.length}{" "}
                {works.length === 1 ? "work" : "works"} · {names.length}{" "}
                series
              </span>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
function ReaderExample({ motion }) {
  const [selected, setSelected] = useState(null);
  const articleTitle = useRef(null);
  useEffect(() => {
    if (selected !== null) articleTitle.current?.focus({ preventScroll: true });
  }, [selected]);
  const open = (index) => transitionView(motion, () => setSelected(index));
  const work = selected === null ? null : ESSAYS[selected];
  const nextIndex = selected === null ? 0 : (selected + 1) % ESSAYS.length;
  return (
    <div className="reader-example">
      <header>
        <span className="mini-label">A SMALL ARCHIVE OF PAYING ATTENTION</span>
        <h3>
          Side Notes<span aria-hidden="true">✳</span>
        </h3>
        <div>
          WORDS BY ELLIS <span>READER</span>
        </div>
      </header>
      {work ? (
        <article className="reader-article" key={selected}>
          <button className="text-button" onClick={() => open(null)}>
            <Icon name="back" size={16} /> Back to the archive
          </button>
          <p className="mini-label">
            {work.topic} · Ellis · {readingMinutes(work)} min read
          </p>
          <h4 ref={articleTitle} tabIndex={-1}>
            {work.title}
          </h4>
          {work.text.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <span className="article-end" aria-hidden="true">
            ✳
          </span>
          <div className="reader-next">
            <span className="mini-label">NEXT IN THE ARCHIVE</span>
            <button onClick={() => open(nextIndex)}>
              <span>{ESSAYS[nextIndex].title}</span>
              <Icon name="arrow" size={18} />
            </button>
          </div>
        </article>
      ) : (
        <div className="reader-spread">
          <div className="reader-feature">
            <span className="mini-label">A NOTE FOR TODAY</span>
            <h4>
              Small things
              <br />
              <em>worth keeping.</em>
            </h4>
            <p>
              A folded note. The name of a song. That particular blue the sky
              turns just before everything goes dark.
            </p>
            <button className="ink-button" onClick={() => open(0)}>
              Read the story <Icon name="arrow" />
            </button>
            <span className="reader-stamp" aria-hidden="true">
              Side
              <br />
              Notes
              <br />✳
            </span>
          </div>
          <div className="reader-index">
            <span className="mini-label">IN THE ARCHIVE</span>
            {ESSAYS.map((e, i) => (
              <button key={e.title} onClick={() => open(i)}>
                <small>
                  0{i + 1} / {e.topic} · {readingMinutes(e)} min
                </small>
                <span>
                  {e.title}
                  <Icon name="diagonal" size={17} />
                </span>
              </button>
            ))}
            <p>
              Some thoughts deserve a place
              <br />
              you can come back to.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
function RoomExample({ motion }) {
  const [channel, setChannel] = useState("late-night-thoughts");
  const [saidHi, setSaidHi] = useState(false);
  const [visited, setVisited] = useState(() => new Set(["late-night-thoughts"]));
  const go = (id) =>
    transitionView(motion, () => {
      setChannel(id);
      setVisited((seen) => new Set(seen).add(id));
    });
  const room = ROOMS.find((r) => r.id === channel);
  const thread = CONVERSATIONS[channel];
  const here = saidHi ? 3 : 2;
  return (
    <div className="room-example">
      <aside>
        <span className="mini-label">CHANNEL HUB</span>
        <h3>
          After
          <br />
          <em>Hours.</em>
        </h3>
        <div className="room-group">
          <span className="mini-label">
            THE COMMON ROOM <small>{ROOMS.length} rooms</small>
          </span>
          {ROOMS.map((r) => {
            const unread = r.unread && !visited.has(r.id) ? r.unread : 0;
            return (
              <button
                key={r.id}
                aria-pressed={channel === r.id}
                className={channel === r.id ? "selected" : ""}
                onClick={() => go(r.id)}
              >
                <span className="room-hash">#</span> {r.name}
                {unread ? (
                  <i className="room-unread" aria-hidden="true">
                    {unread}
                  </i>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="room-members">
          <span className="room-avatars">
            <span className="avatar avatar-pink">J</span>
            <span className="avatar avatar-blue">E</span>
            {saidHi && <span className="avatar avatar-lime">Y</span>}
          </span>
          <span className="mini-label">HERE NOW · {here}</span>
        </div>
      </aside>
      <div className="conversation" key={channel}>
        <header>
          <Icon name="hash" size={18} />
          <div>
            <h4>{room.name}</h4>
            <p>{room.about}</p>
          </div>
        </header>
        <div className="conversation-body">
          <p className="day-label">{thread.label}</p>
          {thread.messages.map((m, i) => (
            <div className="message" key={m.time} style={{ "--i": i }}>
              <span className={`avatar avatar-${m.tone}`}>{m.who[0]}</span>
              <div>
                <strong>
                  {m.who}
                  {m.role && <small>{m.role}</small>}
                  <time>{m.time}</time>
                </strong>
                <p>{m.text}</p>
                {m.image && (
                  <Media
                    name={m.image}
                    className="message-image"
                    alt="Photo study shared in the example conversation"
                  />
                )}
              </div>
            </div>
          ))}
          {channel === "introductions" && saidHi && (
            <div className="message message-yours">
              <span className="avatar avatar-lime">Y</span>
              <div>
                <strong>
                  You<small>Member</small>
                  <time>just now</time>
                </strong>
                <p>{HELLO}</p>
              </div>
            </div>
          )}
        </div>
        <div className="conversation-footer">
          {channel === "introductions" ? (
            <div className={`composer${saidHi ? " is-sent" : ""}`}>
              <span className="composer-field" aria-hidden="true">
                {saidHi ? `Message #${room.name}` : HELLO}
              </span>
              <button
                className="button button-pink"
                onClick={() => setSaidHi(true)}
                disabled={saidHi}
              >
                {saidHi ? "Hello sent in this example" : "Send a hello"}
                <Icon name={saidHi ? "check" : "send"} size={17} />
              </button>
            </div>
          ) : (
            <div className="composer is-quiet">
              <span className="composer-field" aria-hidden="true">
                Message #{room.name}
              </span>
              <button
                className="text-button"
                onClick={() => go("introductions")}
              >
                Come say hello <Icon name="arrow" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export function WorkDetail({
  work,
  works = WORKS,
  onBack,
  onSelect,
  scope = "place",
}) {
  const titleRef = useRef(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [work.id]);
  const index = works.findIndex((w) => w.id === work.id);
  const previous = works[index - 1],
    next = works[index + 1];
  return (
    <div className="work-detail">
      <div className="work-detail-bar">
        <button className="text-button" onClick={onBack}>
          <Icon name="back" /> Back to the wall
        </button>
        <span className="mini-label">
          {index + 1} / {works.length}
        </span>
      </div>
      <div className="work-detail-grid">
        <Media
          name={work.image}
          alt={work.title}
          style={{ viewTransitionName: `${scope}-${work.id}` }}
        />
        <div>
          <span className="mini-label">
            SOFT FOCUS / {work.series.toUpperCase()}
          </span>
          <h3 ref={titleRef} tabIndex={-1}>
            {work.title}
          </h3>
          <p>{work.statement}</p>
          <dl>
            <div>
              <dt>Medium</dt>
              <dd>{work.medium}</dd>
            </div>
            <div>
              <dt>Year</dt>
              <dd>{work.year}</dd>
            </div>
            <div>
              <dt>Image</dt>
              <dd>Rora’s Pexels library</dd>
            </div>
          </dl>
          {onSelect && (previous || next) && (
            <div className="work-detail-nav">
              {previous ? (
                <button
                  className="text-button"
                  onClick={() => onSelect(previous)}
                >
                  <Icon name="back" size={16} /> {previous.title}
                </button>
              ) : (
                <span />
              )}
              {next && (
                <button className="text-button" onClick={() => onSelect(next)}>
                  {next.title} <Icon name="arrow" size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export function PlaceDialog({ place, onClose, motion }) {
  const [work, setWork] = useState(place.initialWork || null);
  const [showProduct, setShowProduct] = useState(false);
  const capture = {
    reader: {
      name: "store-reader",
      alt: "Paper Lanterns, a Reader Verse in the Rora app",
      caption: "A Reader Verse in the Rora app",
    },
    showcase: {
      name: "store-joined-feed",
      alt: "A Showcase Wall work in the Rora feed",
      caption: "A Showcase Wall work in the Rora feed",
    },
  }[place.id];
  const toggleProduct = () =>
    transitionView(motion, () => setShowProduct((value) => !value));
  const openWork = (next) => transitionView(motion, () => setWork(next));
  return (
    <Dialog
      title={`${place.name} · Example Verse`}
      onClose={onClose}
      motion={motion}
      origin={place.origin}
      className={`place-dialog place-dialog-${place.id}`}
    >
      {showProduct && capture && (
        <div className="place-product-capture">
          <Media name={capture.name} alt={capture.alt} />
          <p>{capture.caption} · Screen from the Rora app</p>
          <a
            className="text-link"
            href={imageUrl(capture.name)}
            target="_blank"
            rel="noreferrer"
          >
            Open the full-size image ↗
          </a>
        </div>
      )}
      <div className="place-example" hidden={showProduct}>
        {place.id === "reader" ? (
          <ReaderExample motion={motion} />
        ) : place.id === "room" ? (
          <RoomExample motion={motion} />
        ) : work ? (
          <WorkDetail
            work={work}
            works={WORKS}
            onBack={() => openWork(null)}
            onSelect={openWork}
          />
        ) : (
          <Gallery onWork={openWork} motion={motion} />
        )}
      </div>
      <div className="example-footnote">
        <span>
          {place.kind}
          {showProduct ? " · Screen from the Rora app" : ""}
        </span>
        {capture && (
          <button className="text-button" onClick={toggleProduct}>
            {showProduct ? "Back to the example" : "See it in the app"}
            <Icon name={showProduct ? "back" : "diagonal"} size={15} />
          </button>
        )}
      </div>
    </Dialog>
  );
}
export default function Places({ onEnter }) {
  return (
    <section
      className="places-section"
      id="places"
      data-motion-scene
      data-scroll-scene
    >
      <div className="section-intro">
        <div>
          <p className="eyebrow">MANY WAYS TO BELONG</p>
          <h2>
            Come on <em>in.</em>
            <Star />
          </h2>
        </div>
        <p className="lead">
          A Verse is a community with its own look, people and rules.{" "}
          <span>
            A photo community can be a gallery wall. A writing group, a reading
            room. A friend group, a set of chat rooms. One app, many kinds of
            place.
          </span>
        </p>
      </div>
      <div className="place-covers">
        {PLACES.map((place) => (
          <button
            className={`place-cover cover-${place.id}`}
            key={place.id}
            onClick={(event) => onEnter(place, rectOf(event.currentTarget))}
            aria-label={`Enter ${place.name}, ${place.kind} example`}
          >
            <span className="cover-meta">
              <span>
                {place.number} / {place.kind}
              </span>
              <Icon name="diagonal" />
            </span>
            {place.id === "showcase" ? (
              <>
                <Media
                  name="portrait-alley"
                  alt="A photograph on the Soft Focus example wall"
                />
                <span className="cover-title">
                  Soft
                  <br />
                  <em>Focus</em>
                  <span className="cover-circle">
                    <Icon name="grid" size={26} />
                  </span>
                </span>
              </>
            ) : place.id === "reader" ? (
              <>
                <span className="cover-title">
                  Side
                  <br />
                  <em>Notes</em>
                </span>
                <span className="cover-reader-copy">
                  A small archive
                  <br />
                  of paying attention.
                </span>
                <span className="cover-reader-star" aria-hidden="true">
                  ✳
                </span>
              </>
            ) : (
              <>
                <span className="cover-title">
                  After
                  <br />
                  <em>Hours</em>
                </span>
                <span
                  className="cover-message cover-message-one"
                  aria-hidden="true"
                >
                  <span className="avatar">E</span>you still up?
                </span>
                <span
                  className="cover-message cover-message-two"
                  aria-hidden="true"
                >
                  always got time for this.<span className="avatar">J</span>
                </span>
                <span className="cover-typing" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </>
            )}
            <span className="cover-footer">
              <span>{place.verb}</span>
              <span>
                Enter <Icon name="arrow" size={18} />
              </span>
            </span>
          </button>
        ))}
      </div>
      <ul className="place-kinds" aria-label="The kinds of Verse you can build">
        <li>
          <strong>Channel Hub</strong>
          <span>A community home with rooms and chat channels, including private ones.</span>
        </li>
        <li>
          <strong>Reader</strong>
          <span>A calm reading room for stories, essays and series. Save works to finish later.</span>
        </li>
        <li>
          <strong>Showcase Wall</strong>
          <span>A gallery for finished work, with the story behind each piece. Star the ones you love.</span>
        </li>
      </ul>
      <div className="places-caption">
        <span>
          Every place and person you can try on this page is an example.
          Nothing you do here is posted to Rora or sent to AI.
        </span>
        <span>
          OPEN ONE. STAY A WHILE. <Icon name="diagonal" size={14} />
        </span>
      </div>
    </section>
  );
}

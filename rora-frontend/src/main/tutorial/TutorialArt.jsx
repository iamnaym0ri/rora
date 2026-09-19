import {
  BookOpenText,
  GalleryVertical,
  Images,
  MessageSquare,
  MessagesSquare,
  SlidersHorizontal,
  UserCircle2,
} from "lucide-react";
import starIcon from "../../assets/star.png";

// Small, quiet diagrams for the "moment" steps — the ideas a newcomer has to
// picture rather than find on screen. Decorative: every one is aria-hidden,
// because the step's own title and body already say the same thing in words.

// The three kinds of place Rora can make today, under their user-facing names
// (`userFacingName` in backend-logic/verseArch/templateCompiler/
// builderPresentationCatalog.cjs, and the landing page's own copy).
const PLACES = [
  { key: "showcase", Icon: Images, name: "Showcase Wall", note: "for visual work" },
  { key: "reader", Icon: BookOpenText, name: "Reader", note: "for writing" },
  { key: "rooms", Icon: MessagesSquare, name: "Room Network", note: "for conversation" },
];

// Example profiles for one person, borrowed from the landing page's example
// Verses so the product tells one story everywhere. Illustrative only.
const PERSONAS = [
  { key: "a", initial: "M", name: "Mika", place: "Soft Focus", hue: "rose" },
  { key: "b", initial: "P", name: "pagewalker", place: "Side Notes", hue: "amber" },
  { key: "c", initial: "N", name: "night.owl", place: "After Hours", hue: "sky" },
];

const ORBIT = [
  { key: "feed", Icon: GalleryVertical, label: "Feed" },
  { key: "profile", Icon: UserCircle2, label: "Profile" },
  { key: "overview", Icon: SlidersHorizontal, label: "Overview" },
  { key: "messages", Icon: MessageSquare, label: "Messages" },
];

function WelcomeArt() {
  return (
    <div className="rora-tour-art rora-tour-art--welcome" aria-hidden="true">
      <img className="rora-tour-art__star" src={starIcon} alt="" />
      <span className="rora-tour-art__wordmark">Rora.</span>
    </div>
  );
}

function PlacesArt() {
  return (
    <div className="rora-tour-art rora-tour-art--places" aria-hidden="true">
      {PLACES.map(({ key, Icon, name, note }) => (
        <div key={key} className={`rora-tour-place rora-tour-place--${key}`}>
          <span className="rora-tour-place__icon"><Icon size={18} strokeWidth={2} /></span>
          <strong>{name}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}

// One crowded room on the left, a few places of their own on the right. The
// dots are people; the same count appears on both sides.
function BelongArt() {
  const crowd = [
    [30, 34], [46, 26], [58, 40], [38, 50], [52, 58], [26, 60], [66, 56], [44, 70],
    [34, 22], [62, 24], [70, 40], [22, 44], [58, 72], [30, 74],
  ];
  const places = [
    { cx: 150, cy: 34, r: 20, dots: [[143, 30], [156, 29], [150, 42]] },
    { cx: 196, cy: 58, r: 22, dots: [[188, 52], [202, 50], [192, 65], [205, 64], [197, 57]] },
    { cx: 148, cy: 82, r: 18, dots: [[142, 80], [154, 78], [148, 89]] },
  ];
  return (
    <div className="rora-tour-art rora-tour-art--belong" aria-hidden="true">
      <svg viewBox="0 0 232 110" role="presentation">
        <circle className="rora-tour-belong__room" cx="46" cy="50" r="38" />
        {crowd.map(([x, y]) => (
          <circle key={`c-${x}-${y}`} className="rora-tour-belong__dot is-crowd" cx={x} cy={y} r="3.2" />
        ))}
        <path className="rora-tour-belong__arrow" d="M96 50 H118 M112 44 L119 50 L112 56" />
        {places.map((place, index) => (
          <g key={`p-${place.cx}`} className={`rora-tour-belong__place is-${index + 1}`}>
            <circle className="rora-tour-belong__room is-own" cx={place.cx} cy={place.cy} r={place.r} />
            {place.dots.map(([x, y]) => (
              <circle key={`d-${x}-${y}`} className="rora-tour-belong__dot" cx={x} cy={y} r="3.2" />
            ))}
          </g>
        ))}
      </svg>
      <div className="rora-tour-belong__labels">
        <span>One crowded room</span>
        <span>Places of your own</span>
      </div>
    </div>
  );
}

function PersonasArt() {
  return (
    <div className="rora-tour-art rora-tour-art--personas" aria-hidden="true">
      <div className="rora-tour-persona-core">
        <span className="rora-tour-persona-core__avatar"><UserCircle2 size={26} strokeWidth={1.8} /></span>
        <small>Your Rora account</small>
      </div>
      <div className="rora-tour-persona-list">
        {PERSONAS.map((persona) => (
          <div key={persona.key} className={`rora-tour-persona is-${persona.hue}`}>
            <span className="rora-tour-persona__avatar">{persona.initial}</span>
            <span className="rora-tour-persona__copy">
              <strong>{persona.name}</strong>
              <small>in {persona.place}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OrbitArt() {
  return (
    <div className="rora-tour-art rora-tour-art--orbit" aria-hidden="true">
      <div className="rora-tour-orbit">
        <span className="rora-tour-orbit__ring" />
        <span className="rora-tour-orbit__core">
          <img src={starIcon} alt="" />
          <small>Your Verses</small>
        </span>
        {ORBIT.map(({ key, Icon, label }) => (
          <span key={key} className={`rora-tour-orbit__node is-${key}`}>
            <Icon size={15} strokeWidth={2.1} />
            <small>{label}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

const ART = {
  welcome: WelcomeArt,
  places: PlacesArt,
  belong: BelongArt,
  personas: PersonasArt,
  orbit: OrbitArt,
};

export default function TutorialArt({ name }) {
  const Art = ART[name];
  return Art ? <Art /> : null;
}

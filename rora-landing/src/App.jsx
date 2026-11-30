import { useRef, useState } from "react";
import Opening, { Header } from "./components/experience/Opening.jsx";
import Places, { PlaceDialog } from "./components/experience/Places.jsx";
import { Dialog, Media } from "./components/experience/Primitives.jsx";
import MakeSpace from "./components/experience/MakeSpace.jsx";
import Connected from "./components/experience/Connected.jsx";
import Aesthetic from "./components/experience/Aesthetic.jsx";
import Messages from "./components/experience/Messages.jsx";
import Safety from "./components/experience/Safety.jsx";
import Closing, { SiteFooter } from "./components/experience/Closing.jsx";
import usePageMotion from "./hooks/usePageMotion.js";
import { imageUrl } from "./lib/asset.js";
// Screens from the Rora app, as the official Rora account (the App Store screenshot set, 26-27 Nov 2026).
const CAPTURES = {
  aesthetic: {
    name: "store-aesthetic-feed",
    title: "The Aesthetic Verse · For you",
    caption: "Rora’s own Verse: pictures and moods, shaped by your taste.",
  },
  profile: {
    name: "store-aesthetic-you",
    title: "A subaccount in the Aesthetic Verse",
    caption: "The official Rora account’s subaccount, with its own name and look.",
  },
  reader: {
    name: "store-reader",
    title: "Paper Lanterns · Reader",
    caption: "A Reader Verse: a reading room for poems and stories.",
  },
  feed: {
    name: "store-joined-feed",
    title: "Your feed",
    caption: "New work from the Verses you’ve joined, each in its own style.",
  },
  overview: {
    name: "store-overview",
    title: "Overview",
    caption: "Every subaccount, side by side.",
  },
  panel: {
    name: "store-command-panel",
    title: "The Command Panel",
    caption: "Where an owner runs a Verse: members, moderation, design and more.",
  },
};
export default function App() {
  const root = useRef(null),
    motionControl = usePageMotion(root);
  const [place, setPlace] = useState(null),
    [capture, setCapture] = useState(null);
  const inspect = (name, origin = null) => setCapture({ name, origin });
  const inspected = capture ? CAPTURES[capture.name] : null;
  return (
    <div className="landing" ref={root} data-motion={motionControl.motion}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <Header motionControl={motionControl} />
      <main id="content" tabIndex={-1}>
        <Opening onInspect={inspect} />
        <Places onEnter={(p, origin) => setPlace({ ...p, origin })} />
        <Aesthetic motion={motionControl.motion} onInspect={inspect} />
        <MakeSpace motion={motionControl.motion} onInspect={inspect} />
        <Connected
          motion={motionControl.motion}
          onEnter={(p, w, origin) =>
            setPlace({ ...p, initialWork: w, origin })
          }
          onInspect={inspect}
        />
        <Messages />
        <Safety />
        <Closing />
      </main>
      <SiteFooter />
      {place && (
        <PlaceDialog
          place={place}
          onClose={() => setPlace(null)}
          motion={motionControl.motion}
        />
      )}
      {inspected && (
        <Dialog
          title={inspected.title}
          onClose={() => setCapture(null)}
          motion={motionControl.motion}
          origin={capture.origin}
          backLabel="Back to the page"
          className="capture-dialog capture-portrait"
        >
          <Media name={inspected.name} alt={inspected.title} />
          <p>{inspected.caption} Screen from the Rora app.</p>
          <p>
            <a
              className="text-link"
              href={imageUrl(inspected.name)}
              target="_blank"
              rel="noreferrer"
            >
              Open the full-size image ↗
            </a>
          </p>
        </Dialog>
      )}
    </div>
  );
}

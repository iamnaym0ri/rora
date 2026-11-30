import { useRef, useState } from "react";
import Opening, { Header } from "./components/experience/Opening.jsx";
import Places, { PlaceDialog } from "./components/experience/Places.jsx";
import { Dialog, Media } from "./components/experience/Primitives.jsx";
import MakeSpace from "./components/experience/MakeSpace.jsx";
import Connected from "./components/experience/Connected.jsx";
import Aesthetic from "./components/experience/Aesthetic.jsx";
import Closing from "./components/experience/Closing.jsx";
import usePageMotion from "./hooks/usePageMotion.js";
const CAPTURES = {
  studio: {
    name: "studio",
    title: "Rora’s Design Studio",
    caption: "The actual owner editor over a Reader Verse · Product capture",
  },
  overview: {
    name: "overview",
    title: "Your Overview on Main",
    caption:
      "Your contextual profiles and Verse entry points · Product capture",
  },
  explore: {
    name: "explore",
    title: "Aesthetic Verse · Explore",
    caption: "Rora-made beta · A seeded visual library · Product capture",
  },
  aesthetics: {
    name: "aesthetics",
    title: "Inside the Aesthetic Verse",
    caption: "Rora-made beta Verse · Real product capture",
  },
  reader: {
    name: "reader",
    title: "Quiet Machines · Reader",
    caption: "A real Reader archive · Product capture",
  },
  main: {
    name: "main",
    title: "Your places, together on Main",
    caption:
      "Main-native posts and content from the Verses you join · Product capture",
  },
  profile: {
    name: "phone-profile",
    title: "Aesthetic Verse · Your profile",
    caption:
      "A contextual profile in Rora’s beta Aesthetic Verse · Product capture",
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
      <a className="skip-link" href="#places">
        Skip to the examples
      </a>
      <Header motionControl={motionControl} />
      <main>
        <Opening onInspect={inspect} />
        <Places onEnter={(p, origin) => setPlace({ ...p, origin })} />
        <MakeSpace motion={motionControl.motion} onInspect={inspect} />
        <Connected
          motion={motionControl.motion}
          onEnter={(p, w, origin) =>
            setPlace({ ...p, initialWork: w, origin })
          }
          onInspect={inspect}
        />
        <Aesthetic motion={motionControl.motion} onInspect={inspect} />
        <Closing />
      </main>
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
          className="capture-dialog"
        >
          <Media name={inspected.name} alt={inspected.title} />
          <p>{inspected.caption}</p>
          <p>
            <a
              className="text-link"
              href={`${import.meta.env.BASE_URL}images/${inspected.name}.webp`}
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

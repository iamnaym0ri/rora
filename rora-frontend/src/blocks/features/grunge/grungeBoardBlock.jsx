import { useVerse } from "../../../verseContext.js";

export default function GrungeBoardBlock({ variant = "compact" }) {
  const { emitIntent } = useVerse();

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "GrungeBoardBlock", payload, meta });
  };

  return (
    <div className={`grunge-board ${variant}`}>
      <h3>Grunge Board</h3>
      <p>Albums • Bands • Raw takes</p>
      <button type="button" onClick={() => handleIntent("OPEN_GRUNGE_BOARD", { variant })}>
        Enter
      </button>
    </div>
  );
}

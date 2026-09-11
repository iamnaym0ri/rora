// Real Reader preview module — the topic rail.

import { RdRail, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.topic_rail.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, padding: view.narrow ? 12 : 20 }}>
      <RdRail view={view} state={state} />
    </div>
  );
}

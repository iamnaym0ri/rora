// Real Reader preview module — the top mast / official Verse identity.

import { RdMast, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.top_mast.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, overflow: "hidden" }}>
      <RdMast view={view} state={state} />
    </div>
  );
}

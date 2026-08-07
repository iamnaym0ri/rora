// Real Reader preview module — the featured work card. It has no coordinate of
// its own; it inherits the work-title face and the shell's background roles,
// which is exactly what the specimen shows.

import { RdFeatured, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.featured_work.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, padding: view.narrow ? 12 : 20 }}>
      <RdFeatured view={view} state={state} />
    </div>
  );
}

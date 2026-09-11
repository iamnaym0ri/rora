// Real Reader preview module — the optional per-work discussion surface.
// All names and text are deterministic synthetic fixtures; no member data or
// discussion transport is available to the preview runtime.

import { RdDiscussion, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.discussion.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, padding: view.narrow ? 12 : 20 }}>
      <RdDiscussion view={view} state={state} />
    </div>
  );
}

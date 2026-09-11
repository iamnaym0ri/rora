// Real Reader preview module — the archive display identity. The specimen
// renders the mast above it because the size relationship between the official
// Verse title and the archive display name is the whole point of this surface:
// a preview that showed the archive name alone could not prove the cap.

import { RdIdentity, RdMast, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.archive_identity.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, overflow: "hidden" }}>
      <RdMast view={view} state={state} />
      <div style={{ padding: view.narrow ? "14px 12px" : "20px 22px" }}>
        <RdIdentity view={view} state={state} />
      </div>
    </div>
  );
}

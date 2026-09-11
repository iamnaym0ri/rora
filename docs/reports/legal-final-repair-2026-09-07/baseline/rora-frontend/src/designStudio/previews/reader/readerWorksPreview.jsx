// Real Reader preview module — the Works index and its title specimen.

import { RdWorks, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.works.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, padding: view.narrow ? 12 : 20, color: view.chrome.tx }}>
      <RdWorks view={view} state={state} />
    </div>
  );
}

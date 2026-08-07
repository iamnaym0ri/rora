// Real Reader preview module — the curator summary card.
//
// Fixture-only and synthetic-identity-only: the specimen name and biography are
// invented in `readerPreviewPrimitives.jsx` and no production curator, member
// or subaccount is ever read here.

import { RdCurator, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.curator_card.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div style={{ background: view.bg, borderRadius: 12, padding: view.narrow ? 12 : 20 }}>
      <RdCurator view={view} state={state} />
    </div>
  );
}

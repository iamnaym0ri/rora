// Variant Layer — Design Studio DS-R5 — real Channel Hub composition preview.
// The whole-composition specimen used by the preset browser and the comparison
// matrix. Identical safe content in every preset and every frame, so a
// comparison reflects styling and never content drift.

import { readSurfaces, ChComposition } from "./channelHubPreviewPrimitives.jsx";

export const loaderKey = "loader.channelHub.compositionPreview.v1";

export function Preview({ surfaces, state, frame }) {
  return <ChComposition view={readSurfaces(surfaces, frame)} state={state} />;
}

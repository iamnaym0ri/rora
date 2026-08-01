// Variant Layer — Design Studio DS-R5 — real Channel Hub preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic public-safe specimen from a safe view
// model. It reaches no transport, no account model and no Command handler.

import { readSurfaces, ChIsland } from "./channelHubPreviewPrimitives.jsx";

export const loaderKey = "loader.channelHub.preview.context_pane.v1";

export function Preview({ surfaces, state, frame }) {
  return <ChIsland view={readSurfaces(surfaces, frame)} state={state} />;
}

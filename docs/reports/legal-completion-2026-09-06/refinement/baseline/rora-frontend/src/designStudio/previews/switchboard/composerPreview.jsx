// Variant Layer — Design Studio DS-R3 — recipe-owned preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic specimen from a safe view model.

import { SbComposer } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.preview.composer.v1";

export function Preview({ surfaces, state }) {
  return <SbComposer surfaces={surfaces} state={state} />;
}

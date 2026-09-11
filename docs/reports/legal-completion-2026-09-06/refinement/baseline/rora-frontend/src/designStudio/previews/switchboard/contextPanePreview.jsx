// Variant Layer — Design Studio DS-R3 — recipe-owned preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic specimen from a safe view model.

import { SbContextPane } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.preview.context_pane.v1";

export function Preview({ surfaces, content, state }) {
  return <SbContextPane surfaces={surfaces} content={content} state={state} />;
}

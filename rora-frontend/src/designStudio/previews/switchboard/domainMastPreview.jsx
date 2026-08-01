// Variant Layer — Design Studio DS-R3 — recipe-owned preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic specimen from a safe view model.

import { SbMast } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.preview.domain_mast.v1";

export function Preview({ surfaces, content }) {
  return <SbMast surfaces={surfaces} content={content} />;
}

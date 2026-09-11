// Variant Layer — Design Studio DS-R3 — recipe-owned preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic specimen from a safe view model.

import { SbComposition } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.compositionPreview.v1";

export function Preview({ surfaces, content, frame }) {
  return <SbComposition surfaces={surfaces} content={content} mini={frame === "phone_320"} />;
}

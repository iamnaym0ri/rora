// Variant Layer — Design Studio DS-R3 — recipe-owned preview module.
// Addressed only through the preview registry's literal loader map. It exports
// its own loader key so the registry can verify it received the module it asked
// for, and it renders a deterministic specimen from a safe view model.

import { SbFloor } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.preview.floor.v1";

export function Preview({ surfaces, content, state, frame }) {
  return <SbFloor surfaces={surfaces} content={content} state={state} compact={frame === "phone_390" || frame === "phone_320"} />;
}

// Variant Layer — Design Studio DS-R3 — registry control module.
// One module per exact control family key, so the registry can verify it loaded
// the module it asked for and one requested control pulls one chunk.

export { FontWeightControl as Control } from "../typographyControls.jsx";

export const loaderKey = "loader.typography.weight.v1";

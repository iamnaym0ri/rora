// Variant Layer — Design Studio DS-R3 — inheritance/reset family.
//
// This family emits deletions only — it has no editor of its own. Reset lives
// as row furniture next to whichever control owns the value, so this module
// renders nothing and exists to keep the registry family addressable.

export const loaderKey = "loader.inherit.reset.v1";

export function Control() {
  return null;
}

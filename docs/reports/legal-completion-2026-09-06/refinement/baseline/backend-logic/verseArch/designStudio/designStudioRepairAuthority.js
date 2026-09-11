// Variant Layer — Design Studio — the colour-repair authority, at the boundary.
//
// `core/logic/colorRepair.mjs` is foundation. Nothing outside
// `verseArch/designStudio/` may import it directly — `designStudioRegistryIsolation`
// asserts that, and the assertion is load-bearing: the foundation is mirrored
// byte-for-byte into the browser bundle, so every import of it is a decision
// about what ships to a client.
//
// The translation layer legitimately needs the repair arithmetic: on a blocking
// contrast diagnostic a generating model has nobody to ask, so the resolver
// walks the failing foreground to the floor the contract already demands. That
// need does not justify reaching past the boundary. This module IS the boundary
// — a pure re-export, no database, no request, no state — so the dependency is
// declared in one place and stays visible.
//
// It deliberately exposes only the two pure functions the resolver uses.
// `nearestPassingShade`, `worstContrast`, `mixToward` and the gradient-segment
// finder stay inside the foundation, where the Studio's own UI consumes them.

export {
  isHex6,
  repairSuggestions,
  REPAIR_ACTIONS,
} from "./core/logic/colorRepair.mjs";

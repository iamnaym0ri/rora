import ShowcaseHomeRailRoot from "../roots/ShowcaseHomeRailRoot.jsx";
import ShowcasePromenadeRoot from "../roots/ShowcasePromenadeRoot.jsx";
import ShowcaseCabinetRoot from "../roots/ShowcaseCabinetRoot.jsx";
import ShowcaseLayoutUnavailable from "./ShowcaseLayoutUnavailable.jsx";
import { SHOWCASE_LAYOUT } from "./showcaseLayoutCatalog.js";

const ROOTS = new Map([
  [SHOWCASE_LAYOUT.HOME_RAIL, ShowcaseHomeRailRoot],
  [SHOWCASE_LAYOUT.PROMENADE, ShowcasePromenadeRoot],
  [SHOWCASE_LAYOUT.CABINET, ShowcaseCabinetRoot],
]);

export function resolveShowcaseLayoutRoot(layoutId) {
  return ROOTS.get(layoutId) || ShowcaseLayoutUnavailable;
}

// Roots that place the onboarding surface themselves. The host keeps ownership
// of setup TRUTH (tasks, completion, dismissal, task intents) either way; this
// only decides who positions it. Canonical Home Rail keeps the host-positioned
// `.sw-hang` bubble, whose fixed top-left coordinate is reserved for by
// `.sw[data-hang="true"] .sw-pad` — a selector no other root renders, which is
// why an unplaced bubble lands on top of an alternative root's identity.
const LAYOUT_OWNED_SETUP = new Set([SHOWCASE_LAYOUT.PROMENADE, SHOWCASE_LAYOUT.CABINET]);

export function showcaseLayoutOwnsSetup(layoutId) {
  return LAYOUT_OWNED_SETUP.has(layoutId);
}

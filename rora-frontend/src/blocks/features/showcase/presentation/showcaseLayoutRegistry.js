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

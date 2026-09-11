// Variant Layer — Design Studio DS-R3 — literal control loader map.
//
// Same rule as the preview map: every specifier is a repository-owned string
// literal, contracts supply keys and never paths, an unmapped key resolves to
// null, and construction imports nothing. Selecting one property loads exactly
// the control family that property declared.

const STUDIO_CONTROL_LOADERS = Object.freeze({
  "loader.boolean.toggle.v1": () => import("../controls/modules/boolean.toggle.v1.jsx"),
  "loader.color.palette.v1": () => import("../controls/modules/color.palette.v1.jsx"),
  "loader.color.solid.v1": () => import("../controls/modules/color.solid.v1.jsx"),
  "loader.enum.segmented.v1": () => import("../controls/modules/enum.segmented.v1.jsx"),
  "loader.enum.select.v1": () => import("../controls/modules/enum.select.v1.jsx"),
  "loader.inherit.reset.v1": () => import("../controls/modules/inherit.reset.v1.jsx"),
  "loader.length.range.v1": () => import("../controls/modules/length.range.v1.jsx"),
  "loader.number.range.v1": () => import("../controls/modules/number.range.v1.jsx"),
  "loader.paint.surface.v1": () => import("../controls/modules/paint.surface.v1.jsx"),
  "loader.radius.range.v1": () => import("../controls/modules/radius.range.v1.jsx"),
  "loader.resource.image.v1": () => import("../controls/modules/resource.image.v1.jsx"),
  "loader.shadow.preset.v1": () => import("../controls/modules/shadow.preset.v1.jsx"),
  "loader.spacing.range.v1": () => import("../controls/modules/spacing.range.v1.jsx"),
  "loader.typography.family.v1": () => import("../controls/modules/typography.family.v1.jsx"),
  "loader.typography.weight.v1": () => import("../controls/modules/typography.weight.v1.jsx"),
});

export function createStudioControlLoaderMap() {
  const invocations = [];
  return Object.freeze({
    listKeys() {
      return Object.freeze(Object.keys(STUDIO_CONTROL_LOADERS).sort());
    },
    get(loaderKey) {
      const loader = STUDIO_CONTROL_LOADERS[loaderKey];
      if (typeof loader !== "function") return null;
      return () => {
        invocations.push(loaderKey);
        return loader();
      };
    },
    invocations() {
      return Object.freeze([...invocations]);
    },
  });
}

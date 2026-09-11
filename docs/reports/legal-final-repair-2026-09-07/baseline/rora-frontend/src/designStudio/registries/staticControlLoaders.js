// Dormant DS-R2 literal loader proof. Production eligibility returns no probe
// loaders. These dynamic imports are reachable only when a test explicitly
// requests includeTestProbes; no current production entrypoint imports this
// module.

const TEST_PROBE_LOADERS = Object.freeze({
  "loader.boolean.toggle.v1": () => import("../__fixtures__/controls/booleanToggleProbe.mjs"),
  "loader.color.palette.v1": () => import("../__fixtures__/controls/colorPaletteProbe.mjs"),
  "loader.color.solid.v1": () => import("../__fixtures__/controls/colorSolidProbe.mjs"),
  "loader.enum.segmented.v1": () => import("../__fixtures__/controls/enumSegmentedProbe.mjs"),
  "loader.enum.select.v1": () => import("../__fixtures__/controls/enumSelectProbe.mjs"),
  "loader.inherit.reset.v1": () => import("../__fixtures__/controls/inheritResetProbe.mjs"),
  "loader.length.range.v1": () => import("../__fixtures__/controls/lengthRangeProbe.mjs"),
  "loader.number.range.v1": () => import("../__fixtures__/controls/numberRangeProbe.mjs"),
  "loader.paint.surface.v1": () => import("../__fixtures__/controls/paintSurfaceProbe.mjs"),
  "loader.radius.range.v1": () => import("../__fixtures__/controls/radiusRangeProbe.mjs"),
  "loader.resource.image.v1": () => import("../__fixtures__/controls/resourceImageProbe.mjs"),
  "loader.shadow.preset.v1": () => import("../__fixtures__/controls/shadowPresetProbe.mjs"),
  "loader.spacing.range.v1": () => import("../__fixtures__/controls/spacingRangeProbe.mjs"),
  "loader.typography.family.v1": () => import("../__fixtures__/controls/typographyFamilyProbe.mjs"),
  "loader.typography.weight.v1": () => import("../__fixtures__/controls/typographyWeightProbe.mjs"),
});

export function createStaticControlLoaderMap({ includeTestProbes = false } = {}) {
  const loaders = includeTestProbes ? TEST_PROBE_LOADERS : Object.freeze({});
  return Object.freeze({
    listKeys() {
      return Object.freeze(Object.keys(loaders).sort());
    },
    get(loaderKey) {
      return loaders[loaderKey] || null;
    },
  });
}


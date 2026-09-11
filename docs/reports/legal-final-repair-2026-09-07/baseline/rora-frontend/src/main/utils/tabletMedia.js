function buildTabletLikeMediaQuery(rangeQuery) {
  const range = String(rangeQuery || "").trim();
  if (!range) return "";

  // Real iPads can expose desktop-class primary pointer/hover values while still
  // reporting coarse touch input through the any-* media features.
  return [
    `${range} and (pointer: coarse)`,
    `${range} and (hover: none)`,
    `${range} and (any-pointer: coarse)`,
    `${range} and (any-hover: none)`,
  ].join(", ");
}

const MAIN_TABLET_RANGE = "(min-width: 600px) and (max-width: 1399px)";

const MAIN_TABLET_MEDIA_QUERY = buildTabletLikeMediaQuery(MAIN_TABLET_RANGE);

export {
  MAIN_TABLET_MEDIA_QUERY,
  buildTabletLikeMediaQuery,
};

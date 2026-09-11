export function visibleMetricRows(rows, fieldForRow = () => "value") {
  return (Array.isArray(rows) ? rows : []).filter((row) => (
    row?.values?.[fieldForRow(row)]?.state !== "not_applicable"
  ));
}

// A breakdown is structural, so it exists only when the telemetry contract
// declares its dimension. Rows alone cannot invent a surface: they are merely
// the values rendered inside a declared one.
export function declaredMetricBreakdowns(dimensions, rows) {
  const declared = (Array.isArray(dimensions) ? dimensions : []).filter((dimension) => (
    typeof dimension?.key === "string" && dimension.key.length > 0
  ));
  const candidates = Array.isArray(rows) ? rows : [];

  return declared.map((dimension) => ({
    dimension,
    rows: visibleMetricRows(candidates.filter((row) => (
      row?.sliced === true && row?.coordinate?.kind === dimension.key
    ))),
  }));
}

// Use the widest column count that divides the cards evenly. A prime count
// wider than the preferred maximum stays on one internally scrollable row;
// an incomplete final row is never produced.
export function completeMetricGridColumns(count, preferredMaximum = 7) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (total <= 1) return 1;
  if (total <= preferredMaximum) return total;
  for (let columns = preferredMaximum; columns >= 2; columns -= 1) {
    if (total % columns === 0) return columns;
  }
  return total;
}

export function metricGridStyle(count, preferredMaximum = 7) {
  const columns = completeMetricGridColumns(count, preferredMaximum);
  return {
    "--cmd-grid-columns": columns,
    "--cmd-grid-min": columns > preferredMaximum ? "112px" : "0px",
  };
}

// A deliberately small inline SVG series. The portal has no chart dependency and
// this does not add one: for "is spend climbing, and where does it sit", a
// sparkline plus the numbers answers it, and a charting library would be more
// bytes than the screen it serves.

export default function CostSeries({ points = [], format = (v) => v, label = "series" }) {
  const values = points.map((p) => Number(p.value) || 0);
  if (!values.length) return <p className="muted">No data in this range.</p>;

  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const W = 100;
  const H = 28;
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  const coords = values.map((v, i) => [
    values.length > 1 ? i * step : W / 2,
    H - ((v - min) / span) * H,
  ]);
  const line = coords.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${line} L${coords.at(-1)[0].toFixed(2)},${H} L${coords[0][0].toFixed(2)},${H} Z`;

  return (
    <div className="cost-series">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
           aria-label={`${label}: ${values.length} buckets, peak ${format(max)}`}>
        <path className="cost-series__area" d={area} />
        <path className="cost-series__line" d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="cost-series__scale">
        <span>{points[0]?.label ?? ""}</span>
        <span className="cost-series__peak">peak {format(max)}</span>
        <span>{points.at(-1)?.label ?? ""}</span>
      </div>
    </div>
  );
}

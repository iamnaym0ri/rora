import { useId, useMemo, useState } from "react";

// A TIME SERIES — ordered, continuous, and honest about its gaps.
//
// R3 removed the portal's only chart because its one caller fed unordered model
// names into a line, and a line between two names asserts a trend that cannot
// exist. Days are the opposite case: they are ordered, evenly spaced and
// continuous, so a line between two of them means exactly what it looks like.
//
// The thing this has to get right, and the reason it is not a sparkline:
//
//   A DAY NOBODY MEASURED IS NOT A DAY WITH A VALUE OF ZERO. The audience
//   record has real gaps — days before the job started, days it did not run,
//   and every past day for the activity metrics, which the session store
//   cannot answer for retrospectively. Drawing those at zero would put a trough
//   in a growth chart that describes an outage, and somebody would read it as a
//   product problem.
//
//   So a gap BREAKS the line. The path is drawn in segments, missing days are
//   shaded, and the legend says how many there are. A reader can see the
//   difference between "nobody signed up" and "nobody measured".
//
// No charting library: this is a polyline with an axis, and a dependency would
// be more bytes than the screen it serves.

const PAD = { top: 12, right: 8, bottom: 22, left: 44 };

function niceCeiling(value) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const scaled = value / magnitude;
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return step * magnitude;
}

function shortDay(day) {
  // `2026-09-07` -> `7 Sep`. Parsed as UTC so the label cannot drift a day in a
  // negative-offset timezone, which is exactly how an off-by-one appears in a
  // daily chart and is then blamed on the data.
  const date = new Date(`${day}T00:00:00.000Z`);
  return `${date.getUTCDate()} ${date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
}

/**
 * @param {object[]} series  entries of `{ day, recorded, [metric]: number|null }`
 * @param {object[]} lines   `{ key, label, tone }` — one per metric to draw
 */
export default function TimeSeriesChart({
  series = [],
  lines = [],
  height = 200,
  valueLabel = "",
  format = (value) => value.toLocaleString(),
  emptyLabel = "Nothing has been recorded for this period yet.",
  // A bucket other than a day (2.2.19z Uptime draws hours): the word used in the captions and the x-axis label. The
  // defaults keep every existing chart exactly as it was.
  unit = "day",
  labelOf = shortDay,
}) {
  const titleId = useId();
  const [hover, setHover] = useState(null);

  const model = useMemo(() => {
    const width = 640;
    const plotWidth = width - PAD.left - PAD.right;
    const plotHeight = height - PAD.top - PAD.bottom;

    const values = series.flatMap((entry) =>
      lines.map((line) => entry[line.key]).filter((value) => typeof value === "number"));
    const max = niceCeiling(values.length ? Math.max(...values, 1) : 1);

    const x = (index) => (series.length <= 1
      ? PAD.left + plotWidth / 2
      : PAD.left + (index / (series.length - 1)) * plotWidth);
    const y = (value) => PAD.top + plotHeight - (value / max) * plotHeight;

    // Segments, not one path. A `null` ends the current segment, so a gap is a
    // visible break rather than a straight line drawn through days nobody
    // measured.
    const paths = lines.map((line) => {
      const segments = [];
      let current = [];
      series.forEach((entry, index) => {
        const value = entry[line.key];
        if (typeof value === "number") current.push([x(index), y(value)]);
        else if (current.length) { segments.push(current); current = []; }
      });
      if (current.length) segments.push(current);

      return {
        ...line,
        // A lone measured day between two gaps has no line to draw, so it is
        // marked as a point instead of vanishing.
        dots: segments.filter((segment) => segment.length === 1).map((segment) => segment[0]),
        d: segments
          .filter((segment) => segment.length > 1)
          .map((segment) => segment.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" "))
          .join(" "),
      };
    });

    const gaps = [];
    let gapStart = null;
    series.forEach((entry, index) => {
      const measured = lines.some((line) => typeof entry[line.key] === "number");
      if (!measured && gapStart === null) gapStart = index;
      if (measured && gapStart !== null) { gaps.push([gapStart, index - 1]); gapStart = null; }
    });
    if (gapStart !== null) gaps.push([gapStart, series.length - 1]);

    // Days with NO measured value for any line this chart draws. Not the same
    // as days with no stored row: on the activity charts most gaps are days
    // that WERE recorded but whose activity was never measurable, and the
    // legend said "3 days not recorded" beside seventeen shaded ones.
    const unmeasuredDays = series.filter((entry) =>
      !lines.some((line) => typeof entry[line.key] === "number")).length;

    return { width, plotWidth, plotHeight, max, x, y, paths, gaps, measured: values.length, unmeasuredDays };
  }, [series, lines, height]);

  if (!series.length) return <p className="muted">{emptyLabel}</p>;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => Math.round(model.max * fraction));
  const labelEvery = Math.max(1, Math.ceil(series.length / 7));
  const missingDays = model.unmeasuredDays;
  // A day can be missing for two different reasons, and the legend names the
  // one that actually applies here rather than the one that is easier to say.
  const unrecordedDays = series.filter((entry) => !entry.recorded).length;
  const gapReason = unrecordedDays === missingDays
    ? "not recorded"
    : unrecordedDays === 0
      ? "not measured"
      : "without a value";
  const hovered = hover !== null ? series[hover] : null;

  return (
    <figure className="timeseries">
      <svg
        viewBox={`0 0 ${model.width} ${height}`}
        className="timeseries__svg"
        role="img"
        aria-labelledby={titleId}
        onMouseLeave={() => setHover(null)}
      >
        <title id={titleId}>
          {lines.map((line) => line.label).join(", ")} by {unit}, {series[0].day} to {series.at(-1).day}
          {missingDays ? `. ${missingDays} ${unit}${missingDays === 1 ? "" : "s"} ${gapReason}.` : ""}
        </title>

        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="timeseries__gridline"
              x1={PAD.left} x2={model.width - PAD.right}
              y1={model.y(tick)} y2={model.y(tick)}
            />
            <text className="timeseries__axis" x={PAD.left - 6} y={model.y(tick) + 3} textAnchor="end">
              {tick.toLocaleString()}
            </text>
          </g>
        ))}

        {/* Unmeasured stretches are SHADED, so a flat region reads as absence
            of data rather than as an absence of users. */}
        {model.gaps.map(([from, to]) => (
          <rect
            key={`gap-${from}`}
            className="timeseries__gap"
            x={model.x(from) - (from === to ? 2 : 0)}
            y={PAD.top}
            width={Math.max(4, model.x(to) - model.x(from))}
            height={model.plotHeight}
          />
        ))}

        {model.paths.map((line) => (
          <g key={line.key}>
            {line.d ? <path className={`timeseries__line timeseries__line--${line.tone}`} d={line.d} vectorEffect="non-scaling-stroke" /> : null}
            {line.dots.map(([cx, cy]) => (
              <circle key={`${line.key}-${cx}`} className={`timeseries__dot timeseries__dot--${line.tone}`} cx={cx} cy={cy} r="2.5" />
            ))}
          </g>
        ))}

        {series.map((entry, index) => (
          index % labelEvery === 0 || index === series.length - 1 ? (
            <text
              key={entry.day}
              className="timeseries__axis"
              x={model.x(index)}
              y={height - 6}
              textAnchor={index === 0 ? "start" : index === series.length - 1 ? "end" : "middle"}
            >
              {labelOf(entry.day)}
            </text>
          ) : null
        ))}

        {hovered ? (
          <line
            className="timeseries__cursor"
            x1={model.x(hover)} x2={model.x(hover)}
            y1={PAD.top} y2={PAD.top + model.plotHeight}
          />
        ) : null}

        {/* One invisible hit area per day. Keeps the pointer target usable at
            30+ points without widening the drawn line. */}
        {series.map((entry, index) => (
          <rect
            key={`hit-${entry.day}`}
            x={model.x(index) - model.plotWidth / Math.max(1, series.length * 2)}
            y={PAD.top}
            width={Math.max(6, model.plotWidth / Math.max(1, series.length))}
            height={model.plotHeight}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
          />
        ))}
      </svg>

      <figcaption className="timeseries__caption">
        <div className="timeseries__legend">
          {lines.map((line) => (
            <span key={line.key} className="timeseries__key">
              <span className={`timeseries__swatch timeseries__swatch--${line.tone}`} aria-hidden="true" />
              {line.label}
            </span>
          ))}
          {missingDays ? (
            <span className="timeseries__key timeseries__key--gap">
              <span className="timeseries__swatch timeseries__swatch--gap" aria-hidden="true" />
              {missingDays} {unit}{missingDays === 1 ? "" : "s"} {gapReason}
            </span>
          ) : null}
        </div>

        {/* The readout is the accessible value view as well as the hover one:
            a chart nobody can read the numbers out of is a picture. */}
        <div className="timeseries__readout" role="status">
          {hovered ? (
            <>
              <strong>{labelOf(hovered.day)}</strong>
              {lines.map((line) => (
                <span key={line.key} className="timeseries__readout-item">
                  {line.label}{" "}
                  {typeof hovered[line.key] === "number"
                    ? <strong>{format(hovered[line.key])}</strong>
                    : <em className="timeseries__unmeasured">not measured</em>}
                </span>
              ))}
            </>
          ) : (
            <span className="muted">
              {model.measured
                ? `Hover a ${unit} for its figures.${valueLabel ? ` Values are ${valueLabel}.` : ""}`
                : `No ${unit} in this range has a measured value.`}
            </span>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

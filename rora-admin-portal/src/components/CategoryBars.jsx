/**
 * A distribution over NAMED, UNORDERED categories.
 *
 * R3 / F-30 + F-31. Two defects share one cause: the portal had exactly one
 * chart primitive and it was a time series.
 *
 *   F-31 — Intelligence Economics fed `byWorkloadProviderModel` into a
 *   line-and-area sparkline, so the portal drew a continuous line between
 *   `claude-sonnet-5` and `gpt-5.5-mini`. A line asserts that the space between
 *   two points means something. Between two model names it does not, and the
 *   slope between them is a claim about a trend that cannot exist.
 *
 *   F-30 — Transparency received `by_reason_code` with seven named counts and
 *   rendered "REASONS TRACKED: 7". It reported the CARDINALITY of the object
 *   and discarded the distribution, which is the only thing on that report a
 *   reader is actually trying to see.
 *
 * Bars are the right primitive for both: length is the quantity, the gap
 * between bars asserts nothing, and the category keeps its name next to its
 * number. There is still no chart dependency — this is an ordered list with a
 * width, which is what a bar chart is.
 *
 * Sorted by value descending by default, because "which is largest" is the
 * question a distribution is read for. Pass `sort="none"` to keep the caller's
 * order when the categories carry a meaning of their own (severity, tiers).
 *
 * An UNKNOWN value is rendered as unknown, never as a zero-length bar, and it
 * is excluded from the total rather than counted as nothing.
 */
export default function CategoryBars({
  entries = [],
  format = (value) => String(value),
  sort = "value",
  max: maxEntries = 0,
  emptyLabel = "No data in this range.",
  label,
  tone = "accent",
}) {
  const normalized = entries
    .map((entry) => {
      const raw = entry.value;
      const known = typeof raw === "number" && Number.isFinite(raw);
      return { key: entry.key ?? entry.label, label: entry.label, value: known ? raw : null, known, hint: entry.hint };
    })
    .filter((entry) => entry.label !== undefined && entry.label !== null);

  if (!normalized.length) return <p className="muted">{emptyLabel}</p>;

  const ordered = sort === "value"
    ? [...normalized].sort((left, right) => (right.value ?? -1) - (left.value ?? -1))
    : normalized;

  const shown = maxEntries > 0 ? ordered.slice(0, maxEntries) : ordered;
  const hidden = ordered.length - shown.length;

  const known = ordered.filter((entry) => entry.known);
  const peak = known.length ? Math.max(...known.map((entry) => entry.value)) : 0;
  const total = known.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <div className="category-bars" role="group" aria-label={label}>
      <ol className="category-bars__list">
        {shown.map((entry) => {
          // Scaled against the PEAK, not the total: the comparison a reader
          // makes across bars is "how does this one compare to the biggest".
          const width = entry.known && peak > 0 ? (entry.value / peak) * 100 : 0;
          const share = entry.known && total > 0 ? (entry.value / total) * 100 : null;

          return (
            <li key={entry.key} className="category-bars__item">
              <span className="category-bars__label" title={entry.label}>{entry.label}</span>
              <span className="category-bars__track" aria-hidden="true">
                <span
                  className={`category-bars__fill category-bars__fill--${tone}`}
                  style={{ width: `${entry.known && entry.value > 0 ? Math.max(width, 1.5) : 0}%` }}
                />
              </span>
              <span className={`category-bars__value${entry.known ? "" : " category-bars__value--unknown"}`}>
                {entry.known ? format(entry.value) : "unavailable"}
              </span>
              <span className="category-bars__share">
                {share === null ? "" : `${share < 1 && share > 0 ? "<1" : Math.round(share)}%`}
              </span>
              {entry.hint ? <span className="category-bars__hint">{entry.hint}</span> : null}
            </li>
          );
        })}
      </ol>
      {hidden > 0 ? (
        <p className="category-bars__more">
          {hidden} smaller {hidden === 1 ? "category" : "categories"} not shown.
        </p>
      ) : null}
    </div>
  );
}

/** Turn a `{ name: count }` aggregate into the entry shape, with a label formatter. */
export function entriesFromCounts(counts, formatLabel = (key) => key) {
  return Object.entries(counts || {}).map(([key, value]) => ({
    key,
    label: formatLabel(key),
    value: typeof value === "number" && Number.isFinite(value) ? value : null,
  }));
}

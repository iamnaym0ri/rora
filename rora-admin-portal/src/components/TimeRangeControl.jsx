// The portal had no time-range control; PerformanceScreen has two ad-hoc date
// inputs local to itself. Economics needs one on every view, so it is a
// component rather than a fourth copy.

const RANGES = [
  { hours: 24, label: "24h" },
  { hours: 168, label: "7d" },
  { hours: 720, label: "30d" },
];

export default function TimeRangeControl({ hours, onChange, disabled = false }) {
  return (
    <div className="time-range" role="group" aria-label="Time range">
      {RANGES.map((range) => (
        <button
          key={range.hours}
          type="button"
          className={`time-range__option${hours === range.hours ? " is-active" : ""}`}
          aria-pressed={hours === range.hours}
          disabled={disabled}
          onClick={() => onChange(range.hours)}
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}

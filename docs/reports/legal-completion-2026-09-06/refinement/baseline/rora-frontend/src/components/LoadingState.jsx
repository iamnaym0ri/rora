import "./LoadingState.css";

export default function LoadingState({
  label = "Loading",
  fullScreen = false,
  compact = false,
  className = "",
}) {
  const classes = [
    "rora-loading-state",
    fullScreen ? "rora-loading-state--full" : "",
    compact ? "rora-loading-state--compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} role="status" aria-live="polite" aria-label={label}>
      <span className="rora-loading-state__spinner" aria-hidden="true" />
      <span className="rora-loading-state__label">{label}</span>
    </div>
  );
}

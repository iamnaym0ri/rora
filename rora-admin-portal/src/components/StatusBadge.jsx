export default function StatusBadge({ tone = "neutral", mono = false, outlined = false, className = "", children }) {
  return (
    <span
      className={`status-badge status-badge--${tone}${mono ? " status-badge--mono" : ""}${outlined ? " status-badge--outlined" : ""}${className ? ` ${className}` : ""}`}
    >
      {children}
    </span>
  );
}

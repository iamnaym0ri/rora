export default function StatusBadge({ tone = "neutral", mono = false, children }) {
  return (
    <span className={`status-badge status-badge--${tone}${mono ? " status-badge--mono" : ""}`}>
      {children}
    </span>
  );
}

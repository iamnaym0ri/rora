import StatusBadge from "./StatusBadge.jsx";

// A spend figure that excludes unpriced calls, shown without saying so, is a
// wrong number. This is the "and here is what the number does not include"
// marker, and it is deliberately loud when anything is missing.

export default function AccountingBadge({ isComplete, unpriced = 0, indeterminate = 0, gaps = 0 }) {
  if (gaps > 0) {
    return <StatusBadge tone="danger">{gaps} accounting gap{gaps === 1 ? "" : "s"}</StatusBadge>;
  }
  if (isComplete && !unpriced && !indeterminate) {
    return <StatusBadge tone="accent">complete</StatusBadge>;
  }
  const parts = [];
  if (unpriced) parts.push(`${unpriced} unpriced`);
  if (indeterminate) parts.push(`${indeterminate} indeterminate`);
  return <StatusBadge tone="warning">floor — {parts.join(", ")}</StatusBadge>;
}

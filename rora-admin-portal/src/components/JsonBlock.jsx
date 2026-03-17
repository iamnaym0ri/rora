export default function JsonBlock({ value, emptyLabel = "No payload available." }) {
  if (!value || (typeof value === "object" && !Object.keys(value).length)) {
    return <div className="empty-state empty-state--compact">{emptyLabel}</div>;
  }

  return (
    <pre className="json-block">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

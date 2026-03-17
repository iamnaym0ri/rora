export default function AmbientBackdrop() {
  return (
    <div className="ambient-backdrop" aria-hidden="true">
      <div className="ambient-backdrop__frame" />
      <span className="ambient-backdrop__star ambient-backdrop__star--accent ambient-backdrop__star--one" />
      <span className="ambient-backdrop__star ambient-backdrop__star--soft ambient-backdrop__star--two" />
      <span className="ambient-backdrop__star ambient-backdrop__star--soft ambient-backdrop__star--three" />
      <span className="ambient-backdrop__star ambient-backdrop__star--accent ambient-backdrop__star--four" />
    </div>
  );
}

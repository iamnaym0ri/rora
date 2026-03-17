export default function LoadingScreen({ label = "Loading privileged workspace…" }) {
  return (
    <div className="loading-screen">
      <div className="loading-panel">
        <div className="loading-panel__pulse" />
        <p className="loading-panel__label">{label}</p>
      </div>
    </div>
  );
}

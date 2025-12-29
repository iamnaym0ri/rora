export default function TechPanelBlock({ variant = "compact" }) {
  return (
    <div className={`tech-panel ${variant}`}>
      <h3>Tech Panel</h3>
      <p>Projects • Tools • Ideas</p>
    </div>
  );
}

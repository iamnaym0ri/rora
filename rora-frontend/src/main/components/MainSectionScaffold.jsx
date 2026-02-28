import Contain from "../../MainComponents/Contain.jsx";
import "../mainStage.css";

export default function MainSectionScaffold({
  title,
  subtitle,
  status,
  tracks = [],
}) {
  return (
    <Contain classN="main-stage-shell" width="100%" height="100%">
      <div className="main-stage-panel">
        <div className="main-stage-head">
          <p className="main-stage-status">{status}</p>
          <h1 className="main-stage-title">{title}</h1>
          <p className="main-stage-subtitle">{subtitle}</p>
        </div>

        <div className="main-stage-track-grid">
          {tracks.map((track) => (
            <div className="main-stage-track-card" key={track.label}>
              <p className="main-stage-track-label">{track.label}</p>
              <p className="main-stage-track-value">{track.value}</p>
              {track.note && <p className="main-stage-track-note">{track.note}</p>}
            </div>
          ))}
        </div>
      </div>
    </Contain>
  );
}

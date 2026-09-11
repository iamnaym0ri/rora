import { useVerse } from "../../../verseContext.js";
import AestheticProfileBlock from "./AestheticProfile.jsx";
import { Back } from "../../../assets/svg.jsx";
import "../../../verse.css";

export default function AestheticTabletViewProfileBlock() {
  const { routeState, emitIntent } = useVerse();

  const targetSubAccId = routeState?.viewProfileSubAccId || null;

  const goBack = () => {
    emitIntent({ type: "CLOSE_VIEW_PROFILE" });
  };

  return (
    <section className="aest-tablet-section aest-tablet-section--viewProfile">
      <header className="aest-tablet-viewProfile-header">
        <span className="aest-tablet-viewProfile-title">Profile</span>
        <button
          type="button"
          className="aest-tablet-viewProfile-back"
          onClick={goBack}
          aria-label="Back to feed"
        >
          <Back size={20} />
        </button>
      </header>

      <div className="aest-tablet-viewProfile-body">
        <AestheticProfileBlock
          subAccId={targetSubAccId}
          ui={{
            showClose: false,
            showExpand: false,
            defaultTab: "posts",
            tabletSection: true,
            readOnly: true,
          }}
        />
      </div>
    </section>
  );
}

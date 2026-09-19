import { Bug, MessageSquareText, Signpost } from "lucide-react";
import { startTutorial } from "../tutorial/tutorialStore.js";
import { useMainSupport } from "./MainSupportContext.jsx";

export default function SupportQuickActionButtons({ onAfterAction = null }) {
  const { openBugReport, openFeedback } = useMainSupport();

  function run(action) {
    action();
    onAfterAction?.();
  }

  return (
    <>
      <button
        type="button"
        className="main-circle-btn"
        onClick={() => run(() => startTutorial())}
        aria-label="Take the tour"
        title="Take the tour"
      >
        <Signpost size={16} />
      </button>
      <button
        type="button"
        className="main-circle-btn"
        onClick={() => run(() => openFeedback())}
        aria-label="Send feedback"
        title="Send feedback"
      >
        <MessageSquareText size={16} />
      </button>
      <button
        type="button"
        className="main-circle-btn"
        onClick={() => run(() => openBugReport())}
        aria-label="Report a bug"
        title="Report a bug"
      >
        <Bug size={16} />
      </button>
    </>
  );
}

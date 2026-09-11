import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function BottomTabsBlock() {
  const { emitIntent } = useVerse();
  const tabs = [
    { key: "chat", label: "Chat", intent: null },
    { key: "photos", label: "Photos", intent: { type: "OPEN_DEFERRED_FEATURE", payload: { feature: "photos" } } },
    // SHEET ELIMINATION — see verseDrawerBlock: the panel's Members section
    // supersedes the read-only roster sheet.
    { key: "members", label: "Members", intent: { type: "OPEN_COMMAND_PANEL", payload: { initialSection: "members" } } },
    { key: "settings", label: "Settings", intent: { type: "OPEN_VERSE_SETTINGS", payload: {} } },
  ];
  return (
    <nav className="v-bottom-tabs" data-role="bottom-tabs" aria-label="Friend group tabs">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className="v-bottom-tab"
          data-active={tab.key === "chat" ? "true" : "false"}
          onClick={() => tab.intent && emitIntent({ ...tab.intent, from: "BottomTabsBlock" })}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

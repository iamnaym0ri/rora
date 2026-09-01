// Phase 1 — Aesthetic Verse phone topbar (blueprint §Phone shell + nav).
// Owner: Verse runtime (not Main).
// Renders the runtime-owned topbar slots called out in the blueprint:
//   - left: editorial title for the active tab
//   - right cluster: search trigger, activity bell (unread badge later),
//     and exit (red ✕ matching the desktop Aesthetic chrome).
// No data fetching in Phase 1; the search/activity affordances open the
// shell's placeholder bodies. Exit emits EXIT_VERSE through the verse
// context, the same intent the desktop topbar uses, so back-out behavior
// stays single-source.

import { Search, Bell, X } from "lucide-react";
import { useVerse } from "../../verseContext.js";

const TAB_TITLES = {
  feed: "Feed",
  explore: "Explore",
  compose: "Compose",
  messages: "Messages",
  you: "You",
  activity: "Activity",
};

export default function AestheticPhoneTopbar({
  activeTab,
  onOpenSearch,
  onOpenActivity,
  unreadActivity = 0,
  hiddenFromInteraction = false,
}) {
  const { emitIntent } = useVerse();
  const title = TAB_TITLES[activeTab] || "Aesthetic";
  const hasUnread = Number(unreadActivity) > 0;

  const handleExit = () => {
    if (typeof emitIntent === "function") {
      emitIntent({ type: "EXIT_VERSE", payload: {} });
    }
  };

  return (
    <header
      className="av-phone-topbar"
      data-role="topbar"
      data-active-tab={activeTab || "feed"}
      aria-hidden={hiddenFromInteraction ? "true" : undefined}
      inert={hiddenFromInteraction ? true : undefined}
    >
      <div className="av-phone-topbar__title-slot">
        <span className="av-phone-topbar__eyebrow" aria-hidden="true">
          ✦ Aesthetic
        </span>
        <h1 className="av-phone-topbar__title">{title}</h1>
      </div>

      <div className="av-phone-topbar__actions">
        <button
          type="button"
          className="av-phone-topbar__icon-btn"
          data-slot="search"
          aria-label="Search the Aesthetic verse"
          tabIndex={hiddenFromInteraction ? -1 : undefined}
          onClick={onOpenSearch}
        >
          {/* Phase 8A — strokeWidth lifted from 1.6 → 2.0 so the lucide
            * glyph reads from across a phone screen instead of dissolving
            * into the dark glass. Same change is mirrored on the bell and
            * the exit X. */}
          <Search size={20} strokeWidth={2} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="av-phone-topbar__icon-btn"
          data-slot="activity"
          aria-label="Open activity"
          aria-haspopup="dialog"
          tabIndex={hiddenFromInteraction ? -1 : undefined}
          onClick={onOpenActivity}
        >
          <Bell size={20} strokeWidth={2} aria-hidden="true" />
          {hasUnread ? (
            <span className="av-phone-topbar__badge" aria-label={`${unreadActivity} unread`}>
              {Number(unreadActivity) > 9 ? "9+" : unreadActivity}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          className="av-phone-topbar__icon-btn av-phone-topbar__icon-btn--exit"
          data-slot="exit"
          aria-label="Exit Aesthetic verse"
          tabIndex={hiddenFromInteraction ? -1 : undefined}
          onClick={handleExit}
        >
          <X size={20} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

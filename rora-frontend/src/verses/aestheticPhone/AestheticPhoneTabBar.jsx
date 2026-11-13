// Phase 1 — Aesthetic Verse phone bottom tab bar (blueprint §Phone shell + nav).
// Five destinations: Feed, Explore, Compose (elevated center), Messages, You.
// Owner: Verse runtime. No Main dock import.
//
// Tab switches replace the current verse route (no stacking). Compose is the
// elevated center action — in Phase 1 it activates an internal "compose"
// placeholder pane via onSelect; later phases will swap it for the real
// composer overlay.

import {
  Home,
  Compass,
  PlusSquare,
  MessageSquare,
  CircleUser,
} from "lucide-react";

const TABS = [
  { key: "feed", label: "Feed", Icon: Home },
  { key: "explore", label: "Explore", Icon: Compass },
  { key: "compose", label: "Compose", Icon: PlusSquare, elevated: true },
  { key: "messages", label: "Messages", Icon: MessageSquare },
  { key: "you", label: "You", Icon: CircleUser },
];

export default function AestheticPhoneTabBar({
  activeTab,
  onSelect,
  hidden = false,
  // Release 2.2.18 (owner item 17): "show number of message in the message icon below like in rora main".
  badges = {},
}) {
  const moveTabFocus = (event, index) => {
    let nextIndex = index;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    else return;

    event.preventDefault();
    const nextKey = TABS[nextIndex]?.key;
    event.currentTarget
      .closest("[role='tablist']")
      ?.querySelector(`[role="tab"][data-tab="${nextKey}"]`)
      ?.focus();
  };

  return (
    <nav
      className="av-phone-tabbar"
      data-role="tabbar"
      data-hidden={hidden ? "true" : "false"}
      aria-label="Aesthetic verse navigation"
      aria-hidden={hidden ? "true" : undefined}
      inert={hidden ? true : undefined}
    >
      <ul className="av-phone-tabbar__list" role="tablist">
        {TABS.map((tab, index) => {
          const TabIcon = tab.Icon;
          const isActive = activeTab === tab.key;
          const count = Math.max(0, Number(badges?.[tab.key] || 0) || 0);
          const badge = count > 99 ? "99+" : count > 0 ? String(count) : "";
          return (
            <li
              key={tab.key}
              className={[
                "av-phone-tabbar__item",
                tab.elevated ? "av-phone-tabbar__item--elevated" : "",
                isActive ? "is-active" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              role="presentation"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={badge ? `${tab.label}, ${count} unread` : tab.label}
                tabIndex={hidden || !isActive ? -1 : 0}
                className="av-phone-tabbar__btn"
                data-tab={tab.key}
                data-elevated={tab.elevated ? "true" : "false"}
                onClick={() => onSelect?.(tab.key)}
                onKeyDown={(event) => moveTabFocus(event, index)}
              >
                <span className="av-phone-tabbar__icon" aria-hidden="true">
                  <TabIcon
                    size={tab.elevated ? 24 : 22}
                    strokeWidth={isActive ? 2 : 1.6}
                  />
                  {badge ? <span className="av-phone-tabbar__badge" data-role="tabbar-badge">{badge}</span> : null}
                </span>
                <span className="av-phone-tabbar__label">{tab.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

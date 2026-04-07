import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function defaultIntentForItem(item) {
  switch (item?.type) {
    case "settings":
      return "OPEN_VERSE_SETTINGS";
    case "inbox":
      return "OPEN_ACTIVITY_OVERLAY";
    case "profile":
      return "OPEN_PROFILE";
    case "exit":
      return "EXIT_VERSE";
    default:
      return item?.intent || null;
  }
}

function labelForItem(item) {
  switch (item?.type) {
    case "settings":
      return item?.label || "Settings";
    case "inbox":
      return item?.label || "Inbox";
    case "profile":
      return item?.label || "Profile";
    case "exit":
      return item?.label || "Exit";
    default:
      return item?.label || item?.type || "Item";
  }
}

export default function VerseDrawerBlock({ ui, items }) {
  const { emitIntent, rawPayload, routeState } = useVerse();

  const inline = ui?.forceVisible === true;
  const isOverlay = routeState?.overlayOverride?.type === "verseDrawer";

  const resolvedItems = useMemo(() => {
    if (Array.isArray(items) && items.length) return items;
    const feedFeatures = Array.isArray(rawPayload?.verse?.routes?.feed?.features)
      ? rawPayload.verse.routes.feed.features
      : [];
    const drawerFeature = feedFeatures.find((feature) => feature?.type === "verseDrawer");
    return Array.isArray(drawerFeature?.props?.items) ? drawerFeature.props.items : [];
  }, [items, rawPayload?.verse?.routes?.feed?.features]);

  if (!inline && !isOverlay) return null;
  if (!resolvedItems.length) {
    return (
      <div className="v-drawer">
        <div className="v-drawer-head">
          <div className="v-drawer-title">{ui?.title || "Drawer"}</div>
        </div>
        <div className="v-drawer-empty">No drawer items configured.</div>
      </div>
    );
  }

  const fireIntent = (item) => {
    const intent = defaultIntentForItem(item);
    if (!intent) return;
    emitIntent({
      type: intent,
      from: "VerseDrawerBlock",
      payload: item?.payload || {},
    });
    emitIntent({ type: "CLOSE_OVERLAY", from: "VerseDrawerBlock" });
  };

  return (
    <div className="v-drawer">
      <div className="v-drawer-head">
        <div className="v-drawer-title">{ui?.title || "Verse Drawer"}</div>
      </div>

      <div className="v-drawer-list">
        {resolvedItems.map((item, index) => (
          <button
            key={`${item?.type || "item"}-${index}`}
            type="button"
            className="v-drawer-item"
            onClick={() => fireIntent(item)}
          >
            <span>{labelForItem(item)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Per-Verse State Panel Registry — Frontend Mirror
 *
 * Mirrors the backend panel registry for the Overview right-side detail box.
 * The UI pass will use this to render per-verse mini-state panels.
 *
 * This file can be loaded directly (no API call needed) for panel structure.
 * Panel DATA is fetched from the API at runtime.
 */

export const VERSE_PANELS = {
  aesthetics: [
    { panelKey: "feed", label: "Feed", icon: "Image", layout: "grid", hasBadge: false, expandTarget: "feed", order: 1 },
    { panelKey: "messages", label: "Messages", icon: "MessageCircle", layout: "list", hasBadge: true, expandTarget: "messaging", order: 2 },
    { panelKey: "activity", label: "Activity", icon: "Bell", layout: "timeline", hasBadge: true, expandTarget: "activity", order: 3 },
    { panelKey: "boards", label: "Boards", icon: "LayoutGrid", layout: "grid", hasBadge: false, expandTarget: "boards", order: 4 },
    { panelKey: "tracker", label: "Aesthetic Tracker", icon: "Sparkles", layout: "summary", hasBadge: false, expandTarget: "tracker", order: 5 },
  ],
  anime: [
    { panelKey: "feed", label: "Feed", icon: "Tv", layout: "grid", hasBadge: false, expandTarget: "feed", order: 1 },
    { panelKey: "messages", label: "Messages", icon: "MessageCircle", layout: "list", hasBadge: true, expandTarget: "messaging", order: 2 },
    { panelKey: "activity", label: "Activity", icon: "Bell", layout: "timeline", hasBadge: true, expandTarget: "activity", order: 3 },
    { panelKey: "watchlist", label: "Watchlist", icon: "List", layout: "list", hasBadge: true, expandTarget: "watchlist", order: 4 },
    { panelKey: "art", label: "Fan Art", icon: "Palette", layout: "grid", hasBadge: false, expandTarget: "art", order: 5 },
  ],
  tech: [
    { panelKey: "feed", label: "Feed", icon: "Code", layout: "list", hasBadge: false, expandTarget: "feed", order: 1 },
    { panelKey: "messages", label: "Messages", icon: "MessageCircle", layout: "list", hasBadge: true, expandTarget: "messaging", order: 2 },
    { panelKey: "activity", label: "Activity", icon: "Bell", layout: "timeline", hasBadge: true, expandTarget: "activity", order: 3 },
    { panelKey: "projects", label: "Projects", icon: "FolderGit2", layout: "list", hasBadge: false, expandTarget: "projects", order: 4 },
    { panelKey: "discussions", label: "Discussions", icon: "MessagesSquare", layout: "list", hasBadge: true, expandTarget: "discussions", order: 5 },
  ],
  car: [
    { panelKey: "feed", label: "Feed", icon: "Car", layout: "grid", hasBadge: false, expandTarget: "feed", order: 1 },
    { panelKey: "messages", label: "Messages", icon: "MessageCircle", layout: "list", hasBadge: true, expandTarget: "messaging", order: 2 },
    { panelKey: "activity", label: "Activity", icon: "Bell", layout: "timeline", hasBadge: true, expandTarget: "activity", order: 3 },
    { panelKey: "discovery", label: "Discovery", icon: "Compass", layout: "grid", hasBadge: false, expandTarget: "discovery", order: 4 },
    { panelKey: "spotlight", label: "Spotlight", icon: "Star", layout: "summary", hasBadge: false, expandTarget: "spotlight", order: 5 },
  ],
};

/**
 * Get panels for a verse, sorted by order.
 */
export function getPanelsForVerse(verseKey) {
  const panels = VERSE_PANELS[verseKey];
  if (!panels) return [];
  return [...panels].sort((a, b) => a.order - b.order);
}

/**
 * Get all badgeable panels across all verses.
 */
export function getBadgeablePanels() {
  const result = [];
  for (const [verseKey, panels] of Object.entries(VERSE_PANELS)) {
    for (const panel of panels) {
      if (panel.hasBadge) result.push({ verseKey, ...panel });
    }
  }
  return result;
}

/**
 * Per-Verse State Panel Registry
 *
 * Systemized registry for Overview right-side detail box.
 * Each verse declares which mini-state panels it exposes.
 * The UI renders panels based on this registry, not scattered conditionals.
 *
 * Example: Aesthetic Verse exposes messages/activity/tracker/boards.
 * Other verses expose different state combinations.
 */

/**
 * @typedef {Object} StatePanelDefinition
 * @property {string} panelKey          - Unique key for this panel
 * @property {string} label             - Display label
 * @property {string} icon              - Lucide icon name
 * @property {string} dataSourceKey     - Key used to fetch data (maps to a service/endpoint)
 * @property {RenderCapability} render  - What the panel can display
 * @property {number} displayOrder      - Sort order within the detail box
 */

/**
 * @typedef {Object} RenderCapability
 * @property {string} layout            - "list" | "grid" | "summary" | "counter" | "timeline"
 * @property {boolean} supportsPreview  - Whether panel shows inline preview content
 * @property {boolean} supportsBadge    - Whether panel shows unread/count badge
 * @property {boolean} supportsExpand   - Whether panel can be expanded to full view
 * @property {string} [expandTarget]    - Navigation target when expanded
 */

// PHASE-2-NOTE: this registry currently hardcodes panel definitions for
// the four founder verse types. Phase 2 will make this instance-driven.
// Until then, user-created verses will use the default panel set.

// --- Default panel set for unknown/user-created verses ---
const DEFAULT_PANELS = [
  {
    panelKey: "feed",
    label: "Feed",
    icon: "Image",
    dataSourceKey: "verse.feed.recent",
    render: {
      layout: "grid",
      supportsPreview: true,
      supportsBadge: false,
      supportsExpand: true,
      expandTarget: "feed",
    },
    displayOrder: 1,
  },
  {
    panelKey: "messages",
    label: "Messages",
    icon: "MessageCircle",
    dataSourceKey: "verse.messaging.summary",
    render: {
      layout: "list",
      supportsPreview: true,
      supportsBadge: true,
      supportsExpand: true,
      expandTarget: "messaging",
    },
    displayOrder: 2,
  },
  {
    panelKey: "activity",
    label: "Activity",
    icon: "Bell",
    dataSourceKey: "verse.activity.recent",
    render: {
      layout: "timeline",
      supportsPreview: true,
      supportsBadge: true,
      supportsExpand: true,
      expandTarget: "activity",
    },
    displayOrder: 3,
  },
];

// --- Panel Definitions by Verse ---

const VERSE_PANELS = {
  aesthetics: [
    {
      panelKey: "feed",
      label: "Feed",
      icon: "Image",
      dataSourceKey: "verse.feed.recent",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "feed",
      },
      displayOrder: 1,
    },
    {
      panelKey: "messages",
      label: "Messages",
      icon: "MessageCircle",
      dataSourceKey: "verse.messaging.summary",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "messaging",
      },
      displayOrder: 2,
    },
    {
      panelKey: "activity",
      label: "Activity",
      icon: "Bell",
      dataSourceKey: "verse.activity.recent",
      render: {
        layout: "timeline",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "activity",
      },
      displayOrder: 3,
    },
    {
      panelKey: "boards",
      label: "Boards",
      icon: "LayoutGrid",
      dataSourceKey: "verse.boards.list",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "boards",
      },
      displayOrder: 4,
    },
    {
      panelKey: "tracker",
      label: "Aesthetic Tracker",
      icon: "Sparkles",
      dataSourceKey: "verse.tracker.summary",
      render: {
        layout: "summary",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "tracker",
      },
      displayOrder: 5,
    },
  ],

  anime: [
    {
      panelKey: "feed",
      label: "Feed",
      icon: "Tv",
      dataSourceKey: "verse.feed.recent",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "feed",
      },
      displayOrder: 1,
    },
    {
      panelKey: "messages",
      label: "Messages",
      icon: "MessageCircle",
      dataSourceKey: "verse.messaging.summary",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "messaging",
      },
      displayOrder: 2,
    },
    {
      panelKey: "activity",
      label: "Activity",
      icon: "Bell",
      dataSourceKey: "verse.activity.recent",
      render: {
        layout: "timeline",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "activity",
      },
      displayOrder: 3,
    },
    {
      panelKey: "watchlist",
      label: "Watchlist",
      icon: "List",
      dataSourceKey: "verse.watchlist.summary",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "watchlist",
      },
      displayOrder: 4,
    },
    {
      panelKey: "art",
      label: "Fan Art",
      icon: "Palette",
      dataSourceKey: "verse.art.recent",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "art",
      },
      displayOrder: 5,
    },
  ],

  tech: [
    {
      panelKey: "feed",
      label: "Feed",
      icon: "Code",
      dataSourceKey: "verse.feed.recent",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "feed",
      },
      displayOrder: 1,
    },
    {
      panelKey: "messages",
      label: "Messages",
      icon: "MessageCircle",
      dataSourceKey: "verse.messaging.summary",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "messaging",
      },
      displayOrder: 2,
    },
    {
      panelKey: "activity",
      label: "Activity",
      icon: "Bell",
      dataSourceKey: "verse.activity.recent",
      render: {
        layout: "timeline",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "activity",
      },
      displayOrder: 3,
    },
    {
      panelKey: "projects",
      label: "Projects",
      icon: "FolderGit2",
      dataSourceKey: "verse.projects.list",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "projects",
      },
      displayOrder: 4,
    },
    {
      panelKey: "discussions",
      label: "Discussions",
      icon: "MessagesSquare",
      dataSourceKey: "verse.discussions.recent",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "discussions",
      },
      displayOrder: 5,
    },
  ],

  car: [
    {
      panelKey: "feed",
      label: "Feed",
      icon: "Car",
      dataSourceKey: "verse.feed.recent",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "feed",
      },
      displayOrder: 1,
    },
    {
      panelKey: "messages",
      label: "Messages",
      icon: "MessageCircle",
      dataSourceKey: "verse.messaging.summary",
      render: {
        layout: "list",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "messaging",
      },
      displayOrder: 2,
    },
    {
      panelKey: "activity",
      label: "Activity",
      icon: "Bell",
      dataSourceKey: "verse.activity.recent",
      render: {
        layout: "timeline",
        supportsPreview: true,
        supportsBadge: true,
        supportsExpand: true,
        expandTarget: "activity",
      },
      displayOrder: 3,
    },
    {
      panelKey: "discovery",
      label: "Discovery",
      icon: "Compass",
      dataSourceKey: "verse.discovery.featured",
      render: {
        layout: "grid",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "discovery",
      },
      displayOrder: 4,
    },
    {
      panelKey: "spotlight",
      label: "Spotlight",
      icon: "Star",
      dataSourceKey: "verse.spotlight.current",
      render: {
        layout: "summary",
        supportsPreview: true,
        supportsBadge: false,
        supportsExpand: true,
        expandTarget: "spotlight",
      },
      displayOrder: 5,
    },
  ],
};

// --- Registry API ---

/**
 * Get all panels for a verse type, sorted by displayOrder.
 * @param {string} verseKey
 * @returns {StatePanelDefinition[]}
 */
export function getPanelsForVerse(verseKey) {
  const panels = VERSE_PANELS[verseKey] || DEFAULT_PANELS;
  return [...panels].sort((a, b) => a.displayOrder - b.displayOrder);
}

/**
 * Get a specific panel for a verse.
 * @param {string} verseKey
 * @param {string} panelKey
 * @returns {StatePanelDefinition|null}
 */
export function getPanel(verseKey, panelKey) {
  const panels = VERSE_PANELS[verseKey] || DEFAULT_PANELS;
  return panels.find((p) => p.panelKey === panelKey) || null;
}

/**
 * Get all verse keys that have panel definitions.
 * @returns {string[]}
 */
export function getRegisteredVerseKeys() {
  return Object.keys(VERSE_PANELS);
}

/**
 * Check if a verse supports a specific panel.
 * @param {string} verseKey
 * @param {string} panelKey
 * @returns {boolean}
 */
export function verseSupportsPanel(verseKey, panelKey) {
  return getPanel(verseKey, panelKey) !== null;
}

/**
 * Get all panels across all verses that support badges (for unread aggregation).
 * @returns {Array<{verseKey: string, panel: StatePanelDefinition}>}
 */
export function getBadgeablePanels() {
  const result = [];
  for (const [verseKey, panels] of Object.entries(VERSE_PANELS)) {
    for (const panel of panels) {
      if (panel.render.supportsBadge) {
        result.push({ verseKey, panel });
      }
    }
  }
  return result;
}

/**
 * Register or override panels for a verse (for dynamic verse registration).
 * @param {string} verseKey
 * @param {StatePanelDefinition[]} panels
 */
export function registerVersePanels(verseKey, panels) {
  VERSE_PANELS[verseKey] = panels;
}

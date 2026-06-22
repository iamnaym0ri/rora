// PHASE 11UX command-panel-upgrade — Group registry.
//
// Each group is a small declarative row: key, label, priority. Providers
// reference groups by KEY (so a recipe's "Owner controls" command lands in
// the OWNER group regardless of label translation). The manifest can ship
// `runtime.commandPanel.groups` to reorder or rename groups per verse; the
// runtime merges that override on top of these defaults at hydrate.

export const DEFAULT_GROUPS = Object.freeze([
  { key: "navigation",    label: "Navigation",    priority: 10 },
  { key: "communication", label: "Communication", priority: 20 },
  { key: "resources",     label: "Resources",     priority: 23 },
  // PHASE control-plane/command-provider-architecture — recipe-specific
  // controls (Hearth prompt/mood/traces/drops, Open Hours cadence/ritual…)
  // cluster here, between Communication and the generic Owner controls. The
  // compiled manifest does not ship a `recipe` group override, so this default
  // survives mergeGroupConfig and gets a stable slot/label.
  { key: "recipe",        label: "Recipe controls",priority: 25 },
  { key: "owner",         label: "Owner controls",priority: 30 },
  { key: "moderation",    label: "Moderation",    priority: 40 },
  { key: "support",       label: "Support",       priority: 50 },
  { key: "stats",         label: "Stats",         priority: 60 },
  { key: "design",        label: "Design",        priority: 70 },
  { key: "setup",         label: "Setup",         priority: 80 },
  { key: "verse",         label: "Verse",         priority: 90 },
  { key: "diagnostics",   label: "Diagnostics",   priority: 95 },
  { key: "other",         label: "Other",         priority: 100 },
]);

// Backwards-compat label map for the legacy `group: "Owner controls"`
// strings still emitted by the original registry shape. Providers should
// prefer GROUP_KEYS; this map smooths the migration.
export const LEGACY_GROUP_LABEL_TO_KEY = Object.freeze({
  "Navigation":     "navigation",
  "Communication":  "communication",
  "Resources":      "resources",
  "Owner controls": "owner",
  "Moderation":     "moderation",
  "Support":        "support",
  "Stats":          "stats",
  "Design":         "design",
  "Setup":          "setup",
  "Verse":          "verse",
  "Diagnostics":    "diagnostics",
});

export const GROUP_KEYS = Object.freeze({
  NAVIGATION:    "navigation",
  COMMUNICATION: "communication",
  RESOURCES:     "resources",
  RECIPE:        "recipe",
  OWNER:         "owner",
  MODERATION:    "moderation",
  SUPPORT:       "support",
  STATS:         "stats",
  DESIGN:        "design",
  SETUP:         "setup",
  VERSE:         "verse",
  DIAGNOSTICS:   "diagnostics",
});

export function mergeGroupConfig(manifestGroups) {
  const base = new Map(DEFAULT_GROUPS.map((g) => [g.key, { ...g }]));
  if (Array.isArray(manifestGroups)) {
    for (const entry of manifestGroups) {
      if (!entry || typeof entry !== "object") continue;
      const key = String(entry.key || "").trim().toLowerCase();
      if (!key) continue;
      const prev = base.get(key) || { key, label: key, priority: 100 };
      base.set(key, {
        key,
        label:    typeof entry.label === "string" && entry.label.trim() ? entry.label : prev.label,
        priority: Number.isFinite(Number(entry.priority)) ? Number(entry.priority) : prev.priority,
      });
    }
  }
  return Array.from(base.values()).sort((a, b) => a.priority - b.priority);
}

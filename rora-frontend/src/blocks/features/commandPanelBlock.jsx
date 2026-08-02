// PHASE 11UX command-panel-upgrade — Admin-portal command palette.
//
// parking2 §2 + §5 — the panel renders as a dense, black, command-center
// surface: thin grouped section headings, single-row commands with metadata
// chips (source / role / status / badge), keyboard-first navigation. The UI
// shell is the only shell — recipes contribute commands, not new chrome.
//
// Permissions: providers mark owner-only commands with `enabled: false`
// + `requiredRole: 'owner'`. The panel never runs disabled commands; it
// renders them dimmed with a reason so a member can see what would be
// possible if they had the role. Backend remains the authority for the
// underlying intent handler.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import {
  filterCommands,
  getGroupConfig,
  getVerseCommands,
  groupCommands,
  isCommandPanelEnabled,
} from "../../commandRegistry.js";
import {
  Activity,
  BarChart3,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  Palette,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
  Users,
  X,
} from "lucide-react";
import {
  fetchRecipeLiveContext,
  isSoftPresenceRecipe,
  resolveRecipeKeyFromRuntime,
} from "../../commands/recipeLiveContext.js";
import CommandPanelMembersSection from "./commandPanelMembersSection.jsx";
import CommandPanelResourcesSection from "./commandPanelResourcesSection.jsx";
import CommandPanelOverviewSection from "./commandPanelInsightsSection.jsx";
import "../../verse.css";

// `groups: []` marks a data-only section (rendered as its own surface, like
// Members/Resources, not a command list). `ownerOnly` hides the section from
// non-owners — the Insights overview is the owner control surface salvaged
// from the retired legacy owner panel.
const COMMAND_SECTIONS = Object.freeze([
  { key: "overview", label: "Overview", Icon: LayoutDashboard, groups: ["navigation", "verse", "other"] },
  { key: "insights", label: "Insights", Icon: Gauge, groups: [], ownerOnly: true },
  { key: "resources", label: "Resources", Icon: FolderOpen, groups: ["resources"] },
  { key: "recipe", label: "Recipe Controls", Icon: SlidersHorizontal, groups: ["recipe", "owner"] },
  { key: "analytics", label: "Analytics", Icon: BarChart3, groups: ["stats"] },
  { key: "support", label: "Support", Icon: LifeBuoy, groups: ["support"] },
  { key: "members", label: "Members", Icon: Users, groups: ["communication"] },
  { key: "moderation", label: "Moderation", Icon: ShieldAlert, groups: ["moderation"] },
  { key: "design", label: "Design", Icon: Palette, groups: ["design"] },
  { key: "setup", label: "Setup", Icon: ListChecks, groups: ["setup"] },
  { key: "diagnostics", label: "Diagnostics", Icon: Activity, groups: ["diagnostics"] },
]);

const SECTION_GROUPS = new Map(COMMAND_SECTIONS.map((section) => [section.key, new Set(section.groups)]));
const SECTION_KEYS = new Set(COMMAND_SECTIONS.map((section) => section.key));

function resolveInitialSection(payload) {
  const requested = String(payload?.initialSection || "").trim().toLowerCase();
  return SECTION_KEYS.has(requested) ? requested : "overview";
}

function sectionForGroup(groupKey) {
  const key = String(groupKey || "other").toLowerCase();
  for (const section of COMMAND_SECTIONS) {
    if (SECTION_GROUPS.get(section.key)?.has(key)) return section.key;
  }
  return "overview";
}

function badgeForSource(source) {
  switch (source) {
    case "global":    return "G";
    case "archetype": return "A";
    case "recipe":    return "R";
    case "manifest":  return "M";
    case "runtime":   return "T";
    case "context":   return "C";
    default:          return null;
  }
}

function commandStatusLabel(cmd) {
  if (!cmd) return null;
  if (cmd.status === "degraded") return "degraded";
  if (cmd.status === "deferred") return "deferred";
  if (cmd.enabled === false)     return "disabled";
  return null;
}

function commandRoleLabel(cmd) {
  if (!cmd) return null;
  if (cmd.requiredRole === "owner") return "owner";
  if (cmd.requiredRole === "mod" || cmd.requiredRole === "moderator") return "mod";
  return null;
}

export default function CommandPanelBlock({ payload }) {
  const {
    emitIntent,
    verseId,
    verseManifest,
    rawPayload,
    routeState,
    recipeState,
    verseRooms,
    currentUserRole,
  } = useVerse();

  const [query, setQuery] = useState(String(payload?.initialQuery || ""));
  const [activeIndex, setActiveIndex] = useState(0);
  // parking §7 — a member command can re-open the panel focused on a section
  // (e.g. "Open member directory" → initialSection: "members").
  const [activeSection, setActiveSection] = useState(() => resolveInitialSection(payload));
  const [liveRecipeState, setLiveRecipeState] = useState(null);
  const inputRef = useRef(null);

  const role = String(currentUserRole || "").toLowerCase();
  const recipeKey = useMemo(
    () => resolveRecipeKeyFromRuntime({ manifest: verseManifest, rawPayload, payload }),
    [verseManifest, rawPayload, payload],
  );

  useEffect(() => {
    let cancelled = false;
    if (!verseId || !isSoftPresenceRecipe(recipeKey)) {
      setLiveRecipeState(null);
      return () => { cancelled = true; };
    }
    setLiveRecipeState((prev) => ({
      ...(prev || {}),
      recipeKey,
      loading: true,
    }));
    fetchRecipeLiveContext({ axiosClient: axios, verseId, recipeKey, role })
      .then((next) => {
        if (!cancelled) setLiveRecipeState(next ? { ...next, loading: false } : null);
      })
      .catch(() => {
        if (!cancelled) {
          setLiveRecipeState({
            recipeKey,
            loading: false,
            error: true,
            analyticsAvailability: { prompt: false, hearth: false, openHours: false },
          });
        }
      });
    return () => { cancelled = true; };
  }, [verseId, recipeKey, role]);

  // parking2 §3.3 — When the compiled manifest disables the panel,
  // render a minimal honest notice instead of a header + empty body.
  const panelEnabled = useMemo(
    () => isCommandPanelEnabled({ manifest: verseManifest }),
    [verseManifest],
  );

  const allCommands = useMemo(
    () => getVerseCommands({
      manifest: verseManifest,
      rawPayload,
      routeState,
      recipeState,
      recipeLiveContext: liveRecipeState,
      verseRooms,
      verseId,
      role,
    }),
    [verseManifest, rawPayload, routeState, recipeState, liveRecipeState, verseRooms, verseId, role],
  );

  const groupConfig = useMemo(
    () => getGroupConfig({ manifest: verseManifest }),
    [verseManifest],
  );

  const sectionedCommands = useMemo(() => {
    const q = String(query || "").trim();
    if (q) return allCommands;
    const groups = SECTION_GROUPS.get(activeSection) || SECTION_GROUPS.get("overview");
    return allCommands.filter((cmd) => groups.has(cmd.group));
  }, [allCommands, activeSection, query]);

  const sectionCounts = useMemo(() => {
    const counts = new Map(COMMAND_SECTIONS.map((section) => [section.key, 0]));
    for (const cmd of allCommands) {
      const sectionKey = sectionForGroup(cmd?.group);
      counts.set(sectionKey, (counts.get(sectionKey) || 0) + 1);
    }
    return counts;
  }, [allCommands]);

  const filtered = useMemo(() => filterCommands(sectionedCommands, query), [sectionedCommands, query]);
  const grouped  = useMemo(() => groupCommands(filtered, groupConfig), [filtered, groupConfig]);

  // Flat ordered list for keyboard navigation (matches render order).
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  // parking §6 — the Members section is a first-class directory surface, not a
  // command list. We swap in the in-panel directory when it's the active
  // section and there's no global command query (global search still spans all
  // sections, including the member workflow commands).
  const showMembersDirectory = !query.trim() && activeSection === "members";
  const showResourceLibrary = !query.trim() && activeSection === "resources";
  // Owner-only Insights overview (salvaged owner-panel surface). Defensive
  // role gate in addition to hiding the nav button for non-owners.
  const showInsights = !query.trim() && activeSection === "insights" && role === "owner";
  const showDataSection = showMembersDirectory || showResourceLibrary || showInsights;
  // Sections the viewer can actually navigate to via the rail.
  const visibleSections = useMemo(
    () => COMMAND_SECTIONS.filter((section) => !(section.ownerOnly && role !== "owner")),
    [role],
  );

  // Reset selection when filter changes.
  useEffect(() => { setActiveIndex(0); }, [query, activeSection]);

  // Autofocus input on mount.
  useEffect(() => {
    const t = setTimeout(() => {
      try { inputRef.current?.focus(); } catch { /* swallow */ }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const close = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "CommandPanelBlock" });
  }, [emitIntent]);

  const exitVerse = useCallback(() => {
    emitIntent({
      type: "EXIT_VERSE",
      from: "CommandPanelBlock",
      payload: { verseId },
    });
  }, [emitIntent, verseId]);

  const runCommand = useCallback((cmd) => {
    if (!cmd || !cmd.enabled || !cmd.intent) return;
    // Close BEFORE firing so intents that set a new overlay (REQUEST_*,
    // OPEN_*, ENTER_CHAT_ROOM, etc.) don't get instantly displaced by the
    // panel's own CLOSE_OVERLAY. parking2 §7 — telemetry hook fires once
    // per execution; we keep it lightweight and additive.
    close();
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      try {
        window.dispatchEvent(new CustomEvent("rora:command-panel:execute", {
          detail: {
            commandId: cmd.id,
            source:    cmd.source,
            role,
            enabled:   cmd.enabled,
            surface:   "commandPanel",
            telemetryKey: cmd.telemetryKey || null,
          },
        }));
      } catch {
        // Telemetry must never break command execution.
      }
    }
    emitIntent({
      type: cmd.intent,
      from: "CommandPanelBlock",
      payload: cmd.payload || {},
    });
  }, [emitIntent, close, role]);

  const onKeyDown = useCallback((event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(flat.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      // Data sections (Members / Resources / Insights) own their own
      // interactions; the header input is only a global command search there,
      // so Enter must not run a hidden row.
      if (showDataSection) return;
      const cmd = flat[activeIndex];
      if (cmd) runCommand(cmd);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }, [flat, activeIndex, runCommand, close, showDataSection]);

  if (!panelEnabled) {
    return (
      <div
        className="v-command-panel v-command-panel--admin v-command-panel--disabled"
        data-role="command-panel"
        data-disabled="true"
        role="dialog"
        aria-modal="true"
        aria-label="Verse command panel disabled"
      >
        <div className="v-command-panel-head">
          <span className="v-command-panel-head-glyph" aria-hidden="true">
            <Terminal size={17} strokeWidth={2} />
          </span>
          <span className="v-command-panel-input" aria-live="polite">
            Command panel is disabled for this Verse.
          </span>
          <button
            type="button"
            className="v-command-panel-exit"
            onClick={exitVerse}
            aria-label="Exit Verse"
            data-role="command-panel-exit-verse"
          >
            <LogOut size={16} strokeWidth={2} aria-hidden="true" />
            <span>Exit Verse</span>
          </button>
          <button
            type="button"
            className="v-command-panel-close"
            onClick={close}
            aria-label="Close command panel"
            data-role="command-panel-close"
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <div className="v-command-panel-body" data-role="command-panel-disabled-body">
          <div className="v-command-panel-empty">
            This recipe opts out of the command panel via
            <code> runtime.commandPanel.enabled = false</code>.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="v-command-panel v-command-panel--admin"
      data-role="command-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Verse command panel"
    >
      <div className="v-command-panel-head">
        <span className="v-command-panel-head-glyph" aria-hidden="true">
          <Terminal size={17} strokeWidth={2} />
        </span>
        <label className="v-command-panel-search" aria-label="Search commands">
          <Search size={17} strokeWidth={2} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="v-command-panel-input"
            data-role="command-panel-input"
            placeholder="Search commands…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <span className="v-command-panel-head-hint" aria-hidden="true">Esc</span>
        <button
          type="button"
          className="v-command-panel-exit"
          onClick={exitVerse}
          aria-label="Exit Verse"
          data-role="command-panel-exit-verse"
        >
          <LogOut size={16} strokeWidth={2} aria-hidden="true" />
          <span>Exit Verse</span>
        </button>
        <button
          type="button"
          className="v-command-panel-close"
          onClick={close}
          aria-label="Close command panel"
          data-role="command-panel-close"
        >
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="v-command-panel-body" data-role="command-panel-body">
        <nav className="v-command-panel-section-nav" data-role="command-panel-section-nav" aria-label="Command sections">
          {visibleSections.map((section) => {
            const isDataSection = !section.groups || section.groups.length === 0;
            const count = sectionCounts.get(section.key) || 0;
            const active = !query && activeSection === section.key;
            const SectionIcon = section.Icon;
            return (
              <button
                key={section.key}
                type="button"
                className={`v-command-panel-section-btn ${active ? "is-active" : ""}`}
                data-role="command-panel-section-button"
                data-section={section.key}
                data-active={active ? "true" : "false"}
                onClick={() => setActiveSection(section.key)}
              >
                <span className="v-command-panel-section-main">
                  <span className="v-command-panel-section-icon" aria-hidden="true">
                    <SectionIcon size={16} strokeWidth={2} />
                  </span>
                  <span className="v-command-panel-section-label">{section.label}</span>
                </span>
                {/* Data-only sections (Insights) carry no command count. */}
                {!isDataSection && <span className="v-command-panel-section-count">{count}</span>}
              </button>
            );
          })}
        </nav>
        <div
          className="v-command-panel-content"
          data-role="command-panel-section-content"
          data-section={query ? "search" : activeSection}
          data-live-context={liveRecipeState?.loading ? "loading" : (liveRecipeState ? "ready" : "none")}
        >
          <div className="v-command-panel-section-headline" data-role="command-panel-section-heading">
            {query
              ? `Search results for "${query}"`
              : (COMMAND_SECTIONS.find((s) => s.key === activeSection)?.label || "Overview")}
          </div>
          {showMembersDirectory && <CommandPanelMembersSection />}
          {showInsights && <CommandPanelOverviewSection />}
          {showResourceLibrary && (
            <CommandPanelResourcesSection
              initialAction={payload?.resourceAction || null}
              initialPlacement={payload?.resourcePlacement || null}
              recipeKey={recipeKey}
            />
          )}
          {!showDataSection && flat.length === 0 && (
            <div className="v-command-panel-empty" data-role="command-panel-empty">
              {query ? `No commands match "${query}".` : "No commands are available in this section yet."}
            </div>
          )}
          {!showDataSection && grouped.map((group) => (
            <div className="v-command-panel-group" key={group.key} data-group={group.key}>
              <div className="v-command-panel-group-label">{group.label}</div>
              {group.items.map((cmd) => {
                const flatIdx    = flat.indexOf(cmd);
                const isActive   = flatIdx === activeIndex;
                const isDisabled = !cmd.enabled;
                const statusBadge = commandStatusLabel(cmd);
                const roleBadge   = commandRoleLabel(cmd);
                const sourceTag   = badgeForSource(cmd.source);
                const describedBy = cmd.disabledReason ? `cmd-reason-${cmd.id}` : undefined;
                const classes = [
                  "v-command-panel-item",
                  isActive ? "is-active" : "",
                  isDisabled ? "is-disabled" : "",
                  cmd.danger ? "is-danger" : "",
                  cmd.status ? `is-status-${cmd.status}` : "",
                ].filter(Boolean).join(" ");
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    className={classes}
                    data-role="command-panel-item"
                    data-command-id={cmd.id}
                    data-source={cmd.source || ""}
                    data-status={cmd.status || ""}
                    data-required-role={cmd.requiredRole || ""}
                    data-enabled={cmd.enabled ? "true" : "false"}
                    disabled={isDisabled}
                    aria-describedby={describedBy}
                    onMouseEnter={() => setActiveIndex(flatIdx)}
                    onClick={() => runCommand(cmd)}
                    title={cmd.disabledReason || cmd.description || cmd.label}
                  >
                    <span className="v-command-panel-item-main">
                      {sourceTag && (
                        <span
                          className="v-command-panel-item-source"
                          data-source={cmd.source}
                          aria-hidden="true"
                          title={cmd.source}
                        >
                          {sourceTag}
                        </span>
                      )}
                      <span className="v-command-panel-item-label">{cmd.label}</span>
                      {cmd.badge != null && (
                        <span className="v-command-panel-item-badge" aria-hidden="true">
                          {cmd.badge}
                        </span>
                      )}
                      <span className="v-command-panel-item-tags">
                        {roleBadge && (
                          <span className={`v-command-panel-item-tag tag-role tag-${roleBadge}`}>
                            {roleBadge}
                          </span>
                        )}
                        {statusBadge && (
                          <span className={`v-command-panel-item-tag tag-status tag-${statusBadge}`}>
                            {statusBadge}
                          </span>
                        )}
                      </span>
                    </span>
                    {(cmd.description || cmd.disabledReason) && (
                      <span
                        id={describedBy}
                        className="v-command-panel-item-reason"
                      >
                        {cmd.disabledReason || cmd.description}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="v-command-panel-foot" data-role="command-panel-foot">
        <span className="v-command-panel-hint">↑ ↓ navigate · ⏎ run · Esc close</span>
      </div>
    </div>
  );
}

import CommandContentPolicy from '../../commands/pages/CommandContentPolicy.jsx';
import { informationSections } from '../../commands/commandInformation.js';
import CommandSetupPage from '../../commands/pages/CommandSetupPage.jsx';
import { intentOutcome, isSilentCommandOutcome } from "../../commands/commandOutcome.js";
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
import { CommandPanelAnalyticsSection, CommandPanelDiagnosticsSection } from "./commandPanelTelemetrySections.jsx";
import { CommandPageGuard } from "../../commands/pages/commandPageGuard.js";
import { CommandPanelPageContext } from "../../commands/pages/commandPanelPageContext.js";
import CommandMemberSettingsPage from "../../commands/pages/CommandMemberSettingsPage.jsx";
import { adaptGovernanceControls, declaresReports } from '../../commands/governanceDeclaration.js';
import CommandLeaveSheet from '../../commands/pages/CommandLeaveSheet.jsx';
import ModerationReportsPage from "../../commands/pages/ModerationReportsPage.jsx";
import ChannelActivityPage from "../../commands/pages/ChannelActivityPage.jsx";
import ChannelAccessPage from "../../commands/pages/ChannelAccessPage.jsx";
import { useVerse } from "../../verseContext.js";
import CommandCommentsSetting from '../../commands/pages/CommandCommentsSetting.jsx';
import {
  filterCommands,
  getGroupConfig,
  getVerseCommands,
  groupCommands,
  isCommandPanelEnabled,
} from "../../commandRegistry.js";
import {
  Activity,
  ChevronLeft,
  BarChart3,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  Palette,
  Search,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  ScrollText,
  Terminal,
  Users,
  X,
} from "lucide-react";
import {
  fetchRecipeLiveContext,
  resolveRecipeKeyFromRuntime,
} from "../../commands/recipeLiveContext.js";
import {
  COMMAND_FOCUS,
  COMMAND_REASON,
  cancelled,
  accepted,
  unavailable,
  failed,
  mintCorrelationId,
  normalizeCommandResult,
} from "../../commands/commandResult.js";
import { emitResultSignal, reportCommandResult } from "../../commands/commandResultReporter.jsx";
import VerseCommandIcon from "./verseCommandIcon.jsx";
import { emitCommandResultTelemetry } from "../../commands/operationalTelemetry.js";
import {
  handlerFor,
  isPanelExecutable,
  isRegisteredIntent,
  resolveConfirmation,
} from "../../commands/commandHandlerRegistry.js";
import {
  TERMINAL_NAMESPACE,
  completeTerminalResult,
  readTerminalQuery,
  resolveTerminalInput,
  shouldKeepCommandPanelOpen,
  terminalCompletionText,
  terminalSuggestions,
} from "../../commands/commandTerminal.js";
import CommandTerminalResult from "../../commands/commandTerminalResult.jsx";
import { confirmDestructive } from "../../commands/commandConfirmation.js";
import ConfirmDestructiveDialog from "../../commands/ConfirmDestructiveDialog.jsx";
import {
  PANEL_TIER,
  VERSE_CAPABILITY,
  can,
  authorizeRequiredRole,
  resolvePanelTier,
  resolveVerseActor,
} from "../../commands/verseAuthority.js";
import {
  readAttachmentScopes,
  readCommandPanelSections,
  readOperationalControls,
  readOptionSources,
  resolveAudienceCommandPanelSections,
  resolveCommandPanelSections,
  sectionForCommandGroup,
} from "../../commands/commandPanelContract.js";
import {
  captureCommandTrigger,
  clearCommandTrigger,
  focusCommandLauncher,
  restoreCommandTrigger,
} from "../../commands/commandTriggerRegistry.js";
import CommandPanelMembersSection from "./commandPanelMembersSection.jsx";
import CommandPanelResourcesSection from "./commandPanelResourcesSection.jsx";
import CommandPanelDesignSection from "./commandPanelDesignSection.jsx";
import CommandPanelOverviewSection, {
  CommandPanelInsightsSection,
  CommandPanelVerseLogsSection,
} from "./commandPanelInsightsSection.jsx";
import { CommandPanelServicesForSection } from "./commandPanelServices.jsx";
import {
  CommandPanelRecipeControlsSection,
} from "./commandPanelOperationalSections.jsx";
import {
  CommandPanelAudienceHomeSection,
  CommandPanelAboutSection,
  CommandPanelVerseLifecycleControl,
} from "./commandPanelAudienceSections.jsx";
import "../../verse.css";

// What scrolls a page: the content on a phone page, the body elsewhere.
const PANEL_SCROLLERS = '.v-command-panel-content, .v-command-panel-body';
// The Verse's own name for a phone page subtitle ("caser Overview").
const phoneVerseTitle = (rawPayload, verseName) => [rawPayload?.verse?.name, rawPayload?.name, verseName]
  .find((value) => typeof value === "string" && value.trim())?.trim() || "This Verse";
// A phone page's subtitle where it differs from its section name.
const PHONE_PAGE_SUBTITLES = Object.freeze({ about: "About Page" });
// Every recipe's "report this Verse" command, whatever the recipe calls it.
const isVerseReport = (cmd) => cmd?.intent === "OPEN_REPORT_TARGET_SHEET" && cmd?.payload?.target_type === "verse";

// Icons are platform chrome; section names, labels, groups and availability
// come from the compiled operations contract.
const SECTION_ICONS = Object.freeze({
  overview: LayoutDashboard,
  insights: Gauge,
  logs: ScrollText,
  resources: FolderOpen,
  content: FolderOpen,
  recipe: SlidersHorizontal,
  analytics: BarChart3,
  support: LifeBuoy,
  members: Users,
  moderation: ShieldAlert,
  design: Palette,
  setup: ListChecks,
  diagnostics: Activity,
});

function resolveInitialSection(payload) {
  const raw = String(payload?.initialSection || "").trim().toLowerCase();
  const requested = raw === "analytics" ? "insights" : raw;
  return requested || "overview";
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

export default function CommandPanelBlock({ payload, phonePage = false, commandBackRef }) {
  const {
    emitIntent,
    verseId,
    verseManifest,
    rawPayload,
    routeState,
    recipeState,
    verseRooms,
    currentUserRole,
    ownerUserId,
    verseRuntime,
    userSubAccount,
    // SHEET ELIMINATION. A migrated control writes the same route its sheet
    // wrote, and the sheet host followed a successful write with this exact
    // refresh. Relocating the surface must not change what happens after the
    // write any more than it changes the write.
    refreshVerseRooms,
    refreshRecipeState,
    verseName,
  } = useVerse();

  const [query, setQuery] = useState(String(payload?.initialQuery || ""));
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectionExplicit, setSelectionExplicit] = useState(false);
  const [terminalResult, setTerminalResult] = useState(null);
  const operationView = useRef(0);
  useEffect(() => () => { operationView.current++; }, []);
  // parking §7 — a member command can re-open the panel focused on a section
  // (e.g. "Open member directory" → initialSection: "members").
  const [activeSection, setActiveSection] = useState(() => resolveInitialSection(payload));
  const [activeSectionPayload, setActiveSectionPayload] = useState(() => payload || {});
  const setupOrigin = useRef(null);
  // Owner, 28 Oct: a section opened from another page (Overview's Manage rows)
  // steps back to that page, not to the index.
  const sectionOrigin = useRef([]);
  const [liveRecipeState, setLiveRecipeState] = useState(null);
  const [terminalMemberState, setTerminalMemberState] = useState(() => {
    const seed = Array.isArray(rawPayload?.verse?.members) ? rawPayload.verse.members : [];
    return { status: seed.length ? "seed" : "idle", members: seed };
  });
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  const [phoneSection, setPhoneSection] = useState(Boolean(payload?.initialSection || payload?.initialQuery));
  const editedRef = useRef(false);
  const decisionGuardRef = useRef(null);
  const [leavePage, setLeavePage] = useState(false);
  const leaveAction = useRef(null);
  const guardPage = useCallback(async (proceed) => {
    if (decisionGuardRef.current?.()) return;
    if (phonePage && editedRef.current) { leaveAction.current = proceed; setLeavePage(true); return; }
    editedRef.current = false;
    proceed();
  }, [phonePage]);
  const terminalMemberLoadRef = useRef(null);
  const completionSelectionRef = useRef(null);

  // PHASE 1 — one actor, resolved through the shared authority the backend also
  // reads. `currentUserRole` alone could not tell an owner whose membership row
  // drifted from an ordinary member, and could not tell an ACTIVE membership
  // from an absent one — the two facts every backend authority actually checks.
  // PHASE 6 — the tier is derived from the capabilities the actor already holds
  // (`resolvePanelTier`), never decided here, so the panel's framing can never
  // disagree with its own row gating. It changes what the surface is CALLED and
  // is measurable from the DOM (`data-tier`); it grants and removes nothing.
  const actor = useMemo(() => resolveVerseActor({
    viewerUserId: verseRuntime?.userId ?? null,
    ownerUserId,
    // `fetchSubAccountUser` only ever returns a membership when it is active, so
    // its presence is the active-membership fact and its absence is drift.
    membership:   userSubAccount?.membership ?? null,
    role:         currentUserRole ?? null,
    customRoles:  rawPayload?.verse?.governance?.roles ?? null,
  }), [verseRuntime?.userId, ownerUserId, userSubAccount?.membership, currentUserRole, rawPayload?.verse?.governance?.roles]);
  const role = actor.role;
  const panelTier = resolvePanelTier(actor);
  const recipeKey = useMemo(
    () => resolveRecipeKeyFromRuntime({ manifest: verseManifest, rawPayload, payload }),
    [verseManifest, rawPayload, payload],
  );

  useEffect(() => {
    let cancelled = false;
    if (panelTier !== PANEL_TIER.OPERATOR || !verseId || !recipeKey) {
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
            analyticsAvailability: { default: false },
          });
        }
      });
    return () => { cancelled = true; };
  }, [verseId, recipeKey, role, panelTier]);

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
      role: currentUserRole ?? null,
      viewerUserId: verseRuntime?.userId ?? null,
      ownerUserId,
      membership: userSubAccount?.membership ?? null,
    }).filter(command => command.requiredCapability
      ? can(actor, command.requiredCapability)
      : !command.requiredRole || authorizeRequiredRole(actor, command.requiredRole).allowed),
    [verseManifest, rawPayload, routeState, recipeState, liveRecipeState, verseRooms, verseId, currentUserRole, verseRuntime?.userId, ownerUserId, userSubAccount?.membership, actor],
  );

  const parsedTerminalQuery = useMemo(() => readTerminalQuery(query), [query]);
  const memberLookupRequested = parsedTerminalQuery.namespace === TERMINAL_NAMESPACE.MEMBER
    || parsedTerminalQuery.argument?.namespace === TERMINAL_NAMESPACE.MEMBER;
  const memberLookupCommand = useMemo(
    () => allCommands.find((command) => command?.id === "members:open-directory") || null,
    [allCommands],
  );

  // `@` is the only namespace that needs a new read. It uses the same command
  // row that opens Members as its authority answer: absent means do not expose
  // the namespace, disabled means show the same denial, enabled permits one
  // lazy canonical roster GET. `#` reuses hydrated dynamic command rows and
  // therefore has no corresponding effect here.
  useEffect(() => {
    if (!memberLookupRequested || !memberLookupCommand?.enabled || !verseId) return;
    const loadKey = String(verseId);
    if (terminalMemberLoadRef.current === loadKey) return;
    terminalMemberLoadRef.current = loadKey;
    let disposed = false;
    setTerminalMemberState((current) => ({ ...current, status: "loading" }));
    axios.get(`/verses/${encodeURIComponent(loadKey)}/members`, {
      params: actor.role === "owner" ? { include_historical: "true" } : undefined,
    }).then((response) => {
      if (disposed) return;
      setTerminalMemberState({
        status: "ready",
        members: Array.isArray(response?.data?.members) ? response.data.members : [],
      });
    }).catch(() => {
      if (disposed) return;
      setTerminalMemberState((current) => current.members.length
        ? { ...current, status: "ready", stale: true }
        : { status: "error", members: [] });
    });
    return () => { disposed = true; };
  }, [memberLookupRequested, memberLookupCommand?.enabled, verseId, actor.role]);

  const groupConfig = useMemo(
    () => getGroupConfig({ manifest: verseManifest }),
    [verseManifest],
  );

  const declaredSections = useMemo(
    () => readCommandPanelSections(verseManifest),
    [verseManifest],
  );

  const nativeDesignAllowed = panelTier === PANEL_TIER.OPERATOR
    && can(actor, VERSE_CAPABILITY.SETTINGS_MANAGE);

  // Recipe sections still resolve from the compiled operations contract. The
  // platform-native Design destination is then injected for canonical owners:
  // every Verse has these presentation fields, so this section must not depend
  // on an archetype/recipe declaring a design command first.
  const visibleSections = useMemo(() => {
    const base = panelTier === PANEL_TIER.OPERATOR
      ? resolveCommandPanelSections({
        manifest: verseManifest,
        commands: allCommands,
        canActor: (capability) => can(actor, capability),
        isInsider: actor.isInsider,
      })
      : resolveAudienceCommandPanelSections({
        tier: panelTier,
        canActor: (capability) => can(actor, capability),
      });
    const resolved = informationSections(base, actor, declaredSections);
    if (panelTier === PANEL_TIER.MEMBER && can(actor, VERSE_CAPABILITY.MODERATION_REPORT)
      && allCommands.some(command => command.intent === 'OPEN_REPORT_TARGET_SHEET' && command.enabled !== false)) {
      resolved.push({ key: 'moderation', label: 'Report', groups: ['moderation'], supply: 'commands', status: 'available' });
    }
    if (panelTier === PANEL_TIER.OPERATOR && actor.role === 'owner'
      && !resolved.some(section => section.key === 'content')) {
      resolved.push({ key: 'content', label: 'Content', groups: [], supply: 'embedded', status: 'available' });
    }
    if (!nativeDesignAllowed) return resolved;

    const nativeDesign = {
      key: "design",
      label: "Design",
      groups: ["design"],
      supply: "embedded",
      status: "available",
      actorCapability: VERSE_CAPABILITY.SETTINGS_MANAGE,
      audience: "all",
      native: true,
    };
    const existingIndex = resolved.findIndex((section) => section.key === "design");
    if (existingIndex >= 0) {
      return resolved.map((section, index) => index === existingIndex
        ? { ...section, ...nativeDesign }
        : section);
    }
    const setupIndex = resolved.findIndex((section) => section.key === "setup");
    const next = resolved.slice();
    next.splice(setupIndex >= 0 ? setupIndex : next.length, 0, nativeDesign);
    return next;
  }, [verseManifest, allCommands, actor, panelTier, nativeDesignAllowed, declaredSections]);

  const effectiveActiveSection = useMemo(
    () => visibleSections.some((section) => section.key === activeSection)
      ? activeSection
      : (visibleSections[0]?.key || "overview"),
    [visibleSections, activeSection],
  );

  useEffect(() => {
    if (effectiveActiveSection !== activeSection) setActiveSection(effectiveActiveSection);
  }, [effectiveActiveSection, activeSection]);

  useEffect(() => {
    operationView.current++;
    setTerminalResult(null);
  }, [effectiveActiveSection, phoneSection, verseId]);

  const sectionedCommands = useMemo(() => {
    const q = String(query || "").trim();
    if (q) return allCommands;
    const section = declaredSections.find((item) => item.key === effectiveActiveSection)
      || declaredSections.find((item) => item.key === "overview");
    const groups = new Set(section?.groups || []);
    return allCommands.filter((cmd) => groups.has(cmd.group));
  }, [allCommands, declaredSections, effectiveActiveSection, query]);

  const sectionCounts = useMemo(() => {
    const counts = new Map(declaredSections.map((section) => [section.key, 0]));
    for (const cmd of allCommands) {
      const sectionKey = sectionForCommandGroup(declaredSections, cmd?.group);
      counts.set(sectionKey, (counts.get(sectionKey) || 0) + 1);
    }
    return counts;
  }, [allCommands, declaredSections]);

  const filtered = useMemo(() => {
    if (!String(query || "").trim()) return filterCommands(sectionedCommands, query);
    return terminalSuggestions({
      input: query,
      commands: allCommands,
      members: terminalMemberState.members,
    });
  }, [sectionedCommands, query, allCommands, terminalMemberState.members]);
  const grouped  = useMemo(() => groupCommands(filtered, groupConfig), [filtered, groupConfig]);

  // Flat ordered list for keyboard navigation (matches render order).
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  // parking §6 — the Members section is a first-class directory surface, not a
  // command list. We swap in the in-panel directory when it's the active
  // section and there's no global command query (global search still spans all
  // sections, including the member workflow commands).
  const showMembersDirectory = !query.trim() && effectiveActiveSection === "members" && !activeSectionPayload?.focusCommandId;
  const showResourceLibrary = !query.trim() && effectiveActiveSection === "resources";
  const showVerseHome = !query.trim() && effectiveActiveSection === "overview";
  const showAudienceVerseHome = showVerseHome && panelTier !== PANEL_TIER.OPERATOR;
  const showOperatorVerseHome = showVerseHome && panelTier === PANEL_TIER.OPERATOR;
  const showRecipeControls = !query.trim() && effectiveActiveSection === "recipe";
  // SHEET ELIMINATION §D1. A control may declare which platform section it
  // belongs to. A section that receives one with a surface is embedded for this
  // recipe — the compiler already derived that into `sections[].supply` — so
  // the panel renders the control surface there instead of a list of rows that
  // hand off. A recipe declaring no sectioned control reaches none of this.
  const declaredControls = useMemo(() => adaptGovernanceControls(readOperationalControls(verseManifest)), [verseManifest]);
  const declaredOptionSources = useMemo(() => readOptionSources(verseManifest), [verseManifest]);
  const embeddedSurfaceByCommandId = useMemo(() => {
    const destinations = new Map();
    for (const control of declaredControls) {
      for (const surface of Array.isArray(control.surfaces) ? control.surfaces : []) {
        if (!surface?.commandId) continue;
        destinations.set(surface.commandId, {
          initialSection: control.section || "recipe",
          focusCommandId: surface.commandId,
        });
      }
    }
    return destinations;
  }, [declaredControls]);
  const surfacedSections = useMemo(
    () => new Set(
      declaredControls
        .filter((control) => Array.isArray(control.surfaces) && control.surfaces.length > 0)
        .map((control) => control.section || "recipe"),
    ),
    [declaredControls],
  );
  const showSectionControls = (panelTier === PANEL_TIER.OPERATOR || can(actor, VERSE_CAPABILITY.MODERATION_REPORT))
    && !query.trim()
    && effectiveActiveSection !== "recipe"
    && surfacedSections.has(effectiveActiveSection)
    && (effectiveActiveSection !== 'moderation' || activeSectionPayload?.focusCommandId)
    // A member's pinned rules and channel access live in Settings on the phone.
    && !(phonePage && panelTier !== PANEL_TIER.OPERATOR && ['overview', 'members'].includes(effectiveActiveSection) && !activeSectionPayload?.focusCommandId);
  // SHEET ELIMINATION — the two section flips. Neither carries a
  // declaration: the components are Phase 4's and Phase 7's already, and
  // only their host was a sheet.
  const showAnalytics = !query.trim() && ["analytics", "insights"].includes(effectiveActiveSection) && Boolean(activeSectionPayload?.channelId);
  const showDiagnostics = !query.trim() && effectiveActiveSection === "diagnostics";
  const showSetup = !query.trim() && effectiveActiveSection === "setup";
  const showContentPolicy = !query.trim() && effectiveActiveSection === 'content'
    && panelTier === PANEL_TIER.OPERATOR && actor.role === 'owner';
  const showNativeDesign = !query.trim()
    && effectiveActiveSection === "design"
    && nativeDesignAllowed;
  const showModerationServices = !query.trim()
    && effectiveActiveSection === "moderation"
    && panelTier === PANEL_TIER.OPERATOR;
  const reportsAvailable = declaresReports(verseManifest?.runtime?.commandPanel?.capabilities)
    && can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  // Owner-only Insights overview (salvaged owner-panel surface). Defensive
  // role gate in addition to hiding the nav button for non-owners.
  const showInsights = !query.trim() && effectiveActiveSection === "insights" && can(actor, VERSE_CAPABILITY.ANALYTICS_VIEW);
  const showAbout = !query.trim() && effectiveActiveSection === "about";
  const showVerseLogs = !query.trim() && effectiveActiveSection === "logs" && can(actor, VERSE_CAPABILITY.SETTINGS_MANAGE);
  // Owner, 28 Oct: on the phone a member's Report section is Settings, holding
  // channel access, pinned rules, every report and Leave this Verse.
  const showMemberSettings = phonePage && !query.trim() && effectiveActiveSection === "moderation" && panelTier !== PANEL_TIER.OPERATOR;
  const showDataSection = showAbout || showVerseHome || showMembersDirectory || showResourceLibrary || showMemberSettings
    || showRecipeControls || showSectionControls || showSetup || showInsights || showVerseLogs
    || showAnalytics || showDiagnostics || showNativeDesign || showContentPolicy;

  // Reset selection when the filter changes, except when Tab just completed a
  // highlighted row. In that case retain the exact row identity so Enter can
  // execute an explicitly selected channel even when two rooms use the same
  // channel name.
  useEffect(() => {
    const completedKey = completionSelectionRef.current;
    if (completedKey) {
      completionSelectionRef.current = null;
      const completedIndex = flat.findIndex((item) =>
        String(item?.terminalSuggestionKey || item?.id || "") === completedKey);
      if (completedIndex >= 0) {
        setActiveIndex(completedIndex);
        setSelectionExplicit(true);
        return;
      }
    }
    setActiveIndex(0);
    setSelectionExplicit(false);
  }, [query, effectiveActiveSection, flat]);

  // Embedded destinations can name the exact form they opened. Focus it only
  // after React has rendered the destination section; this keeps Setup's
  // invite action and the Members invite affordance inside the panel while
  // still landing the user on the actionable control.
  useEffect(() => {
    const commandId = activeSectionPayload?.focusCommandId;
    if (!commandId || query.trim()) return undefined;
    const focusSurface = () => {
      const root = panelRef.current;
      const target = Array.from(root?.querySelectorAll?.("[data-command-id]") || [])
        .find((element) => element.getAttribute("data-command-id") === String(commandId));
      if (!target) return;
      // A long phone form must enter at its task heading, not the centre of
      // the whole form (which can hide the title and first label at large text).
      const entry = phonePage
        ? target.closest('.cp-task-page')?.querySelector('.cp-task-heading h2') || target
        : target;
      entry.scrollIntoView?.({ behavior: "auto", block: phonePage ? "start" : "center" });
      entry.setAttribute("tabindex", "-1");
      try { entry.focus?.({ preventScroll: true }); } catch { /* best effort */ }
    };
    const frame = typeof requestAnimationFrame === "function"
      ? requestAnimationFrame(focusSurface)
      : setTimeout(focusSurface, 0);
    return () => {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
      else clearTimeout(frame);
    };
  }, [activeSectionPayload?.focusCommandId, effectiveActiveSection, query, phonePage]);

  // Autofocus input on mount.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (panelTier === PANEL_TIER.OPERATOR && !phonePage) inputRef.current?.focus();
        else panelRef.current?.focus();
      } catch { /* swallow */ }
    }, 0);
    return () => clearTimeout(t);
  }, [panelTier, phonePage]);

  const close = useCallback(() => {
    guardPage(() => emitIntent({ type: 'CLOSE_OVERLAY', from: 'CommandPanelBlock' }));
  }, [emitIntent, guardPage]);
  const pendingScroll = useRef(null);
  const returnToSetup = useCallback(() => {
    const origin = setupOrigin.current;
    if (!origin) return;
    setupOrigin.current = null;
    pendingScroll.current = origin.scrollTop;
    operationView.current++;
    setTerminalResult(null);
    setActiveSection('setup');
    setActiveSectionPayload(origin.payload);
    setPhoneSection(true);
    setQuery('');
    requestAnimationFrame(() => {
      for (const scroll of panelRef.current?.querySelectorAll(PANEL_SCROLLERS) || []) scroll.scrollTop = origin.scrollTop;
      const row = Array.from(panelRef.current?.querySelectorAll('[data-setup-key]') || [])
        .find(element => element.getAttribute('data-setup-key') === origin.key);
      row?.focus({ preventScroll: true });
    });
  }, []);
  const goBack = useCallback(() => {
    guardPage(() => {
      operationView.current++;
      setTerminalResult(null);
      if (phonePage && setupOrigin.current) {
        returnToSetup();
      } else if (phonePage && phoneSection && sectionOrigin.current.length && sectionOrigin.current[sectionOrigin.current.length - 1].target === activeSectionPayload) {
        const origin = sectionOrigin.current.pop();
        setActiveSection(origin.section);
        setActiveSectionPayload(origin.payload);
        setQuery('');
      } else if (phonePage && activeSectionPayload?.focusCommandId) {
        setActiveSectionPayload({});
      } else if (phonePage && phoneSection && sectionOrigin.current.length) {
        const origin = sectionOrigin.current.pop();
        setActiveSection(origin.section);
        setActiveSectionPayload(origin.payload);
        setQuery('');
      } else if (phonePage && phoneSection) {
        sectionOrigin.current = [];
        setPhoneSection(false);
        setQuery('');
        setActiveSectionPayload({});
      } else emitIntent({ type: "CLOSE_OVERLAY", from: "CommandPanelBlock" });
    });
  }, [emitIntent, guardPage, phonePage, phoneSection, activeSectionPayload, returnToSetup]);
  useEffect(() => {
    if (!phonePage || !commandBackRef) return undefined;
    // The panel's index is its own home: Back and the edge swipe stop there,
    // and only the Command Panel button closes it (owner, 23 Oct).
    const back = () => goBack();
    back.atIndex = !phoneSection;
    back.returnPayload = { initialSection: phoneSection ? activeSection : undefined, initialQuery: query };
    commandBackRef.current = back;
    return () => { commandBackRef.current = null; };
  }, [phonePage, commandBackRef, goBack, phoneSection, activeSection, query]);
  // A new page starts at its top. The body scroller is shared, so a long page's
  // scroll carried into the next one and hid its heading (iMac, 28 Oct:
  // SCROLL-03). Returning to Setup goes back to where it was instead.
  useEffect(() => {
    if (!phonePage) return;
    for (const scroll of panelRef.current?.querySelectorAll(PANEL_SCROLLERS) || []) scroll.scrollTop = pendingScroll.current ?? 0;
    pendingScroll.current = null;
  }, [phonePage, phoneSection, effectiveActiveSection, activeSectionPayload]);

  const exitVerse = useCallback(() => {
    guardPage(() => emitIntent({
      type: "EXIT_VERSE",
      from: "CommandPanelBlock",
      payload: { verseId },
    }));
  }, [emitIntent, verseId, guardPage]);

  // Embedded commands already target this mounted panel. Let the registered
  // handler hand navigation back to the panel instead of replacing the same
  // overlay with a fresh instance; the receipt and the section can then
  // coexist without a close/reopen flicker or lost terminal state.
  const applyEmbeddedNavigation = useCallback((nextPayload = {}) => {
    operationView.current++;
    setTerminalResult(null);
    const next = nextPayload && typeof nextPayload === "object" ? nextPayload : {};
    if (phonePage && phoneSection && effectiveActiveSection === 'setup' && resolveInitialSection(next) !== 'setup') {
      setupOrigin.current = {
        payload: activeSectionPayload,
        key: document.activeElement?.closest('[data-setup-key]')?.getAttribute('data-setup-key'),
        scrollTop: Math.max(0, ...[...panelRef.current?.querySelectorAll(PANEL_SCROLLERS) || []].map((scroll) => scroll.scrollTop)),
      };
    } else if (resolveInitialSection(next) !== effectiveActiveSection) setupOrigin.current = null;
    if (phonePage && phoneSection && effectiveActiveSection !== 'setup' && resolveInitialSection(next) !== effectiveActiveSection) {
      sectionOrigin.current.push({ section: effectiveActiveSection, payload: activeSectionPayload, target: next });
    } else if (!phoneSection) sectionOrigin.current = [];
    setActiveSection(next.channelId && next.initialSection === "analytics" ? "insights" : resolveInitialSection(next));
    setPhoneSection(true);
    setActiveSectionPayload(next);
    setQuery(Object.prototype.hasOwnProperty.call(next, "initialQuery")
      ? String(next.initialQuery || "")
      : "");
  }, [phonePage, phoneSection, effectiveActiveSection, activeSectionPayload]);

  // Command Panel V2 — Phase 0 execution seam, Phase 8 terminal settlement.
  //
  // What this replaced: `close(); dispatchEvent(telemetry); emitIntent(...)` —
  // no await, no confirmation, no registry check, no postcondition, no focus,
  // and a return type of `void`. Closing the overlay was the only feedback the
  // system gave, so success, silent no-op, backend rejection, partial write and
  // a dispatch into an unmounted runtime all looked identical.
  //
  // The ordering is the substance of the change. The panel no longer closes
  // before it knows: it runs the handler, reads the typed result, and only then
  // decides whether closing is even correct. A sheet needs the panel gone but
  // takes the overlay itself; an embedded section needs the panel to STAY open;
  // a declined confirmation must leave the operator exactly where they were.
  // `ownsOverlay` is how the destination says which of those it is, so no arm
  // can be displaced by a close it did not expect — the reason the old code
  // gave for closing first.
  const runCommand = useCallback(async (cmd, {
    terminalInput = query,
    registeredHandler = null,
    preflightResult = null,
  } = {}) => {
    const command = cmd || { id: null, intent: null, label: terminalInput || "Command", enabled: true };

    // Captured synchronously inside the click, before anything unmounts.
    captureCommandTrigger();
    setTerminalResult(null);
    const startedAt = Date.now();
    const operation = ++operationView.current;
    const correlationId = mintCorrelationId();
    const identity = { commandId: command.id, intent: command.intent, correlationId };
    const resolvedHandler = handlerFor(command.intent);
    const registryHandler = registeredHandler === resolvedHandler ? registeredHandler : resolvedHandler;

    const settle = (raw, { keepOpen = false } = {}) => {
      const result = completeTerminalResult(
        normalizeCommandResult(intentOutcome(raw), identity),
        { command, input: terminalInput, handler: registryHandler },
      );
      if (operation !== operationView.current) return result;
      const staysInPanel = keepOpen || shouldKeepCommandPanelOpen(result, registryHandler);
      if (result.commandId && result.intent) {
        void emitCommandResultTelemetry({
          transport: axios,
          verseId,
          result,
          durationMs: Date.now() - startedAt,
        });
      }
      if (!staysInPanel && !result.ownsOverlay) close();

      // Inline receipts own reporting while the panel remains. Handoffs use
      // the platform reporter because this component is about to disappear.
      // `surfaced` still suppresses duplicates for shared handler arms.
      if (isSilentCommandOutcome(result)) {
        setTerminalResult(null);
      } else if (result.surfaced === true) {
        reportCommandResult(result);
      } else if (staysInPanel) {
        setTerminalResult(result);
        emitResultSignal(result);
      } else {
        reportCommandResult(result, { announceHandoff: true });
      }
      if (result.focus === COMMAND_FOCUS.RESTORE) {
        // DEFERRED ONE FRAME, and the browser spec is why.
        //
        // `close()` is a React state update, so the panel is still on screen
        // when this line runs. Restoring focus synchronously therefore SUCCEEDS
        // — onto a row that React unmounts a moment later, dropping focus on
        // `document.body`: the exact failure the restore exists to prevent,
        // arriving through a restore that reported success.
        //
        // After a frame the close has rendered, so `readCommandTrigger`'s
        // rendered-element check gives the honest answer and the launcher
        // fallback actually gets its turn.
        const restore = () => {
          if (restoreCommandTrigger()) return;
          if (staysInPanel && inputRef.current?.isConnected) {
            try { inputRef.current.focus(); return; } catch { /* use launcher fallback */ }
          }
          focusCommandLauncher();
        };
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(restore);
        else setTimeout(restore, 0);
      } else {
        clearCommandTrigger();
      }
      return result;
    };

    // Parser refusals use the exact same result/focus/reporting path as a
    // handler outcome, but have no command id or intent to send to telemetry.
    if (preflightResult) return settle(preflightResult, { keepOpen: true });

    if (command.enabled === false) {
      return settle(failed(
        COMMAND_REASON.PERMISSION_DENIED,
        command.disabledReason || `"${command.label || command.id}" is not available for your access level.`,
      ), { keepOpen: true });
    }

    if (!command.intent) {
      return settle(failed(
        COMMAND_REASON.UNKNOWN_COMMAND,
        "That row does not name an executable command. Nothing was run.",
      ), { keepOpen: true });
    }

    // A declared surface is the command's in-panel destination. This catches
    // terminal/search execution as well as section buttons, so an old sheet
    // intent cannot escape the panel merely because the row was invoked from
    // the header instead of its embedded form. Design Studio has no declared
    // surface and remains the intentional external handoff.
    const embeddedDestination = embeddedSurfaceByCommandId.get(command.id);
    // These commands own a focused task page/form; their legacy declarations
    // must not intercept them into a staff-only section.
    const ownsTask = command.intent === "OPEN_REPORT_TARGET_SHEET" || command.payload?.moderationPage;
    if (embeddedDestination && !ownsTask) {
      const section = embeddedDestination.initialSection || embeddedDestination.section;
      if (!visibleSections.some(item => item.key === section && item.status !== "unavailable")) {
        return settle(unavailable(COMMAND_REASON.TARGET_ABSENT, "This setting is not available for your access level."), { keepOpen: true });
      }
      applyEmbeddedNavigation(embeddedDestination);
      return intentOutcome(accepted({ focus: COMMAND_FOCUS.DESTINATION }));
    }

    // 1. The allowlist. `manifestCommands` is the one provider whose rows are
    //    not authored in this repository; before this check any non-empty
    //    string reached the switch, and an unmatched one closed the panel with
    //    a console warning. An unregistered intent now fails where the user can
    //    see it.
    if (!isPanelExecutable(cmd.intent)) {
      return settle(
        isRegisteredIntent(command.intent)
          ? failed(
            COMMAND_REASON.NOT_PANEL_EXECUTABLE,
            "That command isn't allowed to run from the panel. Nothing was changed.",
          )
          : failed(
            COMMAND_REASON.UNKNOWN_INTENT,
            `"${command.label || command.id}" points at a command this Verse doesn't have. Nothing was changed.`,
          ),
        { keepOpen: true },
      );
    }

    // 2. Confirmation, at the boundary rather than per destination. The
    //    registry is the authority: a manifest row may raise confirmation on a
    //    row that does not require it, never lower it on one that does.
    const confirmation = resolveConfirmation(command);
    if (confirmation.required) {
      const proceed = confirmation.action
        ? await confirmDestructive(confirmation.action, { name: command.label })
        : (typeof window !== "undefined" && typeof window.confirm === "function"
          && window.confirm(`${command.label}?\n\nThis cannot be undone from here.`) === true);
      if (!proceed) {
        // Declining leaves the panel open. The operator is mid-task and did not
        // ask to leave; closing on a decline would make "I changed my mind"
        // indistinguishable from "it ran".
        return settle(cancelled({ message: null }), { keepOpen: true });
      }
    }

    // 3. Run it, and wait. `handleIntent` is already async; what changed is
    //    that the panel now reads what it returns.
    let raw;
    try {
      raw = await emitIntent({
        type: command.intent,
        from: "CommandPanelBlock",
        payload: { ...(command.payload || {}), ...(['READER_RUNTIME_ACTION', 'SHOWCASE_RUNTIME_ACTION'].includes(command.intent)
          ? { commandPanelOrigin: { initialSection: effectiveActiveSection, initialQuery: query } } : {}) },
        correlationId,
        onPanelNavigate: applyEmbeddedNavigation,
      });
    } catch {
      raw = failed(
        COMMAND_REASON.HANDLER_THREW,
        "That command hit an error and stopped. Nothing was confirmed.",
      );
    }

    return settle(raw);
  }, [query, emitIntent, applyEmbeddedNavigation, embeddedSurfaceByCommandId, visibleSections, close, verseId, effectiveActiveSection]);

  const runTerminalInput = useCallback((selectedSuggestion = null) => {
    const resolution = resolveTerminalInput({
      input: query,
      commands: allCommands,
      members: terminalMemberState.members,
      membersStatus: terminalMemberState.status,
      selectedSuggestion,
    });
    if (!resolution.ok) {
      return runCommand(null, {
        terminalInput: query,
        preflightResult: resolution.result,
      });
    }
    return runCommand(resolution.command, {
      terminalInput: query,
      registeredHandler: resolution.handler,
    });
  }, [query, allCommands, terminalMemberState, runCommand]);

  const onKeyDown = useCallback((event) => {
    if (event.key === "Tab" && query.trim() && flat.length > 0) {
      event.preventDefault();
      const suggestion = flat[activeIndex] || flat[0];
      const completion = terminalCompletionText({ input: query, suggestion });
      const key = String(suggestion?.terminalSuggestionKey || suggestion?.id || "");
      setSelectionExplicit(true);
      if (completion !== query) {
        completionSelectionRef.current = key;
        setQuery(completion);
      }
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectionExplicit(true);
      setActiveIndex((i) => Math.min(flat.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectionExplicit(true);
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      // Data sections (Members / Resources / Insights) own their own
      // interactions; the header input is only a global command search there,
      // so Enter must not run a hidden row.
      if (!query.trim() && showDataSection) return;
      if (query.trim()) {
        void runTerminalInput(selectionExplicit ? flat[activeIndex] || null : null);
        return;
      }
      const cmd = flat[activeIndex];
      if (cmd) void runCommand(cmd, { terminalInput: cmd.label || cmd.id });
    } else if (event.key === "Escape") {
      event.preventDefault();
      goBack();
    }
  }, [flat, activeIndex, runCommand, runTerminalInput, goBack, showDataSection, query, selectionExplicit]);

  // Phone page titles (owner, 27 Oct): the header names the section and the
  // page's subtitle carries this Verse's name, caser Overview.
  const phoneSectionLabel = (section) => !phonePage ? section?.label
    : section?.key === 'recipe' ? 'Content and identity'
    : section?.key === 'moderation' && panelTier !== PANEL_TIER.OPERATOR ? 'Settings'
    : section?.label;
  const phoneSectionIcon = (key) => key === 'moderation' && phonePage && panelTier !== PANEL_TIER.OPERATOR ? Settings2 : (SECTION_ICONS[key] || Terminal);
  const activeSectionLabel = phoneSectionLabel(visibleSections.find((section) => section.key === effectiveActiveSection)) || 'Verse Home';
  const HeadlineIcon = phoneSectionIcon(effectiveActiveSection);
  const phonePageContext = useMemo(() => ({ icon: HeadlineIcon }), [HeadlineIcon]);
  const phoneCrumb = phonePage && phoneSection && !query.trim() ? activeSectionLabel : null;
  const phoneHeadline = `${phoneVerseTitle(rawPayload, verseName)} ${PHONE_PAGE_SUBTITLES[effectiveActiveSection] || activeSectionLabel}`;

  const phoneTaskPage = phonePage && phoneSection && (
    (showModerationServices && reportsAvailable)
    || (showAnalytics && Boolean(activeSectionPayload?.channelId))
  );

  // Recipe manifests can disable the operator console, but never the ordinary
  // audience shell: members and visitors still need its Verse facts and the
  // structural Exit action.
  if (!panelEnabled && panelTier === PANEL_TIER.OPERATOR) {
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
    <CommandPageGuard.Provider value={decisionGuardRef}>
    <CommandPanelPageContext.Provider value={phonePageContext}>
    <div
      ref={panelRef}
      className="v-command-panel v-command-panel--admin"
      data-role="command-panel"
      data-tier={panelTier}
      data-phone-page={phonePage ? 'true' : undefined}
      data-phone-section={phoneSection ? 'true' : 'false'}
      onInputCapture={phonePage ? (event) => {
        if (!event.target.closest('[data-cp-owned-dirty]') && !event.target.closest('.v-command-panel-search') && event.target.closest('form, [data-command-id]')) editedRef.current = true;
      } : undefined}
      tabIndex={-1}
      onKeyDown={panelTier === PANEL_TIER.OPERATOR ? undefined : (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          goBack();
        }
      }}
      role={phonePage ? 'region' : 'dialog'}
      aria-modal={phonePage ? undefined : 'true'}
      aria-label={panelTier === PANEL_TIER.OPERATOR ? "Verse command panel" : "Verse menu"}
    >
      <div className="v-command-panel-head">
        {/* Stage 2 (owner, 23 Oct): on a phone the page is named Command Panel
            in every Verse, centred. Its index has no Back; a page inside it
            has a bare <. The lit >_ button at the far right closes it. */}
        {phonePage && phoneSection && <button type="button" className="rd-command-back" onClick={goBack} aria-label="Back to Command Panel"><ChevronLeft size={28} strokeWidth={2} aria-hidden="true" /></button>}
        {/* Owner, 27 Oct: inside a page the title names it, Command Panel/Overview,
            so the page itself no longer repeats its section name. */}
        {phonePage && <div className="rd-command-name" data-crumb={phoneCrumb ? (phoneCrumb.length > 10 ? 'long' : 'short') : undefined}>{phoneCrumb ? <>Command Panel<span className="rd-command-crumb">/ {phoneCrumb}</span></> : 'Command Panel'}</div>}
        {phonePage && <button type="button" className="rd-command-toggle" onClick={close} aria-pressed="true" aria-label="Close Command Panel"><VerseCommandIcon /></button>}
        <span className="v-command-panel-head-glyph" aria-hidden="true">
          {panelTier === PANEL_TIER.OPERATOR
            ? <Terminal size={17} strokeWidth={2} />
            : <Settings2 size={18} strokeWidth={1.9} />}
        </span>
        {panelTier === PANEL_TIER.OPERATOR ? (
          !phoneTaskPage && <>
            <label className="v-command-panel-search" aria-label="Search or run commands">
              <Search size={17} strokeWidth={2} aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                className="v-command-panel-input"
                data-role="command-panel-input"
                placeholder={phonePage ? 'Search commands' : 'Search or run…  @members  #channels'}
                value={query}
                onChange={(e) => { setQuery(e.target.value); if (phonePage) setPhoneSection(true); }}
                onKeyDown={onKeyDown}
                autoComplete="off"
                aria-autocomplete="list"
                spellCheck={false}
              />
            </label>
            <span className="v-command-panel-head-hint" aria-hidden="true">Esc</span>
          </>
        ) : (
          <div className="v-command-panel-audience-head" data-role="command-panel-audience-heading">
            <strong>{panelTier === PANEL_TIER.MEMBER ? "Verse settings" : "Verse information"}</strong>
            <span>{panelTier === PANEL_TIER.MEMBER ? "Your account, membership and shared space" : "About the space you’re visiting"}</span>
          </div>
        )}
        {!phonePage && <>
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
        </>}
        <button
          type="button"
          className="v-command-panel-close"
          onClick={close}
          aria-label={panelTier === PANEL_TIER.OPERATOR ? "Close command panel" : "Close Verse menu"}
          data-role="command-panel-close"
        >
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="v-command-panel-body" data-role="command-panel-body">
        <nav
          className="v-command-panel-section-nav"
          data-role="command-panel-section-nav"
          aria-label={panelTier === PANEL_TIER.OPERATOR ? "Command sections" : "Verse menu sections"}
        >
          {visibleSections.map((section) => {
            const isDataSection = section.supply === "embedded" || !section.groups || section.groups.length === 0;
            const count = sectionCounts.get(section.key) || 0;
            const active = !query && effectiveActiveSection === section.key;
            const SectionIcon = phoneSectionIcon(section.key);
            return (
              <button
                key={section.key}
                type="button"
                className={`v-command-panel-section-btn ${active ? "is-active" : ""}`}
                data-role="command-panel-section-button"
                data-section={section.key}
                data-active={active ? "true" : "false"}
                onClick={() => guardPage(() => applyEmbeddedNavigation({ initialSection: section.key }))}
              >
                <span className="v-command-panel-section-main">
                  <span className="v-command-panel-section-icon" aria-hidden="true">
                    <SectionIcon size={16} strokeWidth={2} />
                  </span>
                  <span className="v-command-panel-section-label">{phoneSectionLabel(section)}</span>
                </span>
                {/* Embedded operational surfaces carry no command-row count. */}
                {!isDataSection && !(phonePage && section.key === 'moderation' && panelTier !== PANEL_TIER.OPERATOR) && <span className="v-command-panel-section-count">{count}</span>}
              </button>
            );
          })}
          {phonePage && <button type="button" className="v-command-panel-section-btn v-command-panel-index-exit"
            onClick={exitVerse} aria-label="Exit Verse" data-role="command-panel-exit-verse">
            <LogOut size={20} aria-hidden="true" /><span>Exit Verse</span>
          </button>}
        </nav>
        <div
          className="v-command-panel-content"
          data-role="command-panel-section-content"
          data-section={query ? "search" : effectiveActiveSection}
          data-live-context={liveRecipeState?.loading ? "loading" : (liveRecipeState ? "ready" : "none")}
        >
          <div className="v-command-panel-section-headline" data-role="command-panel-section-heading">
            {query
                ? (phonePage ? `Results for "${query}"` : `Terminal suggestions for "${query}"`)
              : (phonePage ? <>{phoneHeadline}<HeadlineIcon className="cp-task-title-icon" size={20} aria-hidden="true" /></> : (visibleSections.find((section) => section.key === effectiveActiveSection)?.label || "Verse Home"))}
          </div>
          {<CommandTerminalResult
            result={terminalResult}
            onClear={() => {
              setTerminalResult(null);
              try { inputRef.current?.focus(); } catch { /* focus is best-effort */ }
            }}
          />}
          {showOperatorVerseHome && (
            <CommandPanelOverviewSection commands={allCommands} onRunCommand={runCommand} sections={visibleSections} onNavigate={next => guardPage(() => applyEmbeddedNavigation(next))} />
          )}
          {showOperatorVerseHome && actor.role === 'owner' && verseId ? <CommandCommentsSetting /> : null}
          {showAudienceVerseHome && (
            <CommandPanelAudienceHomeSection
              actor={actor}
              tier={panelTier}
              commands={allCommands}
              recipeKey={recipeKey}
              onRunCommand={runCommand}
              onSurfaceResult={setTerminalResult}
              onExitVerse={exitVerse}
              showMembershipControls={!phonePage}
            />
          )}
          {showMemberSettings && (
            <CommandMemberSettingsPage commands={allCommands} onRunCommand={runCommand} actor={actor} recipeKey={recipeKey}
              onSurfaceResult={setTerminalResult} onExitVerse={exitVerse} />
          )}
          {showMembersDirectory && (
            <CommandPanelMembersSection
              initialMemberId={activeSectionPayload?.initialMemberId ?? null}
              initialMemberQuery={activeSectionPayload?.initialMemberQuery || ""}
              inviteAvailable={allCommands.some((command) => command?.id === "comms:invite" && command.enabled !== false)}
              reportAvailable={declaresReports(verseManifest?.runtime?.commandPanel?.capabilities)}
              onOpenInvite={() => {
                const inviteCommand = allCommands.find((command) => command?.id === "comms:invite") || null;
                if (inviteCommand) void runCommand(inviteCommand, { terminalInput: inviteCommand.label });
              }}
            />
          )}
          {showAbout && <CommandPanelAboutSection actor={actor} />}
          {showInsights && !showAnalytics && <CommandPanelInsightsSection />}
          {showVerseLogs && <CommandPanelVerseLogsSection />}
          {showAnalytics && (activeSectionPayload?.channelId
            ? <ChannelActivityPage key={`${verseId}:${activeSectionPayload.channelId}`} actor={actor} channelId={activeSectionPayload.channelId} />
            : <CommandPanelAnalyticsSection />)}
          {showDiagnostics && <CommandPanelDiagnosticsSection />}
          {showContentPolicy && <CommandContentPolicy key={verseId} verseId={verseId} />}
          {showNativeDesign && (
            <CommandPanelDesignSection commands={allCommands} onRunCommand={runCommand} />
          )}
          {showModerationServices && <CommandPanelServicesForSection section="moderation" />}
          {showModerationServices && reportsAvailable && !activeSectionPayload?.focusCommandId && (
            activeSectionPayload?.moderationPage === 'access'
              ? <ChannelAccessPage key={verseId} ctx={{ verseId, isOwner: actor.role === 'owner' }} />
              : <ModerationReportsPage key={verseId} actor={actor} initialPage={activeSectionPayload?.moderationPage}
                allowRestricted={allCommands.some(command => command.payload?.moderationPage === 'restricted' && command.enabled !== false)} />
          )}
          {showResourceLibrary && (
            <CommandPanelResourcesSection
              initialAction={activeSectionPayload?.resourceAction || null}
              initialPlacement={activeSectionPayload?.resourcePlacement || null}
              onExit={setupOrigin.current ? returnToSetup : undefined}
              attachmentScopes={readAttachmentScopes(verseManifest)}
              mineOnly={false}
            />
          )}
          {(showRecipeControls || showSectionControls) && (
            <>
              <CommandPanelRecipeControlsSection
                phonePage={phonePage}
                focusCommandId={activeSectionPayload?.focusCommandId}
                focusSubject={activeSectionPayload?.focusSubject}
                onOpenControl={(commandId, focusSubject) => guardPage(() => applyEmbeddedNavigation({ initialSection: effectiveActiveSection, focusCommandId: commandId, focusSubject }))}
                controls={declaredControls}
                commands={allCommands}
                onRunCommand={runCommand}
                section={effectiveActiveSection}
                optionSources={declaredOptionSources}
                // A control surface reports its own typed result in its own body,
                // beside the control that produced it. The parent only resets
                // its dirty guard on a confirmed save, without a second receipt.
                onSurfaceResult={result => { if (["confirmed", "pending_review"].includes(result.outcomeState)) editedRef.current = false; }}
                onRefresh={async () => {
                  if (typeof refreshRecipeState === "function") await refreshRecipeState({ quiet: true });
                  if (typeof refreshVerseRooms === "function") {
                    try { await refreshVerseRooms(); } catch { /* best-effort, as the sheet host was */ }
                  }
                }}
              />
              {/* Owner, 28 Oct: the Danger zone is open on the page itself, last. */}
              {showRecipeControls && (
                <CommandPanelVerseLifecycleControl actor={actor} onSurfaceResult={setTerminalResult} inline={phonePage} />
              )}
            </>
          )}
          {showSetup && (
            <CommandSetupPage
              rawPayload={rawPayload}
              verseManifest={verseManifest}
              recipeState={recipeState}
              commands={allCommands}
              onRunCommand={runCommand}
            />
          )}
          {!showDataSection && !showModerationServices && flat.length === 0 && (
            <div className="v-command-panel-empty" data-role="command-panel-empty">
              {query
                ? (parsedTerminalQuery.namespace === TERMINAL_NAMESPACE.MEMBER
                    && terminalMemberState.status === "loading"
                  ? "Loading member suggestions…"
                  : `No terminal suggestions match "${query}".`)
                : "No commands are available in this section yet."}
            </div>
          )}
          {!showDataSection && grouped.map((group) => (
            <div className="v-command-panel-group" key={group.key} data-group={group.key}>
              {/* On a phone page a single group is the page itself: its name is the subtitle. */}
              {(!phonePage || query || grouped.length > 1) && <div className="v-command-panel-group-label">{group.label}</div>}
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
                    key={cmd.terminalSuggestionKey || cmd.id}
                    type="button"
                    className={classes}
                    data-role="command-panel-item"
                    data-command-id={cmd.id}
                    data-source={cmd.source || ""}
                    data-status={cmd.status || ""}
                    data-required-role={cmd.requiredRole || ""}
                    data-enabled={cmd.enabled ? "true" : "false"}
                    data-terminal-kind={cmd.terminalEntity?.kind || "command"}
                    data-tone={cmd.danger ? "danger" : undefined}
                    disabled={isDisabled}
                    aria-describedby={describedBy}
                    onMouseEnter={() => {
                      setActiveIndex(flatIdx);
                      if (query.trim()) setSelectionExplicit(true);
                    }}
                    onClick={() => {
                      if (query.trim()) void runTerminalInput(cmd);
                      else void runCommand(cmd, { terminalInput: cmd.label || cmd.id });
                    }}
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
                      <span className="v-command-panel-item-label">{phonePage && isVerseReport(cmd) ? "Report this Verse" : cmd.label}</span>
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
                    {(cmd.description || cmd.disabledReason || (phonePage && isVerseReport(cmd))) && (
                      <span
                        id={describedBy}
                        className="v-command-panel-item-reason"
                      >
                        {cmd.disabledReason || cmd.description || "Flag this shared space for review."}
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
        <span className="v-command-panel-hint">
          {panelTier === PANEL_TIER.OPERATOR
            ? "↑ ↓ navigate · Tab complete · ⏎ run · @ member · # channel · Esc close"
            : "Exit Verse returns to your Verse list · Esc closes this menu"}
        </span>
      </div>
      {/*
        A DIRECT CHILD OF THE PANEL ROOT, deliberately. The dialog marks its own
        siblings `inert` to produce modality without a second `aria-modal`
        claim, and "siblings" is only the head/body/foot if it is mounted here.
        Nesting it inside the body would leave the head and foot reachable.
      */}
      <ConfirmDestructiveDialog />
    </div>
    <CommandLeaveSheet open={leavePage} onKeepEditing={() => { leaveAction.current = null; setLeavePage(false); }} onDiscard={() => {
      const proceed = leaveAction.current; leaveAction.current = null; editedRef.current = false; setLeavePage(false); proceed?.();
    }} />
    </CommandPanelPageContext.Provider>
    </CommandPageGuard.Provider>
  );
}

// SELF-VERSE REBUILD — Phase 8 Boundary Banner
// Owner: self-verse-only
// Policy: Verse owner control room. Reads the canonical control-plane snapshot
//   from `GET /verses/:id/admin/overview`, mutates through
//   `PATCH /verses/:id/admin/config`, and keeps the UI honest when the
//   current repo does not fully implement every handoff control contract.
// See: docs/self-verse-rebuild/phase-8/PHASE_8_LOGIC_HANDOFF_FOR_CODEX.md

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useVerse } from "../../verseContext.js";
import axios from "../../axios.jsx";
import { DEFAULT_SURFACE_OPTIONS, STYLE_PROFILE_OPTIONS } from "../../verseBuilderCatalog.js";
import "../../verse.css";

const SAFE_TONE_OPTIONS = [
  {
    key: "intimate",
    label: "Intimate",
    description: "Comfortable spacing and a quieter social register.",
  },
  {
    key: "expressive",
    label: "Expressive",
    description: "Balanced default posture for a mixed feed and shell.",
  },
  {
    key: "archival",
    label: "Archival",
    description: "Compact, denser posture with heavier reading emphasis.",
  },
  {
    key: "electric",
    label: "Electric",
    description: "Dense, brighter velocity with faster visual rhythm.",
  },
];

const PRIVACY_OPTIONS = [
  { key: "invite_only", label: "Invite only" },
  { key: "unlisted", label: "Unlisted" },
  { key: "public", label: "Public" },
];

const LAYOUT_OPTIONS = [
  { key: "three_region", label: "Three region" },
  { key: "one_region", label: "One region" },
];

const SAFE_FEED_FAMILY_OPTIONS = [
  {
    key: "image_dominant",
    label: "Image dominant",
    description: "Visual-first feed posture with masonry-style emphasis.",
  },
  {
    key: "text_image",
    label: "Text + image",
    description: "Mixed writing and media with composition control.",
  },
  {
    key: "text_only",
    label: "Text only",
    description: "Reader-first longform posture.",
  },
  {
    key: "video_long",
    label: "Long video",
    description: "Watch-page-oriented longer-form programming.",
  },
  {
    key: "video_short",
    label: "Short video",
    description: "Rail-style short-form video posture.",
  },
];

const FEED_COMPOSITION_OPTIONS = [
  { key: "text_first", label: "Text first" },
  { key: "image_first", label: "Image first" },
];

const NAVBAR_PRESETS = Object.freeze({
  standard: {
    label: "Standard",
    copy: "Search-centered default shell.",
    slots: {
      left: [{ type: "title" }],
      center: [{ type: "search" }],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "profile" }],
    },
  },
  control: {
    label: "Control",
    copy: "Inbox, settings, and profile in a denser command lane.",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "inbox" }, { type: "settings" }, { type: "profile" }],
    },
  },
  quiet: {
    label: "Quiet",
    copy: "Minimal shell with room access and an exit affordance.",
    slots: {
      left: [{ type: "title" }],
      center: [],
      right: [{ type: "action", label: "Rooms", intent: "OPEN_ROOMS" }, { type: "exit" }],
    },
  },
});

const CAPABILITY_ITEMS = [
  {
    id: "capabilities.boards",
    capabilityKey: "boards",
    builderKey: "boards",
  },
  {
    id: "capabilities.chatRoom",
    capabilityKey: "chatRoom",
    builderKey: "chat_room",
  },
  {
    id: "capabilities.discoveryRail",
    capabilityKey: "discoveryRail",
    builderKey: "discovery_rail",
  },
  {
    id: "capabilities.gathering",
    capabilityKey: "gathering",
    builderKey: "gathering",
  },
  {
    id: "capabilities.resources",
    capabilityKey: "resources",
    builderKey: null,
    readOnly: true,
  },
];

const BEHAVIOR_UI_GAPS = Object.freeze({
  "behaviors.feedSort":
    "The current compiler emits `feed.sort` from registry defaults only. Owner edits are not wired through `/admin/config` yet, so this card is view-only.",
  "behaviors.navigationDrawer":
    "The current compiler derives drawer promotion from declared defaults and the navbar slots. Owner behavior mutation for this control is not wired today.",
  "behaviors.chatPresence":
    "The control registry marks chat presence as Rora-reserved, but there is no Phase 8 request endpoint for cadence adjustments. This card stays view-only.",
});

const BEHAVIOR_CONTROL_IDS = Object.freeze({
  "feed.sort": "behaviors.feedSort",
  "chat.presence": "behaviors.chatPresence",
  "navigation.drawer": "behaviors.navigationDrawer",
  "feed.contentEmphasis": "behaviors.feedContentEmphasis",
  "feed.discoveryPosture": "behaviors.feedDiscoveryPosture",
  "board.ordering": "behaviors.boardOrdering",
  "community.conversationPosture": "behaviors.communityConversationPosture",
  "member.onboardingPosture": "behaviors.memberOnboardingPosture",
  "verse.errorRecovery": "behaviors.verseErrorRecovery",
  "verse.ownerGuidance": "behaviors.verseOwnerGuidance",
  "verse.integrityPosture": "behaviors.verseIntegrityPosture",
  "verse.healthPosture": "behaviors.verseHealthPosture",
  "verse.maintenancePosture": "behaviors.verseMaintenancePosture",
  "verse.growthPosture": "behaviors.verseGrowthPosture",
});

const SUPPORT_STATE_TONES = Object.freeze({
  enabled: "accent",
  disabled: "neutral",
  degraded: "warning",
  future: "neutral",
  unavailable: "danger",
});

const SUPPORT_IMPLEMENTATION_TONES = Object.freeze({
  active: "accent",
  partial: "warning",
  future: "neutral",
  unavailable: "danger",
});

const CONTRACT_MISMATCH_NOTES = Object.freeze([
  "The current manifest projection omits `identity.tagline` and `identity.description`; this UI reads those values from the live control rows instead.",
  "Behavior controls are present in the overview taxonomy, but the current compiler does not accept owner behavior patches through `/admin/config`. The behavior cards remain honest read-only views.",
  "Archetype is creation-locked in Phase 9. The control room shows it as compile truth, but does not mutate it after launch.",
  "Verse-wide member role, kick, and ban controls are not exposed by the current backend. Community membership posture is rendered as read-only.",
  "Lifecycle archive/delete endpoints are still deferred. Advanced renders disabled placeholders instead of fake destructive actions.",
]);

const DEFAULT_CLASSES = Object.freeze({
  HOT: "HOT",
  GUARDED: "GUARDED",
  STAGED: "STAGED",
  MIGRATION_BOUND: "MIGRATION_BOUND",
  LOCKED: "LOCKED",
  // PHASE-10B Task 6: a control whose registry row labels it owner-mutable
  // but whose mutation handler is not wired yet. Behaves like LOCKED at
  // the mutation edge; the UI labels it as "wiring pending".
  LOCKED_DISPLAY: "LOCKED_DISPLAY",
  RORA_RESERVED: "RORA_RESERVED",
});

const SAFE_SLUG_MAX_LENGTH = 40;

function safeString(value, fallback = "") {
  if (value == null) return fallback;
  return String(value);
}

function hasKeys(value) {
  return !!value && typeof value === "object" && Object.keys(value).length > 0;
}

function toNumber(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function toYesNo(value) {
  return value ? "Yes" : "No";
}

function detectNavbarPreset(slots) {
  const current = JSON.stringify(slots || {});
  for (const [key, preset] of Object.entries(NAVBAR_PRESETS)) {
    if (JSON.stringify(preset.slots) === current) return key;
  }
  return "custom";
}

function formatAbsoluteDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return safeString(value, "—");
  return parsed.toLocaleString();
}

function formatRelativeDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  const diffMs = parsed.getTime() - Date.now();
  const absMs = Math.abs(diffMs);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (absMs < minute) return diffMs >= 0 ? "in under a minute" : "under a minute ago";
  if (absMs < hour) {
    const minutes = Math.round(absMs / minute);
    return diffMs >= 0 ? `in ${minutes}m` : `${minutes}m ago`;
  }
  if (absMs < day) {
    const hours = Math.round(absMs / hour);
    return diffMs >= 0 ? `in ${hours}h` : `${hours}h ago`;
  }
  const days = Math.round(absMs / day);
  return diffMs >= 0 ? `in ${days}d` : `${days}d ago`;
}

function formatCount(value) {
  return toNumber(value, 0).toLocaleString();
}

function formatMetricValue(metric) {
  if (!metric || metric.available === false) return "—";
  if (metric.value == null || metric.value === "") return "—";
  if (typeof metric.value === "number") return metric.value.toLocaleString();
  if (String(metric.value).includes("T")) return formatRelativeDate(metric.value);
  return safeString(metric.value, "—");
}

function metricTooltip(metric) {
  if (!metric) return "";
  if (metric.available === false) return safeString(metric.reason, "");
  if (metric.value && String(metric.value).includes("T")) return formatAbsoluteDate(metric.value);
  return "";
}

function formatAuditAction(value) {
  return safeString(value, "unknown").replaceAll(".", " ").replaceAll("_", " ");
}

function auditActorLabel(entry) {
  if (!entry) return "—";
  if (entry.actorUserId) return `user ${entry.actorUserId}`;
  if (entry.actorSubaccountId) return `subaccount ${entry.actorSubaccountId}`;
  return "system";
}

function auditTargetLabel(entry) {
  if (!entry) return "—";
  const type = safeString(entry.targetType, "");
  const id = safeString(entry.targetId, "");
  if (type && id) return `${type} ${id}`;
  return type || id || "verse";
}

function auditImpactLabel(entry) {
  const impact = entry?.impact;
  if (!impact || typeof impact !== "object") return null;
  const summary = impact.summary && typeof impact.summary === "object" ? impact.summary : null;
  return (
    summary?.compositeClass
    || summary?.safetyClass
    || impact.compositeClass
    || impact.safetyClass
    || impact.class
    || null
  );
}

function safetyTone(safetyClass) {
  switch (safeString(safetyClass)) {
    case "HOT":
      return "hot";
    case "GUARDED":
      return "guarded";
    case "STAGED":
      return "staged";
    case "MIGRATION_BOUND":
      return "migration";
    case "RORA_RESERVED":
      return "reserved";
    case "LOCKED":
      return "locked";
    case "LOCKED_DISPLAY":
      // PHASE-10B Task 6: visually distinct from LOCKED so the owner sees
      // the card is read-only because mutation isn't wired yet, not
      // because the control is permanently platform-locked.
      return "locked-display";
    default:
      return "neutral";
  }
}

function statusToneFromActive(active) {
  return active ? "accent" : "neutral";
}

function statusToneFromSupportState(state) {
  return SUPPORT_STATE_TONES[safeString(state)] || "neutral";
}

function statusToneFromImplementation(state) {
  return SUPPORT_IMPLEMENTATION_TONES[safeString(state)] || "neutral";
}

function formatEnumLabel(value) {
  return safeString(value, "unknown").replaceAll("_", " ");
}

function behaviorControlId(behaviorId) {
  return BEHAVIOR_CONTROL_IDS[behaviorId] || null;
}

function buildControlsMap(overview) {
  return new Map((overview?.controls || []).map((control) => [control.id, control]));
}

function buildRoraMap(overview) {
  return new Map((overview?.rora?.surfaces || []).map((surface) => [surface.id, surface]));
}

function currentControlValue(controlsById, id, fallback = null) {
  const control = controlsById.get(id);
  if (!control) return fallback;
  if (control.currentValue == null) return fallback;
  return control.currentValue;
}

function buildBaseValues(overview, rawVerse) {
  if (!overview) return null;
  const controlsById = buildControlsMap(overview);
  const manifest = overview.manifest || {};
  const manifestIdentity = manifest.identity || {};
  const manifestRuntime = manifest.runtime || {};
  const governance = overview.governance || {};

  return {
    identity: {
      name: safeString(currentControlValue(controlsById, "identity.name", manifestIdentity.name), ""),
      tagline: safeString(currentControlValue(controlsById, "identity.tagline", manifestIdentity.tagline), ""),
      description: safeString(currentControlValue(controlsById, "identity.description", manifestIdentity.description), ""),
      tone: safeString(currentControlValue(controlsById, "identity.tone", manifestIdentity.tone || SAFE_TONE_OPTIONS[1].key), SAFE_TONE_OPTIONS[1].key),
      slug: safeString(overview?.verse?.slug || currentControlValue(controlsById, "identity.slug", ""), ""),
      privacy: safeString(currentControlValue(controlsById, "posture.privacy", manifest.privacy || "invite_only"), "invite_only"),
    },
    layout: {
      archetype: safeString(currentControlValue(controlsById, "runtime.archetype", manifestRuntime.archetype || "hybrid_club"), "hybrid_club"),
      styleProfile: safeString(currentControlValue(controlsById, "runtime.styleProfile", manifestRuntime.styleProfile || "social_dark"), "social_dark"),
      defaultSurface: safeString(currentControlValue(controlsById, "runtime.defaultSurface", manifestRuntime.defaultSurface || "feed"), "feed"),
      layoutPreset: safeString(currentControlValue(controlsById, "runtime.layoutPreset", manifestRuntime.layoutPreset || "three_region"), "three_region"),
      useDrawer: currentControlValue(controlsById, "runtime.useDrawer", manifestRuntime.useDrawer) === true,
      navbarPreset: safeString(
        currentControlValue(
          controlsById,
          "runtime.navbarPreset",
          detectNavbarPreset(rawVerse?.builder_config?.navbar?.slots || rawVerse?.routes?.feed?.features?.find((feature) => feature?.type === "navbar")?.props?.slots),
        ),
        "standard",
      ),
    },
    feed: {
      feedFamily: safeString(currentControlValue(controlsById, "runtime.feedFamily", manifestRuntime.feedFamily || "image_dominant"), "image_dominant"),
      feedCompositionMode: currentControlValue(controlsById, "runtime.feedCompositionMode", manifestRuntime.feedCompositionMode) ?? null,
    },
    features: {
      boards: currentControlValue(controlsById, "capabilities.boards", overview?.capabilities?.boards?.active) === true,
      chat_room: currentControlValue(controlsById, "capabilities.chatRoom", overview?.capabilities?.chatRoom?.active) === true,
      discovery_rail: currentControlValue(controlsById, "capabilities.discoveryRail", overview?.capabilities?.discoveryRail?.active) === true,
      gathering: currentControlValue(controlsById, "capabilities.gathering", overview?.capabilities?.gathering?.active) === true,
    },
    assistance: {
      moderationAssist: safeString(
        currentControlValue(controlsById, "moderation.roraAssist", governance?.moderation?.roraAssist || "off"),
        "off",
      ),
      roraCanIndex: governance?.roraCanIndex === true,
      roraCanRecommend: governance?.roraCanRecommend === true,
    },
  };
}

function buildPreviewSummary(preview) {
  const manifest = preview?.compiled_payload?.manifest || null;
  return {
    slug: safeString(preview?.builder_config?.slug || manifest?.identity?.slug, "—"),
    privacy: safeString(manifest?.privacy || preview?.builder_config?.privacy, "—"),
    archetype: safeString(manifest?.runtime?.archetype, "—"),
    styleProfile: safeString(manifest?.runtime?.styleProfile, "—"),
    defaultSurface: safeString(manifest?.runtime?.defaultSurface, "—"),
    layoutPreset: safeString(manifest?.runtime?.layoutPreset, "—"),
    useDrawer: manifest?.runtime?.useDrawer === true,
    feedFamily: safeString(manifest?.runtime?.feedFamily, "—"),
    feedLayoutFamily: safeString(manifest?.runtime?.feedLayoutFamily, "—"),
    feedFocusMode: safeString(manifest?.runtime?.feedFocusMode, "—"),
    capabilities: manifest?.capabilities || {},
    payloadVersionNext: preview?.payload_version_next ?? null,
    manifest,
  };
}

function SafetyBadge({ value }) {
  if (!value) return null;
  return (
    <span className={`vop-safetyBadge vop-safetyBadge--${safetyTone(value)}`}>
      {safeString(value, "UNKNOWN").replaceAll("_", " ")}
    </span>
  );
}

function StatusChip({ tone = "neutral", title = "", children }) {
  return (
    <span className={`vop-statusBadge vop-statusBadge--${tone}`} title={title || undefined}>
      {children}
    </span>
  );
}

function PolicyRows({ policy }) {
  const entries = Object.entries(policy || {});
  if (!entries.length) return <div className="vop-emptyState">No policy fields returned.</div>;
  return (
    <div className="vop-summaryTable">
      {entries.map(([key, value]) => (
        <div key={key} className="vop-summaryRow">
          <span>{key}</span>
          <strong>
            {Array.isArray(value)
              ? value.join(", ")
              : typeof value === "boolean"
              ? toYesNo(value)
              : value == null
              ? "—"
              : safeString(value)}
          </strong>
        </div>
      ))}
    </div>
  );
}

function policyCopy(policy) {
  return JSON.parse(JSON.stringify(policy || {}));
}

function BehaviorPolicyEditor({ behavior, control, onApply }) {
  const [draft, setDraft] = useState(() => policyCopy(behavior?.policy));

  useEffect(() => {
    setDraft(policyCopy(behavior?.policy));
  }, [behavior?.id, behavior?.policy]);

  if (!behavior?.id) return null;

  const knownControl = !!control;
  const isOwnerMutable = knownControl && control.ownerMutable === true;
  const blockedReason = !knownControl
    ? "Unknown behavior id. The UI will not send an unregistered behavior patch."
    : !isOwnerMutable
    ? "Rora-reserved or view-only policy. Owner changes are blocked at the UI and API edge."
    : "";

  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const numberUpdate = (key, value, fallback = 0) => {
    const next = Number(value);
    update(key, Number.isFinite(next) ? next : fallback);
  };

  function renderEditor() {
    switch (behavior.id) {
      case "feed.sort":
        return (
          <label className="vop-field">
            <span>Default sort</span>
            <select value={draft.defaultSort || "trending"} onChange={(event) => update("defaultSort", event.target.value)}>
              <option value="trending">Trending</option>
              <option value="latest">Latest</option>
            </select>
          </label>
        );
      case "feed.contentEmphasis":
        return (
          <>
            <label className="vop-field">
              <span>Emphasis</span>
              <select value={draft.emphasis || "mixed"} onChange={(event) => update("emphasis", event.target.value)}>
                <option value="media">Media</option>
                <option value="text">Text</option>
                <option value="mixed">Mixed</option>
                <option value="editorial">Editorial</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Media weight</span>
              <input type="number" min="0" max="1" step="0.05" value={draft.mediaWeight ?? 0.5} onChange={(event) => numberUpdate("mediaWeight", event.target.value, 0.5)} />
            </label>
          </>
        );
      case "feed.discoveryPosture":
        return (
          <>
            <label className="vop-field">
              <span>Rail</span>
              <select value={draft.rail || "auto"} onChange={(event) => update("rail", event.target.value)}>
                <option value="auto">Auto</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Surface</span>
              <select value={draft.surface || "feed"} onChange={(event) => update("surface", event.target.value)}>
                <option value="feed">Feed</option>
                <option value="side">Side</option>
                <option value="modal">Modal</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Max items</span>
              <input type="number" min="0" max="50" step="1" value={draft.maxItems ?? 12} onChange={(event) => numberUpdate("maxItems", event.target.value, 12)} />
            </label>
          </>
        );
      case "board.ordering":
        return (
          <>
            <label className="vop-field">
              <span>Default order</span>
              <select value={draft.defaultOrder || "recent"} onChange={(event) => update("defaultOrder", event.target.value)}>
                <option value="recent">Recent</option>
                <option value="curated">Curated</option>
                <option value="collected">Collected</option>
              </select>
            </label>
            <label className="vop-toggle">
              <input type="checkbox" checked={draft.allowMemberSort === true} onChange={(event) => update("allowMemberSort", event.target.checked)} />
              <span>Allow member sort</span>
            </label>
          </>
        );
      case "community.conversationPosture":
        return (
          <>
            <label className="vop-field">
              <span>Posture</span>
              <select value={draft.posture || "secondary"} onChange={(event) => update("posture", event.target.value)}>
                <option value="primary">Primary</option>
                <option value="secondary">Secondary</option>
                <option value="auxiliary">Auxiliary</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Surfacing</span>
              <select value={draft.surfacingPolicy || "route"} onChange={(event) => update("surfacingPolicy", event.target.value)}>
                <option value="inline">Inline</option>
                <option value="drawer">Drawer</option>
                <option value="route">Route</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Primary room</span>
              <input type="text" value={draft.primaryRoom || ""} onChange={(event) => update("primaryRoom", event.target.value.trim() || null)} />
            </label>
          </>
        );
      case "member.onboardingPosture":
        return (
          <>
            <label className="vop-field">
              <span>Posture</span>
              <select value={draft.posture || "lightweight"} onChange={(event) => update("posture", event.target.value)}>
                <option value="lightweight">Lightweight</option>
                <option value="guided">Guided</option>
                <option value="gated">Gated</option>
              </select>
            </label>
            <label className="vop-toggle">
              <input type="checkbox" checked={draft.requireBio === true} onChange={(event) => update("requireBio", event.target.checked)} />
              <span>Require bio</span>
            </label>
            <label className="vop-field">
              <span>Default landing</span>
              <select value={draft.defaultLanding || "feed"} onChange={(event) => update("defaultLanding", event.target.value)}>
                <option value="feed">Feed</option>
                <option value="messages">Messages</option>
                <option value="board">Board</option>
                <option value="profile">Profile</option>
                <option value="settings">Settings</option>
              </select>
            </label>
          </>
        );
      case "verse.errorRecovery":
        return (
          <>
            <label className="vop-field">
              <span>Posture</span>
              <select value={draft.posture || "surface"} onChange={(event) => update("posture", event.target.value)}>
                <option value="silent_retry">Silent retry</option>
                <option value="surface">Surface</option>
                <option value="escalate">Escalate</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Retry attempts</span>
              <input type="number" min="0" max="5" value={draft.retryAttempts ?? 2} onChange={(event) => numberUpdate("retryAttempts", event.target.value, 2)} />
            </label>
            <label className="vop-field">
              <span>Escalate after</span>
              <input type="number" min="1" max="50" value={draft.escalateAfter ?? 3} onChange={(event) => numberUpdate("escalateAfter", event.target.value, 3)} />
            </label>
          </>
        );
      case "verse.ownerGuidance":
        return (
          <>
            <label className="vop-field">
              <span>Posture</span>
              <select value={draft.posture || "on_demand"} onChange={(event) => update("posture", event.target.value)}>
                <option value="off">Off</option>
                <option value="on_demand">On demand</option>
                <option value="proactive">Proactive</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Preferred channel</span>
              <select value={draft.preferredChannel || "control_room"} onChange={(event) => update("preferredChannel", event.target.value)}>
                <option value="control_room">Control room</option>
                <option value="inbox">Inbox</option>
                <option value="email">Email</option>
              </select>
            </label>
            <label className="vop-field">
              <span>Digest</span>
              <select value={draft.digestFrequency || "weekly"} onChange={(event) => update("digestFrequency", event.target.value)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="never">Never</option>
              </select>
            </label>
          </>
        );
      case "verse.integrityPosture":
        return (
          <>
            <label className="vop-field">
              <span>Posture</span>
              <select value={draft.posture || "balanced"} onChange={(event) => update("posture", event.target.value)}>
                <option value="lenient">Lenient</option>
                <option value="balanced">Balanced</option>
                <option value="strict">Strict</option>
              </select>
            </label>
            <label className="vop-toggle">
              <input type="checkbox" checked={draft.autoQuarantine === true} onChange={(event) => update("autoQuarantine", event.target.checked)} />
              <span>Auto quarantine</span>
            </label>
            <label className="vop-field">
              <span>Member report weight</span>
              <select value={draft.memberReportWeight || "normal"} onChange={(event) => update("memberReportWeight", event.target.value)}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="elevated">Elevated</option>
              </select>
            </label>
          </>
        );
      default:
        return null;
    }
  }

  const editable = isOwnerMutable && renderEditor();
  const applyPolicy = () => {
    let nextPolicy = policyCopy(draft);
    if (behavior.id === "feed.sort") {
      const defaultSort = nextPolicy.defaultSort || "trending";
      nextPolicy = {
        ...nextPolicy,
        defaultSort,
        allowedSorts: Array.isArray(nextPolicy.allowedSorts) && nextPolicy.allowedSorts.length
          ? Array.from(new Set([...nextPolicy.allowedSorts, defaultSort]))
          : ["trending", "latest"],
      };
    }
    onApply?.(behavior.id, nextPolicy, control?.label || behavior.id);
  };

  return (
    <div className="vop-surfaceCard">
      <div className="vop-cardHeader">
        <div>
          <h5 className="vop-cardTitle">{control?.label || behavior.id}</h5>
          <p className="vop-screenNote">{control?.description || "Unknown behavior id."}</p>
        </div>
        <div className="vop-inlineActions">
          <SafetyBadge value={control?.safetyClass} />
          <StatusChip tone={isOwnerMutable ? "accent" : "warning"}>{isOwnerMutable ? "Owner control" : "View only"}</StatusChip>
        </div>
      </div>
      <p className="vop-note">{safeString(behavior.humanReadable, "No behavior summary available.")}</p>
      <PolicyRows policy={behavior.policy} />
      {editable ? <div className="vop-behaviorEditor">{editable}</div> : null}
      {blockedReason ? <p className="vop-screenNote">{blockedReason}</p> : null}
      <button className="vop-button vop-button--accent" type="button" onClick={applyPolicy} disabled={!editable}>
        Dry-run behavior change
      </button>
    </div>
  );
}

function ChangedFieldsList({ changedFields = [], controlsById }) {
  if (!Array.isArray(changedFields) || changedFields.length === 0) {
    return <div className="vop-emptyState">No changed fields were reported for this action.</div>;
  }

  return (
    <div className="vop-list">
      {changedFields.map((field) => {
        const control = controlsById.get(field.controlId);
        return (
          <div key={`${field.controlId}-${field.fieldPath}`} className="vop-dataRow">
            <div className="vop-dataRowMain">
              <strong>{control?.label || field.controlId}</strong>
              <span className="vop-dataRowMeta">{field.fieldPath}</span>
            </div>
            <SafetyBadge value={field.safetyClass} />
          </div>
        );
      })}
    </div>
  );
}

function ActionOverlay({ state, controlsById, memberMetric, onClose, onConfirm, busy }) {
  if (!state) return null;

  const summary = state.impact?.summary || {};
  const previewSummary = state.kind === "preview" ? buildPreviewSummary(state.preview) : null;
  const memberCopy = memberMetric?.available === false
    ? "This change will be visible to all members."
    : `This change will be visible to ${formatCount(memberMetric?.value)} members.`;

  return (
    <div className="vop-overlayFrame" role="presentation">
      <div className="vop-overlayBackdrop" onClick={busy ? undefined : onClose} />
      <div className={`vop-overlayPanel ${state.kind === "preview" ? "vop-overlayPanel--drawer" : "vop-overlayPanel--modal"}`}>
        <div className="vop-panelHeader">
          <div>
            <p className="vop-eyebrow">{state.kind === "preview" ? "Preview publish" : "Confirm action"}</p>
            <h3 className="vop-title vop-title--overlay">{state.title}</h3>
            <p className="vop-screenNote">{state.copy}</p>
          </div>
          <button className="vop-button vop-button--secondary" type="button" onClick={onClose} disabled={busy}>
            Close
          </button>
        </div>

        <div className="vop-overlayBody">
          <div className="vop-inlineActions">
            <SafetyBadge value={summary.compositeClass} />
            {summary.requiresMemberWarn ? <StatusChip tone="warning">{memberCopy}</StatusChip> : null}
            {summary.hasRequestOnly ? <StatusChip tone="accent">Request only</StatusChip> : null}
          </div>

          {state.kind === "confirm" && state.artifactHint ? (
            <div className="vop-sectionCard vop-sectionCard--warning">
              <p className="vop-eyebrow">Affected artifacts</p>
              <strong className="vop-cardValue">
                {state.artifactHint.artifactCountAvailable
                  ? formatCount(state.artifactHint.artifactCount)
                  : "—"}
              </strong>
              <p className="vop-screenNote">
                {state.artifactHint.artifactCountAvailable
                  ? "This mutation touches existing live artifacts."
                  : safeString(state.artifactHint.reason, "Artifact count unavailable.")}
              </p>
            </div>
          ) : null}

          {state.kind === "preview" && previewSummary ? (
            <div className="vop-commandGrid">
              <div className="vop-sectionCard">
                <p className="vop-eyebrow">Next identity</p>
                <div className="vop-keyValueList">
                  <div className="vop-keyValueRow">
                    <span>Slug</span>
                    <strong className="vop-mono">{previewSummary.slug}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Privacy</span>
                    <strong>{previewSummary.privacy}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Payload version</span>
                    <strong>#{previewSummary.payloadVersionNext ?? "—"}</strong>
                  </div>
                </div>
              </div>

              <div className="vop-sectionCard">
                <p className="vop-eyebrow">Next runtime</p>
                <div className="vop-keyValueList">
                  <div className="vop-keyValueRow">
                    <span>Archetype</span>
                    <strong>{previewSummary.archetype}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Style profile</span>
                    <strong>{previewSummary.styleProfile}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Default surface</span>
                    <strong>{previewSummary.defaultSurface}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Layout preset</span>
                    <strong>{previewSummary.layoutPreset}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Feed family</span>
                    <strong>{previewSummary.feedFamily}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Feed layout</span>
                    <strong>{previewSummary.feedLayoutFamily}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Feed focus</span>
                    <strong>{previewSummary.feedFocusMode}</strong>
                  </div>
                  <div className="vop-keyValueRow">
                    <span>Drawer</span>
                    <strong>{toYesNo(previewSummary.useDrawer)}</strong>
                  </div>
                </div>
              </div>

              <div className="vop-sectionCard">
                <p className="vop-eyebrow">Next capabilities</p>
                <div className="vop-chipRow">
                  {Object.entries(previewSummary.capabilities || {}).map(([key, active]) => (
                    <StatusChip key={key} tone={statusToneFromActive(active === true)}>
                      {key}
                    </StatusChip>
                  ))}
                </div>
                <p className="vop-note">This preview is computed by the backend dry-run path. Nothing is persisted until publish.</p>
              </div>
            </div>
          ) : null}

          <div className="vop-sectionCard">
            <p className="vop-eyebrow">Changed fields</p>
            <ChangedFieldsList changedFields={summary.changedFields} controlsById={controlsById} />
          </div>

          <div className="vop-inlineActions">
            <button className="vop-button vop-button--secondary" type="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="vop-button vop-button--accent" type="button" onClick={onConfirm} disabled={busy}>
              {busy ? "Applying…" : state.actionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerseOwnerPanelBlock({ verseId: verseIdProp }) {
  const ctx = useVerse();
  const emitIntent = ctx?.emitIntent;
  const applyVerseUpdate = ctx?.applyVerseUpdate;
  const refetchVerse = ctx?.refetchVerse;
  const refreshVerseRooms = ctx?.refreshVerseRooms;
  const rawVerse = ctx?.rawPayload?.verse ?? null;
  const resolvedVerseId = ctx?.verseId ?? rawVerse?.id ?? verseIdProp ?? null;
  const numericVerseId = Number(resolvedVerseId);
  const isOwner = ctx?.currentUserRole === "owner";

  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [activeSection, setActiveSection] = useState("overview");
  const [identityDraft, setIdentityDraft] = useState({
    name: "",
    tagline: "",
    description: "",
    tone: SAFE_TONE_OPTIONS[1].key,
    slug: "",
    privacy: "invite_only",
  });
  const [layoutDraft, setLayoutDraft] = useState({
    archetype: "hybrid_club",
    styleProfile: "social_dark",
    defaultSurface: "feed",
    layoutPreset: "three_region",
    useDrawer: false,
    navbarPreset: "standard",
  });
  const [feedDraft, setFeedDraft] = useState({
    feedFamily: "image_dominant",
    feedCompositionMode: null,
  });
  const [invite, setInvite] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [panelMessage, setPanelMessage] = useState("");
  const [actionState, setActionState] = useState(null);
  const [applyingAction, setApplyingAction] = useState(false);
  const sectionRefs = useRef({});
  const baseValuesRef = useRef(null);
  const refreshVerseRoomsRef = useRef(refreshVerseRooms);

  useEffect(() => {
    refreshVerseRoomsRef.current = refreshVerseRooms;
  }, [refreshVerseRooms]);

  const close = useCallback(() => {
    emitIntent?.({ type: "CLOSE_OVERLAY", from: "VerseOwnerControlRoom" });
  }, [emitIntent]);

  const loadOverview = useCallback(async () => {
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) {
      setOverview(null);
      setLoadingOverview(false);
      setOverviewError("A numeric verse id is required to open the control room.");
      return;
    }

    setLoadingOverview(true);
    setOverviewError("");

    try {
      const response = await axios.get(`/verses/${numericVerseId}/admin/overview`);
      setOverview(response.data || null);
    } catch (error) {
      setOverview(null);
      setOverviewError(error?.response?.data?.error || "Failed to load the verse control overview.");
    } finally {
      setLoadingOverview(false);
    }
  }, [numericVerseId]);

  useEffect(() => {
    if (!isOwner) {
      setLoadingOverview(false);
      return;
    }
    void loadOverview();
    void refreshVerseRoomsRef.current?.();
  }, [isOwner, loadOverview]);

  const baseValues = useMemo(() => buildBaseValues(overview, rawVerse), [overview, rawVerse]);
  const baseValuesSignature = useMemo(
    () => (baseValues ? JSON.stringify(baseValues) : ""),
    [baseValues],
  );

  useEffect(() => {
    baseValuesRef.current = baseValues;
  }, [baseValues]);

  useEffect(() => {
    const nextBaseValues = baseValuesRef.current;
    if (!nextBaseValues) return;
    setIdentityDraft(nextBaseValues.identity);
    setLayoutDraft(nextBaseValues.layout);
    setFeedDraft(nextBaseValues.feed);
  }, [baseValuesSignature]);

  const controlsById = useMemo(() => buildControlsMap(overview), [overview]);
  const roraById = useMemo(() => buildRoraMap(overview), [overview]);
  const classes = overview?.classes || DEFAULT_CLASSES;
  const rooms = useMemo(
    () => (Array.isArray(ctx?.verseRooms) ? ctx.verseRooms : []),
    [ctx?.verseRooms],
  );
  const defaultSurfaceAvailability = useMemo(() => ({
    feed: true,
    messages: overview?.capabilities?.chatRoom?.active === true,
    board: overview?.capabilities?.boards?.active === true,
    profile: true,
    settings: true,
  }), [overview?.capabilities?.boards?.active, overview?.capabilities?.chatRoom?.active]);
  const privateRoomCount = rooms.filter((room) => room?.is_private).length;
  const warningCount = useMemo(() => {
    const unavailableMetrics = Object.values(overview?.metrics || {}).filter((metric) => metric?.available === false).length;
    const unavailableCapabilities = Object.values(overview?.capabilities || {}).filter(
      (item) => item && item.artifactCountAvailable === false && item.reason,
    ).length;
    return CONTRACT_MISMATCH_NOTES.length + unavailableMetrics + unavailableCapabilities + (overview?.audit?.available === false ? 1 : 0);
  }, [overview]);

  const identityCopyDirty = useMemo(() => {
    if (!baseValues) return false;
    return (
      identityDraft.name.trim() !== baseValues.identity.name.trim()
      || identityDraft.tagline.trim() !== baseValues.identity.tagline.trim()
      || identityDraft.description.trim() !== baseValues.identity.description.trim()
      || identityDraft.tone !== baseValues.identity.tone
    );
  }, [baseValues, identityDraft.description, identityDraft.name, identityDraft.tagline, identityDraft.tone]);

  const postureDirty = useMemo(() => {
    if (!baseValues) return false;
    return (
      identityDraft.slug.trim() !== baseValues.identity.slug.trim()
      || identityDraft.privacy !== baseValues.identity.privacy
    );
  }, [baseValues, identityDraft.privacy, identityDraft.slug]);

  const layoutDirty = useMemo(() => {
    if (!baseValues) return false;
    return (
      layoutDraft.styleProfile !== baseValues.layout.styleProfile
      || layoutDraft.defaultSurface !== baseValues.layout.defaultSurface
      || layoutDraft.layoutPreset !== baseValues.layout.layoutPreset
      || layoutDraft.useDrawer !== baseValues.layout.useDrawer
      || layoutDraft.navbarPreset !== baseValues.layout.navbarPreset
    );
  }, [baseValues, layoutDraft.defaultSurface, layoutDraft.layoutPreset, layoutDraft.navbarPreset, layoutDraft.styleProfile, layoutDraft.useDrawer]);

  const feedDirty = useMemo(() => {
    if (!baseValues) return false;
    return (
      feedDraft.feedFamily !== baseValues.feed.feedFamily
      || (feedDraft.feedFamily === "text_image" ? feedDraft.feedCompositionMode : null)
        !== (baseValues.feed.feedFamily === "text_image" ? baseValues.feed.feedCompositionMode : null)
    );
  }, [baseValues, feedDraft.feedCompositionMode, feedDraft.feedFamily]);

  const sidebarSections = useMemo(() => ([
    {
      key: "overview",
      label: "Overview",
      copy: "Control-plane health, risks, capabilities, and live posture.",
      status: warningCount > 0 ? `${warningCount} warnings` : "Stable",
      tone: warningCount > 0 ? "warning" : "accent",
    },
    {
      key: "identity",
      label: "Identity & Posture",
      copy: "Name, copy, slug, privacy, and discoverability posture.",
      status: identityCopyDirty || postureDirty ? "Unsaved" : "Synced",
      tone: identityCopyDirty || postureDirty ? "accent" : "neutral",
    },
    {
      key: "experience",
      label: "Experience",
      copy: "Layout, shell, feed posture, capabilities, and behaviors.",
      status: layoutDirty || feedDirty ? "Unsaved" : "Live",
      tone: layoutDirty || feedDirty ? "accent" : "neutral",
    },
    {
      key: "community",
      label: "Community",
      copy: "Rooms, invite actions, members posture, and moderation queue.",
      status: `${rooms.length} rooms`,
      tone: rooms.length > 0 ? "neutral" : "warning",
    },
    {
      key: "assistance",
      label: "Assistance",
      copy: "Rora posture summary and surface-level controls.",
      status: safeString(overview?.rora?.summaryLabel, "Unavailable"),
      tone: "accent",
    },
    {
      key: "support",
      label: "Support",
      copy: "Platform support services attached to this verse.",
      status: `${formatCount(overview?.supportAttachment?.counts?.attached)} attached`,
      tone: overview?.supportAttachment?.counts?.attached > 0 ? "accent" : "warning",
    },
    {
      key: "health",
      label: "Health & Metrics",
      copy: "Metrics, limits, manifest summary, and capability explanations.",
      status: `${Object.values(overview?.metrics || {}).filter((metric) => metric?.available === false).length} unavailable`,
      tone: "warning",
    },
    {
      key: "audit",
      label: "Audit & History",
      copy: "Recent durable owner actions and member events.",
      status: overview?.audit?.available === false
        ? "Unavailable"
        : `${formatCount(overview?.audit?.entries?.length)} entries`,
      tone: overview?.audit?.available === false ? "warning" : "neutral",
    },
    {
      key: "advanced",
      label: "Advanced",
      copy: "Raw manifest, payload version, and deferred lifecycle controls.",
      status: "Read-only",
      tone: "neutral",
    },
  ]), [feedDirty, identityCopyDirty, layoutDirty, overview?.audit?.available, overview?.audit?.entries?.length, overview?.metrics, overview?.rora?.summaryLabel, overview?.supportAttachment?.counts?.attached, postureDirty, rooms.length, warningCount]);

  const setSectionNode = useCallback((key, node) => {
    if (!key) return;
    if (node) {
      sectionRefs.current[key] = node;
      return;
    }
    delete sectionRefs.current[key];
  }, []);

  const jumpToSection = useCallback((key) => {
    if (!key) return;
    setActiveSection(key);
    const node = sectionRefs.current[key];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const refreshAfterMutation = useCallback(async (updatedVerse = null) => {
    if (updatedVerse && applyVerseUpdate) {
      applyVerseUpdate(updatedVerse);
    }
    if (refetchVerse) {
      await refetchVerse();
    }
    if (refreshVerseRooms) {
      await refreshVerseRooms();
    }
    await loadOverview();
  }, [applyVerseUpdate, loadOverview, refetchVerse, refreshVerseRooms]);

  const commitAdminPatch = useCallback(async ({
    builderPatch = null,
    governancePatch = null,
    behaviorsPatch = null,
    successMessage = "Control updated.",
  }) => {
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) return;
    setApplyingAction(true);
    setPanelMessage("");
    try {
      const response = await axios.patch(`/verses/${numericVerseId}/admin/config`, {
        ...(builderPatch ? { builder_config: builderPatch } : {}),
        ...(governancePatch ? { governance: governancePatch } : {}),
        ...(behaviorsPatch ? { behaviors: behaviorsPatch } : {}),
      });
      await refreshAfterMutation(response.data?.verse || null);
      setActionState(null);
      setPanelMessage(successMessage);
      toast.success(successMessage);
    } catch (error) {
      const message = error?.response?.data?.error || "Failed to update the verse control plane.";
      setPanelMessage(message);
      toast.error(message);
    } finally {
      setApplyingAction(false);
    }
  }, [numericVerseId, refreshAfterMutation]);

  const planAdminPatch = useCallback(async ({
    builderPatch = null,
    governancePatch = null,
    behaviorsPatch = null,
    title,
    copy,
    actionLabel = "Apply change",
    successMessage,
    artifactHint = null,
  }) => {
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) return;
    setPanelMessage("");
    try {
      const response = await axios.patch(`/verses/${numericVerseId}/admin/config`, {
        ...(builderPatch ? { builder_config: builderPatch } : {}),
        ...(governancePatch ? { governance: governancePatch } : {}),
        ...(behaviorsPatch ? { behaviors: behaviorsPatch } : {}),
        dryRun: true,
      });

      const impact = response.data?.impact;
      const summary = impact?.summary || null;
      if (!summary) {
        setPanelMessage("Dry-run returned no impact summary.");
        return;
      }

      if (summary.noOp) {
        toast("No changes queued.");
        return;
      }

      if (summary.hasBlocked) {
        setPanelMessage("This patch contains a locked control and cannot be applied.");
        return;
      }

      const nextAction = {
        title,
        copy,
        actionLabel,
        successMessage,
        builderPatch,
        governancePatch,
        behaviorsPatch,
        impact,
      };

      if (summary.compositeClass === classes.HOT || summary.compositeClass === classes.RORA_RESERVED) {
        await commitAdminPatch({
          builderPatch,
          governancePatch,
          behaviorsPatch,
          successMessage,
        });
        return;
      }

      if (summary.compositeClass === classes.STAGED || summary.requiresStaged) {
        setActionState({
          ...nextAction,
          kind: "preview",
          preview: response.data?.preview || null,
        });
        return;
      }

      setActionState({
        ...nextAction,
        kind: "confirm",
        artifactHint,
      });
    } catch (error) {
      setPanelMessage(error?.response?.data?.error || "Failed to classify this control change.");
    }
  }, [classes.HOT, classes.RORA_RESERVED, classes.STAGED, commitAdminPatch, numericVerseId]);

  const saveIdentityCopy = useCallback(() => {
    if (!baseValues) return;
    const builderPatch = {};
    const nextName = identityDraft.name.trim();
    const nextTagline = identityDraft.tagline.trim();
    const nextDescription = identityDraft.description.trim();

    if (nextName !== baseValues.identity.name.trim()) builderPatch.name = nextName;
    if (nextTagline !== baseValues.identity.tagline.trim()) builderPatch.tagline = nextTagline;
    if (nextDescription !== baseValues.identity.description.trim()) builderPatch.description = nextDescription;
    if (identityDraft.tone !== baseValues.identity.tone) builderPatch.tone = identityDraft.tone;

    if (!hasKeys(builderPatch)) {
      toast("No identity-copy changes queued.");
      return;
    }

    void planAdminPatch({
      builderPatch,
      title: "Review identity copy change",
      copy: "Name and tone are member-visible. Cosmetic copy updates remain hot or guarded based on the backend impact summary.",
      actionLabel: "Apply change",
      successMessage: "Identity copy updated.",
    });
  }, [baseValues, identityDraft.description, identityDraft.name, identityDraft.tagline, identityDraft.tone, planAdminPatch]);

  const savePosture = useCallback(() => {
    if (!baseValues) return;
    const builderPatch = {};
    const nextSlug = identityDraft.slug.trim().slice(0, SAFE_SLUG_MAX_LENGTH);
    if (nextSlug !== baseValues.identity.slug.trim()) builderPatch.slug = nextSlug;
    if (identityDraft.privacy !== baseValues.identity.privacy) builderPatch.privacy = identityDraft.privacy;

    if (!hasKeys(builderPatch)) {
      toast("No posture changes queued.");
      return;
    }

    void planAdminPatch({
      builderPatch,
      title: "Review posture publish",
      copy: "Slug and privacy changes can stage a publish preview. The backend dry-run determines whether this becomes guarded or staged.",
      actionLabel: "Publish change",
      successMessage: "Posture updated.",
    });
  }, [baseValues, identityDraft.privacy, identityDraft.slug, planAdminPatch]);

  const saveLayout = useCallback(() => {
    if (!baseValues) return;
    const builderPatch = {};
    if (layoutDraft.styleProfile !== baseValues.layout.styleProfile) builderPatch.styleProfile = layoutDraft.styleProfile;
    if (layoutDraft.defaultSurface !== baseValues.layout.defaultSurface) builderPatch.defaultSurface = layoutDraft.defaultSurface;
    if (layoutDraft.layoutPreset !== baseValues.layout.layoutPreset) builderPatch.layoutPreset = layoutDraft.layoutPreset;
    if (layoutDraft.useDrawer !== baseValues.layout.useDrawer) builderPatch.useDrawer = layoutDraft.useDrawer;
    if (layoutDraft.navbarPreset !== baseValues.layout.navbarPreset && layoutDraft.navbarPreset !== "custom") {
      builderPatch.navbarPreset = layoutDraft.navbarPreset;
      builderPatch.navbar = {
        slots: NAVBAR_PRESETS[layoutDraft.navbarPreset]?.slots || NAVBAR_PRESETS.standard.slots,
      };
    }

    if (!hasKeys(builderPatch)) {
      toast("No layout changes queued.");
      return;
    }

    void planAdminPatch({
      builderPatch,
      title: "Review shell change",
      copy: "Layout and shell posture recompile the verse runtime. Drawer and navbar preset changes remain cosmetic but still follow the backend impact summary.",
      actionLabel: "Apply shell change",
      successMessage: "Shell posture updated.",
    });
  }, [baseValues, layoutDraft.defaultSurface, layoutDraft.layoutPreset, layoutDraft.navbarPreset, layoutDraft.styleProfile, layoutDraft.useDrawer, planAdminPatch]);

  const saveFeed = useCallback(() => {
    if (!baseValues) return;
    const builderPatch = {};
    if (feedDraft.feedFamily !== baseValues.feed.feedFamily) builderPatch.feedFamily = feedDraft.feedFamily;
    const nextComposition = feedDraft.feedFamily === "text_image" ? feedDraft.feedCompositionMode : null;
    const currentComposition = baseValues.feed.feedFamily === "text_image" ? baseValues.feed.feedCompositionMode : null;
    if (nextComposition !== currentComposition) builderPatch.feedCompositionMode = nextComposition;

    if (!hasKeys(builderPatch)) {
      toast("No feed changes queued.");
      return;
    }

    void planAdminPatch({
      builderPatch,
      title: "Review feed posture change",
      copy: "Feed-family changes are guarded runtime changes. Feed layout and focus remain derived from the compiler and are shown read-only below.",
      actionLabel: "Apply feed change",
      successMessage: "Feed posture updated.",
    });
  }, [baseValues, feedDraft.feedCompositionMode, feedDraft.feedFamily, planAdminPatch]);

  const toggleCapability = useCallback((item) => {
    if (!baseValues || !item) return;
    const currentValue = baseValues.features[item.builderKey] === true;
    const nextValue = !currentValue;
    const builderPatch = {
      features: {
        ...baseValues.features,
        [item.builderKey]: nextValue,
      },
    };
    const capabilityRow = overview?.capabilities?.[item.capabilityKey] || null;

    void planAdminPatch({
      builderPatch,
      title: `${nextValue ? "Preview capability enable" : "Confirm capability disable"} — ${controlsById.get(item.id)?.label || item.capabilityKey}`,
      copy: nextValue
        ? "Enabling this capability is staged. The preview drawer will show the next manifest before publish."
        : "Disabling this capability can affect existing artifacts and member expectations.",
      actionLabel: nextValue ? "Publish change" : "Apply disable",
      successMessage: `${controlsById.get(item.id)?.label || item.capabilityKey} updated.`,
      artifactHint: nextValue ? null : capabilityRow,
    });
  }, [baseValues, controlsById, overview?.capabilities, planAdminPatch]);

  const toggleModerationAssist = useCallback(() => {
    if (!baseValues) return;
    const nextValue = baseValues.assistance.moderationAssist === "on" ? "off" : "on";
    void planAdminPatch({
      governancePatch: {
        moderation: {
          roraAssist: nextValue,
        },
      },
      title: nextValue === "on" ? "Enable Rora moderation assist" : "Disable Rora moderation assist",
      copy: "Moderation assist is classified by the backend as a guarded control. This action uses the live impact summary before apply.",
      actionLabel: nextValue === "on" ? "Enable assist" : "Disable assist",
      successMessage: nextValue === "on" ? "Rora moderation assist enabled." : "Rora moderation assist disabled.",
    });
  }, [baseValues, planAdminPatch]);

  const submitRoraRequest = useCallback((field, nextValue, label) => {
    void planAdminPatch({
      governancePatch: {
        [field]: nextValue,
      },
      title: `${nextValue ? "Submit" : "Withdraw"} Rora request — ${label}`,
      copy: "This surface is request-only. The governance row stores owner intent today while the full Rora review pipeline remains deferred.",
      actionLabel: nextValue ? "Submit request" : "Withdraw request",
      successMessage: nextValue ? `${label} request recorded.` : `${label} request withdrawn.`,
    });
  }, [planAdminPatch]);

  const applyBehaviorPolicy = useCallback((behaviorId, policy, label) => {
    const controlId = behaviorControlId(behaviorId);
    const control = controlId ? controlsById.get(controlId) : null;
    if (!control || control.ownerMutable !== true) {
      setPanelMessage("This behavior is not owner-mutable. No patch was sent.");
      return;
    }

    void planAdminPatch({
      behaviorsPatch: {
        [behaviorId]: policy,
      },
      title: `Review behavior policy — ${label || behaviorId}`,
      copy: "Behavior policy changes run through the backend dry-run path before apply. Unknown ids and Rora-reserved policies are blocked.",
      actionLabel: "Apply behavior",
      successMessage: `${label || behaviorId} updated.`,
    });
  }, [controlsById, planAdminPatch]);

  const generateInvite = useCallback(async () => {
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0) return;
    setInviteLoading(true);
    setInviteError("");
    setInviteFeedback("");
    try {
      const response = await axios.post(`/verses/${numericVerseId}/invites`, { expires_in_days: 7 });
      setInvite(response.data || null);
      setInviteFeedback("Canonical invite generated.");
    } catch (error) {
      setInviteError(error?.response?.data?.error || "Failed to generate invite link.");
    } finally {
      setInviteLoading(false);
    }
  }, [numericVerseId]);

  const copyInvite = useCallback(async () => {
    const inviteUrl = invite?.invite_url || "";
    if (!inviteUrl) return;
    setInviteFeedback("");
    setInviteError("");
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(inviteUrl);
      setInviteFeedback("Canonical invite copied.");
    } catch {
      setInviteError("Copy failed. Use the canonical invite URL shown here.");
    }
  }, [invite?.invite_url]);

  const shareInvite = useCallback(async () => {
    const inviteUrl = invite?.invite_url || "";
    if (!inviteUrl) return;
    setInviteFeedback("");
    setInviteError("");
    try {
      if (navigator?.share) {
        await navigator.share({
          title: safeString(identityDraft.name || overview?.manifest?.identity?.name || "Verse invite"),
          url: inviteUrl,
        });
        setInviteFeedback("Canonical invite shared.");
        return;
      }
      await copyInvite();
    } catch {
      setInviteError("Share failed. Use the canonical invite URL directly.");
    }
  }, [copyInvite, identityDraft.name, invite?.invite_url, overview?.manifest?.identity?.name]);

  const revokeInvite = useCallback(async () => {
    if (!Number.isFinite(numericVerseId) || numericVerseId <= 0 || !invite?.token) return;
    setInviteError("");
    setInviteFeedback("");
    try {
      await axios.delete(`/verses/${numericVerseId}/invites/${invite.token}`);
      setInvite(null);
      setInviteFeedback("Invite revoked.");
    } catch (error) {
      setInviteError(error?.response?.data?.error || "Failed to revoke invite.");
    }
  }, [invite?.token, numericVerseId]);

  if (!isOwner) {
    return (
      <div className="vop-root">
        <div className="vop-shell">
          <div className="vop-panelHeader">
            <div>
              <p className="vop-eyebrow">Verse owner control room</p>
              <h2 className="vop-title">This surface belongs to the verse owner</h2>
              <p className="vop-screenNote">Owner-level control-plane actions stay private to the verse owner.</p>
            </div>
            <button className="vop-button vop-button--secondary" type="button" onClick={close}>
              Close panel
            </button>
          </div>
          <div className="vop-inlineError vop-inlineError--neutral">Only the verse owner can manage this control room.</div>
        </div>
      </div>
    );
  }

  if (loadingOverview && !overview) {
    return (
      <div className="vop-root">
        <div className="vop-shell">
          <div className="vop-panelHeader">
            <div>
              <p className="vop-eyebrow">Verse owner control room</p>
              <h2 className="vop-title">Loading control-plane state</h2>
              <p className="vop-screenNote">Reading the canonical overview, metrics, limits, capabilities, and Rora posture.</p>
            </div>
            <button className="vop-button vop-button--secondary" type="button" onClick={close}>
              Close panel
            </button>
          </div>
          <div className="vop-emptyState">Fetching `/verses/:id/admin/overview`.</div>
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="vop-root">
        <div className="vop-shell">
          <div className="vop-panelHeader">
            <div>
              <p className="vop-eyebrow">Verse owner control room</p>
              <h2 className="vop-title">Control-plane overview unavailable</h2>
              <p className="vop-screenNote">The control room could not read the owner overview contract.</p>
            </div>
            <div className="vop-topActions">
              <button className="vop-button vop-button--secondary" type="button" onClick={close}>
                Close panel
              </button>
              <button className="vop-button vop-button--accent" type="button" onClick={() => void loadOverview()}>
                Retry
              </button>
            </div>
          </div>
          <div className="vop-inlineError">{overviewError || "Failed to load the verse control overview."}</div>
        </div>
      </div>
    );
  }

  const manifestIdentity = overview?.manifest?.identity || {};
  const manifestRuntime = overview?.manifest?.runtime || {};
  const capabilities = overview?.capabilities || {};
  const metrics = overview?.metrics || {};
  const limits = overview?.limits || {};
  const auditEntries = Array.isArray(overview?.audit?.entries)
    ? overview.audit.entries.filter(Boolean)
    : [];
  const inviteUrl = invite?.invite_url || "";
  const inviteExpires = invite?.expires_at ? `${formatRelativeDate(invite.expires_at)} (${formatAbsoluteDate(invite.expires_at)})` : "Not generated";
  const roraSummaryTone = overview?.rora?.summary === "public_discoverable" ? "accent" : overview?.rora?.summary === "custom" ? "warning" : "neutral";
  const derivedNavbarPreset = layoutDraft.navbarPreset === "custom" ? "Custom slots" : (NAVBAR_PRESETS[layoutDraft.navbarPreset]?.label || layoutDraft.navbarPreset);

  return (
    <div className="vop-root">
      <div className="vop-shell">
        <div className="vop-panelHeader vop-panelHeader--hero">
          <div className="vop-heroCopy">
            <p className="vop-eyebrow">Verse owner control room</p>
            <h2 className="vop-title">
              {safeString(manifestIdentity.name || identityDraft.name || "Untitled verse")} control plane
            </h2>
            <p className="vop-screenNote">
              Command-state view for the live verse. Read the system honestly, apply only the controls the backend can prove, and surface every deferred gap explicitly.
            </p>
          </div>
          <div className="vop-topActions">
            <button className="vop-button vop-button--secondary" type="button" onClick={() => void loadOverview()}>
              Refresh overview
            </button>
            <button className="vop-button vop-button--secondary" type="button" onClick={close}>
              Close panel
            </button>
          </div>
        </div>

        {overviewError ? <div className="vop-inlineError">{overviewError}</div> : null}
        {panelMessage ? <div className="vop-inlineSuccess">{panelMessage}</div> : null}
        {inviteError ? <div className="vop-inlineError">{inviteError}</div> : null}
        {inviteFeedback ? <div className="vop-inlineSuccess">{inviteFeedback}</div> : null}

        <div className="vop-workspace">
          <aside className="vop-sidebar">
            <section className="vop-sidebarCard vop-sidebarCard--overview">
              <div className="vop-panelHeader vop-panelHeader--compact">
                <div>
                  <p className="vop-eyebrow">System state</p>
                  <h3 className="vop-sectionTitle">{safeString(manifestIdentity.name || identityDraft.name || "Untitled verse")}</h3>
                </div>
                <StatusChip tone={statusToneFromActive(overview?.verse?.status === "active")}>
                  {safeString(overview?.verse?.status || "unknown")}
                </StatusChip>
              </div>

              <p className="vop-screenNote">
                {safeString(
                  currentControlValue(controlsById, "identity.tagline", manifestIdentity.tagline)
                    || currentControlValue(controlsById, "identity.description", manifestIdentity.description)
                    || "Owner-facing control room aligned to the canonical overview contract.",
                )}
              </p>

              <div className="vop-panelSummary">
                <div className="vop-panelSummaryItem">
                  <span>Members</span>
                  <strong>{formatCount(metrics?.members?.value)}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Active rooms</span>
                  <strong>{formatCount(metrics?.activeRooms?.value)}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Likes</span>
                  <strong>{formatCount(metrics?.totalPostLikes?.value)}</strong>
                </div>
                <div className="vop-panelSummaryItem">
                  <span>Rora</span>
                  <strong>{safeString(overview?.rora?.summaryLabel, "—")}</strong>
                </div>
              </div>

              <div className="vop-sidebarMetaGrid">
                <div>
                  <span className="vop-detailMetaLabel">Verse ID</span>
                  <strong className="vop-mono">{safeString(overview?.verse?.id, "—")}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Slug</span>
                  <strong className="vop-mono">{safeString(overview?.verse?.slug, "—")}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Manifest</span>
                  <strong>{safeString(overview?.manifest?.kind, "—")}</strong>
                </div>
                <div>
                  <span className="vop-detailMetaLabel">Payload version</span>
                  <strong>#{safeString(overview?.verse?.payloadVersion, "—")}</strong>
                </div>
              </div>

              <p className="vop-note">
                {warningCount > 0
                  ? `${warningCount} unavailable or mismatched control-plane surfaces remain visible in this repo state.`
                  : "All rendered sections are in sync with the overview contract."}
              </p>
            </section>

            <nav className="vop-sidebarCard vop-sidebarNav" aria-label="Verse control sections">
              <p className="vop-eyebrow">Sections</p>
              <div className="vop-sidebarNavList">
                {sidebarSections.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    className={`vop-sidebarNavItem ${activeSection === section.key ? "is-active" : ""}`}
                    onClick={() => jumpToSection(section.key)}
                  >
                    <span className="vop-sidebarNavTop">
                      <strong>{section.label}</strong>
                      <StatusChip tone={section.tone}>{section.status}</StatusChip>
                    </span>
                    <span className="vop-sidebarNavCopy">{section.copy}</span>
                  </button>
                ))}
              </div>
            </nav>

            <section className="vop-sidebarCard">
              <p className="vop-eyebrow">Quick actions</p>
              <div className="vop-sidebarActions">
                <button className="vop-button vop-button--secondary" type="button" onClick={() => jumpToSection("assistance")}>
                  Rora posture
                </button>
                <button className="vop-button vop-button--secondary" type="button" onClick={() => jumpToSection("community")}>
                  Community controls
                </button>
                <button className="vop-button vop-button--accent" type="button" onClick={() => void generateInvite()} disabled={inviteLoading}>
                  {inviteLoading ? "Generating…" : "Generate invite"}
                </button>
              </div>
              <p className="vop-note">
                Invite actions always use the backend-returned canonical <code>invite_url</code>. The UI never reconstructs verse links locally.
              </p>
            </section>
          </aside>

          <div className="vop-mainPanel">
            <section ref={(node) => setSectionNode("overview", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Overview</p>
                  <h3 className="vop-sectionTitle">Command-state snapshot</h3>
                  <p className="vop-sectionCopy">Dense read of what the verse is, what it can do, what Rora is doing for it, and where the current repo still has contract gaps.</p>
                </div>
                <div className="vop-inlineActions">
                  <StatusChip tone={roraSummaryTone}>{safeString(overview?.rora?.summaryLabel, "Unavailable")}</StatusChip>
                  <StatusChip tone={statusToneFromActive(overview?.manifest?.available === true)}>
                    {overview?.manifest?.available === true ? "Manifest live" : "Manifest unavailable"}
                  </StatusChip>
                </div>
              </div>

              <div className="vop-commandGrid">
                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Verse state</p>
                  <div className="vop-keyValueList">
                    <div className="vop-keyValueRow">
                      <span>Name</span>
                      <strong>{safeString(manifestIdentity.name || identityDraft.name, "—")}</strong>
                    </div>
                    <div className="vop-keyValueRow">
                      <span>Slug</span>
                      <strong className="vop-mono">{safeString(overview?.verse?.slug, "—")}</strong>
                    </div>
                    <div className="vop-keyValueRow">
                      <span>Visibility</span>
                      <strong>{safeString(overview?.verse?.visibility || identityDraft.privacy, "—")}</strong>
                    </div>
                    <div className="vop-keyValueRow">
                      <span>Owner status</span>
                      <strong>{isOwner ? "Owner" : "Viewer"}</strong>
                    </div>
                    <div className="vop-keyValueRow">
                      <span>Template family</span>
                      <strong>{safeString(overview?.manifest?.family || overview?.verse?.templateKey, "—")}</strong>
                    </div>
                    <div className="vop-keyValueRow">
                      <span>Runtime family</span>
                      <strong>{safeString(manifestRuntime.feedFamily, "—")}</strong>
                    </div>
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Scale snapshot</p>
                  <div className="vop-metricGrid vop-metricGrid--compact">
                    {[
                      { key: "members", label: "Members", metric: metrics.members },
                      { key: "activeRooms", label: "Active rooms", metric: metrics.activeRooms },
                      { key: "totalPostLikes", label: "Total likes", metric: metrics.totalPostLikes },
                      { key: "lastActivityAt", label: "Last activity", metric: metrics.lastActivityAt },
                    ].map((item) => (
                      <div key={item.key} className="vop-metricCard" title={metricTooltip(item.metric)}>
                        <span>{item.label}</span>
                        <strong>{formatMetricValue(item.metric)}</strong>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Capability ledger</p>
                  <div className="vop-list">
                    {CAPABILITY_ITEMS.map((item) => {
                      const control = controlsById.get(item.id);
                      const capability = capabilities[item.capabilityKey] || {};
                      const artifactCopy = capability.artifactCountAvailable
                        ? `Artifacts ${formatCount(capability.artifactCount)}`
                        : safeString(capability.reason, "Artifact count unavailable.");
                      return (
                        <div key={item.id} className="vop-dataRow">
                          <div className="vop-dataRowMain">
                            <strong>{control?.label || item.capabilityKey}</strong>
                            <span className="vop-dataRowMeta" title={artifactCopy}>{artifactCopy}</span>
                          </div>
                          <div className="vop-inlineActions">
                            <StatusChip tone={statusToneFromActive(capability.active === true)}>
                              {capability.active === true ? "Active" : "Inactive"}
                            </StatusChip>
                            <SafetyBadge value={control?.safetyClass} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Declared behaviors</p>
                  <div className="vop-list">
                    {(overview?.manifest?.behaviors || []).map((behavior) => {
                      const control = controlsById.get(behaviorControlId(behavior.id));
                      return (
                        <div key={behavior.id} className="vop-dataRow">
                          <div className="vop-dataRowMain">
                            <strong>{control?.label || safeString(behavior.id, "Unknown behavior")}</strong>
                            <span className="vop-dataRowMeta">{safeString(behavior.humanReadable, "No human-readable summary returned.")}</span>
                          </div>
                          <div className="vop-inlineActions">
                            <SafetyBadge value={control?.safetyClass} />
                            <StatusChip tone={control?.ownerMutable ? "accent" : "warning"}>
                              {control?.ownerMutable ? "Owner control" : "View only"}
                            </StatusChip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Rora posture</p>
                  <strong className="vop-cardValue">{safeString(overview?.rora?.summaryLabel, "Unavailable")}</strong>
                  <p className="vop-screenNote">{safeString(overview?.rora?.summaryDescription, "No Rora posture summary available.")}</p>
                  <div className="vop-chipRow">
                    {(overview?.rora?.surfaces || []).map((surface) => (
                      <StatusChip
                        key={surface.id}
                        tone={statusToneFromActive(surface?.state?.active === true || surface?.state?.requested === true)}
                      >
                        {surface.label}
                      </StatusChip>
                    ))}
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Control-plane gaps</p>
                  <div className="vop-warningList">
                    {CONTRACT_MISMATCH_NOTES.map((note) => (
                      <div key={note} className="vop-warningRow">
                        <span className="vop-warningDot" aria-hidden="true" />
                        <p>{note}</p>
                      </div>
                    ))}
                  </div>
                </article>
              </div>
            </section>

            <section ref={(node) => setSectionNode("identity", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Identity & Posture</p>
                  <h3 className="vop-sectionTitle">Identity copy, slug, privacy, and discoverability posture</h3>
                  <p className="vop-sectionCopy">This section edits live identity copy and stages posture changes without pretending unsupported discoverability flows are instant owner toggles.</p>
                </div>
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Identity copy</p>
                      <h4 className="vop-cardTitle">Public-facing identity</h4>
                    </div>
                    <div className="vop-inlineActions">
                      <SafetyBadge value={controlsById.get("identity.name")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("identity.tagline")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("identity.description")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("identity.tone")?.safetyClass} />
                    </div>
                  </div>

                  <label className="vop-field">
                    <span>Name</span>
                    <input
                      value={identityDraft.name}
                      maxLength={limits?.identity?.nameMaxLength || 40}
                      onChange={(event) => setIdentityDraft((prev) => ({ ...prev, name: event.target.value.slice(0, limits?.identity?.nameMaxLength || 40) }))}
                    />
                  </label>
                  <label className="vop-field">
                    <span>Tagline</span>
                    <input
                      value={identityDraft.tagline}
                      maxLength={limits?.identity?.taglineMaxLength || 100}
                      onChange={(event) => setIdentityDraft((prev) => ({ ...prev, tagline: event.target.value.slice(0, limits?.identity?.taglineMaxLength || 100) }))}
                    />
                  </label>
                  <label className="vop-field">
                    <span>Description</span>
                    <textarea
                      rows={4}
                      value={identityDraft.description}
                      maxLength={limits?.identity?.descriptionMaxLength || 300}
                      onChange={(event) => setIdentityDraft((prev) => ({ ...prev, description: event.target.value.slice(0, limits?.identity?.descriptionMaxLength || 300) }))}
                    />
                  </label>

                  <div className="vop-choiceGroup">
                    <span>Tone</span>
                    <div className="vop-feedModes">
                      {SAFE_TONE_OPTIONS.map((tone) => (
                        <button
                          key={tone.key}
                          type="button"
                          className={`vop-feedMode ${identityDraft.tone === tone.key ? "is-active" : ""}`}
                          onClick={() => setIdentityDraft((prev) => ({ ...prev, tone: tone.key }))}
                        >
                          <strong>{tone.label}</strong>
                          <span>{tone.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="vop-inlineActions">
                    <button className="vop-button vop-button--accent" type="button" onClick={saveIdentityCopy} disabled={!identityCopyDirty}>
                      {identityCopyDirty ? "Review identity change" : "Identity synced"}
                    </button>
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Posture</p>
                      <h4 className="vop-cardTitle">Slug, privacy, and exposure</h4>
                    </div>
                    <div className="vop-inlineActions">
                      <SafetyBadge value={controlsById.get("identity.slug")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("posture.privacy")?.safetyClass} />
                    </div>
                  </div>

                  <label className="vop-field">
                    <span>Slug</span>
                    <input
                      value={identityDraft.slug}
                      maxLength={SAFE_SLUG_MAX_LENGTH}
                      onChange={(event) => setIdentityDraft((prev) => ({
                        ...prev,
                        slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, SAFE_SLUG_MAX_LENGTH),
                      }))}
                    />
                  </label>

                  <div className="vop-choiceGroup">
                    <span>Privacy</span>
                    <div className="vop-chipRow">
                      {PRIVACY_OPTIONS.map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className={`vop-chip ${identityDraft.privacy === option.key ? "is-active" : ""}`}
                          onClick={() => setIdentityDraft((prev) => ({ ...prev, privacy: option.key }))}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="vop-note">
                    Current compiler slug limit is <strong>{SAFE_SLUG_MAX_LENGTH}</strong> characters and the pattern is <code>{safeString(limits?.identity?.slugPattern, "^[a-z0-9-]+$")}</code>.
                  </p>

                  <div className="vop-inlineActions">
                    <button className="vop-button vop-button--accent" type="button" onClick={savePosture} disabled={!postureDirty}>
                      {postureDirty ? "Review publish" : "Posture synced"}
                    </button>
                  </div>
                </article>
              </div>

              <article className="vop-sectionCard">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Discoverability</p>
                    <h4 className="vop-cardTitle">Indexing, recommendation, ads, and Rora policy</h4>
                  </div>
                  <button className="vop-button vop-button--secondary" type="button" onClick={() => jumpToSection("assistance")}>
                    Open Assistance
                  </button>
                </div>
                <div className="vop-summaryTable">
                  <div className="vop-summaryRow">
                    <span>Indexing</span>
                    <strong>{roraById.get("indexing")?.state?.requested ? "Requested / awaiting review" : "Not requested"}</strong>
                  </div>
                  <div className="vop-summaryRow">
                    <span>Recommendation</span>
                    <strong>{roraById.get("recommendation")?.state?.requested ? "Requested / awaiting review" : "Not requested"}</strong>
                  </div>
                  <div className="vop-summaryRow">
                    <span>Ads</span>
                    <strong>{safeString(roraById.get("ads")?.state?.rawValue, "never")}</strong>
                  </div>
                  <div className="vop-summaryRow">
                    <span>Spec upgrades</span>
                    <strong>{safeString(roraById.get("spec_upgrades")?.state?.rawValue, "owner_approval")}</strong>
                  </div>
                </div>
              </article>
            </section>

            <section ref={(node) => setSectionNode("experience", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Experience</p>
                  <h3 className="vop-sectionTitle">Layout, shell, feed posture, capabilities, and behavior policy view</h3>
                  <p className="vop-sectionCopy">The shell and feed posture patch through the backend contract. Controls that the current compiler cannot honestly mutate stay rendered as read-only derived values.</p>
                </div>
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Layout & shell</p>
                      <h4 className="vop-cardTitle">Region structure and navbar posture</h4>
                    </div>
                    <div className="vop-inlineActions">
                      <SafetyBadge value={controlsById.get("runtime.styleProfile")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("runtime.defaultSurface")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("runtime.layoutPreset")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("runtime.useDrawer")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("runtime.navbarPreset")?.safetyClass} />
                    </div>
                  </div>

                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Archetype</span>
                      <strong>{safeString(baseValues?.layout?.archetype, "—").replaceAll("_", " ")}</strong>
                    </div>
                  </div>

                  <div className="vop-choiceGroup">
                    <span>Style profile</span>
                    <div className="vop-feedModes">
                      {STYLE_PROFILE_OPTIONS.map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className={`vop-feedMode ${layoutDraft.styleProfile === option.key ? "is-active" : ""}`}
                          onClick={() => setLayoutDraft((prev) => ({ ...prev, styleProfile: option.key }))}
                        >
                          <strong>{option.label}</strong>
                          <span>{option.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="vop-choiceGroup">
                    <span>Default surface</span>
                    <div className="vop-chipRow">
                      {DEFAULT_SURFACE_OPTIONS.map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className={`vop-chip ${layoutDraft.defaultSurface === option.key ? "is-active" : ""} ${defaultSurfaceAvailability[option.key] ? "" : "is-disabled"}`.trim()}
                          onClick={() => setLayoutDraft((prev) => ({ ...prev, defaultSurface: option.key }))}
                          disabled={!defaultSurfaceAvailability[option.key]}
                          title={
                            option.key === "messages" && !defaultSurfaceAvailability.messages
                              ? "Enable chat rooms before using Messages as the default surface."
                              : option.key === "board" && !defaultSurfaceAvailability.board
                              ? "Enable boards before using Board as the default surface."
                              : undefined
                          }
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="vop-note">Messages requires live chat rooms. Board requires the boards capability. Compiler fallback to feed is avoided here by disabling unsupported home surfaces.</p>

                  <div className="vop-choiceGroup">
                    <span>Layout preset</span>
                    <div className="vop-chipRow">
                      {LAYOUT_OPTIONS.map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          className={`vop-chip ${layoutDraft.layoutPreset === option.key ? "is-active" : ""}`}
                          onClick={() => setLayoutDraft((prev) => ({ ...prev, layoutPreset: option.key }))}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="vop-toggle">
                    <span>Use drawer</span>
                    <input
                      type="checkbox"
                      checked={layoutDraft.useDrawer}
                      onChange={(event) => setLayoutDraft((prev) => ({ ...prev, useDrawer: event.target.checked }))}
                    />
                  </label>

                  <div className="vop-choiceGroup">
                    <span>Navbar preset</span>
                    <div className="vop-feedModes">
                      {Object.entries(NAVBAR_PRESETS).map(([key, preset]) => (
                        <button
                          key={key}
                          type="button"
                          className={`vop-feedMode ${layoutDraft.navbarPreset === key ? "is-active" : ""}`}
                          onClick={() => setLayoutDraft((prev) => ({ ...prev, navbarPreset: key }))}
                        >
                          <strong>{preset.label}</strong>
                          <span>{preset.copy}</span>
                        </button>
                      ))}
                      {layoutDraft.navbarPreset === "custom" ? (
                        <div className="vop-feedMode is-active">
                          <strong>Custom</strong>
                          <span>Current navbar slots do not match a known preset. Choosing a preset will replace the current slot arrangement.</span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <p className="vop-note">Current preset: <strong>{derivedNavbarPreset}</strong>.</p>

                  <div className="vop-inlineActions">
                    <button className="vop-button vop-button--accent" type="button" onClick={saveLayout} disabled={!layoutDirty}>
                      {layoutDirty ? "Review shell change" : "Shell synced"}
                    </button>
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Feed posture</p>
                      <h4 className="vop-cardTitle">Feed family and derived runtime</h4>
                    </div>
                    <div className="vop-inlineActions">
                      <SafetyBadge value={controlsById.get("runtime.feedFamily")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("runtime.feedCompositionMode")?.safetyClass} />
                    </div>
                  </div>

                  <div className="vop-feedModes">
                    {SAFE_FEED_FAMILY_OPTIONS.map((family) => (
                      <button
                        key={family.key}
                        type="button"
                        className={`vop-feedMode ${feedDraft.feedFamily === family.key ? "is-active" : ""}`}
                        onClick={() => setFeedDraft((prev) => ({
                          ...prev,
                          feedFamily: family.key,
                          feedCompositionMode: family.key === "text_image" ? (prev.feedCompositionMode || "text_first") : null,
                        }))}
                      >
                        <strong>{family.label}</strong>
                        <span>{family.description}</span>
                      </button>
                    ))}
                  </div>

                  {feedDraft.feedFamily === "text_image" ? (
                    <div className="vop-choiceGroup">
                      <span>Composition mode</span>
                      <div className="vop-chipRow">
                        {FEED_COMPOSITION_OPTIONS.map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            className={`vop-chip ${feedDraft.feedCompositionMode === option.key ? "is-active" : ""}`}
                            onClick={() => setFeedDraft((prev) => ({ ...prev, feedCompositionMode: option.key }))}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Derived feed layout</span>
                      <strong>{safeString(manifestRuntime.feedLayoutFamily, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Derived focus mode</span>
                      <strong>{safeString(manifestRuntime.feedFocusMode, "—")}</strong>
                    </div>
                  </div>

                  <p className="vop-note">
                    Direct layout/focus overrides are registered in the control taxonomy, but the current compiler still derives both values from the selected runtime posture. This UI keeps those rows honest and read-only.
                  </p>

                  <div className="vop-inlineActions">
                    <button className="vop-button vop-button--accent" type="button" onClick={saveFeed} disabled={!feedDirty}>
                      {feedDirty ? "Review feed change" : "Feed synced"}
                    </button>
                  </div>
                </article>
              </div>

              <article className="vop-sectionCard">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Capabilities</p>
                    <h4 className="vop-cardTitle">Owner capability toggles</h4>
                  </div>
                </div>
                <div className="vop-capabilityGrid">
                  {CAPABILITY_ITEMS.map((item) => {
                    const control = controlsById.get(item.id);
                    const capability = capabilities[item.capabilityKey] || {};
                    const isActive = capability.active === true;
                    return (
                      <div key={item.id} className="vop-surfaceCard">
                        <div className="vop-cardHeader">
                          <div>
                            <h5 className="vop-cardTitle">{control?.label || item.capabilityKey}</h5>
                            <p className="vop-screenNote">{safeString(control?.description, "Capability description unavailable.")}</p>
                          </div>
                          <div className="vop-inlineActions">
                            <StatusChip tone={statusToneFromActive(isActive)}>{isActive ? "Active" : "Inactive"}</StatusChip>
                            <SafetyBadge value={control?.safetyClass} />
                          </div>
                        </div>
                        <div className="vop-summaryTable">
                          <div className="vop-summaryRow">
                            <span>Artifact count</span>
                            <strong title={safeString(capability.reason, "")}>
                              {capability.artifactCountAvailable ? formatCount(capability.artifactCount) : "—"}
                            </strong>
                          </div>
                          {capability.activeArtifactCount != null ? (
                            <div className="vop-summaryRow">
                              <span>Active artifacts</span>
                              <strong>{formatCount(capability.activeArtifactCount)}</strong>
                            </div>
                          ) : null}
                        </div>
                        {!capability.artifactCountAvailable && capability.reason ? (
                          <p className="vop-note">{capability.reason}</p>
                        ) : null}
                        {item.readOnly || control?.ownerMutable !== true || !item.builderKey ? (
                          <button className="vop-button vop-button--secondary" type="button" disabled>
                            View only
                          </button>
                        ) : (
                          <button className="vop-button vop-button--accent" type="button" onClick={() => toggleCapability(item)}>
                            {isActive ? "Disable capability" : "Enable capability"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="vop-sectionCard">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Behaviors</p>
                    <h4 className="vop-cardTitle">Declared behavior policy</h4>
                  </div>
                </div>

                <div className="vop-capabilityGrid">
                  {(overview?.manifest?.behaviors || []).map((behavior) => {
                    const control = controlsById.get(behaviorControlId(behavior.id));
                    return <BehaviorPolicyEditor key={behavior.id} behavior={behavior} control={control} onApply={applyBehaviorPolicy} />;
                  })}
                </div>
              </article>
            </section>

            <section ref={(node) => setSectionNode("community", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Community</p>
                  <h3 className="vop-sectionTitle">Rooms, invites, members, and moderation queue posture</h3>
                  <p className="vop-sectionCopy">The room and invite controls stay connected to the existing live endpoints. Missing verse-wide member-management endpoints remain explicit placeholders.</p>
                </div>
                <button className="vop-button vop-button--secondary" type="button" onClick={() => emitIntent?.({ type: "OPEN_ROOMS", from: "VerseOwnerControlRoom" })}>
                  Manage rooms
                </button>
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Rooms</p>
                      <h4 className="vop-cardTitle">Live room registry</h4>
                    </div>
                    <div className="vop-inlineActions">
                      <SafetyBadge value={controlsById.get("community.roomsCreate")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("community.roomsRename")?.safetyClass} />
                      <SafetyBadge value={controlsById.get("community.roomsArchive")?.safetyClass} />
                    </div>
                  </div>

                  <div className="vop-detailMetaGrid">
                    <div>
                      <span className="vop-detailMetaLabel">Private rooms</span>
                      <strong>{privateRoomCount}</strong>
                    </div>
                    <div>
                      <span className="vop-detailMetaLabel">Public rooms</span>
                      <strong>{Math.max(rooms.length - privateRoomCount, 0)}</strong>
                    </div>
                    <div>
                      <span className="vop-detailMetaLabel">Total rooms</span>
                      <strong>{rooms.length}</strong>
                    </div>
                    <div>
                      <span className="vop-detailMetaLabel">Active-room metric</span>
                      <strong>{formatCount(metrics?.activeRooms?.value)}</strong>
                    </div>
                  </div>

                  <div className="vop-roomList">
                    {rooms.map((room) => (
                      <div key={room.id || room.name} className="vop-roomRow">
                        <div className="vop-roomRowMain">
                          <strong>{room.name}</strong>
                          <span>{room.topic || (room.is_private ? "Private room" : "Public room")}</span>
                        </div>
                        <StatusChip tone={room.is_private ? "warning" : "neutral"}>
                          {room.is_private ? "Private" : "Public"}
                        </StatusChip>
                      </div>
                    ))}
                    {rooms.length === 0 ? <div className="vop-emptyState">No active rooms are loaded for this verse.</div> : null}
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Invites</p>
                      <h4 className="vop-cardTitle">Canonical invite URL</h4>
                    </div>
                    <SafetyBadge value={controlsById.get("community.invites")?.safetyClass} />
                  </div>

                  <div className="vop-codeBlock">
                    <code>{inviteUrl || "No active invite generated in this session."}</code>
                  </div>

                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Expiry</span>
                      <strong>{inviteExpires}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Max uses</span>
                      <strong>{invite?.max_uses != null ? invite.max_uses : "Unlimited"}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Delivery</span>
                      <strong>{invite?.inbox_emitted ? "Inbox + link" : "Link only"}</strong>
                    </div>
                  </div>

                  <div className="vop-inlineActions">
                    <button className="vop-button vop-button--accent" type="button" onClick={() => void generateInvite()} disabled={inviteLoading}>
                      {inviteLoading ? "Generating…" : inviteUrl ? "Rotate invite" : "Generate invite"}
                    </button>
                    <button className="vop-button vop-button--secondary" type="button" onClick={() => void copyInvite()} disabled={!inviteUrl}>
                      Copy
                    </button>
                    <button className="vop-button vop-button--secondary" type="button" onClick={() => void shareInvite()} disabled={!inviteUrl}>
                      Share
                    </button>
                    <button className="vop-button vop-button--danger" type="button" onClick={() => void revokeInvite()} disabled={!invite?.token}>
                      Revoke
                    </button>
                  </div>
                </article>
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Members</p>
                      <h4 className="vop-cardTitle">Membership posture</h4>
                    </div>
                    <StatusChip tone="warning">Read only</StatusChip>
                  </div>
                  <strong className="vop-cardValue">{formatCount(metrics?.members?.value)}</strong>
                  <p className="vop-screenNote">
                    Current Phase 8 backend exposes active-member count but not verse-wide role, kick, or ban endpoints. Private-room membership controls remain reachable through the room manager.
                  </p>
                </article>

                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Moderation queue</p>
                      <h4 className="vop-cardTitle">Queue size and assist posture</h4>
                    </div>
                    <StatusChip tone="warning">Deferred</StatusChip>
                  </div>
                  <strong className="vop-cardValue">{formatMetricValue(metrics?.moderationQueueSize)}</strong>
                  <p className="vop-screenNote">{safeString(metrics?.moderationQueueSize?.reason, "Moderation queue availability is deferred.")}</p>
                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Moderation assist</span>
                      <strong>{safeString(roraById.get("moderation")?.state?.rawValue, "off")}</strong>
                    </div>
                  </div>
                  <button className="vop-button vop-button--secondary" type="button" onClick={() => jumpToSection("assistance")}>
                    Open Assistance
                  </button>
                </article>
              </div>
            </section>

            <section ref={(node) => setSectionNode("assistance", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Assistance</p>
                  <h3 className="vop-sectionTitle">Rora posture and mediated surfaces</h3>
                  <p className="vop-sectionCopy">The owner sees every currently exposed Rora surface here: moderation, indexing, recommendation, spec upgrades, and ads.</p>
                </div>
              </div>

              <article className="vop-sectionCard vop-sectionCard--banner">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Posture summary</p>
                    <h4 className="vop-cardTitle">{safeString(overview?.rora?.summaryLabel, "Unavailable")}</h4>
                  </div>
                  <StatusChip tone={roraSummaryTone}>{safeString(overview?.rora?.summary, "unknown")}</StatusChip>
                </div>
                <p className="vop-screenNote">{safeString(overview?.rora?.summaryDescription, "No posture description returned.")}</p>
              </article>

              <div className="vop-capabilityGrid">
                {(overview?.rora?.surfaces || []).map((surface) => {
                  const isRequestOnly = surface.requestOnly === true;
                  const isViewOnly = surface.viewOnly === true;
                  const isOwnerMutable = surface.ownerMutable === true;
                  const isRequested = surface?.state?.requested === true;
                  const isActive = surface?.state?.active === true;

                  let action = null;
                  if (surface.id === "moderation" && isOwnerMutable) {
                    action = (
                      <button className="vop-button vop-button--accent" type="button" onClick={toggleModerationAssist}>
                        {isActive ? "Disable assist" : "Enable assist"}
                      </button>
                    );
                  } else if (surface.id === "indexing" && isRequestOnly) {
                    action = (
                      <button
                        className="vop-button vop-button--accent"
                        type="button"
                        onClick={() => submitRoraRequest("roraCanIndex", !isRequested, "Discovery indexing")}
                      >
                        {isRequested ? "Withdraw request" : "Submit request"}
                      </button>
                    );
                  } else if (surface.id === "recommendation" && isRequestOnly) {
                    action = (
                      <button
                        className="vop-button vop-button--accent"
                        type="button"
                        onClick={() => submitRoraRequest("roraCanRecommend", !isRequested, "Recommendation")}
                      >
                        {isRequested ? "Withdraw request" : "Submit request"}
                      </button>
                    );
                  }

                  return (
                    <article key={surface.id} className="vop-surfaceCard">
                      <div className="vop-cardHeader">
                        <div>
                          <h4 className="vop-cardTitle">{surface.label}</h4>
                          <p className="vop-screenNote">{safeString(surface.description, "Surface description unavailable.")}</p>
                        </div>
                        <div className="vop-inlineActions">
                          {isRequestOnly ? <StatusChip tone="warning">{isRequested ? "Pending review" : "Request only"}</StatusChip> : null}
                          {isViewOnly ? <StatusChip tone="neutral">View only</StatusChip> : null}
                          {!isRequestOnly && !isViewOnly ? (
                            <StatusChip tone={statusToneFromActive(isActive)}>{isActive ? "Active" : "Inactive"}</StatusChip>
                          ) : null}
                        </div>
                      </div>

                      <div className="vop-summaryTable">
                        <div className="vop-summaryRow">
                          <span>Current state</span>
                          <strong>{safeString(surface?.state?.rawValue, "—")}</strong>
                        </div>
                        {surface?.state?.requested !== undefined ? (
                          <div className="vop-summaryRow">
                            <span>Requested</span>
                            <strong>{toYesNo(surface?.state?.requested === true)}</strong>
                          </div>
                        ) : null}
                        {surface?.state?.active !== undefined ? (
                          <div className="vop-summaryRow">
                            <span>Active</span>
                            <strong>{toYesNo(surface?.state?.active === true)}</strong>
                          </div>
                        ) : null}
                      </div>

                      {action || isViewOnly ? action : null}
                      {!action && !isViewOnly ? (
                        <button className="vop-button vop-button--secondary" type="button" disabled title="No action is exposed for this surface in the current repo state.">
                          Action unavailable
                        </button>
                      ) : null}
                    </article>
                  );
                })}
              </div>

              <article className="vop-sectionCard">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Requests log</p>
                    <h4 className="vop-cardTitle">Pending-review pipeline</h4>
                  </div>
                  <StatusChip tone="warning">Deferred</StatusChip>
                </div>
                <p className="vop-screenNote">Pending-request history is not exposed yet. Phase 9 is expected to wire the Rora review pipeline and its durable owner-facing log.</p>
              </article>
            </section>

            <section ref={(node) => setSectionNode("support", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Support</p>
                  <h3 className="vop-sectionTitle">Rora platform support services</h3>
                  <p className="vop-sectionCopy">This is the live supportAttachment contract for the verse: what Rora must run, what the owner can request, and what remains future or unavailable.</p>
                </div>
              </div>

              <article className="vop-sectionCard vop-sectionCard--banner">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Support summary</p>
                    <h4 className="vop-cardTitle">Contract version {safeString(overview?.supportAttachment?.contractVersion, "—")}</h4>
                  </div>
                  <StatusChip tone="accent">{formatCount(overview?.supportAttachment?.counts?.attached)} attached</StatusChip>
                </div>
                <div className="vop-metricGrid vop-metricGrid--compact">
                  <div className="vop-metricCard">
                    <span>Total services</span>
                    <strong>{formatCount(overview?.supportAttachment?.counts?.total)}</strong>
                  </div>
                  <div className="vop-metricCard">
                    <span>Detached</span>
                    <strong>{formatCount(overview?.supportAttachment?.counts?.detached)}</strong>
                  </div>
                  <div className="vop-metricCard">
                    <span>Future</span>
                    <strong>{formatCount(overview?.supportAttachment?.counts?.future)}</strong>
                  </div>
                  <div className="vop-metricCard">
                    <span>Policy store</span>
                    <strong>Memory</strong>
                    <small>Admin overlays reset on backend restart.</small>
                  </div>
                </div>
              </article>

              <div className="vop-capabilityGrid">
                {(overview?.supportAttachment?.services || []).map((service) => {
                  const attached = service.attached === true;
                  const isFuture = service.implementationStatus === "future";
                  const isUnavailable = service.serviceState === "unavailable";
                  const isRequired = service.roraAuthority === "required";
                  const isManaged = service.roraAuthority === "platform_managed";
                  const isRequestable = service.ownerInteraction === "request";
                  const isToggleable = service.ownerInteraction === "toggle";
                  const policyDisabled = service.adminPolicy?.platformEnabled === false;

                  let action = null;
                  if (service.id === "moderation_pipeline" && isToggleable && !policyDisabled) {
                    action = (
                      <button className="vop-button vop-button--accent" type="button" onClick={toggleModerationAssist}>
                        {attached ? "Disable moderation assist" : "Enable moderation assist"}
                      </button>
                    );
                  } else if (service.id === "search_index" && isRequestable && !policyDisabled) {
                    action = (
                      <button className="vop-button vop-button--accent" type="button" onClick={() => submitRoraRequest("roraCanIndex", !attached, "Search index")}>
                        {attached ? "Withdraw request" : "Request search indexing"}
                      </button>
                    );
                  } else if (service.id === "recommendation_engine" && isRequestable && !policyDisabled) {
                    action = (
                      <button className="vop-button vop-button--accent" type="button" onClick={() => submitRoraRequest("roraCanRecommend", !attached, "Recommendation engine")}>
                        {attached ? "Withdraw request" : "Request recommendation"}
                      </button>
                    );
                  }

                  return (
                    <article key={service.id} className="vop-surfaceCard">
                      <div className="vop-cardHeader">
                        <div>
                          <h4 className="vop-cardTitle">{service.label}</h4>
                          <p className="vop-screenNote">{safeString(service.description, "Support service description unavailable.")}</p>
                        </div>
                        <div className="vop-inlineActions">
                          <StatusChip tone={statusToneFromSupportState(service.serviceState)}>{formatEnumLabel(service.serviceState)}</StatusChip>
                          <StatusChip tone={statusToneFromImplementation(service.implementationStatus)}>{formatEnumLabel(service.implementationStatus)}</StatusChip>
                        </div>
                      </div>

                      <p className="vop-note">{safeString(service.rationale, "No support rationale returned.")}</p>

                      <div className="vop-summaryTable">
                        <div className="vop-summaryRow">
                          <span>Attached</span>
                          <strong>{toYesNo(attached)}</strong>
                        </div>
                        <div className="vop-summaryRow">
                          <span>Owner state</span>
                          <strong>{formatEnumLabel(service.ownerInteraction)}</strong>
                        </div>
                        <div className="vop-summaryRow">
                          <span>Rora authority</span>
                          <strong>{formatEnumLabel(service.roraAuthority)}</strong>
                        </div>
                        <div className="vop-summaryRow">
                          <span>Admin interaction</span>
                          <strong>{formatEnumLabel(service.adminInteraction)}</strong>
                        </div>
                        <div className="vop-summaryRow">
                          <span>Mode</span>
                          <strong>{formatEnumLabel(service.mode)}</strong>
                        </div>
                        <div className="vop-summaryRow">
                          <span>Policy note</span>
                          <strong>{safeString(service.adminPolicy?.note, "None")}</strong>
                        </div>
                      </div>

                      <div className="vop-chipRow">
                        {isRequired ? <StatusChip tone="warning">Required protection</StatusChip> : null}
                        {isManaged ? <StatusChip tone="neutral">Rora-managed</StatusChip> : null}
                        {isRequestable ? <StatusChip tone="warning">Request-only</StatusChip> : null}
                        {isFuture ? <StatusChip tone="neutral">Future service</StatusChip> : null}
                        {isUnavailable ? <StatusChip tone="danger">Unavailable</StatusChip> : null}
                        {policyDisabled ? <StatusChip tone="danger">Admin disabled</StatusChip> : null}
                      </div>

                      <div>
                        <p className="vop-detailMetaLabel">Permission scopes</p>
                        <div className="vop-chipRow">
                          {(service.permissionScopes || []).map((scope) => (
                            <StatusChip key={scope} tone="neutral">{scope}</StatusChip>
                          ))}
                          {!service.permissionScopes?.length ? <span className="vop-screenNote">None returned.</span> : null}
                        </div>
                      </div>

                      {action ? action : (
                        <button className="vop-button vop-button--secondary" type="button" disabled>
                          {policyDisabled
                            ? "Disabled by admin policy"
                            : isFuture || isUnavailable
                            ? "Not available"
                            : service.ownerInteraction === "view_only" || service.ownerInteraction === "locked"
                            ? "View only"
                            : "Action unavailable"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            <section ref={(node) => setSectionNode("health", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Health & Metrics</p>
                  <h3 className="vop-sectionTitle">Metrics, limits, manifest summary, and capability explanations</h3>
                  <p className="vop-sectionCopy">Only real metrics render as values. Unavailable metrics and limits remain visible with their explicit backend reasons.</p>
                </div>
              </div>

              <div className="vop-metricGrid">
                {Object.entries(metrics).map(([key, metric]) => (
                  <article key={key} className="vop-metricCard vop-metricCard--large" title={metricTooltip(metric)}>
                    <span>{key}</span>
                    <strong>{formatMetricValue(metric)}</strong>
                    <small>{metric?.available === false ? safeString(metric.reason, "Unavailable.") : metric?.value && String(metric.value).includes("T") ? formatAbsoluteDate(metric.value) : "Live value"}</small>
                  </article>
                ))}
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Limits</p>
                      <h4 className="vop-cardTitle">Identity and behavior bounds</h4>
                    </div>
                  </div>

                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Name max length</span>
                      <strong>{safeString(limits?.identity?.nameMaxLength, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Tagline max length</span>
                      <strong>{safeString(limits?.identity?.taglineMaxLength, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Description max length</span>
                      <strong>{safeString(limits?.identity?.descriptionMaxLength, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Slug pattern</span>
                      <strong className="vop-mono">{safeString(limits?.identity?.slugPattern, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Feed sort values</span>
                      <strong>{Array.isArray(limits?.behavior?.feedSort?.allowedValues) ? limits.behavior.feedSort.allowedValues.join(", ") : "—"}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Presence floors</span>
                      <strong>
                        {limits?.behavior?.chatPresence
                          ? `${safeString(limits.behavior.chatPresence.pollMsFloor, "—")}ms / ${safeString(limits.behavior.chatPresence.heartbeatMsFloor, "—")}ms`
                          : "—"}
                      </strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Room cap</span>
                      <strong>{limits?.rooms?.maxRoomsPerVerseAvailable ? safeString(limits.rooms.maxRoomsPerVerse, "—") : "—"}</strong>
                    </div>
                  </div>

                  {!limits?.rooms?.maxRoomsPerVerseAvailable && limits?.rooms?.reason ? (
                    <p className="vop-note">{limits.rooms.reason}</p>
                  ) : null}
                </article>

                <article className="vop-sectionCard">
                  <div className="vop-cardHeader">
                    <div>
                      <p className="vop-eyebrow">Manifest summary</p>
                      <h4 className="vop-cardTitle">Declared identity and runtime</h4>
                    </div>
                    <StatusChip tone={statusToneFromActive(overview?.manifest?.available === true)}>
                      {overview?.manifest?.available === true ? "Available" : "Unavailable"}
                    </StatusChip>
                  </div>

                  {overview?.manifest?.available === true ? (
                    <div className="vop-summaryTable">
                      <div className="vop-summaryRow">
                        <span>Manifest version</span>
                        <strong>{safeString(overview?.manifest?.manifestVersion, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Kind</span>
                        <strong>{safeString(overview?.manifest?.kind, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Family</span>
                        <strong>{safeString(overview?.manifest?.family, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Verse type</span>
                        <strong>{safeString(overview?.manifest?.verseType, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Layout preset</span>
                        <strong>{safeString(overview?.manifest?.runtime?.layoutPreset, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Archetype</span>
                        <strong>{safeString(overview?.manifest?.runtime?.archetype, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Style profile</span>
                        <strong>{safeString(overview?.manifest?.runtime?.styleProfile, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Default surface</span>
                        <strong>{safeString(overview?.manifest?.runtime?.defaultSurface, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Navbar preset</span>
                        <strong>{safeString(overview?.manifest?.runtime?.navbarPreset, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Feed family</span>
                        <strong>{safeString(overview?.manifest?.runtime?.feedFamily, "—")}</strong>
                      </div>
                      <div className="vop-summaryRow">
                        <span>Surfaces</span>
                        <strong>{Array.isArray(overview?.manifest?.surfaces) ? overview.manifest.surfaces.join(", ") : "—"}</strong>
                      </div>
                    </div>
                  ) : (
                    <p className="vop-screenNote">{safeString(overview?.manifest?.reason, "Manifest summary unavailable.")}</p>
                  )}
                </article>
              </div>

              <article className="vop-sectionCard">
                <div className="vop-cardHeader">
                  <div>
                    <p className="vop-eyebrow">Capabilities explained</p>
                    <h4 className="vop-cardTitle">Descriptions and live artifact counts</h4>
                  </div>
                </div>
                <div className="vop-list">
                  {CAPABILITY_ITEMS.map((item) => {
                    const control = controlsById.get(item.id);
                    const capability = capabilities[item.capabilityKey] || {};
                    return (
                      <div key={item.id} className="vop-dataRow">
                        <div className="vop-dataRowMain">
                          <strong>{control?.label || item.capabilityKey}</strong>
                          <span className="vop-dataRowMeta">
                            {safeString(control?.description, "Capability description unavailable.")}
                          </span>
                        </div>
                        <div className="vop-inlineActions">
                          <StatusChip tone={statusToneFromActive(capability.active === true)}>
                            {capability.active === true ? "Active" : "Inactive"}
                          </StatusChip>
                          <StatusChip tone="neutral" title={safeString(capability.reason, "")}>
                            {capability.artifactCountAvailable ? `Artifacts ${formatCount(capability.artifactCount)}` : "Artifacts —"}
                          </StatusChip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            </section>

            <section ref={(node) => setSectionNode("audit", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Audit & History</p>
                  <h3 className="vop-sectionTitle">Recent owner action history</h3>
                  <p className="vop-sectionCopy">Real rows from durable owner-audit storage. Empty and unavailable states are shown as-is.</p>
                </div>
                <StatusChip tone={overview?.audit?.available === false ? "warning" : "accent"}>
                  {overview?.audit?.available === false ? "Unavailable" : `${formatCount(auditEntries.length)} entries`}
                </StatusChip>
              </div>

              <article className="vop-sectionCard">
                {overview?.audit?.available === false ? (
                  <div className="vop-emptyState">{safeString(overview?.audit?.reason, "Audit history unavailable.")}</div>
                ) : auditEntries.length ? (
                  <div className="vop-list">
                    {auditEntries.map((entry) => {
                      const impactLabel = auditImpactLabel(entry);
                      return (
                        <div key={entry.id || `${entry.actionType}-${entry.createdAt}`} className="vop-dataRow">
                          <div className="vop-dataRowMain">
                            <strong>{safeString(entry.summary, formatAuditAction(entry.actionType))}</strong>
                            <span className="vop-dataRowMeta">
                              {formatAuditAction(entry.actionType)} · {formatAbsoluteDate(entry.createdAt)}
                            </span>
                            <span className="vop-dataRowMeta">
                              Actor: {auditActorLabel(entry)} · Target: {auditTargetLabel(entry)}
                            </span>
                          </div>
                          <div className="vop-inlineActions">
                            {impactLabel ? <SafetyBadge value={impactLabel} /> : null}
                            {entry.traceId ? <StatusChip tone="neutral" title={entry.traceId}>trace</StatusChip> : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="vop-emptyState">No audit entries returned.</div>
                )}
              </article>
            </section>

            <section ref={(node) => setSectionNode("advanced", node)} className="vop-detailSection vop-detailSection--main">
              <div className="vop-sectionHeaderSplit">
                <div>
                  <p className="vop-eyebrow">Advanced</p>
                  <h3 className="vop-sectionTitle">Raw manifest, payload version, and deferred lifecycle controls</h3>
                  <p className="vop-sectionCopy">Advanced keeps raw manifest access available without promoting compiled internals into the main control surfaces.</p>
                </div>
              </div>

              <div className="vop-sectionGrid">
                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">System fields</p>
                  <div className="vop-summaryTable">
                    <div className="vop-summaryRow">
                      <span>Payload version</span>
                      <strong>Updated to version #{safeString(overview?.verse?.payloadVersion, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Template key</span>
                      <strong>{safeString(overview?.verse?.templateKey, "—")}</strong>
                    </div>
                    <div className="vop-summaryRow">
                      <span>Locked controls</span>
                      <strong>{formatCount(overview?.permissions?.locked?.length)}</strong>
                    </div>
                  </div>
                </article>

                <article className="vop-sectionCard">
                  <p className="vop-eyebrow">Danger zone</p>
                  <div className="vop-inlineActions">
                    <button
                      className="vop-button vop-button--danger"
                      type="button"
                      disabled
                      title="Archive endpoint is not implemented in the current Phase 8 backend."
                    >
                      Archive verse
                    </button>
                    <button
                      className="vop-button vop-button--danger"
                      type="button"
                      disabled
                      title="Delete endpoint is not implemented in the current Phase 8 backend."
                    >
                      Delete verse
                    </button>
                  </div>
                  <p className="vop-screenNote">
                    Lifecycle controls remain taxonomy placeholders only. This UI leaves them disabled until the real archive/delete endpoints exist.
                  </p>
                </article>
              </div>

              <article className="vop-sectionCard">
                <details className="vop-manifestDetails">
                  <summary>Raw manifest JSON</summary>
                  <pre>{JSON.stringify(overview?.manifest || null, null, 2)}</pre>
                </details>
              </article>
            </section>
          </div>
        </div>
      </div>

      <ActionOverlay
        state={actionState}
        controlsById={controlsById}
        memberMetric={metrics?.members}
        onClose={() => setActionState(null)}
        onConfirm={() => void commitAdminPatch(actionState || {})}
        busy={applyingAction}
      />
    </div>
  );
}

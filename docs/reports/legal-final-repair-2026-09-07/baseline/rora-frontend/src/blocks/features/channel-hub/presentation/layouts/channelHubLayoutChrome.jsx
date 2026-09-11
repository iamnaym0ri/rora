// Channel Hub alternative layouts — shared placement adapters.
//
// The blueprint classifies the domain mast and the context triggers as
// REUSE_WITH_PLACEMENT_ADAPTER: the same identity content and the same control
// truth, positioned differently. These are those adapters.
//
// They add NO capability and NO authority. `inviteControl` is rendered through
// the existing `SwitchboardControl`, so a `permission_hidden` invite is ABSENT
// (never a disabled-looking control) and an `honestly_unavailable` one is
// visibly inert — the same rule the canonical mast obeys. Presence is read
// through the same pure helper; it is never fabricated.
//
// NEITHER adapter renders a Command or Exit control. Every self-verse is
// governed by the one global, shell-level Command launcher; a layout that owned
// either would be a second control plane.

import { UserPlus, Users, FileText, Pin } from "lucide-react";

import SwitchboardControl from "../../switchboard/SwitchboardControl.jsx";
import { presenceActiveCount } from "../../switchboard/switchboardViewModel.js";

/**
 * Verse identity at one of two placements.
 *
 * @param {"edge"|"ground"} placement
 *   `edge`   — Stage rail: a 23px display inside the navigator rail.
 *   `ground` — Community map: the large display that scrolls with the map.
 */
export function ChannelHubDomainIdentity({
  domain,
  presence = null,
  inviteControl = null,
  placement = "edge",
  onIntent,
  children = null,
  // A control that belongs BESIDE the title rather than under it. It is a
  // sibling of the titles, not a wrapper around them, because `ground` lays the
  // identity out as a row of exactly those two children — nesting the titles to
  // introduce this slot would collapse that row. Absent by default, so a
  // placement that does not use it keeps the DOM it already had.
  aside = null,
}) {
  const active = presenceActiveCount(presence);
  return (
    <div className="chx-identity" data-placement={placement}>
      <div className="chx-identity-titles">
        {placement === "ground" && <p className="chx-identity-kicker chx-mono">The Floor</p>}
        <h1 className="chx-identity-name chx-display" title={domain?.name}>{domain?.name}</h1>
        {domain?.descriptor && (
          <p className="chx-identity-descriptor" title={domain.descriptor}>{domain.descriptor}</p>
        )}
      </div>
      {aside ? <div className="chx-identity-aside">{aside}</div> : null}
      <div className="chx-identity-actions">
        {active > 0 && (
          <span className="chx-identity-presence chx-here" title={`${active} here now`}>
            <span className="chx-pdot" aria-hidden="true" />
            {active} here now
          </span>
        )}
        {inviteControl && (
          <SwitchboardControl
            control={inviteControl}
            onIntent={onIntent}
            icon={UserPlus}
            label="Invite"
            variant="chip"
            className="chx-identity-invite"
            ariaLabel="Invite to this Verse"
          />
        )}
        {children}
      </div>
    </div>
  );
}

const CONTEXT_TRIGGERS = [
  { id: "people", label: "People", icon: Users },
  { id: "material", label: "Material", icon: FileText },
  { id: "reference", label: "Refer", icon: Pin },
];

/**
 * People / Material / Reference triggers.
 *
 * Availability is SCOPE-driven, supplied by the one context controller; the
 * Floor offers none, exactly as canonical. These are toggle buttons rather than
 * a tablist: they open and close a surface, they do not switch panels of an
 * always-present tabpanel, so `tab` semantics would misdescribe them.
 */
export function ChannelHubContextTriggers({
  availability = null,
  openContext = null,
  onOpenContext,
  compact = false,
  channelName = null,
}) {
  const available = availability || {};
  const shown = CONTEXT_TRIGGERS.filter((entry) => available[entry.id]);
  if (!onOpenContext || shown.length === 0) return null;
  return (
    <div
      className="chx-ctxtriggers"
      role="group"
      aria-label={`Context panels for ${channelName || "this channel"}`}
      data-compact={compact ? "true" : "false"}
    >
      {shown.map(({ id, label, icon: Ico }) => {
        const active = openContext === id;
        return (
          <button
            key={id}
            type="button"
            className={`chx-btn is-sm chx-ctxtrigger${active ? " is-on" : ""}`}
            aria-pressed={active}
            aria-expanded={active}
            aria-label={`${label} panel`}
            onClick={() => onOpenContext(active ? null : id)}
          >
            <Ico size={13} strokeWidth={2} aria-hidden="true" />
            <span className="chx-ctxtrigger-label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

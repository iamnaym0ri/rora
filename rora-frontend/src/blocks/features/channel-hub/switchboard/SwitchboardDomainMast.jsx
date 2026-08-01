// Channel Hub Switchboard — domain mast / header (Phase 4A-R3A).
//
// Establishes whose Verse this is before the surface reads as chat software.
// Contains ONLY truthful runtime identity + navigation:
//   Verse name · descriptor · real presence summary · invite only when supplied
//   as a real control. No duplicate Owner/Design/Add-Banner controls,
//   no bespoke Command interior, no global Rora-shell reconstruction.
//
// It also hosts the CONTEXT ISLAND: the People / Material / Refer triggers plus
// their dismiss control, grouped under the name of the channel they act on. The
// island is the mast-level counterpart of the context dock island below it —
// one titled control group, one surface it governs, so the panel's scope is
// always legible before it is opened. Triggers appear only while a real channel
// scope exists (the controller drives `availability`); the Floor shows none.
//
// Deliberately has NO Command button and NO Exit button. Every self-verse is
// governed by the one global, shell-level Command Launcher mounted by
// Verse.jsx (SelfVerseCommandLauncher), and Exit Verse lives inside that
// Command Panel. A recipe owning its own copy of either was a control-plane
// inconsistency; the mast reserves room for the global puck instead
// (`.sbw-mast` padding-inline-end in switchboard.mast.css).

import { UserPlus, Circle, Users, FileText, Pin, X } from "lucide-react";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { presenceActiveCount } from "./switchboardViewModel.js";

function ContextToggle({ id, icon, label, active, onOpenContext }) {
  const Ico = icon;
  return (
    <button
      type="button"
      className={`sbw-ctxtoggle ${active ? "sbw-ctxtoggle-active" : ""}`.trim()}
      aria-pressed={active}
      aria-expanded={active}
      aria-label={`${label} panel`}
      onClick={() => onOpenContext(active ? null : id)}
    >
      <Ico size={15} strokeWidth={2} aria-hidden="true" />
      <span className="sbw-ctxtoggle-label">{label}</span>
    </button>
  );
}

export default function SwitchboardDomainMast({
  domain,
  presence,
  inviteControl,
  contextLabel,
  contextAvailability = null,
  contextTitle = null,
  openContext = null,
  onOpenContext,
  onIntent,
  compact = false,
}) {
  const active = presenceActiveCount(presence);
  // `null` availability is the Floor (no channel scope) — the island is absent
  // rather than rendered with dead triggers.
  const available = contextAvailability || {};
  const hasContextIsland = !!(
    onOpenContext
    && (available.people || available.material || available.reference)
  );

  return (
    <header className={`sbw-mast ${compact ? "sbw-mast-compact" : ""}`.trim()}>
      <div className="sbw-mast-lead">
        <div className="sbw-mast-identity">
          <div className="sbw-mast-titles">
            <h1 className="sbw-mast-name" title={domain?.name}>{domain?.name}</h1>
            {!compact && domain?.descriptor && (
              <p className="sbw-mast-descriptor" title={domain.descriptor}>{domain.descriptor}</p>
            )}
          </div>
          {contextLabel && (
            <span className="sbw-mast-context" aria-hidden="true">
              <span className="sbw-mast-context-sep">/</span>
              <span className="sbw-mast-context-label">{contextLabel}</span>
            </span>
          )}
        </div>

        <div className="sbw-mast-actions">
          {active > 0 && (
            <span className="sbw-mast-presence" title={`${active} here now`}>
              <Circle size={7} strokeWidth={0} className="sbw-presence-live" aria-hidden="true" />
              <span className="sbw-mast-presence-count">{active}</span>
              <span className="sbw-mast-presence-word">here now</span>
            </span>
          )}

          {inviteControl && (
            <SwitchboardControl
              control={inviteControl}
              onIntent={onIntent}
              icon={UserPlus}
              label="Invite"
              variant="chip"
              className="sbw-mast-invite"
              ariaLabel="Invite to this Verse"
            />
          )}
        </div>
      </div>

      {hasContextIsland && (
        <div className="sbw-ctxisland" data-open={openContext ? "true" : "false"}>
          <p className="sbw-ctxisland-title" title={contextTitle || undefined}>
            {contextTitle || "This channel"}
          </p>
          <div className="sbw-ctxisland-tools" role="group" aria-label={`Context panels for ${contextTitle || "this channel"}`}>
            {available.people && (
              <ContextToggle id="people" icon={Users} label="People" active={openContext === "people"} onOpenContext={onOpenContext} />
            )}
            {available.material && (
              <ContextToggle id="material" icon={FileText} label="Material" active={openContext === "material"} onOpenContext={onOpenContext} />
            )}
            {available.reference && (
              <ContextToggle id="reference" icon={Pin} label="Refer" active={openContext === "reference"} onOpenContext={onOpenContext} />
            )}
            <button
              type="button"
              className="sbw-ctxisland-dismiss"
              // Inert rather than absent when nothing is open: the island's
              // geometry must not shift under the pointer as panels open and
              // close. `disabled` keeps it out of the tab order and off the
              // accessibility tree as an actionable control.
              disabled={!openContext}
              aria-label="Close the open context panel"
              onClick={() => onOpenContext(null)}
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

// Channel Hub Switchboard — domain mast / header (Phase 4A-R3A).
//
// Establishes whose Verse this is before the surface reads as chat software.
// Contains ONLY truthful runtime identity + navigation:
//   crest · Verse name · descriptor · real presence summary · ONE universal
//   Command launcher · explicit Exit · invite only when supplied as a real
//   control. No duplicate Owner/Design/Add-Banner controls, no bespoke Command
//   interior, no global Rora-shell reconstruction.

import { Command as CommandIcon, LogOut, UserPlus, Circle } from "lucide-react";
import { Crest } from "./switchboardBits.jsx";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { presenceActiveCount, normalizeControl } from "./switchboardViewModel.js";

export default function SwitchboardDomainMast({
  domain,
  presence,
  commandControl,
  inviteControl,
  exitControl,
  contextLabel,
  onIntent,
  onOpenCommand,
  onExit,
  compact = false,
}) {
  const active = presenceActiveCount(presence);
  const command = normalizeControl(commandControl);
  const exit = normalizeControl(exitControl);
  const canCommand = command ? command.isActive : true; // universal Command host exists

  return (
    <header className={`sbw-mast ${compact ? "sbw-mast-compact" : ""}`.trim()}>
      <div className="sbw-mast-identity">
        <Crest name={domain?.name} ownerLabel={domain?.ownerLabel} />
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

        {/* The single universal Command entry. Opens the shared Command Panel
            (owned elsewhere) via the injected slot callback — never a
            Channel-Hub-owned panel interior. */}
        <button
          type="button"
          className="sbw-mast-command"
          data-sbw-command="true"
          aria-label="Open Command"
          disabled={!canCommand}
          aria-disabled={!canCommand}
          onClick={() => {
            if (typeof onOpenCommand === "function") onOpenCommand();
            else if (typeof onIntent === "function" && command?.action) onIntent(command.action);
          }}
        >
          <CommandIcon size={16} strokeWidth={2} aria-hidden="true" />
          {!compact && <span className="sbw-mast-command-label">Command</span>}
        </button>

        {/* Explicit global Exit — existing verse navigation, no history trap. */}
        <button
          type="button"
          className="sbw-mast-exit"
          data-sbw-exit="true"
          aria-label="Exit Verse"
          onClick={() => {
            if (typeof onExit === "function") onExit();
            else if (typeof onIntent === "function" && exit?.action) onIntent(exit.action);
          }}
        >
          <LogOut size={16} strokeWidth={2} aria-hidden="true" />
          {!compact && <span className="sbw-mast-exit-label">Exit</span>}
        </button>
      </div>
    </header>
  );
}

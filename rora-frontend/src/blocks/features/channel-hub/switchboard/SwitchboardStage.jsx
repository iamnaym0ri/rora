// Channel Hub Switchboard — primary conversation stage (Phase 4A-R3A).
//
// One focused stage that is always legible as the current conversational focus.
// In FLOOR view (first entry / no channel) it presents the domain as a whole —
// calm and capable, never fabricated activity. In CHANNEL view it shows the
// selected channel's policy-aware masthead, the bounded message list, and the
// composer frame whose enabled controls come only from supplied control truth.

import { Users, FileText, Pin } from "lucide-react";
import SwitchboardMessageList from "./SwitchboardMessageList.jsx";
import SwitchboardComposerFrame from "./SwitchboardComposerFrame.jsx";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { KindGlyph, PolicyChip } from "./switchboardBits.jsx";
import { channelKindLabel, postingStateLabel } from "./switchboardViewModel.js";

function ContextToggle({ id, icon, label, active, onOpenContext }) {
  const Ico = icon;
  return (
    <button
      type="button"
      className={`sbw-stage-ctxtoggle ${active ? "sbw-stage-ctxtoggle-active" : ""}`.trim()}
      aria-pressed={active}
      aria-expanded={active}
      aria-label={`${label} panel`}
      onClick={() => onOpenContext(active ? null : id)}
    >
      <Ico size={15} strokeWidth={2} aria-hidden="true" />
      <span className="sbw-stage-ctxtoggle-label">{label}</span>
    </button>
  );
}

export default function SwitchboardStage({
  view = "floor",
  stage = null,
  identity = null,
  composerState = null,
  attachmentAccess = null,
  domain = null,
  ownerSetupControl = null,
  contextAvailability = { people: false, material: false, reference: false },
  openContext = null,
  onOpenContext,
  onOpenCommand,
  nowMs = null,
}) {
  if (view === "floor" || !stage) {
    return (
      <main className="sbw-stage sbw-stage-floor" aria-label="Verse floor">
        <div className="sbw-floor-home">
          <p className="sbw-floor-kicker">The Floor</p>
          <h2 className="sbw-floor-title">{domain?.name || "This Verse"}</h2>
          {domain?.descriptor && <p className="sbw-floor-descriptor">{domain.descriptor}</p>}
          <p className="sbw-floor-guide">
            Pick a channel from The Floor to open the conversation. The wall keeps the
            rest of the community in view while you talk.
          </p>
          {ownerSetupControl && (
            <div className="sbw-floor-actions">
              <SwitchboardControl
                control={ownerSetupControl}
                onIntent={() => {
                  // The one universal Command Panel, opened to its setup section.
                  if (typeof onOpenCommand === "function") onOpenCommand("setup");
                }}
                label="Set up your Verse"
                variant="button"
                className="sbw-floor-setup"
              />
            </div>
          )}
        </div>
      </main>
    );
  }

  const name = identity?.name || "Channel";
  const postingLabel = postingStateLabel(identity?.postingState);

  return (
    <main className="sbw-stage sbw-stage-channel" aria-label={`Channel: ${name}`}>
      <div className="sbw-stage-mast">
        <div className="sbw-stage-mast-identity">
          <span className="sbw-stage-mast-glyph"><KindGlyph kind={identity?.kind} /></span>
          <div className="sbw-stage-mast-titles">
            <h2 className="sbw-stage-mast-name" title={name} tabIndex={-1}>{name}</h2>
            {identity?.topic && <p className="sbw-stage-mast-topic" title={identity.topic}>{identity.topic}</p>}
          </div>
          <span className="sbw-stage-mast-meta">
            <span className="sbw-mono sbw-mono-mute">{channelKindLabel(identity?.kind)}</span>
            <PolicyChip readPolicy={identity?.readPolicy} postingLabel={postingLabel} />
          </span>
        </div>
        <div className="sbw-stage-mast-tools" role="group" aria-label="Context panels">
          {contextAvailability.people && (
            <ContextToggle id="people" icon={Users} label="People" active={openContext === "people"} onOpenContext={onOpenContext} />
          )}
          {contextAvailability.material && (
            <ContextToggle id="material" icon={FileText} label="Material" active={openContext === "material"} onOpenContext={onOpenContext} />
          )}
          {contextAvailability.reference && (
            <ContextToggle id="reference" icon={Pin} label="Refer" active={openContext === "reference"} onOpenContext={onOpenContext} />
          )}
        </div>
      </div>

      <div className="sbw-stage-scroll">
        <SwitchboardMessageList
          messages={stage.messages}
          nowMs={nowMs}
          onOpenAttachment={attachmentAccess?.openAttachment || null}
          accessState={attachmentAccess?.accessState || {}}
          emptyLabel={
            stage.messageState === "loading"
              ? "Loading conversation…"
              : stage.messageState === "error"
                ? "Conversation temporarily unavailable."
                : "No messages yet."
          }
        />
      </div>

      {composerState?.composer?.pending && (
        <div
          className={`sbw-stage-pending sbw-stage-pending-${composerState.composer.pending.tone || "progress"}`}
          role="status"
          aria-live="polite"
        >
          {composerState.composer.pending.text && (
            <span className="sbw-stage-pending-body">{composerState.composer.pending.text}</span>
          )}
          <span className="sbw-stage-pending-status">{composerState.composer.pending.deliveryLabel}</span>
        </div>
      )}

      <div className="sbw-stage-foot">
        {composerState ? (
          <SwitchboardComposerFrame {...composerState} channelName={name} />
        ) : (
          <SwitchboardComposerFrame channelName={name} />
        )}
      </div>
    </main>
  );
}

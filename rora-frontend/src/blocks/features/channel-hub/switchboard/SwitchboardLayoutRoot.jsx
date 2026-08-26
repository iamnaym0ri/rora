// Channel Hub Switchboard — CANONICAL presentation root.
//
// This is the accepted Switchboard arrangement, unchanged: a full-width identity
// mast above a Floor wall, a stage, and a context surface that docks as a third
// column at the widest band. Its DOM, classes, data attributes and behaviour are
// exactly what `SwitchboardShell` rendered before the alternative-layouts phase.
//
// What changed is only WHO OWNS THE STATE. `view`, `selectedChannelId`,
// `openContext` and `closingContext` now live in
// `useChannelHubPresentationSession`, mounted by `ChannelHubPresentationHost`
// ABOVE the layout branch, so all three registered roots share one owner and a
// layout switch cannot recreate or reset it. This root receives that session and
// the shared presentation derivation as props and renders them.
//
// See ../index.js for the documented public prop contract.

import "./switchboard.tokens.css";
import "./switchboard.shell.css";
import "./switchboard.mast.css";
import "./switchboard.wall.css";
import "./switchboard.stage.css";
import "./switchboard.context.css";
import "./switchboard.states.css";
import "./switchboard.responsive.css";
/* Loaded last so the recipe-owned Design Studio projection can override the
 * accepted literals. Every declaration falls back to those literals, so an
 * unbound Verse is byte-identical to the accepted baseline. */
import "./switchboard.design.css";

import SwitchboardDomainMast from "./SwitchboardDomainMast.jsx";
import SwitchboardWall from "./SwitchboardWall.jsx";
import SwitchboardChannelRibbon from "./SwitchboardChannelRibbon.jsx";
import SwitchboardStage from "./SwitchboardStage.jsx";
import SwitchboardContextPane from "./SwitchboardContextPane.jsx";
import SwitchboardStatus from "./SwitchboardStatus.jsx";
import SwitchboardSkeleton from "./SwitchboardSkeleton.jsx";
import { NETWORK_STATE } from "./switchboardViewModel.js";

// The layout's own focus-recovery order, handed to the shared session owner.
// Recovery stays INSIDE this root: the mast owns no Command / Exit buttons
// (those are global chrome), so the always-rendered floor stage is the
// guaranteed last-resort target.
export const SWITCHBOARD_FOCUS_RECOVERY = Object.freeze({
  stageSelector: ".sbw-stage",
  targets: Object.freeze([
    '.sbw-node[tabindex="0"]',
    ".sbw-ribbon-floor",
    ".sbw-floor-setup",
    ".sbw-stage-floor",
  ]),
});

export default function SwitchboardLayoutRoot({
  rootRef,
  session,
  model,
  designStyle = null,
  domain,
  wall = null,
  stage = null,
  people = null,
  material = null,
  reference = null,
  context = null,
  presence = null,
  selection = null,
  network = null,
  composerState = null,
  attachmentAccess = null,
  messageActions = null,
  inviteControl = null,
  createControl = null,
  ownerSetupControl = null,
  nowMs = null,
  onIntent,
  onMarkChannelRead,
  onOpenCommand,
}) {
  const verseId = domain?.verseId;
  const {
    view,
    selectedChannelId,
    openContext,
    renderedContext,
    contextPhase,
    selectChannel,
    goFloor,
    handleContext,
  } = session;
  const {
    identity,
    contextAvailability,
    isLoading,
    showFullStatusPanel,
    showBanner,
    stageView,
    wallSelection,
    hasNextPage,
    quietStart,
  } = model;

  return (
    <div
      ref={rootRef}
      className="sbw sbw-shell"
      style={designStyle || undefined}
      data-design-bound={designStyle ? "true" : undefined}
      data-phone-view={stageView}
      data-context={openContext || "none"}
      data-context-phase={contextPhase}
      data-network={network?.state}
    >
      <SwitchboardDomainMast
        domain={domain}
        presence={presence}
        inviteControl={quietStart ? null : inviteControl}
        contextLabel={stageView === "channel" ? identity?.name : "The Floor"}
        /* The island is the mast-level head of the dock island below it: it
           names the channel every panel it opens belongs to. */
        contextAvailability={stageView === "channel" ? contextAvailability : null}
        contextTitle={stageView === "channel" ? identity?.name : null}
        openContext={openContext}
        onOpenContext={handleContext}
        onIntent={onIntent}
      />

      {isLoading ? (
        <SwitchboardSkeleton />
      ) : (
        <div className="sbw-body">
          <SwitchboardChannelRibbon
            wall={wall}
            verseId={verseId}
            view={view}
            selectedChannelId={selectedChannelId}
            onSelectChannel={selectChannel}
            onFloor={goFloor}
          />

          <SwitchboardWall
            wall={wall}
            verseId={verseId}
            selectedChannelId={wallSelection}
            createControl={quietStart ? null : createControl}
            suggestedStructure={quietStart}
            nowMs={nowMs}
            onOpenCommand={onOpenCommand}
            hasNextPage={hasNextPage}
            /* Node selection routes through the session so phone view + highlight
               stay in sync; generic intents (e.g. +Channel) are recorded. */
            onSelectChannel={selectChannel}
            onMarkChannelRead={onMarkChannelRead}
            onIntent={onIntent}
          />

          <div className="sbw-stagewrap">
            {(showBanner || showFullStatusPanel) && (
              <SwitchboardStatus
                network={network}
                fallbackReason={network?.fallbackReason || selection?.fallbackReason || null}
                generatedAt={wall?.generatedAt || network?.generatedAt || null}
                nowMs={nowMs}
                variant={showFullStatusPanel ? "panel" : "banner"}
                reconnecting={network?.state === NETWORK_STATE.OFFLINE}
              />
            )}
            {!showFullStatusPanel && (
              <SwitchboardStage
                view={stageView}
                stage={stage}
                identity={identity}
                composerState={composerState}
                attachmentAccess={attachmentAccess}
                messageActions={messageActions}
                domain={domain}
                ownerSetupControl={ownerSetupControl}
                quietStart={quietStart}
                onIntent={onIntent}
                onOpenCommand={onOpenCommand}
                nowMs={nowMs}
              />
            )}
          </div>

          <SwitchboardContextPane
            openContext={renderedContext}
            people={people}
            material={material}
            reference={reference}
            contextPanes={context?.panes || null}
            contextActions={context?.actions || null}
            verseId={verseId}
            onClose={() => handleContext(null)}
            onIntent={onIntent}
          />
        </div>
      )}
    </div>
  );
}

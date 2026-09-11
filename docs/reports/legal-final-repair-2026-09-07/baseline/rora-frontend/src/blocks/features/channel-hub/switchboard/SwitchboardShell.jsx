// Channel Hub Switchboard — presentation shell (Phase 4A-R3A).
//
// THE public presentation entrypoint, and the CANONICAL arrangement's public
// name. It consumes presentation envelopes + typed intent callbacks ONLY. It
// never accepts or infers raw role/permission, runtime_flags, builder/config
// docs, backend models, session objects, Supabase clients, route objects,
// unbounded arrays, signed URLs, or live-refresh ownership. It calls no API,
// wires no presentationKey/history, and edits no shared runtime owner.
//
// Since the alternative-layouts phase this is a thin, behaviour-preserving
// binding onto `ChannelHubPresentationHost` pinned to the canonical layout. The
// host owns the presentation-session state (view / selectedChannelId /
// openContext / closingContext) above the layout branch so all three registered
// roots share exactly one owner; `SwitchboardLayoutRoot` renders the accepted
// Switchboard arrangement unchanged.
//
// Responsive recomposition remains CSS/container-query owned
// (switchboard.responsive.css); layout stays deterministic and testable via the
// same data attributes.
//
// See ./index.js for the documented prop contract.

import ChannelHubPresentationHost from "../presentation/ChannelHubPresentationHost.jsx";
import { CHANNEL_HUB_CANONICAL_LAYOUT } from "../presentation/channelHubLayoutRegistry.js";
import { NETWORK_STATE } from "./switchboardViewModel.js";

export default function SwitchboardShell({
  /* DS-R5 — a bounded `{ "--chdz-*": value }` map produced by the recipe's own
     token projection from an already-resolved, server-validated presentation.
     It is presentation VALUES only: the shell reads nothing from it, branches
     on nothing in it, and passes it straight to the root element's style so the
     recipe stylesheets can consume it. `null` (every unbound Verse) changes
     nothing at all; a BOUND Verse always supplies a complete map, even with no
     durable override, and is marked `data-design-bound="true"` so the two
     states are distinguishable without inspecting inline-style text. No
     stylesheet keys off that marker — the tokens remain the single authority. */
  designStyle = null,
  domain,
  wall = null,
  stage = null,
  people = null,
  material = null,
  reference = null,
  context = null, // R5B: { availability, panes, actions } from the one context controller
  presence = null,
  selection = null,
  stageIdentity = null,
  network = { state: NETWORK_STATE.READY },
  composerState = null,
  attachmentAccess = null,
  inviteControl = null,
  createControl = null,
  ownerSetupControl = null,
  nowMs = null,
  onIntent,
  onMarkChannelRead,
  onOpenCommand,
}) {
  return (
    <ChannelHubPresentationHost
      layoutId={CHANNEL_HUB_CANONICAL_LAYOUT}
      designStyle={designStyle}
      domain={domain}
      wall={wall}
      stage={stage}
      people={people}
      material={material}
      reference={reference}
      context={context}
      presence={presence}
      selection={selection}
      stageIdentity={stageIdentity}
      network={network}
      composerState={composerState}
      attachmentAccess={attachmentAccess}
      inviteControl={inviteControl}
      createControl={createControl}
      ownerSetupControl={ownerSetupControl}
      nowMs={nowMs}
      onIntent={onIntent}
      onMarkChannelRead={onMarkChannelRead}
      onOpenCommand={onOpenCommand}
    />
  );
}

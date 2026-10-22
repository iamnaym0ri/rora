// Channel Hub — the stable presentation host.
//
// Sits BETWEEN the Channel Hub runtime (controllers, transports, wall pager,
// composer, profile, context controller) and the layout branch:
//
//   runtime / controllers / transports
//     -> ChannelHubPresentationHost   (presentation-session state lives here)
//        -> allowlisted layout registry
//           -> Switchboard root | Stage rail root | Community map root
//
// Exactly one root is mounted. All three receive the SAME model, the SAME
// session, the SAME actions and the SAME server-issued descriptors, so a layout
// change is a re-arrangement and never a re-fetch, a remount of the runtime, a
// second controller, or a reset of the selected channel.
//
// The host itself holds no authority: it validates the layout id against the
// static registry and otherwise passes its props straight through.

import useMobileViewport from "../../../../main/mobile/useMobileViewport.js";
import ChannelHubPhone from "./ChannelHubPhone.jsx";
import { useMemo, useRef } from "react";

import ChannelHubPresentationUnavailable from "../runtime/ChannelHubPresentationUnavailable.jsx";
import { NETWORK_STATE } from "../switchboard/switchboardViewModel.js";
import { deriveChannelHubPresentation } from "./channelHubPresentationModel.js";
import { useChannelHubPresentationSession } from "./useChannelHubPresentationSession.js";
import {
  CHANNEL_HUB_CANONICAL_LAYOUT,
  resolveChannelHubLayout,
} from "./channelHubLayoutRegistry.js";

const DEFAULT_NETWORK = Object.freeze({ state: NETWORK_STATE.READY });
// Focus the restored scroll owner, not its first channel: focusing a child
// would scroll a later room back to the start after native Back.
const PHONE_FOCUS_RECOVERY = Object.freeze({ stageSelector: '.sbw-stage', targets: ['.ch-phone-floor'] });

export default function ChannelHubPresentationHost({
  /* The resolved semantic layout id. Production passes the canonical value;
     absent resolves to canonical; an unknown value renders the typed
     unavailable surface rather than mounting arbitrary code. */
  layoutId = CHANNEL_HUB_CANONICAL_LAYOUT,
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
  stageIdentity = null,
  network = DEFAULT_NETWORK,
  composerState = null,
  attachmentAccess = null,
  messageActions = null,
  inviteControl = null,
  createControl = null,
  ownerSetupControl = null,
  /* The viewer's own profile entry. It is a CONTROL DESCRIPTOR, not a button the
     layout may invent: opening a profile needs a real `subaccountId`, and a
     layout has no authority to resolve one. `null` therefore means the entry is
     ABSENT (never disabled-looking, never dead), which is the same rule every
     other control in this recipe follows. The canonical Switchboard renders no
     such entry at all; the two alternatives have a region for it and will show
     it the moment an owner supplies a real one. */
  selfProfileControl = null,
  nowMs = null,
  onIntent,
  onMarkChannelRead,
  onOpenCommand,
  onLoadRooms,
  onRetryRooms,
}) {
  const rootRef = useRef(null);
  const { isPhone } = useMobileViewport();
  const resolved = resolveChannelHubLayout(layoutId);
  const entry = resolved.entry;

  // The ONE presentation-session owner, above the layout branch. It is mounted
  // unconditionally so that an invalid id can never change hook order, and so a
  // layout switch preserves view / selection / context state exactly.
  const session = useChannelHubPresentationSession({
    selection,
    context,
    verseId: domain?.verseId,
    onIntent,
    rootRef,
    focusRecovery: isPhone ? PHONE_FOCUS_RECOVERY : entry?.focusRecovery || null,
  });

  const model = useMemo(
    () => deriveChannelHubPresentation({
      wall,
      stage,
      network,
      context,
      people,
      material,
      reference,
      stageIdentity,
      view: session.view,
      selectedChannelId: session.selectedChannelId,
    }),
    [
      wall, stage, network, context, people, material, reference, stageIdentity,
      session.view, session.selectedChannelId,
    ],
  );

  if (!entry) {
    return (
      <ChannelHubPresentationUnavailable
        status="unavailable"
        diagnostic={resolved.diagnostic}
      />
    );
  }

  const Root = isPhone ? ChannelHubPhone : entry.Root;
  return (
    <Root
      rootRef={rootRef}
      session={session}
      model={model}
      layoutId={entry.id}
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
      network={network}
      composerState={composerState}
      attachmentAccess={attachmentAccess}
      messageActions={messageActions}
      inviteControl={inviteControl}
      createControl={createControl}
      ownerSetupControl={ownerSetupControl}
      selfProfileControl={selfProfileControl}
      nowMs={nowMs}
      onIntent={onIntent}
      onMarkChannelRead={onMarkChannelRead}
      onOpenCommand={onOpenCommand}
      onLoadRooms={onLoadRooms}
      onRetryRooms={onRetryRooms}
    />
  );
}

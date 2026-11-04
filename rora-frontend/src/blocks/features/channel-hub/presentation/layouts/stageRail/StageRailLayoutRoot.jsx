import useChannelMessageScroll from '../../useChannelMessageScroll.js';
import ChatJump from '../../../../../../main/messages/components/ChatJump.jsx';
// Channel Hub — Alternative A: STAGE RAIL (channel_hub.layout.stage_forward_rail.v1).
//
// THESIS: the conversation is the primary spatial anchor. There is no full-width
// identity mast. Identity, the Floor and the whole navigation model live on a
// two-part left edge — a 56px domain spine plus a 248px single-line navigator —
// so message history and the composer own an uninterrupted canvas from the top
// of the shell down. Orientation is carried by a 34px strip that belongs to the
// stage, not to the window.
//
// NEW_LAYOUT_ORCHESTRATION ONLY. Every message row, composer, context pane,
// status row, control descriptor, profile surface and wall/selection decision in
// this file is the SHARED implementation:
//
//   · wall + selection + roving focus  -> useChannelWallModel (one model)
//   · view / selection / context state -> useChannelHubPresentationSession
//                                         (mounted ABOVE the layout branch)
//   · message history                  -> SwitchboardMessageList (ONE scroller)
//   · composing + attachments + retry  -> SwitchboardComposerFrame (ONE composer)
//   · People / Material / Reference    -> SwitchboardContextPane (ONE controller)
//   · typed states                     -> SwitchboardStatus
//   · profile                          -> the one global portal, opened by intent
//   · Command launcher                 -> globally injected; NOT rendered here
//
// This root creates no controller, no transport, no cache, no second wall pager
// and no permission check. It arranges.

import { useCallback, useMemo, useRef, useState } from "react";
import { LayoutGrid, PanelsTopLeft, Search, UserRound, X, MessageSquare } from "lucide-react";

import "../channelHubLayoutTokens.css";
import "../channelHubLayoutPrimitives.css";
import "./stageRail.css";

import SwitchboardMessageList from "../../../switchboard/SwitchboardMessageList.jsx";
import SwitchboardComposerFrame from "../../../switchboard/SwitchboardComposerFrame.jsx";
import SwitchboardSendPending from "../../../switchboard/SwitchboardSendPending.jsx";
import SwitchboardContextPane from "../../../switchboard/SwitchboardContextPane.jsx";
import SwitchboardStatus from "../../../switchboard/SwitchboardStatus.jsx";
import SwitchboardControl from "../../../switchboard/SwitchboardControl.jsx";
import {
  channelIsReadable,
  channelKindLabel,
  formatActivityTime,
  formatCount,
  makeIntent,
  presenceActiveCount,
  INTENT,
  NETWORK_STATE,
} from "../../../switchboard/switchboardViewModel.js";
import { useChannelWallModel } from "../../useChannelWallModel.js";
import {
  CHANNEL_HUB_BAND,
  bandRank,
  isPhoneBand,
  useChannelHubLayoutBand,
} from "../../channelHubLayoutBands.js";
import {
  ChannelKindGlyph,
  ChannelNode,
  ChannelPolicyTags,
  LoadMoreChannels,
  TypedEmpty,
} from "../channelHubLayoutParts.jsx";
import { ChannelHubDomainIdentity, ChannelHubContextTriggers } from "../channelHubLayoutChrome.jsx";
import { useModalSurface } from "../useModalSurface.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../../../draftPreview/DraftPlaceholder.jsx";

const ISOLATION_ROOT = ".chx-shell";

// The layout's own recovery order, handed to the shared session owner: if an
// owner refresh invalidates the open channel while focus was inside the stage,
// focus recovers to the first visible navigation control THIS layout renders.
export const STAGE_RAIL_FOCUS_RECOVERY = Object.freeze({
  stageSelector: ".chxr-stage",
  targets: Object.freeze([
    '.chxr-nav .chx-node[tabindex="0"]',
    // The Floor control moved into the rail's identity block wherever the rail
    // is in the flow, so recovery has to look there FIRST — `.chxr-spine-floor`
    // only exists at the bands where the rail is summoned.
    ".chxr-idfloor",
    ".chxr-spine-floor",
    ".chxr-bar-floor",
    ".chxr-floor",
  ]),
});

/** Which surface the context pane is, semantically, at this band. */
function contextPlacementFor(band) {
  if (band === CHANNEL_HUB_BAND.B1) return "docked";
  if (isPhoneBand(band)) return "sheet";
  return "modal";
}

function StageRailNavigator({
  wallModel,
  selectedChannelId,
  onSelect,
  verseId,
  nowMs,
  filterText,
  onFilterText,
  domain,
  presence,
  inviteControl,
  onIntent,
  onMarkChannelRead,
  selfProfileControl,
  suggestedStructure = false,
  floorControl = null,
}) {
  const draftPreview = useDraftPreview();
  const { rooms, collapsed, toggleRoom, registerNode, getTabIndex, onKeyNav, isEmpty, hasNextPage } = wallModel;
  return (
    <>
      <div className="chxr-idblock">
        <ChannelHubDomainIdentity
          domain={domain}
          presence={presence}
          inviteControl={inviteControl}
          placement="edge"
          onIntent={onIntent}
          aside={floorControl}
        />
      </div>

      <div className="chxr-filter">
        <Search size={13} strokeWidth={2} aria-hidden="true" />
        <input
          type="search"
          className="chxr-filter-input"
          value={filterText}
          placeholder="Filter channels"
          aria-label="Filter the channels on this page"
          onChange={(event) => onFilterText(event.target.value)}
        />
      </div>

      {suggestedStructure ? <p className="chxr-nav-suggestion">Suggested routes · rename or ignore</p> : null}

      <nav className="chxr-navscroll chx-scr" aria-label="The Floor — channels">
        {isEmpty ? (
          <p className="chxr-nav-empty">
            {wallModel.filtered ? "No channel on this page matches." : "No channels to show here yet."}
          </p>
        ) : (
          rooms.map((room) => {
            const readable = (room.channels || []).filter(channelIsReadable);
            const unread = readable.reduce((sum, ch) => sum + (ch.unreadCount || 0), 0);
            const isCollapsed = collapsed.has(room.id);
            const headingId = `chxr-room-${room.id}`;
            return (
              <section className="chxr-room" key={room.id} aria-labelledby={headingId}>
                <button
                  type="button"
                  className="chxr-room-toggle"
                  aria-expanded={!isCollapsed}
                  aria-controls={`chxr-room-list-${room.id}`}
                  onClick={() => toggleRoom(room.id)}
                >
                  <span className="chxr-room-chevron" data-collapsed={isCollapsed ? "true" : "false"} aria-hidden="true" />
                  <h2 id={headingId} className="chxr-room-name">{room.name}</h2>
                  {/* The rail is 248px wide, so the room total is a count, not a
                      sentence. The words stay in the accessible name so the
                      state is never carried by the badge shape alone. */}
                  <span
                    className="chxr-room-count"
                    data-unread={unread > 0 ? "true" : "false"}
                    aria-label={unread > 0
                      ? `${formatCount(unread)} unread in ${room.name}`
                      : `${readable.length} channels in ${room.name}`}
                  >
                    {draftPreview ? null : unread > 0 ? `${formatCount(unread)}•` : `${readable.length}`}
                  </span>
                </button>
                <div
                  id={`chxr-room-list-${room.id}`}
                  hidden={isCollapsed || undefined}
                  inert={isCollapsed ? true : undefined}
                >
                  <ul className="chxr-room-list">
                    {(room.channels || []).map((channel) => (
                      <ChannelNode
                        key={channel.id}
                        channel={channel}
                        verseId={verseId}
                        roomId={room.id}
                        variant="row"
                        nowMs={nowMs}
                        selected={channel.id === selectedChannelId}
                        tabIndex={channelIsReadable(channel) ? getTabIndex(channel.id) : -1}
                        ref={channelIsReadable(channel) ? (el) => registerNode(channel.id, el) : undefined}
                        onSelect={onSelect}
                        onMarkRead={onMarkChannelRead}
                        onKeyNav={onKeyNav}
                      />
                    ))}
                  </ul>
                </div>
              </section>
            );
          })
        )}
        <LoadMoreChannels hasNextPage={hasNextPage} />
      </nav>

      {selfProfileControl && (
        <div className="chxr-navfoot">
          <SwitchboardControl
            control={selfProfileControl}
            onIntent={onIntent}
            icon={UserRound}
            label="Your profile"
            variant="button"
            className="chxr-self"
            ariaLabel="Your profile"
          />
        </div>
      )}
    </>
  );
}

export default function StageRailLayoutRoot({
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
  selfProfileControl = null,
  nowMs = null,
  onIntent,
  onMarkChannelRead,
  onOpenCommand,
}) {
  const draftPreview = useDraftPreview();
  const verseId = domain?.verseId;
  const {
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

  const messageScroll = useRef(null);
  const scroll = useChannelMessageScroll({ scrollerRef: messageScroll, stage,
    active: stageView === 'channel' && !showFullStatusPanel, composerState });
  const band = useChannelHubLayoutBand(rootRef);
  const rank = bandRank(band);
  const phone = isPhoneBand(band);
  const railInFlow = rank <= 3;
  // The domain spine is retired wherever the navigator rail is IN THE FLOW: the
  // crest repeated an identity the rail states in words directly beside it, and
  // the Floor button now sits opposite that title, which left a 56px column
  // carrying nothing. The rail takes the width back.
  //
  // It survives at b4–b5 ONLY, and for one reason: there the rail is a SUMMONED
  // drawer, so the spine's navigator button is the only way to open it. Removing
  // it there would strand navigation, and the certified tablet architecture at
  // 640/200% is defined by its presence.
  const spineVisible = !railInFlow && rank <= 5;
  const contextPlacement = contextPlacementFor(band);

  const [filterText, setFilterText] = useState("");
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const navigatorRef = useRef(null);

  const wallModel = useChannelWallModel({
    wall,
    selectedChannelId: wallSelection,
    onSelectChannel: selectChannel,
    filterText,
  });
  // The navigator is summoned, so a selection made inside it must also dismiss
  // it — one gesture, one result.
  const selectFromNavigator = useCallback((intent, channelId) => {
    wallModel.onSelect(intent, channelId);
    setNavigatorOpen(false);
  }, [wallModel]);

  const navigatorModal = useModalSurface({
    active: navigatorOpen,
    surfaceRef: navigatorRef,
    rootSelector: ISOLATION_ROOT,
    onDismiss: () => setNavigatorOpen(false),
  });

  // Leaving to the Floor drops the context surface: the Floor has no channel
  // scope, so People / Material / Reference have nothing truthful to describe.
  // Switching BETWEEN channels keeps it open and lets the one controller
  // re-scope it.
  const openFloor = useCallback(() => {
    handleContext(null);
    setNavigatorOpen(false);
    goFloor();
  }, [goFloor, handleContext]);

  const unreadTotal = useMemo(() => (wall?.rooms || []).reduce(
    (sum, room) => sum + (room.channels || []).reduce(
      (inner, ch) => inner + (channelIsReadable(ch) ? (ch.unreadCount || 0) : 0),
      0,
    ),
    0,
  ), [wall]);

  const activeRoom = useMemo(() => {
    for (const room of wall?.rooms || []) {
      if ((room.channels || []).some((ch) => channelIsReadable(ch) && ch.id === selectedChannelId)) return room;
    }
    return null;
  }, [wall, selectedChannelId]);

  // The Floor control, standing opposite the Verse title. Offered only where the
  // rail is in the flow — at the summoned bands the spine still carries its own,
  // and two live Floor buttons in one open drawer is one control too many.
  const floorControl = railInFlow ? (
    <button
      type="button"
      className={`chxr-idfloor${stageView === "floor" ? " is-on" : ""}`}
      aria-current={stageView === "floor" ? "true" : undefined}
      aria-label="The Floor"
      title="The Floor"
      onClick={openFloor}
    >
      <LayoutGrid size={17} strokeWidth={2} aria-hidden="true" />
      {unreadTotal > 0 && <span className="chx-unread chxr-idfloor-mark">{formatCount(unreadTotal)}</span>}
    </button>
  ) : null;

  const navigatorContent = (
    <StageRailNavigator
      wallModel={wallModel}
      floorControl={floorControl}
      selectedChannelId={wallSelection}
      onSelect={navigatorOpen ? selectFromNavigator : wallModel.onSelect}
      verseId={verseId}
      nowMs={nowMs}
      filterText={filterText}
      onFilterText={setFilterText}
      domain={domain}
      presence={presence}
      inviteControl={quietStart ? null : inviteControl}
      onIntent={onIntent}
      onMarkChannelRead={onMarkChannelRead}
      selfProfileControl={selfProfileControl}
      suggestedStructure={quietStart}
    />
  );

  const contextPane = renderedContext ? (
    <SwitchboardContextPane
      openContext={renderedContext}
      placement={contextPlacement}
      isolationRoot={ISOLATION_ROOT}
      mode={contextPlacement === "sheet" ? "sheet" : "pane"}
      people={people}
      material={material}
      reference={reference}
      contextPanes={context?.panes || null}
      contextActions={context?.actions || null}
      verseId={verseId}
      onClose={() => handleContext(null)}
      onIntent={onIntent}
    />
  ) : null;

  const channelPresence = presenceActiveCount(presence);

  return (
    <div
      ref={rootRef}
      className="chx chx-rail"
      style={designStyle || undefined}
      data-design-bound={designStyle ? "true" : undefined}
      data-channel-hub-layout="stage_forward_rail"
      data-phone-view={stageView}
      data-context={openContext || "none"}
      data-context-phase={contextPhase}
      data-network={network?.state}
    >
      <div className="chx-shell chxr" data-band={band} data-view={stageView}>
        {spineVisible && (
          <nav className="chxr-spine" aria-label="Channel Hub">
            <button
              type="button"
              className={`chxr-spine-btn chxr-spine-floor${stageView === "floor" ? " is-on" : ""}`}
              aria-current={stageView === "floor" ? "true" : undefined}
              aria-label="The Floor"
              title="The Floor"
              onClick={openFloor}
            >
              <LayoutGrid size={17} strokeWidth={2} aria-hidden="true" />
            </button>
            {/* The spine now exists ONLY where the rail is summoned, so this is
                unconditional: it is the single opener for that drawer. */}
            <button
              type="button"
              className="chxr-spine-btn chxr-spine-nav"
              aria-label="Channel navigator"
              aria-haspopup="dialog"
              aria-expanded={navigatorOpen}
              title="Channels"
              onClick={() => setNavigatorOpen(true)}
            >
              <PanelsTopLeft size={17} strokeWidth={2} aria-hidden="true" />
              {unreadTotal > 0 && <span className="chx-unread chxr-spine-mark">{formatCount(unreadTotal)}</span>}
            </button>
            <span className="chxr-spine-fill" />
            {selfProfileControl && (
              <SwitchboardControl
                control={selfProfileControl}
                onIntent={onIntent}
                icon={UserRound}
                variant="chip"
                className="chxr-spine-btn chxr-spine-self chx-iconly"
                ariaLabel="Your profile"
              />
            )}
          </nav>
        )}

        {railInFlow && (
          <div className="chxr-nav" data-region="navigator">{navigatorContent}</div>
        )}

        <div className="chxr-stage">
          <div className="chxr-orient">
            <p className="chxr-crumb chx-mono">
              <span className="chxr-crumb-verse">{domain?.name}</span>
              <span aria-hidden="true">›</span>
              <span>{stageView === "floor" ? "The Floor" : (activeRoom?.name || "Room")}</span>
              {stageView === "channel" && (
                <>
                  <span aria-hidden="true">›</span>
                  <span className="chxr-crumb-current">{identity?.name}</span>
                </>
              )}
            </p>
            {stageView === "channel" && (
              <ChannelHubContextTriggers
                availability={contextAvailability}
                openContext={openContext}
                onOpenContext={handleContext}
                compact={rank >= 4}
                channelName={identity?.name}
              />
            )}
          </div>

          {isLoading ? (
            <div className="chxr-skeleton" aria-busy="true" aria-label="Loading this Verse">
              <span className="chx-skel chxr-skel-mast" />
              {Array.from({ length: 6 }).map((_, i) => (
                <span key={i} className="chxr-skel-row">
                  <span className="chx-skel chxr-skel-avatar" />
                  <span className="chx-skel chxr-skel-line" />
                </span>
              ))}
              <span className="chx-skel chxr-skel-composer" />
            </div>
          ) : stageView === "floor" ? (
            <main className="chxr-floor chx-scr" aria-label="Verse floor" tabIndex={-1}>
              <div className="chxr-floor-wrap">
                <ChannelHubDomainIdentity
                  domain={domain}
                  presence={presence}
                  inviteControl={quietStart ? null : inviteControl}
                  placement="ground"
                  onIntent={onIntent}
                />

                {(showBanner || showFullStatusPanel) && (
                  <div className="chxr-floor-status">
                    <SwitchboardStatus
                      network={network}
                      fallbackReason={network?.fallbackReason || selection?.fallbackReason || null}
                      generatedAt={wall?.generatedAt || network?.generatedAt || null}
                      nowMs={nowMs}
                      variant={showFullStatusPanel ? "panel" : "banner"}
                      reconnecting={network?.state === NETWORK_STATE.OFFLINE}
                    />
                  </div>
                )}

                {!showFullStatusPanel && (quietStart ? (
                  <section className="chxr-first" data-role="channel-hub-first-run"
                    data-owner={ownerSetupControl ? "true" : "false"} aria-labelledby="chxr-first-title">
                    <div className="chxr-first-runway" aria-hidden="true">
                      <span /><span /><span /><i />
                    </div>
                    <div className="chxr-first-copy">
                      <p className="chx-sig">Stage rail · line open</p>
                      {draftPreview ? (
                        <>
                          <h2 id="chxr-first-title" className="dp-sr">The stage</h2>
                          <DraftPlaceholder kind="channel-hub-floor">{draftPreview.copy.floor}</DraftPlaceholder>
                        </>
                      ) : <>
                        <h2 id="chxr-first-title">{ownerSetupControl ? "Route the first conversation" : "The line is open and quiet"}</h2>
                        <p>{ownerSetupControl
                          ? "The rail already carries the proposed rooms. Accept, rename or ignore them, then open the first channel."
                          : "The community has a route and a stage, but no public conversation has begun."}</p>
                      </>}
                      {(wall?.rooms || []).length ? (
                        <div className="chxr-first-routes">
                          <span>Suggested rooms</span>
                          <ul>{(wall?.rooms || []).slice(0, 3).map((room) => <li key={room.id}>{room.name}</li>)}</ul>
                        </div>
                      ) : null}
                      {ownerSetupControl ? (
                        <SwitchboardControl
                          control={ownerSetupControl}
                          onIntent={() => { if (typeof onOpenCommand === "function") onOpenCommand("setup"); }}
                          label="Set up the first channel"
                          variant="button"
                          className="chxr-floor-setup"
                        />
                      ) : null}
                    </div>
                  </section>
                ) : (
                  <div className="chxr-floor-grid">
                    <section className="chxr-floor-card" aria-labelledby="chxr-digest-needs">
                      <h3 id="chxr-digest-needs" className="chx-sig">Needs you</h3>
                      <FloorDigest
                        wall={wall}
                        verseId={verseId}
                        filter={(ch) => (ch.unreadCount || 0) > 0}
                        emptyLabel="Nothing unread right now."
                        onSelect={wallModel.onSelect}
                      />
                      <h3 className="chx-sig chxr-floor-sub">Quiet · last activity</h3>
                      <FloorDigest
                        wall={wall}
                        verseId={verseId}
                        filter={(ch) => !(ch.unreadCount || 0)}
                        limit={4}
                        nowMs={nowMs}
                        emptyLabel="No quiet channels on this page."
                        onSelect={wallModel.onSelect}
                      />
                      <LoadMoreChannels hasNextPage={hasNextPage} />
                    </section>

                    <section className="chxr-floor-card" aria-labelledby="chxr-digest-rooms">
                      {channelPresence > 0 && (
                        <>
                          <h3 className="chx-sig">Here now</h3>
                          <p className="chxr-floor-here">
                            <span className="chx-pdot" aria-hidden="true" />
                            {channelPresence} here now
                          </p>
                        </>
                      )}
                      <h3 id="chxr-digest-rooms" className="chx-sig chxr-floor-sub">Rooms</h3>
                      <ul className="chxr-floor-rooms">
                        {(wall?.rooms || []).map((room) => (
                          <li key={room.id}>
                            <span className="chxr-floor-room-name">{room.name}</span>
                            <span className="chx-mono chxr-floor-room-count">
                              {(room.channels || []).filter(channelIsReadable).length}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {createControl && (
                        <SwitchboardControl
                          control={createControl}
                          onIntent={(intent) => {
                            if (typeof onOpenCommand === "function") onOpenCommand();
                            if (typeof onIntent === "function") onIntent(intent);
                          }}
                          label="Channel"
                          variant="chip"
                          className="chxr-floor-create"
                          ariaLabel="Create a channel"
                        />
                      )}
                      {ownerSetupControl && (
                        <SwitchboardControl
                          control={ownerSetupControl}
                          onIntent={() => {
                            if (typeof onOpenCommand === "function") onOpenCommand("setup");
                          }}
                          label="Set up your Verse"
                          variant="button"
                          className="chxr-floor-setup"
                        />
                      )}
                    </section>
                  </div>
                ))}
              </div>
            </main>
          ) : (
            <>
              <header className="chxr-mast">
                <div className="chxr-mast-identity">
                  <h1 className="chxr-mast-name" title={identity?.name}>
                    <ChannelKindGlyph kind={identity?.kind} size={16} />
                    <span>{identity?.name}</span>
                  </h1>
                  {identity?.topic && <p className="chxr-mast-topic" title={identity.topic}>{identity.topic}</p>}
                </div>
                <div className="chxr-mast-meta">
                  <span className="chx-mono chxr-mast-kind">{channelKindLabel(identity?.kind)}</span>
                  {/* One source for access + posting signage: ChannelPolicyTags
                      already states the posting truth in words. */}
                  <ChannelPolicyTags channel={identity} />
                </div>
              </header>

              {(showBanner || showFullStatusPanel) && (
                <div className="chxr-status">
                  <SwitchboardStatus
                    network={network}
                    fallbackReason={network?.fallbackReason || selection?.fallbackReason || null}
                    generatedAt={wall?.generatedAt || network?.generatedAt || null}
                    nowMs={nowMs}
                    variant={showFullStatusPanel ? "panel" : "banner"}
                    reconnecting={network?.state === NETWORK_STATE.OFFLINE}
                  />
                </div>
              )}

              {!showFullStatusPanel && (
                <>
                  <div
                    ref={messageScroll}
            className="chxr-scroll chx-scr"
                    tabIndex={0}
                    role="region"
                    aria-label={`Conversation in ${identity?.name || "this channel"}`}
                  >
                    <div className="chxr-measure">
                      {stage ? (
                        <SwitchboardMessageList
                          messages={stage.messages}
                          nowMs={nowMs}
                          onOpenAttachment={attachmentAccess?.openAttachment || null}
                          onLoadAttachmentPreview={attachmentAccess?.loadAttachmentPreview || null}
                          onReleaseAttachmentPreview={attachmentAccess?.releaseAttachmentPreview || null}
                          accessState={attachmentAccess?.accessState || {}}
                          previewState={attachmentAccess?.previewState || {}}
                          messageActions={messageActions}
                          emptyLabel={composerState?.composer?.pending || composerState?.composer?.failure ? '' :
                            stage.messageState === "loading"
                              ? "Loading conversation…"
                              : stage.messageState === "error"
                                ? "Conversation temporarily unavailable."
                                : "No messages yet."
                          }
                        />
                      ) : (
                        <TypedEmpty mark="—" title={`Nothing loaded for ${identity?.name || "this channel"}`}>
                          No history, members or material were read for this channel.
                        </TypedEmpty>
                      )}
                      <SwitchboardSendPending {...(scroll.composer || {})} />
                    </div>
                  </div>


                  <ChatJump {...scroll} />
                  <div className="chxr-composer">
                    <div className="chxr-measure">
                      <SwitchboardComposerFrame
                        key={stage?.channelId ?? selectedChannelId ?? "none"}
                        {...(scroll.composer || {})}
                        channelName={identity?.name || ""}
                        channelKind={identity?.kind || ""}
                      />
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Context as an ADJACENT, non-modal workbench. No scrim, no inertness,
            no focus trap — it is a complementary region beside the stage, and
            the stage simply narrows. */}
        {contextPlacement === "docked" && renderedContext && (
          <aside className="chxr-dock" aria-label="Context">{contextPane}</aside>
        )}

        {phone && (
          <nav className="chxr-bar" aria-label="Channel Hub">
            <button
              type="button"
              className={`chxr-bar-btn chxr-bar-floor${stageView === "floor" ? " is-on" : ""}`}
              aria-pressed={stageView === "floor"}
              onClick={openFloor}
            >
              <LayoutGrid size={17} strokeWidth={2} aria-hidden="true" />
              <span className="chxr-bar-label">Floor</span>
            </button>
            <button
              type="button"
              className="chxr-bar-btn"
              aria-haspopup="dialog"
              aria-expanded={navigatorOpen}
              aria-label="Channels"
              onClick={() => setNavigatorOpen(true)}
            >
              <PanelsTopLeft size={17} strokeWidth={2} aria-hidden="true" />
              <span className="chxr-bar-label">Channels</span>
              {unreadTotal > 0 && <span className="chx-unread chxr-bar-mark">{formatCount(unreadTotal)}</span>}
            </button>
            {stageView === "channel" && contextAvailability?.people && (
              <button
                type="button"
                className={`chxr-bar-btn${openContext ? " is-on" : ""}`}
                aria-pressed={!!openContext}
                aria-label="Context"
                onClick={() => handleContext(openContext ? null : "people")}
              >
                <MessageSquare size={17} strokeWidth={2} aria-hidden="true" />
                <span className="chxr-bar-label">Context</span>
              </button>
            )}
            {selfProfileControl && (
              <SwitchboardControl
                control={selfProfileControl}
                onIntent={onIntent}
                icon={UserRound}
                label="You"
                variant="button"
                className="chxr-bar-btn chxr-bar-self"
                ariaLabel="Your profile"
              />
            )}
          </nav>
        )}

        {/* Summoned navigator — MODAL by declaration: scrim, contained Tab,
            inert background inside this root only, Escape, and focus returned
            to the exact control that opened it. */}
        {navigatorOpen && (
          <>
            <div className="chx-scrim" data-modal-scrim="" aria-hidden="true" onClick={() => setNavigatorOpen(false)} />
            <div
              ref={navigatorRef}
              className={phone ? "chx-sheet chxr-navsheet" : "chxr-drawer"}
              role="dialog"
              aria-modal="true"
              aria-label="Channel navigator"
              onKeyDown={navigatorModal.onKeyDown}
            >
              {phone && <span className="chx-grab" aria-hidden="true" />}
              <div className="chxr-drawer-head">
                <p className="chx-sig">Channels</p>
                <button
                  type="button"
                  className="chx-btn is-sm is-ghost"
                  aria-label="Close the channel navigator"
                  onClick={() => setNavigatorOpen(false)}
                >
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <div className="chxr-drawer-body">{navigatorContent}</div>
            </div>
          </>
        )}

        {/* Context as a MODAL surface (panel at 620–1359, bottom sheet below).
            The pane itself owns the trap, the inert background and the exact
            focus return once the 240ms exit phase has finished. */}
        {contextPlacement !== "docked" && renderedContext && (
          <>
            <div className="chx-scrim" data-modal-scrim="" aria-hidden="true" onClick={() => handleContext(null)} />
            <div className={contextPlacement === "sheet" ? "chx-sheet chxr-ctxsheet" : "chxr-ctxpanel"}>
              {contextPlacement === "sheet" && <span className="chx-grab" aria-hidden="true" />}
              {contextPane}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * A bounded Floor digest. It is NOT a second navigator: it renders a short list
 * of the channels this actor most likely wants, in normal tab order, and routes
 * every activation through the ONE wall model's selection.
 */
function FloorDigest({ wall, verseId, filter, limit = null, nowMs = null, emptyLabel, onSelect }) {
  const rows = [];
  for (const room of wall?.rooms || []) {
    for (const channel of room.channels || []) {
      if (!channelIsReadable(channel) || !filter(channel)) continue;
      rows.push({ channel, roomId: room.id });
      if (limit && rows.length >= limit) break;
    }
    if (limit && rows.length >= limit) break;
  }
  if (rows.length === 0) {
    return <p className="chxr-digest-empty">{emptyLabel}</p>;
  }
  return (
    <ul className="chxr-digest">
      {rows.map(({ channel, roomId }) => (
        <li key={channel.id}>
          <button
            type="button"
            className="chxr-digest-row"
            onClick={() => onSelect(
              makeIntent(INTENT.OPEN_CHANNEL, { verseId, roomId, channelId: channel.id }),
              channel.id,
            )}
          >
            <ChannelKindGlyph kind={channel.kind} size={13} />
            <span className="chxr-digest-name" title={channel.name}>{channel.name}</span>
            {channel.topic && <span className="chxr-digest-topic">{channel.topic}</span>}
            <ChannelPolicyTags channel={channel} compact />
            {(channel.unreadCount || 0) > 0 ? (
              <span className="chx-unread">{formatCount(channel.unreadCount)}</span>
            ) : channel.activityAt ? (
              <span className="chx-mono chxr-digest-time">
                {formatActivityTime(channel.activityAt, nowMs)}
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

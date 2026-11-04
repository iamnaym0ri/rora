import useChannelMessageScroll from '../../useChannelMessageScroll.js';
import ChatJump from '../../../../../../main/messages/components/ChatJump.jsx';
// Channel Hub — Alternative B: COMMUNITY MAP (channel_hub.layout.community_map.v1).
//
// THESIS: the community is the primary spatial anchor. The Floor is a GROUND
// PLANE — room terraces of channel cards carrying topic, access, unread and
// presence — and it keeps the large Verse display as part of its content rather
// than as window chrome. Opening a channel SUMMONS the stage as an inset focus
// card above that ground. On wide screens the map never leaves; below 980 the
// card covers the ground with a visible seam; on phones it pushes as a full
// view. Returning is always one control, and the return is what closes context.
//
// Its distinguishing structural move: context takes the MAP COLUMN on the left,
// replacing it, so the stage width never changes when a panel opens. That is
// exactly what a computed-position modality check cannot express, which is why
// this layout always declares its context placement SEMANTICALLY (blueprint P-3).
//
// NEW_LAYOUT_ORCHESTRATION ONLY — the wall/selection model, message scroller,
// composer, context pane, status rows, control descriptors and profile portal
// are the same shared implementations Stage rail and the canonical Switchboard
// use. This root creates no controller, transport, cache or permission check.

import { useCallback, useMemo, useRef, useState } from "react";
import { ArrowLeft, LayoutGrid, UserRound, X } from "lucide-react";

import "../channelHubLayoutTokens.css";
import "../channelHubLayoutPrimitives.css";
import "./communityMap.css";

import SwitchboardMessageList from "../../../switchboard/SwitchboardMessageList.jsx";
import SwitchboardComposerFrame from "../../../switchboard/SwitchboardComposerFrame.jsx";
import SwitchboardSendPending from "../../../switchboard/SwitchboardSendPending.jsx";
import SwitchboardContextPane from "../../../switchboard/SwitchboardContextPane.jsx";
import SwitchboardStatus from "../../../switchboard/SwitchboardStatus.jsx";
import SwitchboardControl from "../../../switchboard/SwitchboardControl.jsx";
import {
  channelIsReadable,
  channelKindLabel,
  formatCount,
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

export const COMMUNITY_MAP_FOCUS_RECOVERY = Object.freeze({
  stageSelector: ".chxm-card",
  targets: Object.freeze([
    ".chxm-tofloor",
    '.chxm-ground .chx-node[tabindex="0"]',
    ".chxm-ground",
  ]),
});

/**
 * Context placement. At the widest bands the pane REPLACES the map column as a
 * non-modal workbench, so the stage never resizes; below that it is a modal
 * dialog over the card, and on phones a bottom sheet.
 */
function contextPlacementFor(band) {
  if (band === CHANNEL_HUB_BAND.B1 || band === CHANNEL_HUB_BAND.B2) return "docked";
  if (isPhoneBand(band)) return "sheet";
  return "modal";
}

function roomOfChannel(wall, channelId) {
  for (const room of wall?.rooms || []) {
    if ((room.channels || []).some((ch) => channelIsReadable(ch) && ch.id === channelId)) return room;
  }
  return null;
}

export default function CommunityMapLayoutRoot({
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
  const wide = rank <= 2;
  const towers = band === CHANNEL_HUB_BAND.B3;
  const contextPlacement = contextPlacementFor(band);
  const summoned = stageView === "channel";

  const activeRoom = useMemo(() => roomOfChannel(wall, selectedChannelId), [wall, selectedChannelId]);
  // Which room's cards the map column is showing. Browsing another room's cards
  // must NOT leave the open conversation, so this is a view preference of the
  // column only — it never touches the selected channel.
  const [browsedRoomId, setBrowsedRoomId] = useState(null);
  const shownRoomId = browsedRoomId ?? activeRoom?.id ?? (wall?.rooms || [])[0]?.id ?? null;
  const shownRoom = (wall?.rooms || []).find((room) => room.id === shownRoomId) || null;

  const [roomMapId, setRoomMapId] = useState(null);
  const roomMapRef = useRef(null);
  const roomMap = (wall?.rooms || []).find((room) => room.id === roomMapId) || null;

  // EXACTLY ONE navigator holds roving focus at a time. When the stage card is
  // summoned over the ground, the ground is covered — its cards keep their place
  // on the map but stop being a tab stop, so the strip is the only navigator the
  // keyboard can reach and no channel is registered twice.
  const activeNavigator = !summoned
    ? "ground"
    : roomMapId != null
      ? "roommap"
      : wide
        ? (contextPlacement === "docked" && renderedContext ? "none" : "mapcol")
        : towers
          ? "none"
          : "strip";
  const scopeRoomIds = activeNavigator === "ground"
    ? null
    : activeNavigator === "roommap"
      ? [roomMapId]
      : activeNavigator === "mapcol"
        ? (shownRoomId == null ? [] : [shownRoomId])
        : activeNavigator === "strip"
          ? (activeRoom?.id == null ? [] : [activeRoom.id])
          : [];

  const wallModel = useChannelWallModel({
    wall,
    selectedChannelId: wallSelection,
    onSelectChannel: selectChannel,
    arrows: "both",
    scopeRoomIds,
  });

  /**
   * Bind a node to the roving model only when its navigator is the active one.
   * An inactive navigator still RENDERS its nodes (the community shape stays
   * truthful) but contributes no tab stop and registers no ref.
   */
  const nodeBinding = useCallback((navName, channel) => {
    const live = navName === activeNavigator && channelIsReadable(channel);
    return {
      tabIndex: live ? wallModel.getTabIndex(channel.id) : -1,
      ref: live ? (el) => wallModel.registerNode(channel.id, el) : undefined,
      onKeyNav: live ? wallModel.onKeyNav : undefined,
    };
  }, [activeNavigator, wallModel]);
  const roomMapModal = useModalSurface({
    active: !!roomMapId,
    surfaceRef: roomMapRef,
    rootSelector: ISOLATION_ROOT,
    onDismiss: () => setRoomMapId(null),
  });

  const selectChannelFromMap = useCallback((intent, channelId) => {
    setRoomMapId(null);
    setBrowsedRoomId(null);
    wallModel.onSelect(intent, channelId);
  }, [wallModel]);

  // "← The Floor" is the one control that returns, and the return is what
  // closes context: the Floor has no channel scope to describe.
  const returnToFloor = useCallback(() => {
    handleContext(null);
    setRoomMapId(null);
    setBrowsedRoomId(null);
    goFloor();
  }, [goFloor, handleContext]);


  // Absent unless an owner supplies a real descriptor — never a dead control.
  const selfButton = selfProfileControl ? (
    <SwitchboardControl
      control={selfProfileControl}
      onIntent={onIntent}
      icon={UserRound}
      variant="chip"
      className="chxm-self chx-iconly"
      ariaLabel="Your profile"
    />
  ) : null;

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

  const firstRunIntro = quietStart ? (
    <section className="chxm-first" data-role="channel-hub-first-run"
      data-owner={ownerSetupControl ? "true" : "false"} aria-labelledby="chxm-first-title">
      <div className="chxm-first-copy">
        <p className="chx-sig">Community map · ground plan</p>
        {draftPreview ? (
          <>
            <h2 id="chxm-first-title" className="dp-sr">The ground</h2>
            <DraftPlaceholder kind="channel-hub-floor">{draftPreview.copy.floor}</DraftPlaceholder>
          </>
        ) : <>
          <h2 id="chxm-first-title">{ownerSetupControl ? "Mark the first gathering place" : "The ground is prepared and quiet"}</h2>
          <p>{ownerSetupControl
            ? "These rooms and channels are suggested structure. Accept, rename or ignore them before the first conversation."
            : "The community has a visible shape, but no public conversation has begun."}</p>
        </>}
        {ownerSetupControl ? (
          <SwitchboardControl
            control={ownerSetupControl}
            onIntent={() => { if (typeof onOpenCommand === "function") onOpenCommand("setup"); }}
            label="Set up the first channel"
            variant="button"
            className="chxm-setup"
          />
        ) : null}
      </div>
      <div className="chxm-first-compass" aria-hidden="true"><span /><span /><span /><i /></div>
    </section>
  ) : null;

  /* ── R1 / R4 · the ground plane ─────────────────────────────────────────*/
  // While the card is summoned over it, the ground keeps its scroll position and
  // its place in the composition but stops being reachable: it is covered, so
  // exposing it to the keyboard or to assistive tech would be a lie.
  const groundBehind = summoned;
  const ground = (
    <div
      className="chxm-ground chx-scr"
      data-behind={groundBehind ? "true" : "false"}
      aria-hidden={groundBehind ? "true" : undefined}
      inert={groundBehind ? true : undefined}
    >
      <div className="chxm-groundwrap">
        <header className="chxm-header">
          <ChannelHubDomainIdentity
            domain={domain}
            presence={presence}
            inviteControl={quietStart ? null : inviteControl}
            placement="ground"
            onIntent={onIntent}
          >
            {selfButton}
          </ChannelHubDomainIdentity>
        </header>

        {(showBanner || showFullStatusPanel) && (
          <div className="chxm-groundstatus">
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

        {isLoading ? (
          <div className="chxm-terraces" aria-busy="true" aria-label="Loading this Verse">
            {Array.from({ length: 3 }).map((_, r) => (
              <section className="chxm-terrace" key={r}>
                <div className="chxm-signage"><span className="chx-skel chxm-skel-sign" /></div>
                <div className="chxm-cards">
                  {Array.from({ length: 3 }).map((__, c) => (
                    <span className="chx-skel chxm-skel-card" key={c} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : showFullStatusPanel ? null : wallModel.isEmpty ? (
          quietStart ? firstRunIntro : <TypedEmpty mark="—" title="No channels to show here yet">
            When channels are created in this Verse they appear here as rooms of cards.
          </TypedEmpty>
        ) : (
          <div className="chxm-terraces">
            {firstRunIntro}
            {wallModel.rooms.map((room) => {
              const readable = (room.channels || []).filter(channelIsReadable);
              const unread = readable.reduce((sum, ch) => sum + (ch.unreadCount || 0), 0);
              const here = readable.reduce((sum, ch) => sum + (ch.presence?.activeCount || 0), 0);
              const headingId = `chxm-terrace-${room.id}`;
              return (
                <section className="chxm-terrace" key={room.id} aria-labelledby={headingId}>
                  <div className="chxm-signage">
                    <h2 id={headingId} className="chxm-signage-name">{room.name}</h2>
                    <p className="chxm-signage-meta chx-mono">
                      <span>{draftPreview ? "channels" : `${readable.length} channels`}</span>
                      <span>{quietStart ? "suggested structure" : unread > 0 ? `${formatCount(unread)} unread` : "all read"}</span>
                      {here > 0 && <span>{here} here</span>}
                    </p>
                  </div>
                  <ul className="chxm-cards">
                    {(room.channels || []).map((channel) => (
                      <ChannelNode
                        key={channel.id}
                        channel={channel}
                        verseId={verseId}
                        roomId={room.id}
                        variant="card"
                        nowMs={nowMs}
                        selected={summoned && channel.id === wallSelection}
                        onSelect={wallModel.onSelect}
                        onMarkRead={onMarkChannelRead}
                        {...nodeBinding("ground", channel)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
            <div className="chxm-groundfoot">
              <LoadMoreChannels hasNextPage={hasNextPage} />
              {createControl && !quietStart && (
                <SwitchboardControl
                  control={createControl}
                  onIntent={(intent) => {
                    if (typeof onOpenCommand === "function") onOpenCommand();
                    if (typeof onIntent === "function") onIntent(intent);
                  }}
                  label="Channel"
                  variant="chip"
                  className="chxm-create"
                  ariaLabel="Create a channel"
                />
              )}
              {ownerSetupControl && !quietStart && (
                <SwitchboardControl
                  control={ownerSetupControl}
                  onIntent={() => {
                    if (typeof onOpenCommand === "function") onOpenCommand("setup");
                  }}
                  label="Set up your Verse"
                  variant="button"
                  className="chxm-setup"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  /* ── R3 · the map column (wide) ─────────────────────────────────────────*/
  const mapColumn = (
    <div className="chxm-mapcol">
      <div className="chxm-mapcol-head">
        <button type="button" className="chx-btn is-sm chxm-back chxm-tofloor" onClick={returnToFloor}>
          <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
          <span>The Floor</span>
        </button>
        <span className="chx-mono chxm-mapcol-verse" title={domain?.name}>{domain?.name}</span>
        {selfButton}
      </div>
      <div className="chxm-rooms" role="tablist" aria-label="Rooms">
        {(wall?.rooms || []).map((room) => {
          const readable = (room.channels || []).filter(channelIsReadable);
          const unread = readable.reduce((sum, ch) => sum + (ch.unreadCount || 0), 0);
          const active = room.id === shownRoomId;
          return (
            <button
              key={room.id}
              type="button"
              role="tab"
              id={`chxm-roomtab-${room.id}`}
              aria-selected={active}
              aria-controls="chxm-roomcards"
              tabIndex={active ? 0 : -1}
              className={`chx-btn is-sm chxm-roomtab${active ? " is-on" : ""}`}
              onClick={() => setBrowsedRoomId(room.id)}
            >
              <span>{room.name}</span>
              {unread > 0 && <span className="chx-unread">{formatCount(unread)}</span>}
            </button>
          );
        })}
      </div>
      <ul
        className="chxm-minicards chx-scr"
        id="chxm-roomcards"
        role="tabpanel"
        aria-labelledby={shownRoomId != null ? `chxm-roomtab-${shownRoomId}` : undefined}
      >
        {(shownRoom?.channels || []).map((channel) => (
          <ChannelNode
            key={channel.id}
            channel={channel}
            verseId={verseId}
            roomId={shownRoom.id}
            variant="mini"
            nowMs={nowMs}
            selected={channel.id === wallSelection}
            onSelect={selectChannelFromMap}
            onMarkRead={onMarkChannelRead}
            {...nodeBinding("mapcol", channel)}
          />
        ))}
        <li className="chxm-minifoot"><LoadMoreChannels hasNextPage={hasNextPage} /></li>
      </ul>
    </div>
  );

  /* ── R3b · room towers (980–1199) ───────────────────────────────────────*/
  const towerRail = (
    <nav className="chxm-towers" aria-label="Rooms">
      <button type="button" className="chxm-tower chxm-back chxm-tofloor" onClick={returnToFloor} aria-label="The Floor">
        <LayoutGrid size={16} strokeWidth={2} aria-hidden="true" />
        <span className="chxm-tower-label">Floor</span>
      </button>
      {(wall?.rooms || []).map((room) => {
        const readable = (room.channels || []).filter(channelIsReadable);
        const unread = readable.reduce((sum, ch) => sum + (ch.unreadCount || 0), 0);
        return (
          <button
            key={room.id}
            type="button"
            className={`chxm-tower${room.id === activeRoom?.id ? " is-on" : ""}`}
            aria-haspopup="dialog"
            aria-expanded={roomMapId === room.id}
            aria-label={`${room.name} — ${readable.length} channels`}
            onClick={() => setRoomMapId(room.id)}
          >
            <span className="chxm-tower-glyph" aria-hidden="true" />
            <span className="chxm-tower-label">{room.name}</span>
            {unread > 0 && <span className="chx-unread chxm-tower-mark">{formatCount(unread)}</span>}
          </button>
        );
      })}
    </nav>
  );

  /* ── R5 · channel strip inside the summoned card (b4–b7) ────────────────*/
  const strip = (
    <div className="chxm-strip">
      <button type="button" className="chx-btn is-sm chxm-back chxm-tofloor" onClick={returnToFloor}>
        <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
        <span>Floor</span>
      </button>
      <ul className="chxm-stripscroll">
        {(activeRoom?.channels || []).map((channel) => (
          <ChannelNode
            key={channel.id}
            channel={channel}
            verseId={verseId}
            roomId={activeRoom.id}
            variant="chip"
            nowMs={nowMs}
            selected={channel.id === wallSelection}
            onSelect={wallModel.onSelect}
            onMarkRead={onMarkChannelRead}
            {...nodeBinding("strip", channel)}
          />
        ))}
      </ul>
      {selfButton}
    </div>
  );

  /* ── R7 · the summoned stage card ───────────────────────────────────────*/
  const stageCard = (
    <div className="chxm-card">
      {rank >= 4 && strip}

      <header className="chxm-cardmast">
        <div className="chxm-cardmast-identity">
          <h1 className="chxm-cardmast-name" title={identity?.name}>
            <ChannelKindGlyph kind={identity?.kind} size={16} />
            <span>{identity?.name}</span>
          </h1>
          {identity?.topic && <p className="chxm-cardmast-topic" title={identity.topic}>{identity.topic}</p>}
        </div>
        <div className="chxm-cardmast-meta">
          <span className="chx-mono chxm-cardmast-kind">{channelKindLabel(identity?.kind)}</span>
          {/* One source for access + posting signage. */}
          <ChannelPolicyTags channel={identity} />
          <ChannelHubContextTriggers
            availability={contextAvailability}
            openContext={openContext}
            onOpenContext={handleContext}
            compact={rank >= 4}
            channelName={identity?.name}
          />
        </div>
      </header>

      {(showBanner || showFullStatusPanel) && (
        <div className="chxm-cardstatus">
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
            className="chxm-scroll chx-scr"
            tabIndex={0}
            role="region"
            aria-label={`Conversation in ${identity?.name || "this channel"}`}
          >
            <div className="chxm-measure">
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
                <TypedEmpty mark="—" title={`${identity?.name || "This channel"} is not available to you`}>
                  No history, members or material were read. The channel keeps its place on the map.
                </TypedEmpty>
              )}
              <SwitchboardSendPending {...(scroll.composer || {})} />
            </div>
          </div>


          <ChatJump {...scroll} />
                  <div className="chxm-composer">
            <div className="chxm-measure">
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
    </div>
  );

  return (
    <div
      ref={rootRef}
      className="chx chx-map"
      style={designStyle || undefined}
      data-design-bound={designStyle ? "true" : undefined}
      data-channel-hub-layout="community_map"
      data-phone-view={stageView}
      data-context={openContext || "none"}
      data-context-phase={contextPhase}
      data-network={network?.state}
    >
      <div className="chx-shell chxm" data-band={band} data-view={stageView}>
        {!summoned ? (
          ground
        ) : wide ? (
          <div className="chxm-split">
            {/* The workbench REPLACES the map column. The stage card keeps its
                exact width, so the message measure and the scroll position are
                untouched when a panel opens or closes. */}
            {contextPlacement === "docked" && renderedContext ? (
              <aside className="chxm-workbench" aria-label="Context">
                <div className="chxm-workbench-head">
                  <button type="button" className="chx-btn is-sm chxm-back" onClick={() => handleContext(null)}>
                    <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Back to the map</span>
                  </button>
                </div>
                {contextPane}
              </aside>
            ) : (
              mapColumn
            )}
            {stageCard}
          </div>
        ) : towers ? (
          <div className="chxm-split">
            {towerRail}
            {stageCard}
          </div>
        ) : (
          <>
            {/* The ground stays mounted behind the card and keeps its scroll
                position; on phones the card pushes as a full view. */}
            {ground}
            <div className="chxm-summon">{stageCard}</div>
          </>
        )}

        {/* Room-map dialog — MODAL by declaration. */}
        {roomMap && (
          <>
            <div className="chx-scrim" data-modal-scrim="" aria-hidden="true" onClick={() => setRoomMapId(null)} />
            <div
              ref={roomMapRef}
              className="chx-dialog chxm-roommap"
              role="dialog"
              aria-modal="true"
              aria-label={`${roomMap.name} — room map`}
              onKeyDown={roomMapModal.onKeyDown}
            >
              <div className="chxm-roommap-head">
                <p className="chx-sig">{roomMap.name}</p>
                <button
                  type="button"
                  className="chx-btn is-sm is-ghost"
                  aria-label="Close the room map"
                  onClick={() => setRoomMapId(null)}
                >
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
              <ul className="chxm-cards chxm-roommap-cards chx-scr">
                {(roomMap.channels || []).map((channel) => (
                  <ChannelNode
                    key={channel.id}
                    channel={channel}
                    verseId={verseId}
                    roomId={roomMap.id}
                    variant="card"
                    nowMs={nowMs}
                    selected={channel.id === wallSelection}
                    onSelect={selectChannelFromMap}
                    onMarkRead={onMarkChannelRead}
                    {...nodeBinding("roommap", channel)}
                  />
                ))}
              </ul>
            </div>
          </>
        )}

        {/* Context as a MODAL surface (420 dialog at 620–1199, sheet below). */}
        {contextPlacement !== "docked" && renderedContext && (
          <>
            <div className="chx-scrim" data-modal-scrim="" aria-hidden="true" onClick={() => handleContext(null)} />
            <div className={contextPlacement === "sheet" ? "chx-sheet chxm-ctxsheet" : "chx-dialog chxm-ctxdialog"}>
              {contextPlacement === "sheet" && <span className="chx-grab" aria-hidden="true" />}
              {contextPane}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Channel Hub Switchboard — primary conversation stage (Phase 4A-R3A).
//
// One focused stage that is always legible as the current conversational focus.
// In FLOOR view (first entry / no channel) it presents the domain as a whole —
// calm and capable, never fabricated activity. In CHANNEL view it shows the
// selected channel's policy-aware masthead, the bounded message list, and the
// composer frame whose enabled controls come only from supplied control truth.

import useChannelMessageScroll from '../presentation/useChannelMessageScroll.js';
import ChatJump from '../../../../main/messages/components/ChatJump.jsx';
import SwitchboardMessageList from "./SwitchboardMessageList.jsx";
import { useLayoutEffect, useRef } from 'react';
import { History, ChevronsDown } from 'lucide-react';
import SwitchboardComposerFrame from "./SwitchboardComposerFrame.jsx";
import SwitchboardSendPending from "./SwitchboardSendPending.jsx";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { KindGlyph, PolicyChip } from "./switchboardBits.jsx";
import { channelKindLabel, postingRestrictionLabel } from "./switchboardViewModel.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

export default function SwitchboardStage({
  view = "floor",
  stage = null,
  identity = null,
  composerState = null,
  attachmentAccess = null,
  messageActions = null,
  domain = null,
  ownerSetupControl = null,
  quietStart = false,
  onOpenCommand,
  nowMs = null,
}) {
  const draftPreview = useDraftPreview();
  const historyScroll = useRef(null);
  const anchor = useRef(null);
  const scroll = useChannelMessageScroll({ scrollerRef: historyScroll, stage, active: view !== 'floor', composerState });
  useLayoutEffect(() => {
    if (!anchor.current || stage?.history?.loading) return;
    const saved = anchor.current;
    anchor.current = null;
    if (saved.channelId !== stage?.channelId) return;
    const root = historyScroll.current;
    const row = [...(root?.querySelectorAll('[data-message-id]') || [])].find(node => node.dataset.messageId === saved.id);
    if (row) root.scrollTop += row.getBoundingClientRect().top - saved.top;
  }, [stage?.channelId, stage?.messages, stage?.history?.loading]);
  const rememberAnchor = () => {
    const root = historyScroll.current;
    const edge = root?.getBoundingClientRect().top || 0;
    const row = [...(root?.querySelectorAll('[data-message-id]') || [])].find(node => node.getBoundingClientRect().bottom > edge);
    anchor.current = row ? { channelId: stage?.channelId, id: row.dataset.messageId, top: row.getBoundingClientRect().top } : null;
  };
  const earlier = () => {
    rememberAnchor();
    void messageActions?.loadEarlier?.();
  };
  if (view === "floor" || !stage) {
    // tabIndex -1 makes the floor a programmatic focus target: when an owner
    // refresh invalidates the open channel, the shell recovers focus here
    // instead of dropping it on the document body.
    return (
      <main className="sbw-stage sbw-stage-floor" aria-label="Verse floor" tabIndex={-1}
        data-role={quietStart ? "channel-hub-first-run" : undefined}
        data-owner={quietStart ? (ownerSetupControl ? "true" : "false") : undefined}>
        <div className="sbw-floor-home">
          <p className="sbw-floor-kicker">{quietStart ? "Switchboard · standing by" : "The Floor"}</p>
          <h2 className="sbw-floor-title">{domain?.name || "This Verse"}</h2>
          {domain?.descriptor && <p className="sbw-floor-descriptor">{domain.descriptor}</p>}
          {draftPreview ? (
            <DraftPlaceholder kind="channel-hub-floor">{draftPreview.copy.floor}</DraftPlaceholder>
          ) : <p className="sbw-floor-guide">
            <span className="sbw-floor-guide-wall">
              {quietStart
                ? (ownerSetupControl
                  ? "The proposed channels are on The Floor. Open setup to accept, rename or ignore them before the first conversation."
                  : "The community structure is in place. No public conversation has begun yet.")
                : "Pick a channel from The Floor to open the conversation. The wall keeps the rest of the community in view while you talk."}
            </span>
            <span className="sbw-floor-guide-ribbon">
              {quietStart
                ? (ownerSetupControl
                  ? "The proposed channels are in the ribbon. Open setup to accept, rename or ignore them before the first conversation."
                  : "The community structure is in place. No public conversation has begun yet.")
                : "Pick a channel from the ribbon to open the conversation. The ribbon keeps the community within reach while you talk."}
            </span>
          </p>}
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
  // PHASE 7.2 §5.3 — names WHICH restriction, and when it lifts. This is the
  // label a member reads immediately above a disabled composer, which is why it
  // is the one that had to stop saying only "Read-only".
  const postingLabel = postingRestrictionLabel(identity);

  return (
    <main className="sbw-stage sbw-stage-channel" aria-label={`Channel: ${name}`}>
      <div className="sbw-stage-mast">
        <div className="sbw-stage-mast-identity">
          <span className="sbw-stage-mast-glyph"><KindGlyph kind={identity?.kind} size={20} /></span>
          <div className="sbw-stage-mast-titles">
            <h2 className="sbw-stage-mast-name" title={name} tabIndex={-1}>{name}</h2>
            {identity?.topic && <p className="sbw-stage-mast-topic" title={identity.topic}>{identity.topic}</p>}
          </div>
        </div>
        <span className="sbw-stage-mast-meta">
          <span className="sbw-mono sbw-mono-mute">{channelKindLabel(identity?.kind)}</span>
          <PolicyChip readPolicy={identity?.readPolicy} postingLabel={postingLabel} />
        </span>
        {/* The People / Material / Refer triggers live in the domain mast's
            context island (SwitchboardDomainMast), stacked above the dock
            island they open. The stage masthead states channel identity only. */}
      </div>

      {/* The conversation is a scroll region whose content carries no focusable
          children, so without an explicit tab stop it can be scrolled with a
          wheel or a finger but NOT with a keyboard. Surfaced by the axe
          `scrollable-region-focusable` rule at 320, where the list first
          overflows; the defect itself is breakpoint-invariant. */}
      <div
        ref={historyScroll}
        onScroll={() => { if (anchor.current) rememberAnchor(); }}
        className="sbw-stage-scroll"
        tabIndex={0}
        role="region"
        aria-label={`Conversation in ${name}`}
      >
        {stage.nextCursor && <button type="button" aria-label="Earlier messages" className="sbw-history-button"
          disabled={stage.history?.loading || Boolean(composerState?.composer?.pending)} onClick={earlier}><History size={20} aria-hidden="true" /></button>}
        {stage.history?.loading && <p role="status">Loading messages…</p>}
        {stage.history?.error && <p role="status">{stage.messages.length ? 'Messages could not be updated. The loaded conversation is still here.' : 'Messages are temporarily unavailable.'}</p>}
        {stage.history?.older && <p className="sbw-history-label">Earlier messages · up to 100 at a time</p>}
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
        <SwitchboardSendPending {...(composerState || {})} />
        {messageActions?.recoveryRows}
      </div>


      <ChatJump {...scroll} jumpToBottom={() => {
        scroll.jumpToBottom();
        if (stage.history?.older) void messageActions?.showLatest?.();
      }} />
      <div className="sbw-stage-foot">
        {stage.history?.older ? <button type="button" className="sbw-history-button" aria-label="Return to latest messages and composer"
          disabled={stage.history.loading} onClick={() => messageActions?.showLatest?.()}><ChevronsDown size={20} aria-hidden="true" /></button> : composerState ? (
          <SwitchboardComposerFrame
            key={stage.channelId}
            {...scroll.composer}
            channelName={name}
            channelKind={identity?.kind}
          />
        ) : (
          <SwitchboardComposerFrame
            key={stage.channelId}
            channelName={name}
            channelKind={identity?.kind}
          />
        )}
      </div>
    </main>
  );
}

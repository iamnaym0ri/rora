import { useMemo } from 'react';
import useMessageScroll from '../../../../main/messages/hooks/useMessageScroll.js';
import { messageArrivalRows } from '../../../../main/messages/lib/messageArrivals.js';
import { useAuth } from '../../../../useAuth.js';

// Every layout supplies its existing list ref. No second scroller, transport,
// permission decision or persistence owner is introduced here.
export default function useChannelMessageScroll({ scrollerRef, stage, active, composerState }) {
  const { user } = useAuth() || {};
  const arrivals = useMemo(() => messageArrivalRows(stage?.messages), [stage?.messages]);
  const scroll = useMessageScroll({
    scrollerRef, accountKey: user?.id,
    conversationKey: `${stage?.verseId}:${stage?.roomId}:${stage?.channelId}`,
    ready: Boolean(active && stage && stage.messageState !== 'loading'),
    messageCount: stage?.messages?.length || 0,
    arrivalRows: arrivals,
    historyView: Boolean(stage?.history?.older),
  });
  const actions = composerState?.actions;
  const composer = composerState ? { ...composerState, actions: { ...actions,
    send: (...args) => {
      scroll.jumpToBottom();
      return actions?.send?.(...args);
    },
  } } : null;
  return { ...scroll, composer };
}

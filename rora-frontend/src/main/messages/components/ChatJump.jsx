import { ChevronDown } from 'lucide-react';
import './chatJump.css';

export default function ChatJump({ awayFromBottom, newMessageCount = 0, jumpToBottom, main = false }) {
  if (!awayFromBottom) return null;
  const prefix = main ? 'main-chat' : 'hub-chat';
  return <div className={`${prefix}-jump-dock`}>
    <button type="button" className={`${prefix}-jump`} onClick={jumpToBottom}
      aria-label={`Jump to the latest message${newMessageCount ? `, ${newMessageCount} new messages` : ''}`}>
      <ChevronDown size={20} aria-hidden="true" />
      {newMessageCount > 0 && <span className="chat-jump-count" aria-hidden="true">{newMessageCount > 99 ? '99+' : newMessageCount}</span>}
    </button>
  </div>;
}

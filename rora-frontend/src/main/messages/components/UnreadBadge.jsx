import { unreadNumber } from '../lib/unreadCounts.js';
import './unread-badges.css';

export default function UnreadBadge({ count, className = '', label = 'unread messages' }) {
  if (unreadNumber(count) == null || count === 0) return null;
  return <span className={`main-unread-count ${className}`.trim()} aria-label={`${count} ${label}`}>
    {count > 99 ? '99+' : count}
  </span>;
}

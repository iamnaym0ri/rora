import { unreadNumber } from '../lib/unreadCounts.js';
import './unread-badges.css';

// `overflow` is what a count over 99 reads: "99+" in the rails, "+99" on the Messages button (owner, 20 Nov: N6).
export default function UnreadBadge({ count, className = '', label = 'unread messages', overflow = '99+' }) {
  if (unreadNumber(count) == null || count === 0) return null;
  return <span className={`main-unread-count ${className}`.trim()} aria-label={`${count} ${label}`}>
    {count > 99 ? overflow : count}
  </span>;
}

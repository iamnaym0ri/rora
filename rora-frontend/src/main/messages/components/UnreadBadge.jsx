import { unreadNumber } from '../lib/unreadCounts.js';
import './unread-badges.css';

// `overflow` is what a count over 99 reads: "99+" in the rails, "+99" on the Messages button (owner, 20 Nov: N6).
// 2.2.19n addendum: `data-length` says how many characters it shows ("+99" is 3), and `fit` wraps them in a <b> a round
// badge can scale inside its circle (Android's WebView draws no text under 8px, so type size alone can't shrink it; the
// phone dock hides spans, hence a <b>).
export default function UnreadBadge({ count, className = '', label = 'unread messages', overflow = '99+', fit = false }) {
  if (unreadNumber(count) == null || count === 0) return null;
  const text = String(count > 99 ? overflow : count);
  return <span className={`main-unread-count ${className}`.trim()} aria-label={`${count} ${label}`} data-length={text.length}>
    {fit ? <b className="main-unread-count-text">{text}</b> : text}
  </span>;
}

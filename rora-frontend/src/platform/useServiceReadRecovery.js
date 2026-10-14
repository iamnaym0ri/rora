import { useEffect, useRef } from 'react';
import { serviceNotices } from '../api/serviceNoticeStore.js';

// The owner must perform reads only. Registration expires with the view; the
// latest callback preserves its current cursor/filter and component guards.
export default function useServiceReadRecovery(path, read, enabled = true) {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => enabled && path ? serviceNotices.registerRead(path, () => latest.current()) : undefined, [path, enabled]);
}

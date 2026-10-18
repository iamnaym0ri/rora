import useFeedMediaZoom from './useFeedMediaZoom.js';
import { useRef, useState } from 'react';
import { Bookmark, Flag } from 'lucide-react';
import PostMoreMenu from '../components/PostMoreMenu.jsx';
import { useMain } from '../useMain.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { postReportSubject } from '../moderation/reportSubmission.js';

// Main owns post chrome; recipe internals stay unchanged. Delegate save to
// Feed's existing desired-state / status-first adapter, with the exact packet.
export default function JoinedPostChrome({ packet, onSave, children }) {
  const zoomRef = useRef(null);
  useFeedMediaZoom(zoomRef);
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const target = postReportSubject(packet, user?.id);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const save = async () => {
    if (saving.current || !onSave) return;
    saving.current = true; setPending(true);
    try { await onSave(packet); }
    finally { saving.current = false; setPending(false); }
  };
  return <div ref={zoomRef} className="main-joined-post-chrome">
    <div className="main-joined-post-corner"><PostMoreMenu items={[
      { key: 'report', label: 'Report', icon: <Flag size={15} />, destructive: true,
        disabled: !target, title: target ? undefined : 'Your own post cannot be reported.', onClick: () => void openReport(target) },
      { key: 'save', label: packet?.meta?.isSaved ? 'Unsave' : 'Save', active: packet?.meta?.isSaved,
        disabled: pending || !onSave, icon: <Bookmark size={15} />, onClick: save },
    ]} /></div>
    {children}
  </div>;
}

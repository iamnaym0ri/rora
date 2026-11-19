import useFeedMediaZoom from './useFeedMediaZoom.js';
import { useRef, useState } from 'react';
import { Bookmark, Flag } from 'lucide-react';
import PostMoreMenu from '../components/PostMoreMenu.jsx';
import { useMain } from '../useMain.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { postReportSubject } from '../moderation/reportSubmission.js';
import { RECIPE_READER, packetRecipe } from './recipeStats.js';

// Main owns post chrome; recipe internals stay unchanged. Delegate save to
// Feed's existing desired-state / status-first adapter, with the exact packet.
// Release 2.2.19k (owner, C3): a Reader post's Save is one of its stats now, with its count, so its corner menu keeps
// only Report. Where the card is a display-only copy (`staticPreview`: Saved on the profile, whose stats cannot be
// pressed) the menu keeps Unsave. `data-recipe` lets a Showcase post's ⋯ sit over its picture in Rora's glass
// (main.css, B11).
export default function JoinedPostChrome({ packet, onSave, children, staticPreview = false }) {
  const zoomRef = useRef(null);
  useFeedMediaZoom(zoomRef);
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const target = postReportSubject(packet, user?.id);
  const recipe = packetRecipe(packet);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const save = async () => {
    if (saving.current || !onSave) return;
    saving.current = true; setPending(true);
    try { await onSave(packet); }
    finally { saving.current = false; setPending(false); }
  };
  return <div ref={staticPreview ? undefined : zoomRef} className="main-joined-post-chrome" data-recipe={recipe}>
    <div className="main-joined-post-corner"><PostMoreMenu items={[
      target ? { key: 'report', label: 'Report', icon: <Flag size={15} />, destructive: true,
        onClick: () => void openReport(target) } : null,
      recipe === RECIPE_READER && !staticPreview ? null : { key: 'save', label: packet?.meta?.isSaved ? 'Unsave' : 'Save', active: packet?.meta?.isSaved,
        disabled: pending || !onSave, icon: <Bookmark size={15} />, onClick: save },
    ]} /></div>
    {children}
  </div>;
}

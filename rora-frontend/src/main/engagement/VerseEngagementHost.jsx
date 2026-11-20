import { useEffect, useMemo, useState } from 'react';
import { useMain } from '../useMain.js';
import useVerseEngagement from './useVerseEngagement.js';
import { profileVerseCommentResource } from '../profileLibrary/profileVerseCommentResource.js';
import useCommentController from '../../components/discussion/useCommentController.js';
import { CommentsSheetView } from '../feed/MainCommentsSheet.jsx';
import ShareSheetModal from '../components/ShareSheetModal.jsx';
import { verseDisplayPacket } from '../utils/verseDisplay.js';
import { verseShareUrl } from '../../platform/shareLinks.js';

export default function VerseEngagementHost() {
  const [selection, setSelection] = useState(null);
  useEffect(() => { const open = event => setSelection(event.detail); window.addEventListener('rora:verse-engagement', open); return () => window.removeEventListener('rora:verse-engagement', open); }, []);
  return selection ? <VerseOverlay key={`${selection.verseId}:${selection.mode}`} {...selection} onClose={() => setSelection(null)} /> : null;
}
function VerseOverlay({ verseId, mode, verse, onClose }) {
  const { user } = useMain();
  const model = useVerseEngagement(verseId, user?.id, { overlay: true });
  const resource = useMemo(() => profileVerseCommentResource({ verseId, name: 'Verse' }, { card: true }), [verseId]);
  const packet = useMemo(() => ({ ...verseDisplayPacket({ ...verse, ...model.item, verseId }), payload: { stats: model.item?.stats } }), [verseId, model.item, verse]);
  const comments = useCommentController({ resource, packet, open: mode === 'comments', accountId: user?.id, mainSurface: true, onCountChange: model.refresh });
  const target = { type: 'verse', id: verseId, title: 'Share this Verse', canonicalUrl: verseShareUrl({ slug: verse?.slug || model.item?.slug, verseId }),
    internalShare: { contentId: verseId, contentType: 'verse' }, onInternalShareSuccess: model.refresh, onExternalShareSuccess: model.refresh };
  return mode === 'share' ? <ShareSheetModal open target={target} onClose={onClose} /> : <CommentsSheetView {...{ resource, packet }} model={comments} open onClose={onClose} />;
}

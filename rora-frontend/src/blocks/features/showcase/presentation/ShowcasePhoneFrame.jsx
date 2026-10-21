import { ArrowLeft, Menu, Send as Share } from 'lucide-react';
import { useNavigate } from 'react-router';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import useVerseFieldReveal from '../../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../../platform/useVerseSystemBars.js';

// Behaviour over the existing host/roots. The wall projection dresses every
// part of this frame; it owns no authority, transport or parallel route state.
export default function ShowcasePhoneFrame({ rootRef, model, emitIntent, designStyle }) {
  const navigate = useNavigate();
  const atRoot = !model.workId && !model.composer && model.section === 'wall' && model.seriesKey === 'all';
  const back = () => {
    if (model.composer) model.closeCompose();
    else if (model.workId) model.backToWall();
    else if (model.seriesKey !== 'all') model.selectSeries(null);
    else if (!atRoot) model.goSection('wall');
    else if (model.isPublic) navigate('/main');
    else emitIntent?.({ type: 'EXIT_VERSE', from: 'ShowcaseFrame' });
  };
  useDismissLayer(true, back);
  useVerseFieldReveal(rootRef, true);
  useVerseSystemBars(rootRef, true, designStyle);
  return <header className="sw-phone-chrome">
    <button type="button" aria-label={atRoot ? 'Exit Verse' : 'Back'} onClick={back}><ArrowLeft size={20} aria-hidden="true" /></button>
    <span className="sw-phone-title">{model.verseName}</span>
    {model.isPublic
      ? model.canShare && <button type="button" aria-label="Share wall" onClick={() => void model.shareWall()}><Share size={20} aria-hidden="true" /></button>
      : <button type="button" aria-label="Open Verse menu" onClick={() => emitIntent?.({ type: 'OPEN_COMMAND_PANEL', from: 'ShowcaseFrame' })}><Menu size={20} aria-hidden="true" /></button>}
  </header>;
}

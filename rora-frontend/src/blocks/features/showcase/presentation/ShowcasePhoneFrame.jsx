import { ArrowLeft, Send as Share } from 'lucide-react';
import VerseCommandIcon from '../../verseCommandIcon.jsx';
import { useNavigate } from 'react-router';
import useDismissLayer from '../../../../platform/useDismissLayer.js';

// Behaviour over the existing host/roots. The wall projection dresses every
// part of this frame; it owns no authority, transport or parallel route state.
export default function ShowcasePhoneFrame({ model, emitIntent }) {
  const navigate = useNavigate();
  const atRoot = !model.workId && !model.composer && model.section === 'wall' && model.seriesKey === 'all';
  // Back steps one page toward the wall and stops there: Exit Verse in the
  // Command Panel is the only way out (owner, 23 Oct). A public wall has no
  // panel, so its Back still returns to Main.
  const atHome = atRoot && !model.isPublic;
  const back = () => {
    if (model.composer) model.closeCompose();
    else if (model.workId) model.backToWall();
    else if (model.seriesKey !== 'all') model.selectSeries(null);
    else if (!atRoot) model.goSection('wall');
    else if (model.isPublic) navigate('/main');
  };
  useDismissLayer(true, back, atHome);
  return <header className="sw-phone-chrome">
    {model.isPublic && <button type="button" aria-label={atRoot ? 'Back to Main' : 'Back'} onClick={back}><ArrowLeft size={20} aria-hidden="true" /></button>}
    <span className="sw-phone-title">{model.verseName}</span>
    {model.isPublic
      ? model.canShare && <button type="button" aria-label="Share wall" onClick={() => void model.shareWall()}><Share size={20} aria-hidden="true" /></button>
      : <button type="button" className="sw-phone-menu" aria-label="Open Verse menu" onClick={() => emitIntent?.({ type: 'OPEN_COMMAND_PANEL', from: 'ShowcaseFrame' })}><VerseCommandIcon /></button>}
  </header>;
}

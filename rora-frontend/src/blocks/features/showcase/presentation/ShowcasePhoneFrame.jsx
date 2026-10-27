import { useState } from 'react';
import { ChevronLeft, Ellipsis, Layers, PencilLine, Send as Share, Star, Trash2 } from 'lucide-react';
import ShowcaseDialog from './ShowcaseDialog.jsx';
import VerseCommandIcon from '../../verseCommandIcon.jsx';
import { useNavigate } from 'react-router';
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import { SHOWCASE_LAYOUT } from './showcaseLayoutCatalog.js';

// Behaviour over the existing host/roots. The wall projection dresses every
// part of this frame; it owns no authority, transport or parallel route state.
// The open work's own options, for whoever may edit or feature it: a circle in
// the Verse header between the title and the Command Panel, one named row
// each, as in Reader (owner, 23 Oct). The work's page keeps only the work.
function WorkOptions({ model }) {
  const [open, setOpen] = useState(false);
  const work = model.activeWork;
  if (!model.workId || !work || !(model.canEdit || model.canFeature)) return null;
  const run = (action) => { setOpen(false); action(); };
  return <>
    <button type="button" className="sw-phone-menu" data-focus-key="edit-work" aria-label="Manage work" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Ellipsis size={20} aria-hidden="true" />
    </button>
    {open && <ShowcaseDialog title="Manage work" sheet onClose={() => setOpen(false)}>
      <div className="sw-phone-task-list">
        {model.canEdit && <button type="button" onClick={() => run(() => model.openCompose(work, '[data-focus-key="edit-work"]'))}><PencilLine size={20} aria-hidden="true" />Edit work</button>}
        {model.canFeature && model.toggleFeature && <button type="button" onClick={() => run(() => model.toggleFeature(work))}><Star size={20} aria-hidden="true" />{work.featured ? 'Remove from featured' : 'Feature work'}</button>}
        {model.canEdit && model.requestDeleteWork && <button type="button" className="is-danger" onClick={() => run(() => model.requestDeleteWork(work))}><Trash2 size={20} aria-hidden="true" />Delete work</button>}
      </div>
    </ShowcaseDialog>}
  </>;
}

export default function ShowcasePhoneFrame({ model, emitIntent, layoutId }) {
  const navigate = useNavigate();
  const atRoot = !model.workId && !model.composer && model.section === 'wall' && model.seriesKey === 'all';
  // Back steps one page toward the wall and stops there: Exit Verse in the
  // Command Panel is the only way out (owner, 23 Oct). A public wall has no
  // panel, so its Back still returns to Main.
  const atHome = atRoot && !model.isPublic && !model.panelOrigin;
  const back = () => {
    if (model.composer) model.closeCompose();
    else if (model.workId) model.backToWall();
    else if (model.seriesKey !== 'all') model.selectSeries(null);
    else if (model.panelOrigin) model.returnToPanel();
    else if (!atRoot) model.goSection('wall');
    else if (model.isPublic) navigate('/main');
  };
  useDismissLayer(true, back, atHome);
  // Every page but the home has a < before the Verse title, the same step as
  // Back and the edge swipe (owner, 25 Oct). A Promenade series room also
  // offers All rooms here, at the Command Panel button's height.
  const room = layoutId === SHOWCASE_LAYOUT.PROMENADE && model.section === 'series' && model.seriesKey !== 'all' && !model.workId && !model.composer;
  return <header className="sw-phone-chrome">
    {(model.isPublic || !atRoot || model.panelOrigin) && <button type="button" className="sw-phone-back" aria-label={!model.composer && !model.workId && model.seriesKey === 'all' && model.panelOrigin ? 'Back to Command Panel' : atRoot ? 'Back to Main' : 'Back'} onClick={back}><ChevronLeft size={28} strokeWidth={2} aria-hidden="true" /></button>}
    <span className="sw-phone-title">{model.verseName}</span>
    {room && <button type="button" className="sw-phone-pill" onClick={() => model.selectSeries(null)}><Layers size={18} aria-hidden="true" />All rooms</button>}
    <WorkOptions model={model} />
    {model.isPublic
      ? model.canShare && <button type="button" aria-label="Share wall" onClick={() => void model.shareWall()}><Share size={20} aria-hidden="true" /></button>
      : <button type="button" className="sw-phone-menu" aria-label="Open Verse menu" onClick={() => emitIntent?.({ type: 'OPEN_COMMAND_PANEL', from: 'ShowcaseFrame' })}><VerseCommandIcon /></button>}
  </header>;
}

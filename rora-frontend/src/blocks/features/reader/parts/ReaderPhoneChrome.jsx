import { useState } from 'react';
import { Archive, BookOpen, ChevronLeft, MoreHorizontal, PenLine, RotateCcw, Star, Trash2 } from 'lucide-react';
import ReaderDialog from '../ReaderDialog.jsx';

// Stage 2 (owner, 23 Oct): while a work is open on a phone, the Verse header
// carries its Back, a bare chevron before the Verse title, and its Ink/Paper
// switch, just before the Command Panel button. Both are the button's height.
// Release 2.2.19k (owner, C4/C5): the Ink/Paper switch moved into the work's ⋯ options, and Focus moved up into the
// header beside the ⋯: Back, the Verse title, Focus, ⋯, the Command Panel button.
export function ReaderPhoneBack({ onBack, label = 'Back' }) {
  return <button type="button" className="rd-phone-back" data-role="reader-work-back" aria-label={label} onClick={onBack}>
    <ChevronLeft size={28} strokeWidth={2} aria-hidden="true" />
  </button>;
}

// Release 2.2.19k (owner, C5): Focus, up in the header next to the work's ⋯. The reading toolbar inside Focus keeps
// its own control to leave it (ReaderView.jsx).
export function ReaderFocusButton({ onFocus }) {
  return <button type="button" className="rd-phone-focus" data-role="reader-focus-open" aria-label="Focus" onClick={onFocus}>
    <BookOpen size={20} aria-hidden="true" />
  </button>;
}

// The options for the open work, between Focus and the Command Panel button. Each option is its own named row
// (owner, 23 Oct). Release 2.2.19k (owner, C4): the Ink/Paper switch is one of them, for every reader; the owner's
// own options follow it.
export function ReaderWorkOptions({ work, paperMode = false, onPaperChange, onEdit, onFeature, onArchive, onRestore, onDelete, pending = false }) {
  const [open, setOpen] = useState(false);
  const rows = [
    onEdit && !work.archivedAt && { key: 'edit', Icon: PenLine, label: 'Edit work', run: () => onEdit(work) },
    onFeature && !work.archivedAt && { key: 'feature', Icon: Star, label: work.featured ? 'Remove from Featured' : 'Feature this work', run: () => onFeature(work), waits: true, pressed: Boolean(work.featured) },
    onArchive && !work.archivedAt && { key: 'archive', Icon: Archive, label: 'Archive work', run: () => onArchive(work), waits: true },
    onRestore && work.archivedAt && { key: 'restore', Icon: RotateCcw, label: 'Restore work', run: () => onRestore(work), waits: true },
    onDelete && { key: 'delete', Icon: Trash2, label: 'Delete work', run: () => onDelete(work), waits: true, danger: true },
  ].filter(Boolean);
  if (!rows.length && !onPaperChange) return null;
  return <>
    <button type="button" className="rd-phone-options" aria-label="Work options" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <MoreHorizontal size={20} aria-hidden="true" />
    </button>
    {open ? <ReaderDialog title="Work options" onClose={() => setOpen(false)}>
      <div className="rd-work-options">
        {onPaperChange ? <div className="rd-work-option rd-work-mode">
          <span>Reading mode</span>
          <ReaderPaperSwitch paperMode={paperMode} onChange={onPaperChange} />
        </div> : null}
        {rows.map(({ key, Icon, label, run, waits, pressed, danger }) => (
          <button key={key} type="button" className={`rd-work-option${danger ? ' danger' : ''}`} disabled={waits && pending}
            aria-pressed={pressed} onClick={() => { setOpen(false); run(); }}>
            <Icon size={18} fill={key === 'feature' && pressed ? 'currentColor' : 'none'} aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </div>
    </ReaderDialog> : null}
  </>;
}

export function ReaderPaperSwitch({ paperMode, onChange }) {
  return <div className="rd-seg rd-phone-paper" role="group" aria-label="Reading mode">
    <button type="button" className={paperMode ? '' : 'on'} aria-pressed={!paperMode} onClick={() => onChange(false)}>Ink</button>
    <button type="button" className={paperMode ? 'on' : ''} aria-pressed={paperMode} onClick={() => onChange(true)}>Paper</button>
  </div>;
}

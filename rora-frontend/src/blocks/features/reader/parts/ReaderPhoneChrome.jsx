import { ChevronLeft } from 'lucide-react';

// Stage 2 (owner, 23 Oct): while a work is open on a phone, the Verse header
// carries its Back, a bare chevron before the Verse title, and its Ink/Paper
// switch, just before the Command Panel button. Both are the button's height.
export function ReaderPhoneBack({ onBack }) {
  return <button type="button" className="rd-phone-back" data-role="reader-work-back" aria-label="Back" onClick={onBack}>
    <ChevronLeft size={28} strokeWidth={2} aria-hidden="true" />
  </button>;
}

export function ReaderPaperSwitch({ paperMode, onChange }) {
  return <div className="rd-seg rd-phone-paper" role="group" aria-label="Reading mode">
    <button type="button" className={paperMode ? '' : 'on'} aria-pressed={!paperMode} onClick={() => onChange(false)}>Ink</button>
    <button type="button" className={paperMode ? 'on' : ''} aria-pressed={paperMode} onClick={() => onChange(true)}>Paper</button>
  </div>;
}

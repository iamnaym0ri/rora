import { useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { MobileBottomSheet } from '../../main/mobile/MobileOverlayPrimitives.jsx';
import './commandChoice.css';

// Verse-scoped choice: the existing sheet owns focus, native Back and dismissal.
// This component owns no request, authority or command declaration.
// `icon` leads the trigger (a filter, a window). `title` names the sheet.
export default function CommandChoice({ value, options, onChange, disabled, label, icon: Icon, title, ...props }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const id = useId();
  const selected = options.find(option => String(option.value) === String(value));
  return <span className="cp-choice">
    <button {...props} ref={trigger} type="button" aria-label={label} aria-haspopup="dialog"
      aria-expanded={open} disabled={disabled} className="cp-choice-trigger" onClick={() => setOpen(true)}>
      {Icon && <Icon className="cp-choice-trigger-icon" size={16} aria-hidden="true" />}<span>{selected?.label || 'Choose one'}</span><ChevronDown size={18} aria-hidden="true" />
    </button>
    <MobileBottomSheet open={open} onClose={() => setOpen(false)} returnFocus={() => trigger.current}
      title={title || label} labelledBy={id} handleLabel="choices" className="cp-choice-sheet">
      <div className="cp-choice-options" role="group" aria-label={label}>
        {options.map(option => <button key={String(option.value)} type="button" aria-pressed={String(option.value) === String(value)}
          disabled={option.disabled} onClick={() => { onChange(option.value); setOpen(false); }}>
          <span>{option.label}</span>{String(option.value) === String(value) && <Check size={20} aria-hidden="true" />}
        </button>)}
      </div>
    </MobileBottomSheet>
  </span>;
}

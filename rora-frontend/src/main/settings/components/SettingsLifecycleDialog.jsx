import { useRef } from 'react';
import { MobileOverlayLayer } from '../../mobile/MobileOverlayPrimitives.jsx';
import useModalFocus from '../../mobile/useModalFocus.js';
import useKeyboardInset from '../../mobile/useKeyboardInset.js';
import useFormFieldReveal from '../../mobile/useFormFieldReveal.js';
import useDismissLayer from '../../../platform/useDismissLayer.js';

function LifecycleSurface({ labelledBy, className = '', busy, onClose, children }) {
  const layerRef = useRef(null);
  const modalRef = useRef(null);
  const { keyboardOpen } = useKeyboardInset({ targetRef: layerRef });
  useFormFieldReveal({ enabled: true, scrollerRef: modalRef, keyboardOpen });
  const dismiss = () => { if (!busy) onClose?.(); };
  useDismissLayer(true, dismiss);
  useModalFocus({ active: true, containerRef: modalRef, onEscape: dismiss });

  return <div ref={layerRef} className="main-settings-lifecycle-overlay" role="presentation">
    <div ref={modalRef} className={`main-settings-lifecycle-modal${className ? ` ${className}` : ''}`}
      role="dialog" aria-modal="true" aria-labelledby={labelledBy} data-field-reveal="contained"
      onMouseDown={event => event.stopPropagation()}>
      {children}
    </div>
  </div>;
}

export default function SettingsLifecycleDialog(props) {
  // Bind focus/reveal only after the committed phone host is known. At the
  // shell root the dialog escapes content containment and isolates the page
  // header as well as the form; desktop keeps the existing inline host.
  return <MobileOverlayLayer><LifecycleSurface {...props} /></MobileOverlayLayer>;
}

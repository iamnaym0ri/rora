import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import ProtectedImage from './ProtectedImage.jsx';
import ImageSaveAction from './ImageSaveAction.jsx';
import useDismissLayer from '../../platform/useDismissLayer.js';
import useModalFocus from '../../main/mobile/useModalFocus.js';
import useBodyScrollLock from '../../main/mobile/useBodyScrollLock.js';
import useShowcaseFullZoom from '../../blocks/features/showcase/useShowcaseFullZoom.js';
import './image-viewer.css';

export default function ImageViewer({ src, saveSrc = src, type = 'image', name = 'Image', verseId, loadingOnError = false, notice = '', onRetry, onClose }) {
  const panel = useRef(null), stage = useRef(null);
  const trigger = useRef(typeof document === 'undefined' ? null : document.activeElement);
  useDismissLayer(true, onClose);
  useModalFocus({ active: true, containerRef: panel, layerRef: panel, onEscape: onClose, returnFocus: () => trigger.current });
  useBodyScrollLock(true);
  useShowcaseFullZoom(stage, onClose);
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return undefined;
    if (trigger.current instanceof Element) dialog.style.setProperty('--verse-safe-top', getComputedStyle(trigger.current).getPropertyValue('--verse-safe-top'));
    dialog.showModal(); return () => dialog.close();
  }, []);
  return createPortal(<dialog ref={panel} className="rora-image-viewer" aria-label="Image viewer" aria-modal="true" tabIndex={-1}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <button type="button" className="rora-image-viewer-close" aria-label="Close image" onClick={onClose}><X size={22} aria-hidden="true" /></button>
    <div ref={stage} className="rora-image-viewer-stage">{src && <ProtectedImage src={src} alt={name} loadingOnError={loadingOnError} draggable={false} />}</div>
    {src ? <ImageSaveAction key={`${verseId}:${saveSrc}`} verseId={verseId} attachment={{ url: saveSrc, name, type }} onNativeExport={onClose} />
      : <div className="rora-image-viewer-notice" role="status">{notice}{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>}
  </dialog>, document.body);
}

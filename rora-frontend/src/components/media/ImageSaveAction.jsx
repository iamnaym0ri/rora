import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { isNativeTrial } from '../../platform/native.js';
import { isWebPhone } from '../../webPhone/zone.js';
import { isSaveableAttachment, saveAttachmentToDevice } from '../threadActions/attachmentSave.js';
import useImageSavePolicy from './useImageSavePolicy.js';
import { IMAGE_SAVE_RESTRICTED, requestImageSave } from './contentPolicy.js';
import './image-viewer.css';

export default function ImageSaveAction({ attachment, verseId, publicShowcaseSlug = null, onNativeExport }) {
  const policy = useImageSavePolicy(verseId, true, false, publicShowcaseSlug);
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const flight = useRef(false), lifetime = useRef(0);
  useEffect(() => { const owner = lifetime; owner.current++; return () => { owner.current++; }; }, [attachment?.url, policy.verseId, publicShowcaseSlug]);
  const save = async () => {
    if (flight.current || !policy.allowed || !isSaveableAttachment(attachment)) return;
    flight.current = true; setBusy(true); setNotice('');
    const visit = lifetime.current, account = nativeSessionBoundary.capture();
    const current = () => visit === lifetime.current && nativeSessionBoundary.current(account);
    try {
      const result = await requestImageSave({ verseId: policy.verseId, publicShowcaseSlug, current,
        read: () => policy.readFresh(),
        transfer: () => { if (isNativeTrial()) onNativeExport?.(); return saveAttachmentToDevice(attachment); },
      });
      if (!current()) return;
      if (result.reason === 'restricted') { setNotice(IMAGE_SAVE_RESTRICTED); void policy.load(); }
      else if (!result.ok && !['cancelled', 'dismissed'].includes(result.reason)) setNotice('The image could not be saved.');
    } catch { if (current()) setNotice('The image could not be saved.'); }
    finally { flight.current = false; if (current()) setBusy(false); }
  };
  return <div className="rora-image-save">
    {policy.restricted ? <small>{IMAGE_SAVE_RESTRICTED}</small> : policy.allowed && isSaveableAttachment(attachment)
      ? <button type="button" disabled={busy} onClick={save}><Download size={20} aria-hidden="true" />Save to {import.meta.env.VITE_MOBILE_BUNDLED === '1' ? (isNativeTrial() ? 'phone' : 'device') : (isWebPhone() ? 'phone' : 'device')}</button> : null}
    {notice && !policy.restricted && <small role="status">{notice}</small>}
  </div>;
}

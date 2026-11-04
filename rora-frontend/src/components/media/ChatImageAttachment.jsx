import { useEffect, useState } from 'react';
import ProtectedImage from './ProtectedImage.jsx';
import ImageViewer from './ImageViewer.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';

export default function ChatImageAttachment({ attachment, verseId, loadingOnError }) {
  const [opened, setOpened] = useState(null);
  const scope = `${verseId}:${attachment.url}`;
  useEffect(() => setOpened(null), [scope]);
  const visible = opened?.scope === scope && nativeSessionBoundary.current(opened.account);
  return <>
    <button type="button" className="v-chat-attachment is-image" aria-label={`Open ${attachment.name || 'image'}`}
      onClick={event => { event.stopPropagation(); setOpened({ scope, account: nativeSessionBoundary.capture() }); }}>
      <ProtectedImage key={`${attachment.url}:${loadingOnError}`} loadingOnError={loadingOnError}
        className="v-chat-attachmentImage" src={attachment.url} alt={attachment.name || 'image'} loading="lazy" />
    </button>
    {visible && <ImageViewer src={attachment.url} type={attachment.type} name={attachment.name || 'Image'}
      verseId={verseId || 0} loadingOnError={loadingOnError} onClose={() => setOpened(null)} />}
  </>;
}

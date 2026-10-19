import useAttachmentDrag from './useAttachmentDrag.js';
import { useRef, useState } from "react";
import { FileText, Play, X } from "lucide-react";

function LocalPreview({ draft }) {
  const videoRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [started, setStarted] = useState(false);
  const video = String(draft.type || '').startsWith('video/');
  if (failed) return <span className="main-chat-compose-preview-error" role="status">{video ? 'Video' : 'Image'} preview unavailable</span>;
  if (!video) return <img src={draft.previewUrl} alt={`Preview of ${draft.name}`} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  return <>
    <video ref={videoRef} src={draft.previewUrl} playsInline controls preload="metadata" aria-label={`Preview of ${draft.name}`}
      onLoadedMetadata={event => {
        const player = event.currentTarget;
        // WebKit can leave a metadata-only MOV black until the first seek/play.
        // Decode just the opening frame, without autoplay or a canvas copy.
        if (player.paused && player.currentTime === 0 && Number.isFinite(player.duration) && player.duration > 0) {
          player.currentTime = Math.min(0.001, player.duration / 2);
        }
      }}
      onError={() => setFailed(true)} onPlay={event => {
        setStarted(true);
        // Only the selected preview plays; never decode several moving clips.
        event.currentTarget.closest('.main-chat-compose-files')?.querySelectorAll('video').forEach(node => { if (node !== event.currentTarget) node.pause(); });
      }} />
    {!started ? <button type="button" className="main-chat-compose-preview-play" aria-label={`Play preview of ${draft.name}`} onClick={() => {
      const result = videoRef.current?.play();
      result?.catch(error => { if (error.name !== 'AbortError') setFailed(true); });
    }}><Play size={22} aria-hidden="true" /></button> : null}
  </>;
}

export default function AttachmentPicker({
  files = [],
  onRemove,
  onReorder,
  uploadPercent = 0,
}) {
  const stripRef = useRef(null);
  useAttachmentDrag(stripRef, onReorder, files.length > 0);
  if (!Array.isArray(files) || files.length === 0) return null;

  return (
    <div className="main-chat-compose-files" ref={stripRef} role="list" aria-label="Attachments. Hold and drag to reorder, or use Alt and arrow keys.">
      {files.map((draft) => {
        const name = draft.name || "attachment";
        const media = draft.previewUrl && /^(image|video)\//.test(draft.type || '');
        return (
          <div key={draft.id} data-attachment-id={draft.id} role="listitem" tabIndex={0} aria-label={`Attachment ${files.indexOf(draft) + 1}: ${name}`} onKeyDown={event => {
            if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            const next = files[files.indexOf(draft) + (event.key === 'ArrowLeft' ? -1 : 1)];
            if (next) onReorder?.(draft.id, next.id);
          }} className={`main-chat-compose-file${media ? ' has-preview' : ''}`}>
            {media ? <div className="main-chat-compose-preview"><LocalPreview key={draft.previewUrl} draft={draft} /></div> : <FileText size={20} aria-hidden="true" />}
            <div className="main-chat-compose-file-meta">
              {!media ? <span className="main-chat-compose-file-name" title={name}>{name}</span> : null}
              {uploadPercent > 0 && uploadPercent < 100 ? <small>{uploadPercent}%</small> : null}
              <button
                type="button"
                className="main-chat-compose-file-remove"
                aria-label={`Remove ${draft.name || "attachment"}`}
                onClick={() => onRemove?.(draft.id)}
              >
                <X size={12} />
              </button>
            </div>
            {uploadPercent > 0 && uploadPercent < 100 ? (
              <div className="main-upload-progress">
                <span style={{ width: `${uploadPercent}%` }} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function formatBytes(value = 0) {
  const bytes = Number(value || 0);
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

export default function UploadProgressModal({ open, progress = { loaded: 0, total: 0, percent: 0 } }) {
  if (!open) return null;
  const percent = Number(progress?.percent || 0);

  return (
    <div className="main-composer-upload-modal" role="status" aria-live="polite">
      <div className="main-composer-upload-card">
        <p>Uploading content...</p>
        <div className="main-composer-upload-track">
          <span style={{ width: `${percent}%` }} />
        </div>
        <small>
          {percent}% • {formatBytes(progress?.loaded)} / {formatBytes(progress?.total)}
        </small>
      </div>
    </div>
  );
}

import { FileText, X } from "lucide-react";

export default function AttachmentPicker({
  files = [],
  onRemove,
  uploadPercent = 0,
}) {
  if (!Array.isArray(files) || files.length === 0) return null;

  return (
    <div className="main-chat-compose-files">
      {files.map((draft) => {
        const label = `${draft.previewUrl ? "Image" : "File"}: ${draft.name || "attachment"}`;
        return (
          <div key={draft.id} className="main-chat-compose-file">
            <span>{draft.previewUrl ? null : <FileText size={12} />} {label}</span>
            <div className="main-chat-compose-file-meta">
              {uploadPercent > 0 && uploadPercent < 100 ? <small>{uploadPercent}%</small> : null}
              <button
                type="button"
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

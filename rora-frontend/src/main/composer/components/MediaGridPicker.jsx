import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import { useRef } from "react";
import { Image, Trash2, Upload, Video } from "lucide-react";
import { bytesToSize, toAcceptString } from "../lib/mediaUtils.js";

export default function MediaGridPicker({
  contentType,
  assets = [],
  onAddFiles,
  onRemoveAsset,
  flaggedAssetIds = [],
  layout = "grid",
  title = "Pick Content",
  helper = "",
  addLabel = "Add Files",
  showHeader = true,
}) {
  const fileRef = useRef(null);
  const flagged = new Set(Array.isArray(flaggedAssetIds) ? flaggedAssetIds : []);
  const isStrip = layout === "strip";
  const helperText = helper || "Attach up to 6 images or videos, 8 MB each.";

  return (
    <section className="main-composer-media-picker">
      {showHeader ? (
        <div className="main-composer-step-head">
          <h3>{title}</h3>
          <p>{helperText}</p>
        </div>
      ) : null}

      <div className="main-composer-media-actions">
        <button
          type="button"
          className="main-composer-nav-btn is-primary"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          <span>{addLabel}</span>
        </button>
        <small>{helperText}</small>
      </div>

      <NativeFileInput
        ref={fileRef}
        type="file"
        hidden
        accept={toAcceptString(contentType)}
        multiple
        onChange={(event) => {
          onAddFiles?.(event.target.files);
          event.target.value = "";
        }}
      />

      {assets.length > 0 ? isStrip ? (
        <div className="main-composer-media-strip">
          {assets.map((asset) => (
            <article
              key={asset.id}
              className={`main-composer-media-strip-item${flagged.has(asset.id) ? " is-flagged" : ""}`}
            >
              <div className="main-composer-media-strip-thumb">
                {asset.kind === "video" ? (
                  <ProtectedVideo src={asset.previewUrl} muted playsInline preload="metadata" />
                ) : (
                  <img src={asset.previewUrl} alt={asset.name} loading="lazy" />
                )}
              </div>
              <button
                type="button"
                className="main-composer-icon-btn main-composer-media-strip-remove main-composer-media-remove-btn"
                onClick={() => onRemoveAsset?.(asset.id)}
                title="Remove media"
              >
                <Trash2 size={15} />
              </button>
              {flagged.has(asset.id) ? <span className="main-composer-media-strip-flag">Needs review</span> : null}
              <span className="main-composer-media-strip-meta">
                {asset.kind === "video" ? <Video size={12} /> : <Image size={12} />}
                <small>{bytesToSize(asset.size)}</small>
              </span>
            </article>
          ))}
        </div>
      ) : (
        <div className="main-composer-media-grid">
          {assets.map((asset) => (
            <article key={asset.id} className={`main-composer-media-cell${flagged.has(asset.id) ? " is-flagged" : ""}`}>
              <div className="main-composer-media-thumb">
                {asset.kind === "video" ? (
                  <ProtectedVideo src={asset.previewUrl} muted playsInline preload="metadata" />
                ) : (
                  <img src={asset.previewUrl} alt={asset.name} loading="lazy" />
                )}
              </div>
              <div className="main-composer-media-meta">
                <span>{asset.kind === "video" ? <Video size={13} /> : <Image size={13} />}</span>
                <p>{asset.name}</p>
                <small>{bytesToSize(asset.size)}</small>
              </div>
              {flagged.has(asset.id) ? <p className="main-composer-media-flag">Needs review</p> : null}
              <button
                type="button"
                className="main-composer-icon-btn main-composer-media-remove-btn"
                onClick={() => onRemoveAsset?.(asset.id)}
                title="Remove media"
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="main-composer-media-placeholder">
          <div className="main-composer-media-placeholder-head">
            <p>{isStrip ? "No attachments yet" : "No media yet"}</p>
            <button
              type="button"
              className="main-composer-nav-btn main-composer-placeholder-add-btn"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={15} />
              <span>{isStrip ? "Attach media" : "Add media"}</span>
            </button>
          </div>
          <small>{isStrip ? "Add images/videos, or publish text only." : "Add images/videos, or post text-only if you want."}</small>
        </div>
      )}
    </section>
  );
}

import { useRef } from "react";
import { Image, Trash2, Upload, Video } from "lucide-react";
import { bytesToSize, toAcceptString } from "../lib/mediaUtils.js";

export default function MediaGridPicker({
  contentType,
  assets = [],
  onAddFiles,
  onRemoveAsset,
  flaggedAssetIds = [],
}) {
  const fileRef = useRef(null);
  const flagged = new Set(Array.isArray(flaggedAssetIds) ? flaggedAssetIds : []);

  return (
    <section className="main-composer-media-picker">
      <div className="main-composer-step-head">
        <h3>Pick Content</h3>
        <p>Add media that matches your selected mode.</p>
      </div>

      <div className="main-composer-media-actions">
        <button
          type="button"
          className="main-composer-nav-btn is-primary"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          <span>Add Files</span>
        </button>
        <small>
          {contentType === "tweet"
            ? "Tweet: 1 video OR up to 4 images"
            : contentType === "video"
              ? "Video Post: 1 video"
              : "Post: 1 to 10 images"}
        </small>
      </div>

      <input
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

      {assets.length > 0 ? (
        <div className="main-composer-media-grid">
          {assets.map((asset) => (
            <article key={asset.id} className={`main-composer-media-cell${flagged.has(asset.id) ? " is-flagged" : ""}`}>
              <div className="main-composer-media-thumb">
                {asset.kind === "video" ? (
                  <video src={asset.previewUrl} muted playsInline preload="metadata" />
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
                className="main-composer-icon-btn"
                onClick={() => onRemoveAsset?.(asset.id)}
                title="Remove media"
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="main-composer-empty-state">
          <p>No media selected yet.</p>
        </div>
      )}
    </section>
  );
}

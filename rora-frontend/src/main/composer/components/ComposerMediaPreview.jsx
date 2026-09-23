import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import { useEffect, useMemo, useState } from "react";

function clampAspect(value) {
  const next = Number(value);
  if (!Number.isFinite(next) || next <= 0) return 1;
  return Math.max(0.3, Math.min(3.2, next));
}

export default function ComposerMediaPreview({
  assets = [],
  activeIndex = 0,
  onSelectIndex,
  className = "",
  showVideoControls = false,
}) {
  const list = Array.isArray(assets) ? assets : [];
  const [baselineAspect, setBaselineAspect] = useState(1);
  const [hasMeasuredBaseline, setHasMeasuredBaseline] = useState(false);
  const firstAssetId = list[0]?.id || "";

  useEffect(() => {
    setHasMeasuredBaseline(false);
    setBaselineAspect(1);
  }, [firstAssetId]);

  const boundedIndex = useMemo(() => {
    if (list.length === 0) return 0;
    const next = Number(activeIndex);
    if (!Number.isFinite(next)) return 0;
    return Math.max(0, Math.min(next, list.length - 1));
  }, [activeIndex, list.length]);

  const activeAsset = list[boundedIndex] || null;

  const captureBaseline = (index, width, height) => {
    if (index !== 0 || hasMeasuredBaseline) return;
    const w = Number(width);
    const h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return;
    setBaselineAspect(clampAspect(w / h));
    setHasMeasuredBaseline(true);
  };

  if (!activeAsset) return null;

  return (
    <div className={`main-composer-media-preview ${className}`.trim()}>
      <div
        className="main-composer-media-inline"
        style={{ "--main-composer-media-baseline-aspect": baselineAspect }}
      >
        {list.map((asset, index) => {
          const isActive = index === boundedIndex;
          const canSelect = typeof onSelectIndex === "function";
          const asButton = canSelect ? "button" : "div";
          const commonProps = {
            key: asset.id || `${asset.previewUrl}-${index}`,
            className: `main-composer-media-inline-item${isActive ? " is-active" : ""}`,
            style: {
              aspectRatio: `${baselineAspect}`,
            },
          };

          const mediaNode = asset.kind === "video" ? (
            <ProtectedVideo
              src={asset.previewUrl}
              className="main-composer-media-inline-asset"
              style={{ objectFit: index === 0 ? "contain" : "cover" }}
              controls={showVideoControls}
              autoPlay={!showVideoControls}
              muted={!showVideoControls}
              loop={!showVideoControls}
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => {
                captureBaseline(
                  index,
                  event.currentTarget.videoWidth,
                  event.currentTarget.videoHeight
                );
              }}
            />
          ) : (
            <img
              src={asset.previewUrl}
              alt={asset.name || "Selected media"}
              className="main-composer-media-inline-asset"
              style={{ objectFit: index === 0 ? "contain" : "cover" }}
              loading="lazy"
              onLoad={(event) => {
                captureBaseline(
                  index,
                  event.currentTarget.naturalWidth,
                  event.currentTarget.naturalHeight
                );
              }}
            />
          );

          if (asButton === "button") {
            return (
              <button
                {...commonProps}
                type="button"
                onClick={() => onSelectIndex(index)}
                aria-label={`Select media ${index + 1}`}
                title={`Select media ${index + 1}`}
              >
                {mediaNode}
              </button>
            );
          }

          return (
            <div {...commonProps}>
              {mediaNode}
            </div>
          );
        })}
      </div>
    </div>
  );
}

import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
export default function CarouselPreview({ assets = [], activeIndex = 0, onSelect }) {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  return (
    <div className="main-composer-carousel-preview" role="tablist" aria-label="Selected media">
      {assets.map((asset, index) => (
        <button
          key={asset.id}
          type="button"
          className={`main-composer-carousel-thumb${index === activeIndex ? " is-active" : ""}`}
          role="tab"
          aria-selected={index === activeIndex}
          onClick={() => onSelect?.(index)}
        >
          {asset.kind === "video" ? (
            <ProtectedVideo src={asset.previewUrl} muted playsInline preload="metadata" />
          ) : (
            <img src={asset.previewUrl} alt={asset.name || `slide ${index + 1}`} loading="lazy" />
          )}
        </button>
      ))}
    </div>
  );
}

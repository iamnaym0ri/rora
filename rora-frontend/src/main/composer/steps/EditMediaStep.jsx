import CarouselPreview from "../components/CarouselPreview.jsx";
import ImageEditor from "../components/ImageEditor.jsx";
import VideoEditor from "../components/VideoEditor.jsx";

export default function EditMediaStep({
  contentType,
  assets,
  activeIndex,
  onSelectIndex,
  edit,
  onUpdateEdit,
  onResetEdit,
  onCopyEditToAll,
  onAddOverlay,
  onUpdateOverlay,
  onRemoveOverlay,
  videoCover,
  onVideoCover,
  videoTrim,
  onVideoTrim,
}) {
  const activeAsset = Array.isArray(assets) ? assets[activeIndex] : null;

  if (!activeAsset) {
    return (
      <section className="main-composer-step">
        <div className="main-composer-media-preview-empty" role="status">
          <p>No media attached</p>
          <small>Add media in Compose to unlock editing controls.</small>
        </div>
      </section>
    );
  }

  return (
    <section className="main-composer-step main-composer-edit-step">
      <div className="main-composer-step-head">
        <h3>Edit Media</h3>
        <p>Image edits are baked before upload. Video controls are preview-first.</p>
      </div>

      <CarouselPreview assets={assets} activeIndex={activeIndex} onSelect={onSelectIndex} />

      {activeAsset.kind === "image" ? (
        <ImageEditor
          asset={activeAsset}
          edit={edit}
          onEdit={(nextEdit) => onUpdateEdit(activeAsset.id, nextEdit)}
          onReset={() => onResetEdit(activeAsset.id)}
          onCopyToAll={() => onCopyEditToAll(activeAsset.id, assets.map((row) => row.id).filter((id) => id !== activeAsset.id))}
          onAddOverlay={(partial) => onAddOverlay(activeAsset.id, partial)}
          onUpdateOverlay={(overlayId, patch) => onUpdateOverlay(activeAsset.id, overlayId, patch)}
          onRemoveOverlay={(overlayId) => onRemoveOverlay(activeAsset.id, overlayId)}
        />
      ) : (
        <VideoEditor
          asset={activeAsset}
          cover={videoCover}
          onChooseCover={onVideoCover}
          trim={videoTrim}
          onTrimChange={onVideoTrim}
        />
      )}

      {contentType === "tweet" && activeAsset.kind === "video" ? (
        <small className="main-muted-copy">Video edits are preview-only and are not baked into upload.</small>
      ) : null}
    </section>
  );
}

import MentionTypeahead from "../components/MentionTypeahead.jsx";
import MediaGridPicker from "../components/MediaGridPicker.jsx";
import ComposerMediaPreview from "../components/ComposerMediaPreview.jsx";
import { CONTENT_TYPES, LIMITS } from "../lib/composerContracts.js";

export default function ComposeStep({
  contentType,
  onContentType,
  tweetText,
  onTweetText,
  caption,
  onCaption,
  mediaAssets,
  onAddFiles,
  onRemoveAsset,
  flaggedAssetIds,
  activeMediaIndex,
  onSelectMediaIndex,
}) {
  const type = contentType === CONTENT_TYPES.POST ? CONTENT_TYPES.POST : CONTENT_TYPES.TWEET;
  const mediaPreviewPlaceholder = (
    <div className="main-composer-media-preview-empty" role="status">
      <p>No media yet</p>
      <small>Add images/videos to start the live preview.</small>
    </div>
  );

  return (
    <section className="main-composer-step main-composer-compose-step">
      <div className="main-composer-step-head">
        <h3>Compose</h3>
        <p>Tweet is text-first, Post is media-first.</p>
      </div>

      <div className="main-composer-type-switch" role="tablist" aria-label="Content type">
        <button
          type="button"
          className={`main-composer-type-switch-btn${type === CONTENT_TYPES.TWEET ? " is-active" : ""}`}
          onClick={() => onContentType?.(CONTENT_TYPES.TWEET)}
        >
          Tweet
        </button>
        <button
          type="button"
          className={`main-composer-type-switch-btn${type === CONTENT_TYPES.POST ? " is-active" : ""}`}
          onClick={() => onContentType?.(CONTENT_TYPES.POST)}
        >
          Post
        </button>
      </div>

      {type === CONTENT_TYPES.TWEET ? (
        <>
          <MentionTypeahead
            label="Tweet"
            value={tweetText}
            onChange={onTweetText}
            placeholder="What is happening in Main?"
            rows={6}
            maxLength={LIMITS.tweetMaxChars}
            helper="Type @ to mention a friend."
          />

          {mediaAssets.length > 0 ? (
            <ComposerMediaPreview
              assets={mediaAssets}
              activeIndex={activeMediaIndex}
              onSelectIndex={onSelectMediaIndex}
              className="is-secondary"
            />
          ) : mediaPreviewPlaceholder}

          <MediaGridPicker
            contentType={type}
            assets={mediaAssets}
            onAddFiles={onAddFiles}
            onRemoveAsset={onRemoveAsset}
            flaggedAssetIds={flaggedAssetIds}
            layout="strip"
            showHeader={false}
            helper="Optional attachments."
            addLabel="Attach"
          />
        </>
      ) : (
        <>
          {mediaAssets.length > 0 ? (
            <ComposerMediaPreview
              assets={mediaAssets}
              activeIndex={activeMediaIndex}
              onSelectIndex={onSelectMediaIndex}
            />
          ) : mediaPreviewPlaceholder}

          <MediaGridPicker
            contentType={type}
            assets={mediaAssets}
            onAddFiles={onAddFiles}
            onRemoveAsset={onRemoveAsset}
            flaggedAssetIds={flaggedAssetIds}
            title="Post media"
            helper="Required: add at least one image or video."
          />

          <MentionTypeahead
            label="Caption"
            value={caption}
            onChange={onCaption}
            placeholder="Write a caption (optional)"
            rows={4}
            maxLength={2000}
            helper="Optional caption. Mentions are supported."
          />
        </>
      )}
    </section>
  );
}

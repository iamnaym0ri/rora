import { LIMITS } from "../lib/composerContracts.js";
import MediaGridPicker from "../components/MediaGridPicker.jsx";
import MentionTypeahead from "../components/MentionTypeahead.jsx";

export default function PickMediaStep({
  contentType,
  tweetText,
  onTweetText,
  mediaAssets,
  onAddFiles,
  onRemoveAsset,
  flaggedAssetIds,
}) {
  return (
    <section className="main-composer-step main-composer-pick-step">
      {contentType === "tweet" ? (
        <MentionTypeahead
          label="Tweet"
          value={tweetText}
          onChange={onTweetText}
          placeholder="What is happening in Main?"
          rows={6}
          maxLength={LIMITS.tweetMaxChars}
          helper="Type @ to mention a user."
        />
      ) : null}

      <MediaGridPicker
        contentType={contentType}
        assets={mediaAssets}
        onAddFiles={onAddFiles}
        onRemoveAsset={onRemoveAsset}
        flaggedAssetIds={flaggedAssetIds}
      />
    </section>
  );
}

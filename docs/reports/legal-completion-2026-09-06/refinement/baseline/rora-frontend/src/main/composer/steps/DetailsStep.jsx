import { LIMITS } from "../lib/composerContracts.js";
import HashtagChips from "../components/HashtagChips.jsx";
import MentionTypeahead from "../components/MentionTypeahead.jsx";

export default function DetailsStep({
  contentType,
  tweetText,
  caption,
  hashtags,
  onTweetText,
  onCaption,
  onHashtags,
}) {
  return (
    <section className="main-composer-step main-composer-details-step">
      <div className="main-composer-step-head">
        <h3>Details</h3>
        <p>Add copy, hashtags, and mentions.</p>
      </div>

      {contentType === "tweet" ? (
        <MentionTypeahead
          label="Tweet text"
          value={tweetText}
          onChange={onTweetText}
          placeholder="Share your thought..."
          rows={7}
          maxLength={LIMITS.tweetMaxChars}
          helper="Tweets require text. Mention suggestions appear after @"
        />
      ) : (
        <MentionTypeahead
          label="Caption"
          value={caption}
          onChange={onCaption}
          placeholder="Write a caption for this post"
          rows={7}
          maxLength={2000}
          helper="Mention users with @username"
        />
      )}

      <HashtagChips value={hashtags} onChange={onHashtags} />
    </section>
  );
}

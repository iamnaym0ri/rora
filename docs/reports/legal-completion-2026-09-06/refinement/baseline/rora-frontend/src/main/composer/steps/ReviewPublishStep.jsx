import { extractMentionUsernames, postTypeForBackend } from "../lib/composerContracts.js";

export default function ReviewPublishStep({
  state,
  bakedPreviewCount = 0,
  uploadError = "",
  mediaPolicyError = "",
  onToggleOpenProfile,
}) {
  const backendPostType = postTypeForBackend(state.contentType);
  const mentionSource = state.contentType === "tweet" ? state.tweetText : state.caption;
  const mentionChips = extractMentionUsernames(mentionSource);

  return (
    <section className="main-composer-step main-composer-review-step">
      <div className="main-composer-step-head">
        <h3>Review & Publish</h3>
        <p>Confirm what will be sent to the backend.</p>
      </div>

      <div className="main-composer-review-grid">
        <article>
          <p>Creation mode</p>
          <strong>{state.contentType === "video" ? "Video Post" : state.contentType || "Post"}</strong>
          <small>Backend postType: {backendPostType}</small>
        </article>
        <article>
          <p>Media files</p>
          <strong>{state.mediaAssets.length}</strong>
          <small>
            {bakedPreviewCount > 0
              ? `${bakedPreviewCount} image(s) will be baked with edits`
              : "Original files will be uploaded"}
          </small>
        </article>
        <article>
          <p>Visibility</p>
          <strong>{state.visibility || "public"}</strong>
          <small>Stored by backend</small>
        </article>
      </div>

      <div className="main-composer-review-card">
        <p>Text payload</p>
        <pre>{state.contentType === "tweet" ? (state.tweetText || "(empty)") : (state.caption || "(empty)")}</pre>
      </div>

      <div className="main-composer-review-card">
        <p>Hashtags</p>
        <div className="main-composer-hashtag-row">
          {state.hashtags.length > 0 ? state.hashtags.map((tag) => (
            <span key={tag} className="main-composer-hashtag-chip">{tag}</span>
          )) : <small>No hashtags</small>}
        </div>
      </div>

      <div className="main-composer-review-card">
        <p>Mentions detected</p>
        <div className="main-composer-hashtag-row">
          {mentionChips.length > 0 ? mentionChips.map((username) => (
            <span key={username} className="main-composer-hashtag-chip">@{username}</span>
          )) : <small>No mentions detected</small>}
        </div>
      </div>

      <label className="main-composer-check-row">
        <input
          type="checkbox"
          checked={state.openProfileAfterPublish}
          onChange={(event) => onToggleOpenProfile?.(event.target.checked)}
        />
        <span>Open your profile after publish</span>
      </label>

      {uploadError ? <p className="main-composer-validation-msg">{uploadError}</p> : null}
      {mediaPolicyError ? <p className="main-composer-validation-msg">{mediaPolicyError}</p> : null}
    </section>
  );
}

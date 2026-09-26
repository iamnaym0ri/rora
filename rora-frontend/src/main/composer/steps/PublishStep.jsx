import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import PrivacySelector from "../components/PrivacySelector.jsx";
import ComposerMediaPreview from "../components/ComposerMediaPreview.jsx";
import MentionRichText from "../../components/MentionRichText.jsx";
import { CONTENT_TYPES } from "../lib/composerContracts.js";

const REPLY_OPTIONS = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "mentioned_only", label: "Mentioned only" },
  { value: "nobody", label: "Nobody" },
];

function TweetAttachmentRow({ assets = [] }) {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  return (
    <div className="main-composer-tweet-attachments" role="list" aria-label="Tweet attachments">
      {assets.map((asset) => (
        <div key={asset.id} className="main-composer-tweet-attachment" role="listitem">
          {asset.kind === "video" ? (
            <ProtectedVideo src={asset.previewUrl} controls preload="metadata" />
          ) : (
            <img src={asset.previewUrl} alt={asset.name || "Tweet attachment"} loading="lazy" />
          )}
        </div>
      ))}
    </div>
  );
}

function PolicyToggle({ label, checked = false, onChange }) {
  const enabled = !!checked;
  return (
    <div className="main-composer-toggle-row">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        className={`main-composer-toggle-switch${enabled ? " is-on" : ""}`}
        onClick={() => onChange?.(!enabled)}
      >
        <span className="main-composer-toggle-knob" />
      </button>
    </div>
  );
}

export default function PublishStep({
  contentType,
  tweetText,
  caption,
  mediaAssets,
  activeMediaIndex,
  onSelectMediaIndex,
  visibility,
  onVisibility,
  replyPermission,
  onReplyPermission,
  allowLikes,
  onAllowLikes,
  allowComments,
  onAllowComments,
  contentWarning,
  onContentWarning,
  openProfileAfterPublish,
  onToggleOpenProfile,
  uploadError = "",
  mediaPolicyError = "",
}) {
  const type = contentType === CONTENT_TYPES.POST ? CONTENT_TYPES.POST : CONTENT_TYPES.TWEET;

  return (
    <section className="main-composer-step main-composer-publish-step">
      <div className="main-composer-step-head">
        <h3>Publish</h3>
        <p>Set visibility, interaction policy, and confirm the final output.</p>
      </div>

      <div className="main-composer-publish-grid">
        <div className="main-composer-publish-settings">
          <PrivacySelector value={visibility} onChange={onVisibility} />

          {type === CONTENT_TYPES.TWEET ? (
            <div className="main-composer-setting-block">
              <p>Who can reply</p>
              <div className="main-composer-segmented">
                {REPLY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`main-composer-segment-btn${option.value === replyPermission ? " is-active" : ""}`}
                    onClick={() => onReplyPermission?.(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="main-composer-setting-block">
            <p>Interaction</p>
            <PolicyToggle
              label="Allow likes"
              checked={!!allowLikes}
              onChange={onAllowLikes}
            />

            <PolicyToggle
              label="Allow comments"
              checked={!!allowComments}
              onChange={onAllowComments}
            />

            <PolicyToggle
              label="Open profile after publish"
              checked={!!openProfileAfterPublish}
              onChange={onToggleOpenProfile}
            />
          </div>

          {/*
            The same mark both Verse composers have offered for a long time,
            on Main for the first time. Its own block rather than a fourth
            Interaction toggle, because it is not an interaction setting: it
            decides who receives the post at all.

            The wording describes what happens rather than naming a rating.
            Readers who may not see adult material do not receive the post;
            readers who may see it get it hidden until they choose otherwise.
          */}
          <div className="main-composer-setting-block">
            <p>Sensitivity</p>
            <PolicyToggle
              label="Mark as sensitive"
              checked={!!contentWarning}
              onChange={onContentWarning}
            />
            <small>Adult readers see it hidden until they choose to show it. Readers under 18 do not see it.</small>
          </div>

          {uploadError || mediaPolicyError ? (
            <div className="main-composer-setting-block">
              {uploadError ? <p className="main-composer-validation-msg">{uploadError}</p> : null}
              {mediaPolicyError ? <p className="main-composer-validation-msg">{mediaPolicyError}</p> : null}
            </div>
          ) : null}
        </div>

        <div className="main-composer-publish-preview">
          <div className="main-composer-setting-block main-composer-setting-block-preview">
            <p>Final preview</p>
            <article className={`main-composer-final-card${type === CONTENT_TYPES.TWEET ? " is-tweet" : " is-post"}`}>
              <header className="main-composer-final-card-head">
                <strong>Live Output</strong>
                <span>{type === CONTENT_TYPES.TWEET ? "Tweet" : "Post"}</span>
              </header>

              {type === CONTENT_TYPES.TWEET ? (
                <div className="main-composer-final-preview">
                  <p className="main-composer-final-text">
                    <MentionRichText
                      text={tweetText || "Untitled tweet"}
                      mentionClassName="main-composer-mention-inline"
                    />
                  </p>
                </div>
              ) : (
                <div className="main-composer-final-preview">
                  {mediaAssets.length > 0 ? (
                    <ComposerMediaPreview
                      assets={mediaAssets}
                      activeIndex={activeMediaIndex}
                      onSelectIndex={onSelectMediaIndex}
                      showVideoControls
                    />
                  ) : (
                    <div className="main-composer-media-preview-empty" role="status">
                      <p>No media selected</p>
                      <small>Add media in Compose to preview final output.</small>
                    </div>
                  )}
                  <p className="main-composer-final-text">
                    <MentionRichText
                      text={caption || "No caption"}
                      mentionClassName="main-composer-mention-inline"
                    />
                  </p>
                </div>
              )}

              <footer className="main-composer-final-card-meta">
                <span>{visibility}</span>
                <span>{allowLikes ? "Likes on" : "Likes off"}</span>
                <span>{allowComments ? "Comments on" : "Comments off"}</span>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

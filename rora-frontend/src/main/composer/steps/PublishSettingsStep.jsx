import PrivacySelector from "../components/PrivacySelector.jsx";
import { CONTENT_TYPES, normalizeComposerType } from "../lib/composerContracts.js";

const REPLY_OPTIONS = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "mentioned_only", label: "Mentioned Only" },
  { value: "nobody", label: "Nobody" },
];

export default function PublishSettingsStep({
  contentType,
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
}) {
  const mode = normalizeComposerType(contentType);
  const isTweet = mode === CONTENT_TYPES.TWEET;

  return (
    <section className="main-composer-step main-composer-settings-step">
      <div className="main-composer-step-head">
        <h3>Publish Settings</h3>
        <p>These controls are now backed by Main content policy enforcement.</p>
      </div>

      <PrivacySelector value={visibility} onChange={onVisibility} />

      {isTweet ? (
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
          <small>Applied by backend policy checks for tweet interactions.</small>
        </div>
      ) : (
        <>
          <label className="main-composer-check-row">
            <input
              type="checkbox"
              checked={!!allowLikes}
              onChange={(event) => onAllowLikes?.(event.target.checked)}
            />
            <span>Allow likes</span>
          </label>

          <label className="main-composer-check-row">
            <input
              type="checkbox"
              checked={!!allowComments}
              onChange={(event) => onAllowComments?.(event.target.checked)}
            />
            <span>Allow comments</span>
          </label>
        </>
      )}

      {/*
        The same mark both Verse composers offer, on Main for the first time.
        It sits outside the tweet/post branch because it applies to either:
        text can need a warning as readily as an image can.

        The wording says what it does rather than naming a rating. Readers who
        may not see adult material do not receive the post at all, and readers
        who may see it get it hidden until they choose otherwise — so "who sees
        it" is the honest summary, and promising a specific audience would not be.
      */}
      <label className="main-composer-check-row">
        <input
          type="checkbox"
          checked={!!contentWarning}
          onChange={(event) => onContentWarning?.(event.target.checked)}
        />
        <span>Mark as sensitive</span>
      </label>
      <small>Adult readers see it hidden until they choose to show it. Readers under 18 do not see it.</small>
    </section>
  );
}

export default function OptionalFields({
  expanded,
  onToggle,
  fields,
  onFieldChange,
}) {
  return (
    <div className="optional-fields">
      <button
        type="button"
        className="optional-fields__toggle"
        aria-expanded={expanded}
        aria-controls="waitlist-optional-fields"
        data-testid="optional-toggle"
        onClick={onToggle}
      >
        <span>Optional details</span>
        <span>{expanded ? "Hide" : "Reveal"}</span>
      </button>

      {expanded ? (
        <div className="optional-fields__body" id="waitlist-optional-fields">
          <div className="field">
            <label htmlFor="waitlist-name">Name</label>
            <input
              id="waitlist-name"
              name="name"
              type="text"
              autoComplete="name"
              value={fields.name}
              onChange={onFieldChange}
            />
          </div>

          <div className="field">
            <label htmlFor="waitlist-instagram-handle">Instagram handle</label>
            <input
              id="waitlist-instagram-handle"
              name="instagram_handle"
              type="text"
              autoComplete="off"
              spellCheck="false"
              inputMode="text"
              value={fields.instagram_handle}
              onChange={onFieldChange}
            />
            <p className="field__hint">
              If you type an <code>@</code>, we keep it visible here and normalize
              it before sending.
            </p>
          </div>

          <div className="field">
            <label htmlFor="waitlist-reason">Why do you want in?</label>
            <textarea
              id="waitlist-reason"
              name="reason"
              value={fields.reason}
              onChange={onFieldChange}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

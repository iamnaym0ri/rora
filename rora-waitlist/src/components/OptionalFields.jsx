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

      <div
        className={`optional-fields__region${expanded ? " is-open" : ""}`}
        id="waitlist-optional-fields"
        aria-hidden={!expanded}
      >
        <div className="optional-fields__body">
          <div className="field">
            <label htmlFor="waitlist-name">Name</label>
            <input
              id="waitlist-name"
              name="name"
              type="text"
              autoComplete="name"
              disabled={!expanded}
              tabIndex={expanded ? 0 : -1}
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
              disabled={!expanded}
              tabIndex={expanded ? 0 : -1}
              value={fields.instagram_handle}
              onChange={onFieldChange}
            />
            <p className="field__hint">
              If you type an <code>@</code>, we keep it visible here and normalize
              it before sending.
            </p>
          </div>

          <div className="field">
            <label htmlFor="waitlist-reason">What do u want from Rora the most!</label>
            <textarea
              id="waitlist-reason"
              name="reason"
              disabled={!expanded}
              tabIndex={expanded ? 0 : -1}
              value={fields.reason}
              onChange={onFieldChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

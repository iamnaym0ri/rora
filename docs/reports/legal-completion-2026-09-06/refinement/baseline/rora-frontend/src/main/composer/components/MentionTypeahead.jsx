import useMentions from "../hooks/useMentions.js";

export default function MentionTypeahead({
  label = "Text",
  value = "",
  onChange,
  placeholder = "Write...",
  rows = 5,
  maxLength = 1200,
  helper = "Type @ to mention friends",
  className = "",
}) {
  const mentions = useMentions({ value, onChange, enabled: true });

  return (
    <div className={`main-composer-mention ${className}`.trim()}>
      <div className="main-composer-mention-head">
        <p>{label}</p>
        <small>{value.length}/{maxLength}</small>
      </div>
      <textarea
        ref={mentions.inputRef}
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => mentions.handleTextInput(event.target.value, event.target.selectionStart)}
        onClick={(event) => mentions.handleTextInput(event.target.value, event.target.selectionStart)}
        onKeyDown={mentions.onKeyDown}
      />
      <small>{helper}</small>

      {mentions.isOpen ? (
        <div className="main-composer-mention-dropdown" role="listbox" aria-label="Mention suggestions">
          {mentions.loading ? (
            <p>Searching friends...</p>
          ) : mentions.suggestions.length > 0 ? mentions.suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion.id}-${suggestion.username}`}
              type="button"
              className={`main-composer-mention-row${index === mentions.activeIndex ? " is-active" : ""}`}
              onMouseEnter={() => mentions.setActiveIndex(index)}
              onClick={() => mentions.applySuggestion(suggestion)}
            >
              {suggestion.pfp ? <img src={suggestion.pfp} alt={suggestion.username} /> : <span>@</span>}
              <span>
                <strong>@{suggestion.username}</strong>
                <small>{suggestion.displayName}</small>
              </span>
            </button>
          )) : (
            <p>No friend matches.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

import { useMemo, useState } from "react";
import { LIMITS, normalizeHashtag, toHashtagArray } from "../lib/composerContracts.js";

export default function HashtagChips({ value = [], onChange }) {
  const [draft, setDraft] = useState("");
  const tags = useMemo(() => toHashtagArray(value), [value]);

  const commitDraft = () => {
    const next = normalizeHashtag(draft);
    if (!next) {
      setDraft("");
      return;
    }
    const merged = Array.from(new Set([...tags, next])).slice(0, LIMITS.maxHashtags);
    onChange(merged);
    setDraft("");
  };

  return (
    <div className="main-composer-hashtags">
      <p>Hashtags</p>
      <div className="main-composer-hashtag-row">
        {tags.map((tag) => (
          <button
            key={tag}
            type="button"
            className="main-composer-hashtag-chip"
            onClick={() => onChange(tags.filter((item) => item !== tag))}
            title="Remove hashtag"
          >
            {tag}
          </button>
        ))}
      </div>
      <div className="main-composer-hashtag-input-row">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="#add"
          maxLength={30}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitDraft();
            }
          }}
        />
        <button
          type="button"
          className="main-composer-nav-btn"
          onClick={commitDraft}
          disabled={tags.length >= LIMITS.maxHashtags}
        >
          Add
        </button>
      </div>
      <small>{tags.length}/{LIMITS.maxHashtags}</small>
    </div>
  );
}

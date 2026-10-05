import { useState } from "react";
import { X } from "lucide-react";
import { VERSE_KEY_PATTERN } from "../settingsRegistry.js";

function tokenize(value) {
  return String(value || "")
    .split(/[\s,]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export default function SettingsChipsInput({
  values,
  disabled = false,
  placeholder,
  onChange,
}) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");

  const list = Array.isArray(values) ? values : [];

  const removeChip = (value) => {
    if (disabled) return;
    onChange(list.filter((entry) => entry !== value));
  };

  const commitDraft = () => {
    if (disabled) return;
    const tokens = tokenize(draft);

    if (tokens.length === 0) {
      setDraft("");
      setLocalError("");
      return;
    }

    const existing = new Set(list);
    const next = [...list];

    for (const token of tokens) {
      if (!VERSE_KEY_PATTERN.test(token)) {
        setLocalError("Use lowercase verse keys with letters, numbers, and hyphens.");
        return;
      }
      if (existing.has(token)) continue;
      existing.add(token);
      next.push(token);
    }

    setLocalError("");
    setDraft("");
    onChange(next);
  };

  return (
    <div className="main-settings-chips-wrap">
      <div className="main-settings-chips">
        {list.map((value) => (
          <span key={value} className="main-settings-chip">
            <span>{value}</span>
            <button
              type="button"
              aria-label={`Remove ${value}`}
              disabled={disabled}
              onClick={() => removeChip(value)}
            >
              <X size={12} />
            </button>
          </span>
        ))}

        <input
          value={draft}
          disabled={disabled}
          placeholder={placeholder}
          aria-label={placeholder || undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            if (localError) setLocalError("");
          }}
          onBlur={commitDraft}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== ",") return;
            event.preventDefault();
            commitDraft();
          }}
        />
      </div>

      {localError ? <p className="main-settings-chip-error">{localError}</p> : null}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";

/**
 * Picks joined Verses by INSTANCE, not by archetype.
 *
 * The control this replaces deduped options by versetype and lowercased every
 * value, so a user's 37 self-verses appeared as one option called "Aesthetic
 * Club" and no individual Verse could be chosen. Options here are keyed by the
 * token from `settingsRegistry` (`id:<verseId>` / `key:<versetype>`), which is
 * exactly the distinction the server's `resolveInstanceSettingFlags` makes.
 *
 * `multiple` switches between the single Default Verse select and the pinned /
 * favourite lists; both write through the same two-coordinate setter.
 */
export default function SettingsVerseInstanceSelect({
  values,
  options,
  disabled = false,
  multiple = false,
  emptyLabel = "None",
  onChange,
  ariaLabel,
}) {
  const normalizedOptions = useMemo(
    () => (Array.isArray(options) ? options : []).filter((option) => option?.token && option?.label),
    [options],
  );

  const selected = useMemo(() => {
    if (multiple) return Array.isArray(values) ? values.filter(Boolean) : [];
    return values ? [values] : [];
  }, [values, multiple]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const optionByToken = useMemo(
    () => new Map(normalizedOptions.map((option) => [option.token, option])),
    [normalizedOptions],
  );

  const availableOptions = useMemo(
    () => normalizedOptions.filter((option) => !selectedSet.has(option.token)),
    [normalizedOptions, selectedSet],
  );

  const [pendingToken, setPendingToken] = useState("");

  useEffect(() => {
    if (availableOptions.length === 0) {
      setPendingToken("");
      return;
    }
    if (!availableOptions.some((option) => option.token === pendingToken)) {
      setPendingToken(availableOptions[0].token);
    }
  }, [availableOptions, pendingToken]);

  if (normalizedOptions.length === 0) {
    return <span className="main-settings-chip-error">Join a Verse to configure this.</span>;
  }

  // ── Single select (Default Verse) ──
  if (!multiple) {
    return (
      <select
        className="main-settings-select"
        aria-label={ariaLabel}
        value={selected[0] || ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">{emptyLabel}</option>
        {normalizedOptions.map((option) => (
          <option key={option.token} value={option.token}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  // ── Multi select (pinned / favourites) ──
  const addPending = () => {
    if (!pendingToken || selectedSet.has(pendingToken)) return;
    onChange([...selected, pendingToken]);
  };

  const removeToken = (token) => {
    onChange(selected.filter((entry) => entry !== token));
  };

  return (
    <div className="main-settings-verse-multi">
      <div className="main-settings-verse-picker">
        <select
          className="main-settings-select"
          aria-label={ariaLabel ? `Add to ${ariaLabel}` : undefined}
          value={pendingToken}
          disabled={disabled || availableOptions.length === 0}
          onChange={(event) => setPendingToken(event.target.value)}
        >
          {availableOptions.map((option) => (
            <option key={option.token} value={option.token}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="main-settings-verse-picker-btn"
          disabled={disabled || !pendingToken}
          onClick={addPending}
        >
          <Plus size={13} />
          <span>Add</span>
        </button>
      </div>

      <div className="main-settings-chips">
        {selected.map((token) => {
          const option = optionByToken.get(token);
          return (
            <span key={token} className="main-settings-chip">
              <span>{option?.label || "Unavailable Verse"}</span>
              <button
                type="button"
                aria-label={`Remove ${option?.label || "verse"}`}
                disabled={disabled}
                onClick={() => removeToken(token)}
              >
                <X size={12} />
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}

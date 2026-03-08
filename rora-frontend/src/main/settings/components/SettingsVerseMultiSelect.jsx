import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";

function normalizeOptions(options) {
  return (Array.isArray(options) ? options : [])
    .map((option) => ({
      value: String(option?.value || "").trim().toLowerCase(),
      label: String(option?.label || option?.value || "").trim(),
    }))
    .filter((option) => option.value && option.label);
}

export default function SettingsVerseMultiSelect({
  values,
  options,
  disabled = false,
  onChange,
}) {
  const normalizedOptions = useMemo(() => normalizeOptions(options), [options]);
  const selectedValues = Array.isArray(values) ? values : [];

  const selectedSet = useMemo(
    () => new Set(selectedValues.map((value) => String(value || "").trim().toLowerCase()).filter(Boolean)),
    [selectedValues]
  );

  const availableOptions = useMemo(
    () => normalizedOptions.filter((option) => !selectedSet.has(option.value)),
    [normalizedOptions, selectedSet]
  );

  const labelMap = useMemo(
    () => new Map(normalizedOptions.map((option) => [option.value, option.label])),
    [normalizedOptions]
  );

  const [pendingValue, setPendingValue] = useState("");

  useEffect(() => {
    if (availableOptions.length === 0) {
      setPendingValue("");
      return;
    }
    const hasSelected = availableOptions.some((option) => option.value === pendingValue);
    if (!hasSelected) {
      setPendingValue(availableOptions[0].value);
    }
  }, [availableOptions, pendingValue]);

  const addValue = () => {
    const next = String(pendingValue || "").trim().toLowerCase();
    if (disabled || !next || selectedSet.has(next)) return;
    onChange([...selectedValues, next]);
  };

  const removeValue = (value) => {
    const token = String(value || "").trim().toLowerCase();
    if (disabled || !token) return;
    onChange(selectedValues.filter((entry) => String(entry || "").trim().toLowerCase() !== token));
  };

  return (
    <div className="main-settings-verse-multi">
      <div className="main-settings-verse-picker">
        <select
          className="main-settings-select"
          value={pendingValue}
          disabled={disabled || availableOptions.length === 0}
          onChange={(event) => setPendingValue(event.target.value)}
        >
          {availableOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="main-settings-verse-picker-btn"
          disabled={disabled || !pendingValue}
          onClick={addValue}
        >
          <Plus size={13} />
          <span>Add</span>
        </button>
      </div>

      <div className="main-settings-chips">
        {selectedValues.map((value) => {
          const key = String(value || "").trim().toLowerCase();
          if (!key) return null;
          return (
            <span key={key} className="main-settings-chip">
              <span>{labelMap.get(key) || key}</span>
              <button
                type="button"
                aria-label={`Remove ${key}`}
                disabled={disabled}
                onClick={() => removeValue(key)}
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

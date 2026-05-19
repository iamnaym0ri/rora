// Channel Hub account links editor — repeating `{ label, url }` rows,
// capped at `policy.caps.links.max` (default 6). Replaces the MVP
// `Label | URL` textarea so users don't have to learn a delimiter
// format. Validation is light client-side (the server's schema is the
// authoritative gate); we just enforce caps + drop empty rows on save.

import { useId } from "react";

export default function LinksEditor({ value, onChange, caps, disabled = false }) {
  const list = Array.isArray(value) ? value : [];
  const max      = Number(caps?.max)      || 6;
  const labelMax = Number(caps?.labelMax) || 60;
  const urlMax   = Number(caps?.urlMax)   || 300;
  const formId   = useId();

  const update = (index, field, raw) => {
    if (disabled) return;
    const next = list.map((entry, idx) => {
      if (idx !== index) return entry;
      const trimmed = String(raw || "");
      if (field === "label") return { ...entry, label: trimmed.slice(0, labelMax) };
      if (field === "url")   return { ...entry, url:   trimmed.slice(0, urlMax) };
      return entry;
    });
    onChange?.(next);
  };

  const addRow = () => {
    if (disabled || list.length >= max) return;
    onChange?.([...list, { label: "", url: "" }]);
  };

  const removeRow = (index) => {
    if (disabled) return;
    onChange?.(list.filter((_, idx) => idx !== index));
  };

  return (
    <div className="v-ch-account-links-editor" data-disabled={disabled ? "true" : "false"}>
      {list.length === 0 ? (
        <div className="v-ch-account-links-editor-empty">No links yet.</div>
      ) : null}
      {list.map((entry, index) => (
        <div className="v-ch-account-links-editor-row" key={`${formId}-${index}`}>
          <input
            className="v-sheet-input"
            type="text"
            placeholder="Label (optional)"
            maxLength={labelMax}
            value={entry?.label || ""}
            onChange={(e) => update(index, "label", e.target.value)}
            disabled={disabled}
          />
          <input
            className="v-sheet-input"
            type="url"
            placeholder="https://example.com"
            maxLength={urlMax}
            value={entry?.url || ""}
            onChange={(e) => update(index, "url", e.target.value)}
            disabled={disabled}
          />
          <button
            type="button"
            className="v-sheet-btn ghost v-ch-account-links-editor-remove"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => removeRow(index)}
            disabled={disabled}
          >
            ✕
          </button>
        </div>
      ))}
      <div className="v-ch-account-links-editor-foot">
        <button
          type="button"
          className="v-sheet-btn secondary"
          onClick={addRow}
          disabled={disabled || list.length >= max}
        >
          Add link
        </button>
        <span className="v-ch-account-links-editor-count">
          {list.length} / {max}
        </span>
      </div>
    </div>
  );
}

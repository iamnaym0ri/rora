import { X, Save, RotateCcw } from "lucide-react";
import NativeFileInput from "../../../../platform/NativeFileInput.jsx";
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// Channel Hub Profile Overlay — the editor.
//
// PURE presentation. Every control is a labelled, keyboard-operable input.
// There is no drag-only surface anywhere: the angle dial, the focal pad and the
// stop positions each pair their pointer affordance with a real numeric field,
// and the contrast verdict is TEXT, never a colour cue.
//
// Errors are programmatically associated with their input (`aria-describedby`
// + `aria-invalid`) and carry a non-colour marker.

import { useCallback, useId, useMemo, useRef, useState } from "react";

import { BOUNDS, EDITABLE_FIELD } from "./profileContract.js";
import {
  CANVAS_SWATCHES,
  PAINT_ANGLE_LIMITS,
  PAINT_STOP_LIMITS,
  convertPaintTo,
  defaultPaintFor,
  gateCanvasPaint,
} from "./profilePaintClient.js";

// ── Field frame ────────────────────────────────────────────────────────────

export function EditField({ label, hint, error, count, children }) {
  const id = useId();
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="chpe-field" data-invalid={error ? "true" : "false"}>
      <label className="chpe-label" htmlFor={id}>
        {label}
        {count ? <span className="chpe-count" data-over={count.over ? "true" : "false"}>{count.text}</span> : null}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {hint ? <p className="chpe-hint" id={`${id}-hint`}>{hint}</p> : null}
      {error ? (
        // The "!" is the non-colour marker: the error is legible without hue.
        <p className="chpe-error" id={`${id}-err`}>
          <span aria-hidden="true">!</span> {error}
        </p>
      ) : null}
    </div>
  );
}

// ── Identity group ─────────────────────────────────────────────────────────

export function ProfileMediaControl({ label, kind, value, error, busy, disabled, onSelect, onRemove, onFocalChange }) {
  const inputRef = useRef(null);
  const has = value?.availability === "available" && value.src;
  const focal = value?.focalPoint || null;

  return (
    <div className="chpe-media" data-kind={kind}>
      <div className="chpe-media-head">
        <span className="chpe-label">{label}</span>
        {has ? <span className="chpe-tag">SET</span> : <span className="chpe-tag">NONE</span>}
      </div>

      <div className="chpe-media-preview" data-kind={kind}>
        {has ? (
          <ProtectedImage
            src={value.src}
            alt=""
            style={focal ? { objectPosition: `${focal.x * 100}% ${focal.y * 100}%` } : undefined}
          />
        ) : (
          <span className="chpe-media-empty" aria-hidden="true" />
        )}
        {busy ? <span className="chpe-media-busy">Uploading…</span> : null}
      </div>

      <NativeFileInput
        ref={inputRef}
        type="file"
        accept="image/*"
        className="chp-sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onSelect(file);
        }}
      />

      <div className="chpe-media-actions">
        <button
          type="button"
          className="chp-btn"
          data-severity="neutral"
          disabled={disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          {has ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
        </button>
        {has ? (
          <button
            type="button"
            className="chp-btn"
            data-severity="neutral"
            disabled={disabled || busy}
            onClick={onRemove}
          >
            Remove
          </button>
        ) : null}
      </div>

      {/* Reframing is numeric AND keyboard-operable — never drag-only. The UI
          cannot author a point outside 0–1, and a value that somehow arrived
          out of range is rejected by the server rather than clamped. */}
      {has ? (
        <div className="chpe-focal">
          <span className="chpe-sublabel">Focus point</span>
          <div className="chpe-focal-fields">
            {["x", "y"].map((axis) => (
              <label key={axis} className="chpe-num">
                <span>{axis.toUpperCase()}</span>
                <input
                  type="number"
                  min="0"
                  max="1"
                  step="0.05"
                  value={focal ? focal[axis] : 0.5}
                  disabled={disabled || busy}
                  onChange={(event) => {
                    const raw = Number(event.target.value);
                    if (!Number.isFinite(raw)) return;
                    const clamped = Math.min(1, Math.max(0, raw));
                    onFocalChange({ ...(focal || { x: 0.5, y: 0.5 }), [axis]: clamped });
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {error ? <p className="chpe-error"><span aria-hidden="true">!</span> {error}</p> : null}
    </div>
  );
}

export function IdentityGroup({ view, draft, errors, disabled, media, onField, onMedia }) {
  const name = draft.displayName;
  return (
    <div className="chpe-group">
      {view.viewer.editableFields.includes(EDITABLE_FIELD.DISPLAY_NAME) ? (
        <EditField
          label="Display name"
          error={errors[EDITABLE_FIELD.DISPLAY_NAME]}
          count={{ text: `${name.length}/${BOUNDS.displayName.max}`, over: name.length > BOUNDS.displayName.max }}
        >
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              className="chpe-input"
              type="text"
              value={name}
              disabled={disabled}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onChange={(event) => onField(EDITABLE_FIELD.DISPLAY_NAME, event.target.value)}
            />
          )}
        </EditField>
      ) : null}

      {/* The identifier is server-owned and never editable. It is SHOWN,
          locked, so the member can see it rather than wondering where it went. */}
      {view.identity.publicIdentifier ? (
        <div className="chpe-field">
          <span className="chpe-label">Identifier <span className="chpe-tag">LOCKED</span></span>
          <p className="chpe-locked">{view.identity.publicIdentifier}</p>
          <p className="chpe-hint">Your identifier is issued by Rora and can&apos;t be changed.</p>
        </div>
      ) : null}

      {view.viewer.editableFields.includes(EDITABLE_FIELD.AVATAR) ? (
        <ProfileMediaControl
          label="Profile picture"
          kind="avatar"
          value={draft.avatar}
          error={errors[EDITABLE_FIELD.AVATAR] || media.avatar?.error}
          busy={media.avatar?.busy}
          disabled={disabled}
          onSelect={(file) => onMedia(EDITABLE_FIELD.AVATAR, file)}
          onRemove={() => onField(EDITABLE_FIELD.AVATAR, { availability: "absent" })}
          onFocalChange={(focalPoint) => onField(EDITABLE_FIELD.AVATAR, { ...draft.avatar, focalPoint })}
        />
      ) : null}

      {view.viewer.editableFields.includes(EDITABLE_FIELD.BANNER) ? (
        <ProfileMediaControl
          label="Banner"
          kind="banner"
          value={draft.banner}
          error={errors[EDITABLE_FIELD.BANNER] || media.banner?.error}
          busy={media.banner?.busy}
          disabled={disabled}
          onSelect={(file) => onMedia(EDITABLE_FIELD.BANNER, file)}
          onRemove={() => onField(EDITABLE_FIELD.BANNER, { availability: "absent" })}
          onFocalChange={(focalPoint) => onField(EDITABLE_FIELD.BANNER, { ...draft.banner, focalPoint })}
        />
      ) : null}
    </div>
  );
}

// ── About group ────────────────────────────────────────────────────────────

export function AboutGroup({ draft, errors, disabled, onField }) {
  const bio = draft.bio || "";
  return (
    <div className="chpe-group">
      <EditField
        label="Biography"
        error={errors[EDITABLE_FIELD.BIO]}
        count={{ text: `${bio.length}/${BOUNDS.bio.max}`, over: bio.length > BOUNDS.bio.max }}
      >
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id}
            className="chpe-textarea"
            rows={6}
            value={bio}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => onField(EDITABLE_FIELD.BIO, event.target.value)}
          />
        )}
      </EditField>
    </div>
  );
}

// ── Music group ────────────────────────────────────────────────────────────

function ListEditor({ label, entries, cap, each, disabled, onChange }) {
  const add = () => onChange([...entries, ""]);
  const update = (index, value) => onChange(entries.map((entry, i) => (i === index ? value : entry)));
  const remove = (index) => onChange(entries.filter((_, i) => i !== index));

  return (
    <div className="chpe-list">
      <span className="chpe-sublabel">{label} <span className="chpe-count">{entries.length}/{cap}</span></span>
      {entries.map((entry, index) => (
        <div className="chpe-list-row" key={index}>
          <span className="chpe-ordinal">{String(index + 1).padStart(2, "0")}</span>
          <input
            className="chpe-input"
            type="text"
            value={entry}
            maxLength={each + 20}
            disabled={disabled}
            aria-label={`${label} ${index + 1}`}
            onChange={(event) => update(index, event.target.value)}
          />
          <button
            type="button"
            className="chp-btn"
            data-severity="neutral"
            disabled={disabled}
            onClick={() => remove(index)}
          >
            <span className="chp-sr">Remove {label} {index + 1}</span>
            <span aria-hidden="true">−</span>
          </button>
        </div>
      ))}
      <button
        type="button"
        className="chp-btn"
        data-severity="neutral"
        disabled={disabled || entries.length >= cap}
        onClick={add}
      >
        Add {label.toLowerCase().replace(/s$/, "")}
      </button>
    </div>
  );
}

export function MusicGroup({ draft, errors, disabled, onField }) {
  const music = draft.music;
  const patch = (next) => onField(EDITABLE_FIELD.MUSIC, next);
  const note = music?.note || "";
  const artists = music?.favoriteArtists || [];
  const genres = music?.favoriteGenres || [];

  if (!music) {
    // One calm optional prompt, inside the editor only. Never an empty box on
    // the profile, and never a nag aimed at another viewer.
    return (
      <div className="chpe-group">
        <p className="chpe-prompt">
          Add a short note about what you listen to, plus a few artists and genres. Entirely optional.
        </p>
        <button
          type="button"
          className="chp-btn"
          data-severity="neutral"
          disabled={disabled}
          onClick={() => patch({ note: "", favoriteArtists: [], favoriteGenres: [] })}
        >
          Add this section
        </button>
      </div>
    );
  }

  return (
    <div className="chpe-group">
      <EditField
        label="Listening note"
        error={errors[EDITABLE_FIELD.MUSIC]}
        count={{ text: `${note.length}/${BOUNDS.musicNote.max}`, over: note.length > BOUNDS.musicNote.max }}
      >
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="chpe-input"
            type="text"
            value={note}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => patch({ ...music, note: event.target.value })}
          />
        )}
      </EditField>

      <ListEditor
        label="Artists"
        entries={artists}
        cap={BOUNDS.musicArtists.count}
        each={BOUNDS.musicArtists.each}
        disabled={disabled}
        onChange={(favoriteArtists) => patch({ ...music, favoriteArtists })}
      />

      <ListEditor
        label="Genres"
        entries={genres}
        cap={BOUNDS.musicGenres.count}
        each={BOUNDS.musicGenres.each}
        disabled={disabled}
        onChange={(favoriteGenres) => patch({ ...music, favoriteGenres })}
      />

      {/* `null` is the ONE documented removal representation, and this button
          is exactly that. */}
      <button
        type="button"
        className="chp-btn"
        data-severity="neutral"
        disabled={disabled}
        onClick={() => patch(null)}
      >
        Remove this section
      </button>
    </div>
  );
}

// ── Canvas group ───────────────────────────────────────────────────────────

const KINDS = [
  { mode: "solid", label: "Solid" },
  { mode: "linear_gradient", label: "Gradient" },
  { mode: "radial_gradient", label: "Radial" },
];

function ColorRow({ label, value, disabled, onChange }) {
  const id = useId();
  return (
    <div className="chpe-color-row">
      <label className="chpe-sublabel" htmlFor={id}>{label}</label>
      <div className="chpe-swatches" role="group" aria-label={`${label} presets`}>
        {CANVAS_SWATCHES.map((swatch) => (
          <button
            key={swatch.key}
            type="button"
            className="chpe-swatch"
            style={{ background: swatch.color }}
            data-active={value?.toUpperCase() === swatch.color ? "true" : "false"}
            disabled={disabled}
            onClick={() => onChange(swatch.color)}
          >
            <span className="chp-sr">{swatch.label}</span>
          </button>
        ))}
      </div>
      {/* An exact value field in the ONE sanctioned format — never a free
          colour wheel, which could author something the format can't express. */}
      <input
        id={id}
        className="chpe-input chpe-hex"
        type="text"
        value={value || ""}
        maxLength={7}
        spellCheck={false}
        disabled={disabled}
        aria-label={`${label} hex value`}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
      />
    </div>
  );
}

export function CanvasGroup({ draft, disabled, onField }) {
  const paint = draft.canvas;
  const [verdict, setVerdict] = useState(() => (paint ? gateCanvasPaint(paint) : null));

  // Every change runs the SAME gate the server will run, so a paint can never
  // be previewed that could not be saved. A failing paint is not applied.
  const apply = useCallback((next) => {
    const gated = gateCanvasPaint(next);
    setVerdict(gated);
    if (gated.ok) onField(EDITABLE_FIELD.CANVAS, gated.value);
  }, [onField]);

  const setStop = (index, patch) => {
    const stops = paint.stops.map((stop, i) => (i === index ? { ...stop, ...patch } : stop));
    apply({ ...paint, stops });
  };

  if (!paint) {
    return (
      <div className="chpe-group">
        <p className="chpe-prompt">
          Your profile currently uses the Verse&apos;s own background. You can paint your own instead.
        </p>
        <button
          type="button"
          className="chp-btn"
          data-severity="neutral"
          disabled={disabled}
          onClick={() => apply(defaultPaintFor("linear_gradient"))}
        >
          Paint my canvas
        </button>
      </div>
    );
  }

  return (
    <div className="chpe-group">
      <div className="chpe-segment" role="group" aria-label="Background kind">
        {KINDS.map((kind) => (
          <button
            key={kind.mode}
            type="button"
            className="chpe-segment-btn"
            data-active={paint.mode === kind.mode ? "true" : "false"}
            disabled={disabled}
            onClick={() => apply(convertPaintTo(kind.mode, paint))}
          >
            {kind.label}
          </button>
        ))}
      </div>

      {paint.mode === "solid" ? (
        <ColorRow label="Colour" value={paint.color} disabled={disabled} onChange={(color) => apply({ ...paint, color })} />
      ) : null}

      {paint.mode === "linear_gradient" ? (
        <div className="chpe-field">
          <label className="chpe-sublabel" htmlFor="chpe-angle">Angle</label>
          <div className="chpe-angle">
            <input
              id="chpe-angle"
              className="chpe-range"
              type="range"
              min={PAINT_ANGLE_LIMITS.min}
              max={PAINT_ANGLE_LIMITS.max}
              step="1"
              value={paint.angle}
              disabled={disabled}
              onChange={(event) => apply({ ...paint, angle: Number(event.target.value) })}
            />
            {/* The numeric field is the non-drag alternative and is bounded to
                0–360, so the UI cannot author 361 or −1. */}
            <input
              className="chpe-input chpe-num-input"
              type="number"
              min={PAINT_ANGLE_LIMITS.min}
              max={PAINT_ANGLE_LIMITS.max}
              step="1"
              value={paint.angle}
              disabled={disabled}
              aria-label="Angle in degrees"
              onChange={(event) => {
                const raw = Number(event.target.value);
                if (!Number.isInteger(raw)) return;
                // 360 canonicalises to 0 — the only angle canonicalization.
                const bounded = Math.min(PAINT_ANGLE_LIMITS.max, Math.max(PAINT_ANGLE_LIMITS.min, raw));
                apply({ ...paint, angle: bounded === 360 ? 0 : bounded });
              }}
            />
            <span className="chpe-unit">deg</span>
          </div>
        </div>
      ) : null}

      {paint.mode === "radial_gradient" ? (
        <>
          <div className="chpe-segment" role="group" aria-label="Radial shape">
            {["ellipse", "circle"].map((shape) => (
              <button
                key={shape}
                type="button"
                className="chpe-segment-btn"
                data-active={paint.shape === shape ? "true" : "false"}
                disabled={disabled}
                onClick={() => apply({ ...paint, shape })}
              >
                {shape === "ellipse" ? "Ellipse" : "Circle"}
              </button>
            ))}
          </div>
          <div className="chpe-field">
            <span className="chpe-sublabel">Focus point</span>
            <div className="chpe-focal-fields">
              {["x", "y"].map((axis) => (
                <label key={axis} className="chpe-num">
                  <span>{axis.toUpperCase()}</span>
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    value={paint.focalPoint[axis]}
                    disabled={disabled}
                    onChange={(event) => {
                      const raw = Number(event.target.value);
                      if (!Number.isFinite(raw)) return;
                      apply({
                        ...paint,
                        focalPoint: { ...paint.focalPoint, [axis]: Math.min(1, Math.max(0, raw)) },
                      });
                    }}
                  />
                </label>
              ))}
            </div>
          </div>
        </>
      ) : null}

      {paint.mode !== "solid" ? (
        <div className="chpe-stops">
          <span className="chpe-sublabel">
            Colour stops <span className="chpe-count">{paint.stops.length}/{PAINT_STOP_LIMITS.max}</span>
          </span>
          {paint.stops.map((stop, index) => (
            <div className="chpe-stop" key={index}>
              <ColorRow
                label={`Stop ${index + 1}`}
                value={stop.color}
                disabled={disabled}
                onChange={(color) => setStop(index, { color })}
              />
              <div className="chpe-stop-pos">
                <input
                  className="chpe-range"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={stop.position}
                  disabled={disabled}
                  aria-label={`Stop ${index + 1} position`}
                  onChange={(event) => setStop(index, { position: Number(event.target.value) })}
                />
                <input
                  className="chpe-input chpe-num-input"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  value={stop.position}
                  disabled={disabled}
                  aria-label={`Stop ${index + 1} position value`}
                  onChange={(event) => {
                    const raw = Number(event.target.value);
                    if (!Number.isFinite(raw)) return;
                    setStop(index, { position: Math.min(1, Math.max(0, raw)) });
                  }}
                />
                <button
                  type="button"
                  className="chp-btn"
                  data-severity="neutral"
                  // Removal is disabled at two, addition at five.
                  disabled={disabled || paint.stops.length <= PAINT_STOP_LIMITS.min}
                  onClick={() => apply({ ...paint, stops: paint.stops.filter((_, i) => i !== index) })}
                >
                  <span className="chp-sr">Remove stop {index + 1}</span>
                  <span aria-hidden="true">−</span>
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="chp-btn"
            data-severity="neutral"
            disabled={disabled || paint.stops.length >= PAINT_STOP_LIMITS.max}
            onClick={() => {
              const last = paint.stops[paint.stops.length - 1];
              const prev = paint.stops[paint.stops.length - 2];
              // A new stop lands between the last two so positions stay
              // strictly ascending without any re-sorting mid-interaction.
              const position = Math.min(1, (last.position + (prev ? prev.position : 0)) / 2 + 0.01);
              const stops = [...paint.stops];
              stops.splice(stops.length - 1, 0, { position, color: last.color });
              apply({ ...paint, stops });
            }}
          >
            Add stop
          </button>
        </div>
      ) : null}

      {/* The contrast verdict is TEXT. It never relies on colour to say what
          happened, and a failing verdict offers no way through. */}
      <div className="chpe-verdict" data-ok={verdict?.ok ? "true" : "false"} role="status">
        <span className="chpe-verdict-word">{verdict?.ok ? "READABLE" : "TOO LIGHT"}</span>
        <span className="chpe-verdict-text">
          {verdict?.ok
            ? `Body text clears ${verdict.ratios.body}:1 across the whole background.`
            : (verdict?.message || "That background isn't valid.")}
        </span>
      </div>

      <button
        type="button"
        className="chp-btn"
        data-severity="neutral"
        disabled={disabled}
        onClick={() => { setVerdict(null); onField(EDITABLE_FIELD.CANVAS, null); }}
      >
        Reset to inherited
      </button>
    </div>
  );
}

// ── Save bar ───────────────────────────────────────────────────────────────

export function ProfileSaveBar({ dirtyCount, canSave, saving, saveError, onReset, onCancel, onSave }) {
  return (
    <div className="chpe-savebar">
      <p className="chpe-savebar-status" role="status">
        <span className="chpe-savebar-word">{dirtyCount > 0 ? "EDITED" : "NO CHANGES"}</span>
        {dirtyCount > 0 ? (
          <span className="chpe-savebar-count">
            {dirtyCount} change{dirtyCount === 1 ? "" : "s"}
          </span>
        ) : null}
        {saveError ? <span className="chpe-savebar-error"><span aria-hidden="true">!</span> {saveError.message}</span> : null}
      </p>
      <div className="chpe-savebar-actions">
        <button type="button" className="chp-btn chp-utility" aria-label="Reset all" data-severity="neutral" disabled={saving || dirtyCount === 0} onClick={onReset}>
          <RotateCcw size={20} aria-hidden="true" />
        </button>
        <button type="button" className="chp-btn chp-utility" aria-label="Cancel editing" data-severity="neutral" disabled={saving} onClick={onCancel}>
          <X size={20} aria-hidden="true" />
        </button>
        <button type="button" className="chp-btn chp-utility" aria-label={saving ? "Saving profile" : "Save profile"} data-severity="primary" disabled={!canSave} aria-busy={saving || undefined} onClick={onSave}>
          <Save size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ── Discard confirmation ───────────────────────────────────────────────────

/** Unsaved changes are ALWAYS confirmed before discard, and the confirmation
 *  names exactly what would be lost. */
export function DiscardConfirm({ groups, onDiscard, onKeep }) {
  const titleId = useId();
  const names = useMemo(() => groups.join(", "), [groups]);
  return (
    <div className="chp-confirm" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <h3 className="chp-confirm-title" id={titleId}>Discard your changes?</h3>
      <p className="chp-confirm-body">
        You have unsaved edits in <strong>{names}</strong>. Closing now loses them.
      </p>
      <div className="chp-confirm-actions">
        <button type="button" className="chp-btn" data-severity="neutral" onClick={onKeep} autoFocus>
          Keep editing
        </button>
        <button type="button" className="chp-btn" data-severity="destructive" onClick={onDiscard}>
          Discard changes
        </button>
      </div>
    </div>
  );
}

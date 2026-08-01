// Variant Layer — Design Studio DS-R3 — preview canvas and toolbar.
//
// A specimen bench, not an editable canvas. Nothing on the specimen is
// interactive, so nothing pretends to be: editing lives in the inspector. The
// frame and state pickers are generated from the preview definition's declared
// envelope, so a preview that declares new states gets them by declaration.

import { useEffect, useRef, useState } from "react";

import { RegistryPreviewBoundary } from "./RegistryPreviewBoundary.jsx";

// Specimens render at natural scale. FIT only ever shrinks: a card is not made
// bigger to fill the bench, because that would misrepresent the design — it is
// only scaled down when the bench is genuinely too small to show it whole.
function BenchFit({ children }) {
  const benchRef = useRef(null);
  const contentRef = useRef(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const bench = benchRef.current;
    const content = contentRef.current;
    if (!bench || !content || typeof ResizeObserver === "undefined") return undefined;
    // `offsetWidth`/`offsetHeight` are layout sizes and ignore the transform, so
    // the measurement never feeds back into itself the way a bounding rect would.
    const measure = () => {
      const width = content.offsetWidth;
      const height = content.offsetHeight;
      const availableWidth = bench.clientWidth - 4;
      const availableHeight = bench.clientHeight - 4;
      if (width <= 0 || height <= 0 || availableWidth <= 0 || availableHeight <= 0) return;
      const next = Math.min(1, availableWidth / width, availableHeight / height);
      const rounded = Math.max(0.45, Math.floor(next * 100) / 100);
      setScale((current) => (Math.abs(current - rounded) > 0.005 ? rounded : current));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(bench);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
  }, []);

  return (
    <div className="st-benchfit" ref={benchRef}>
      <div
        className="st-benchfit-in"
        ref={contentRef}
        style={scale < 1 ? { transform: `scale(${scale})` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

const FRAME_LABELS = Object.freeze({
  desktop_1440: "DESKTOP",
  desktop_1280: "DESKTOP·S",
  tablet_1024: "TABLET·L",
  tablet_768: "TABLET",
  phone_390: "PHONE",
  phone_320: "PHONE·S",
  zoom_200: "ZOOM 200%",
  desktop: "DESKTOP",
  tablet: "TABLET",
  phone: "PHONE",
});

// The bench offers the frames the preview declares, narrowed to the handful a
// person actually compares. Everything declared stays reachable in the harness.
const FRAME_PRIORITY = ["desktop_1440", "tablet_768", "phone_390", "phone_320", "desktop", "phone"];

function pickFrames(definition) {
  if (!definition) return [];
  const declared = definition.supportedFrames || [];
  const chosen = FRAME_PRIORITY.filter((frame) => declared.includes(frame));
  return chosen.length > 0 ? chosen : declared.slice(0, 4);
}

const STATE_PRIORITY = [
  "default",
  "selected",
  "unread",
  "dense",
  "private",
  "empty",
  "postingDisabled",
];

function pickStates(definition) {
  if (!definition) return [];
  const declared = definition.supportedStates || [];
  const chosen = STATE_PRIORITY.filter((state) => declared.includes(state));
  return chosen.length > 0 ? chosen : declared.slice(0, 4);
}

function SegmentedPicker({ label, value, options, onChange, formatter }) {
  if (options.length < 2) return null;
  return (
    <span className="st-seg" role="radiogroup" aria-label={label}>
      <span className="st-segl">{label.toUpperCase()}</span>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          className={option === value ? "on" : ""}
          onClick={() => onChange(option)}
        >
          {formatter(option)}
        </button>
      ))}
    </span>
  );
}

export function PreviewCanvas({
  previewKey,
  previewDefinition,
  previewRegistry,
  contract,
  recipeKey,
  surfaceKey,
  frame,
  state,
  onFrameChange,
  onStateChange,
  compare,
  viewModel,
  baseViewModel,
  draftLabel,
  targetLabel,
  phone = false,
  onLoaderInvoked,
  truthLabel = "FIXTURE PREVIEW · LOCAL ONLY · NOTHING IS SAVED",
}) {
  const frames = pickFrames(previewDefinition);
  const states = pickStates(previewDefinition);
  const preview = (model, key) => (
    <RegistryPreviewBoundary
      key={key}
      previewKey={previewKey}
      previewRegistry={previewRegistry}
      recipeKey={recipeKey}
      surfaceKey={surfaceKey}
      contract={contract}
      viewModel={model}
      onLoaderInvoked={onLoaderInvoked}
    />
  );

  return (
    <section className="st-canvas" aria-label="Preview" data-preview-key={previewKey}>
      <div className="st-ptools">
        <SegmentedPicker
          label="Frame"
          value={frame}
          options={frames}
          onChange={onFrameChange}
          formatter={(option) => FRAME_LABELS[option] || option.toUpperCase()}
        />
        <SegmentedPicker
          label="State"
          value={state}
          options={states}
          onChange={onStateChange}
          formatter={(option) => option.replace(/([a-z])([A-Z])/g, "$1 $2").toUpperCase()}
        />
      </div>
      <div className={`st-bench frame-${frame}`}>
        <BenchFit>
        {compare ? (
          <div className="st-benchrow">
            <div className="st-spec">
              <span className="st-speclab">RECIPE BASE · REFERENCE</span>
              {preview(baseViewModel, "base")}
            </div>
            <div className="st-spec">
              <span className="st-speclab hot">YOUR PREVIEW · {draftLabel.toUpperCase()}</span>
              {preview(viewModel, "draft")}
            </div>
          </div>
        ) : (
          <div className="st-spec">
            <span className="st-speclab hot">{draftLabel.toUpperCase()}</span>
            {preview(viewModel, "draft")}
          </div>
        )}
        </BenchFit>
      </div>
      <div className="st-tagrow">
        <span className="st-fixtag">
          <i aria-hidden="true" />
          {phone ? truthLabel.replace("PREVIEW · ", "") : truthLabel}
        </span>
        {targetLabel && (
          <span className="st-scopechip" title={targetLabel}>
            PREVIEWING: {targetLabel.toUpperCase()}
          </span>
        )}
      </div>
    </section>
  );
}

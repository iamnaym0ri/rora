// Variant Layer — Design Studio — preview stage.
//
// A specimen bench, not an editable canvas. Nothing on the specimen is
// interactive, so nothing pretends to be: editing lives in the inspector.
//
// Frame and state navigation is an EXACT projection of the preview definition's
// declared envelope, presented as two grouped popovers. The segmented chip rows
// this replaces could only show as many options as fitted on one line, which is
// how a seven-frame, twenty-state envelope came to be displayed as four and
// seven. A popover has room for all of them, so nothing has to be narrowed and
// nothing is hard-coded — a preview that declares three frames renders three.

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  declaredPreviewFrames,
  declaredPreviewStates,
} from "./core/previewNavigation.mjs";
import { RegistryPreviewBoundary } from "./RegistryPreviewBoundary.jsx";
import { PopoverGroup, PopoverOption, StudioPopover } from "./StudioPopover.jsx";

// Presentation-only grouping. Every key that matches nothing falls through to
// "Other", so an unrecognised frame or state is still listed and still
// selectable: the grouping can never become a filter.
const FRAME_GROUPS = Object.freeze([
  ["Desktop", /^desktop/],
  ["Tablet", /^tablet/],
  ["Phone", /^phone/],
  ["Zoom", /^zoom/],
]);

const STATE_GROUPS = Object.freeze([
  ["Reading", ["default", "selected", "unread", "focus"]],
  ["Density & policy", ["dense", "private", "postingDisabled"]],
  ["Data", ["empty", "loading", "stale"]],
  ["Islands", ["people", "material", "reference"]],
  ["Member profile", ["profile", "profileEdit", "profileUnavailable"]],
  ["System", ["offline", "error", "denied", "unsupported"]],
]);

const OTHER_GROUP = "Other";

function titleCase(token) {
  const spaced = token.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function frameLabelOf(frameKey) {
  const [head, ...rest] = String(frameKey).split("_");
  if (!rest.length) return titleCase(head);
  if (head === "zoom") return `Zoom ${rest.join(" ")}%`;
  return `${titleCase(head)} ${rest.join(" ")}`;
}

export function stateLabelOf(stateKey) {
  return titleCase(String(stateKey));
}

function groupFrames(frames) {
  const buckets = new Map(FRAME_GROUPS.map(([name]) => [name, []]));
  buckets.set(OTHER_GROUP, []);
  for (const frame of frames) {
    const match = FRAME_GROUPS.find(([, pattern]) => pattern.test(frame));
    buckets.get(match ? match[0] : OTHER_GROUP).push(frame);
  }
  return [...buckets].filter(([, list]) => list.length > 0);
}

function groupStates(states) {
  const remaining = new Set(states);
  const grouped = [];
  for (const [name, members] of STATE_GROUPS) {
    const list = members.filter((state) => remaining.has(state));
    list.forEach((state) => remaining.delete(state));
    if (list.length) grouped.push([name, list]);
  }
  // Anything the table does not know about is still offered, in declared order.
  const leftovers = states.filter((state) => remaining.has(state));
  if (leftovers.length) grouped.push([OTHER_GROUP, leftovers]);
  return grouped;
}

const ZOOM_STEPS = Object.freeze([
  ["fit", "Fit"],
  [0.5, "50%"],
  [0.75, "75%"],
  [1, "100%"],
  [1.5, "150%"],
]);

// FIT is uniform magnification in BOTH directions. A 332 × 112 channel card in a
// 700px bench is not more honest at 332px with 600px of empty bed around it than
// it is at 250%, as long as the toolbar states the true factor — and it always
// does. Nothing is ever stretched non-uniformly.
const MAX_FIT = 3;
const MIN_FIT = 0.28;

function useSpecimenFit(deps, zoom) {
  const benchRef = useRef(null);
  const contentRef = useRef(null);
  const [fit, setFit] = useState({ scale: 1, width: 0, height: 0, natural: null });

  useLayoutEffect(() => {
    const bench = benchRef.current;
    const content = contentRef.current;
    if (!bench || !content) return undefined;
    // `offsetWidth`/`offsetHeight` are layout sizes and ignore the transform, so
    // the measurement never feeds back into itself the way a bounding rect would.
    const measure = () => {
      const width = content.offsetWidth;
      const height = content.offsetHeight;
      const availableWidth = bench.clientWidth - 36;
      const availableHeight = bench.clientHeight - 52;
      if (width <= 0 || height <= 0 || availableWidth <= 0 || availableHeight <= 0) return;
      const natural = Math.min(MAX_FIT, availableWidth / width, availableHeight / height);
      const scale = zoom === "fit"
        ? Math.max(MIN_FIT, Math.floor(natural * 100) / 100)
        : zoom;
      setFit((current) => (Math.abs(current.scale - scale) < 0.005
        && current.width === Math.round(width * scale)
        ? current
        : {
          scale,
          width: Math.round(width * scale),
          height: Math.round(height * scale),
          natural: { width, height },
        }));
    };
    if (typeof ResizeObserver === "undefined") {
      measure();
      return undefined;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(bench);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, zoom]);

  return { benchRef, contentRef, ...fit };
}

function FramePicker({ frame, frames, onChange, classOfFrame }) {
  const groups = useMemo(() => groupFrames(frames), [frames]);
  if (frames.length === 0) return null;
  return (
    <StudioPopover label="Frame" title="Preview frame" value={frameLabelOf(frame)}>
      <div className="dsx-popnote" role="presentation">
        Declared by this preview · {frames.length}
      </div>
      {groups.map(([name, list]) => (
        <PopoverGroup key={name} title={name}>
          {list.map((key) => (
            <PopoverOption
              key={key}
              selected={key === frame}
              meta={classOfFrame ? classOfFrame(key) : undefined}
              onSelect={() => onChange(key)}
            >
              {frameLabelOf(key)}
            </PopoverOption>
          ))}
        </PopoverGroup>
      ))}
    </StudioPopover>
  );
}

function StatePicker({ state, states, onChange }) {
  const groups = useMemo(() => groupStates(states), [states]);
  if (states.length === 0) return null;
  return (
    <StudioPopover label="State" title="Preview state" value={stateLabelOf(state)}>
      <div className="dsx-popnote" role="presentation">
        Declared by this preview · {states.length}
      </div>
      {groups.map(([name, list]) => (
        <PopoverGroup key={name} title={name}>
          {list.map((key) => (
            <PopoverOption key={key} selected={key === state} onSelect={() => onChange(key)}>
              {stateLabelOf(key)}
            </PopoverOption>
          ))}
        </PopoverGroup>
      ))}
      <div className="dsx-popnote" role="presentation">
        A state the preview cannot render honestly renders an explicit
        “not supported” specimen rather than faking one.
      </div>
    </StudioPopover>
  );
}

export function PreviewStage({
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
  classOfFrame = null,
  compare,
  zoom,
  onZoomChange,
  viewModel,
  baseViewModel,
  draftLabel,
  specimenLabel,
  scopeLabel,
  short = false,
  onLoaderInvoked,
  truthLabel,
}) {
  const frames = declaredPreviewFrames(previewDefinition);
  const states = declaredPreviewStates(previewDefinition);
  const fit = useSpecimenFit(
    [previewKey, frame, state, compare, JSON.stringify(viewModel.surfaces)],
    zoom,
  );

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

  const percent = Math.round(fit.scale * 100);
  const naturalText = fit.natural
    ? `${Math.round(fit.natural.width)} × ${Math.round(fit.natural.height)} natural`
    : null;

  return (
    <section className="dsx-stage" aria-label="Preview" data-landmark="region: preview" data-preview-key={previewKey}>
      <div className="dsx-tools">
        <FramePicker
          frame={frame}
          frames={frames}
          onChange={onFrameChange}
          classOfFrame={classOfFrame}
        />
        <StatePicker state={state} states={states} onChange={onStateChange} />
        <StudioPopover
          label="View"
          title="Specimen zoom"
          value={zoom === "fit" ? `Fit ${percent}%` : `${percent}%`}
        >
          <PopoverGroup title="Specimen zoom">
            {ZOOM_STEPS.map(([value, label]) => (
              <PopoverOption
                key={String(value)}
                selected={value === zoom}
                onSelect={() => onZoomChange(value)}
              >
                {label}
              </PopoverOption>
            ))}
          </PopoverGroup>
          <div className="dsx-popnote" role="presentation">
            Zoom is uniform magnification only. The specimen’s own proportions
            never change, and the toolbar states the true factor.
          </div>
        </StudioPopover>
        <span className="dsx-hsp" />
        {!short && naturalText && (
          <span className="dsx-meta" data-specimen-natural>{naturalText}</span>
        )}
      </div>

      <div className="dsx-bench" ref={fit.benchRef}>
        {/* The plinth is sized by its content, not by the specimen: pinning it
            to the specimen's scaled width truncated the label row on narrow
            plates, where a 250px specimen made "Channel cards · specimen ·
            Recipe default" render as "RECI…". */}
        <div className="dsx-plinth">
          <div className="dsx-speclab">
            <span>{specimenLabel}</span>
            <span className="sep" />
            <span className="hot">{draftLabel}</span>
          </div>
          {/* The fit wrapper is taken OUT OF FLOW on purpose. In flow it would
              be bounded by the plinth, whose width comes from the measurement —
              so a specimen carrying `max-width:100%` would reflow to fit instead
              of scaling, and the bench would report a size the recipe never
              declared. Absolutely positioned, it sizes to its own max-content
              and the transform is the only thing that changes its scale. */}
          <div
            className="dsx-fitbox"
            style={fit.width ? { width: fit.width, height: fit.height } : undefined}
          >
            <div
              className="dsx-fitwrap"
              ref={fit.contentRef}
              style={fit.scale !== 1 ? { transform: `scale(${fit.scale})` } : undefined}
              data-specimen-scale={percent}
            >
            {compare ? (
              <div className="dsx-cmprow">
                <div className="dsx-cmpcell">
                  <div className="dsx-speclab">
                    <span>Recipe base · reference</span>
                  </div>
                  <div className="dsx-specbox">{preview(baseViewModel, "base")}</div>
                </div>
                <div className="dsx-cmpcell">
                  <div className="dsx-speclab">
                    <span className="hot">Your preview · {draftLabel}</span>
                  </div>
                  <div className="dsx-specbox hot">{preview(viewModel, "draft")}</div>
                </div>
              </div>
            ) : (
              <div className="dsx-specbox">{preview(viewModel, "draft")}</div>
            )}
            </div>
          </div>
        </div>
      </div>

      <div className="dsx-tag">
        <span className="dsx-truth">
          <i aria-hidden="true" />
          {truthLabel}
        </span>
        {scopeLabel && (
          <span className="dsx-scope" title={scopeLabel}>
            Previewing: <b>{scopeLabel}</b>
          </span>
        )}
      </div>
    </section>
  );
}

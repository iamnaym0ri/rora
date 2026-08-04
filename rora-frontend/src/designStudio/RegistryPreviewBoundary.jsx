// Variant Layer — Design Studio DS-R3 — registry preview boundary.
//
// The only path from a contract's `previewKey` to a rendered component. It does
// three jobs and refuses to do a fourth:
//   1. exact registry lookup and compatibility check — unknown or incompatible
//      keys become a calm explanation, never a guess and never another recipe's
//      preview;
//   2. explicit, lazy loader invocation through the literal loader map, with the
//      module's self-reported loader key verified against the definition;
//   3. containment — a preview that throws is caught here, so the drawer,
//      inspector and action bar keep working.

import { Component, useCallback, useEffect, useRef, useState } from "react";

import { StudioGlyphTile } from "./StudioIcons.jsx";

export const PREVIEW_STATUS = Object.freeze({
  LOADING: "loading",
  READY: "ready",
  UNSUPPORTED: "unsupported",
  MISSING_LOADER: "missingLoader",
  ERROR: "error",
});

class PreviewErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

// The icon is a landmark, never the message: the title and body always say
// what happened, and `icon` only helps the eye find them again.
function CanvasNotice({ icon, tone = "iris", title, body, action, busy = false }) {
  return (
    <div className="st-canvasmsg" role="status">
      {busy
        ? <div className="dsx-spin" aria-hidden="true" />
        : <StudioGlyphTile name={icon} tone={tone} size={32} />}
      <h4>{title}</h4>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function RegistryPreviewBoundary({
  previewKey,
  previewRegistry,
  recipeKey,
  surfaceKey,
  contract,
  viewModel,
  onLoaderInvoked,
}) {
  const [status, setStatus] = useState(PREVIEW_STATUS.LOADING);
  const [module, setModule] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => () => { mounted.current = false; }, []);

  const supported = !!previewRegistry?.supports?.(previewKey, {
    recipeKey,
    surfaceKey,
    contract,
  });

  useEffect(() => {
    let cancelled = false;
    if (!supported) {
      setStatus(PREVIEW_STATUS.UNSUPPORTED);
      setModule(null);
      return () => { cancelled = true; };
    }
    setStatus(PREVIEW_STATUS.LOADING);
    setModule(null);
    previewRegistry.load(previewKey)
      .then((loaded) => {
        if (cancelled) return;
        onLoaderInvoked?.(previewKey);
        setModule(() => loaded);
        setStatus(PREVIEW_STATUS.READY);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus(PREVIEW_STATUS.MISSING_LOADER);
      });
    return () => { cancelled = true; };
  }, [previewKey, supported, attempt, previewRegistry, onLoaderInvoked]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  if (status === PREVIEW_STATUS.UNSUPPORTED) {
    return (
      <CanvasNotice
        icon="info"
        title="No preview for this surface yet"
        body={"The contract declares this section, but its preview is not in this Studio's "
          + "registry. The controls below still work — changes preview once the surface ships one."}
      />
    );
  }
  if (status === PREVIEW_STATUS.MISSING_LOADER) {
    return (
      <CanvasNotice
        icon="refresh"
        tone="gold"
        title="This preview could not be loaded"
        body="The registry knows this preview but its module is unavailable in this build."
        action={<button type="button" className="st-barbtn" onClick={retry}>RETRY</button>}
      />
    );
  }
  if (status === PREVIEW_STATUS.LOADING || !module) {
    return (
      <CanvasNotice
        busy
        title="Loading preview…"
        body="Deterministic fixture specimen on its way."
      />
    );
  }

  const Preview = module.Preview;
  return (
    <PreviewErrorBoundary
      resetKey={`${previewKey}:${attempt}`}
      fallback={(
        <CanvasNotice
          icon="alert"
          tone="rose"
          title="This preview failed to render"
          body="The rest of the Studio is unaffected — your local changes are intact."
          action={<button type="button" className="st-barbtn" onClick={retry}>RETRY PREVIEW</button>}
        />
      )}
    >
      <Preview {...viewModel} />
    </PreviewErrorBoundary>
  );
}

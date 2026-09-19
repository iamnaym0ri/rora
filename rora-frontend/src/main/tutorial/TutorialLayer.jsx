import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { readLayoutViewport } from "../../displayScale/displayScale.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import TutorialArt from "./TutorialArt.jsx";
import { layoutStep, padHole, phoneFreeBand } from "./tutorialPlacement.js";
import useTutorialTarget from "./useTutorialTarget.js";

// Section names as the dock labels them, for the "on the way" note shown
// while the app changes section underneath the dimmed layer.
const SECTION_LABELS = {
  verses: "the Verse Hub",
  feed: "your Feed",
  messages: "Messages",
  overview: "Overview",
  profile: "your Profile",
};

function usePrefersReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => (
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false
  ));
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const list = window.matchMedia(query);
    const sync = () => setReduced(list.matches);
    list.addEventListener("change", sync);
    return () => list.removeEventListener("change", sync);
  }, []);
  return reduced;
}

// The widths the cards are designed at (tutorial.css keeps the same numbers
// as fallbacks). A card is laid out at its design width and only its height
// is measured: measuring the width too would carry one step's width into the
// next.
const CARD_WIDTHS = { intro: 468, finale: 452, art: 440, plain: 392, sideBySide: 680 };

function designWidth(step, { showArt, sideBySide }) {
  if (showArt && sideBySide) return CARD_WIDTHS.sideBySide;
  if (step?.kind === "intro") return CARD_WIDTHS.intro;
  if (step?.kind === "finale") return CARD_WIDTHS.finale;
  return showArt ? CARD_WIDTHS.art : CARD_WIDTHS.plain;
}

// The notch and home-indicator insets, read once per resize. The phone card
// docks inside them, so the space it leaves for the target has to count them.
function readSafeInsets() {
  if (typeof document === "undefined" || !document.body) return { top: 0, bottom: 0 };
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;"
    + "padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";
  document.body.appendChild(probe);
  const style = window.getComputedStyle(probe);
  const insets = { top: parseFloat(style.paddingTop) || 0, bottom: parseFloat(style.paddingBottom) || 0 };
  probe.remove();
  return insets;
}

function readScreen() {
  return { ...readLayoutViewport(), insets: readSafeInsets() };
}

function useLayoutViewportSize() {
  const [size, setSize] = useState(readScreen);
  useEffect(() => {
    const sync = () => setSize((current) => {
      const next = readScreen();
      return current.width === next.width
        && current.height === next.height
        && current.insets.top === next.insets.top
        && current.insets.bottom === next.insets.bottom
        ? current
        : next;
    });
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);
  return size;
}

// `offsetParent` is null throughout a position:fixed subtree, so rendered-ness
// is read from client rects instead.
function focusableIn(root) {
  if (!root) return [];
  return [...root.querySelectorAll("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])")]
    .filter((node) => node.getClientRects().length > 0);
}

function ProgressRail({ progress }) {
  if (!progress?.total) return null;
  return (
    <div className="rora-tour-progress">
      <ol className="rora-tour-progress__chapters" aria-label="Tour chapters">
        {progress.chapters.map((chapter) => (
          <li
            key={chapter.key}
            className={`rora-tour-progress__chapter is-${chapter.state}`}
            aria-current={chapter.state === "current" ? "step" : undefined}
          >
            <span className="rora-tour-progress__bar" aria-hidden="true" />
            <span className="rora-tour-progress__label">{chapter.label}</span>
          </li>
        ))}
      </ol>
      <span className="rora-tour-progress__count" aria-hidden="true">
        {progress.position}/{progress.total}
      </span>
    </div>
  );
}

/**
 * The tour overlay: a dimmed page with one part left bright, and a card that
 * says what that part is. Renders inside `.main-shell-root` (so it shares the
 * shell's stacking context, theme scope and phone CSS scope) with a
 * `position: fixed` root that resolves against the viewport.
 */
export default function TutorialLayer({
  step,
  mode = "replay",
  progress,
  viewport = "desktop",
  onBegin,
  onNext,
  onBack,
  onSkip,
  onFinish,
}) {
  const reducedMotion = usePrefersReducedMotion();
  const viewportSize = useLayoutViewportSize();
  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const titleId = useId();
  const bodyId = useId();
  const [cardHeight, setCardHeight] = useState(0);
  const phone = viewport === "phone";
  const isIntro = step?.kind === "intro";
  const isFinale = step?.kind === "finale";
  const isResume = isIntro && mode === "resume";
  const isHint = mode === "hint";
  // "Welcome back" is words only.
  const showArt = Boolean(step?.art) && !isResume;
  // A phone on its side: illustrated cards put the art beside the words.
  const sideBySide = !phone && viewportSize.height < 520 && viewportSize.width >= 600;
  // Small or short screens get the compact type scale and smaller art.
  const compact = sideBySide || viewportSize.height < 700 || viewportSize.width < 360;
  const cardWidth = phone
    ? viewportSize.width - 24
    : Math.min(designWidth(step, { showArt, sideBySide }), viewportSize.width - 32);

  useBodyScrollLock(true);

  const targetNames = step?.targetByViewport?.[viewport] || step?.target;
  const wantsTarget = step?.kind === "spotlight" && Array.isArray(targetNames) && targetNames.length > 0;

  // The card's height decides where it fits, so measure it (layout px:
  // offset sizes are unaffected by root zoom) whenever its content changes.
  useLayoutEffect(() => {
    const node = cardRef.current;
    if (!node) return undefined;
    const sync = () => setCardHeight(node.offsetHeight);
    sync();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, [step?.id]);

  // On a phone the card docks to an edge; the target is brought into the
  // strip it leaves free (below a top card, above a bottom one).
  const fitBands = useMemo(() => {
    if (!phone || !wantsTarget || !cardHeight) return null;
    const card = { width: cardWidth, height: cardHeight };
    return [
      phoneFreeBand({ card, viewport: viewportSize, edge: "bottom", insets: viewportSize.insets }),
      phoneFreeBand({ card, viewport: viewportSize, edge: "top", insets: viewportSize.insets }),
    ];
  }, [cardHeight, cardWidth, phone, viewportSize, wantsTarget]);

  const target = useTutorialTarget(wantsTarget ? targetNames : null, {
    active: wantsTarget,
    stepKey: step?.id || "",
    reducedMotion,
    fitBands,
  });

  const searching = wantsTarget && (target.status === "searching" || target.status === "idle");
  const targetRect = wantsTarget && target.status === "found" ? target.rect : null;

  const placement = useMemo(() => {
    if (!cardHeight) return null;
    return layoutStep({
      target: targetRect,
      card: { width: cardWidth, height: cardHeight },
      viewport: viewportSize,
      phone,
      insets: viewportSize.insets,
    });
  }, [cardHeight, cardWidth, phone, targetRect, viewportSize]);
  const hole = placement ? placement.hole : targetRect ? padHole(targetRect, viewportSize) : null;

  const primary = useCallback(() => {
    if (isIntro) onBegin?.();
    else if (isFinale) onFinish?.();
    else onNext?.();
  }, [isFinale, isIntro, onBegin, onFinish, onNext]);

  // Keyboard users land on the primary action at every step, so Enter carries
  // them through the story. Pointer users get the dialog itself focused —
  // screen readers still announce it, and nobody who clicked sees a focus
  // ring hopping from button to button.
  const keyboardRef = useRef(false);
  useEffect(() => {
    const onKey = () => { keyboardRef.current = true; };
    const onPointer = () => { keyboardRef.current = false; };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);

  useEffect(() => {
    if (searching) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const target = keyboardRef.current ? primaryRef.current : cardRef.current;
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [searching, step?.id]);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onSkip?.();
        return;
      }
      if (event.key === "Tab") {
        const nodes = focusableIn(cardRef.current);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        // The dialog itself (focused after a pointer step) counts as outside
        // the cycle: Tab enters at the first control, Shift+Tab at the last.
        const outside = active === cardRef.current || !cardRef.current?.contains(active);
        if (event.shiftKey && (outside || active === first)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (outside || active === last)) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (searching) return;
      // With the dialog itself focused, Enter means "go on".
      if (event.key === "Enter" && document.activeElement === cardRef.current) {
        event.preventDefault();
        primary();
        return;
      }
      if (isIntro) return;
      const typing = event.target instanceof HTMLElement
        && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
      if (typing) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        primary();
      } else if (event.key === "ArrowLeft" && !isHint && !progress?.isFirst) {
        event.preventDefault();
        onBack?.();
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [isHint, isIntro, onBack, onSkip, primary, progress?.isFirst, searching]);

  if (!step) return null;

  const centered = !hole;
  const cardStyle = {
    "--tour-card-w": `${cardWidth}px`,
    ...(placement ? {
      "--tour-card-x": `${placement.left}px`,
      "--tour-card-y": `${placement.top}px`,
    } : null),
  };
  const holeStyle = hole ? {
    "--tour-hole-x": `${hole.left}px`,
    "--tour-hole-y": `${hole.top}px`,
    "--tour-hole-w": `${hole.width}px`,
    "--tour-hole-h": `${hole.height}px`,
  } : {
    "--tour-hole-x": `${viewportSize.width / 2}px`,
    "--tour-hole-y": `${viewportSize.height / 2}px`,
    "--tour-hole-w": "0px",
    "--tour-hole-h": "0px",
  };

  const title = isResume ? "Welcome back" : step.title;
  const body = isResume
    ? ["You were part of the way through the tour of Rora. Pick up where you left off?"]
    : step.bodyByViewport?.[viewport] || step.body || [];
  const primaryLabel = isResume
    ? "Continue the tour"
    : step.primaryLabel || (isFinale ? "Show my first steps" : "Next");
  const secondaryLabel = isResume ? "Skip for now" : step.secondaryLabel || "Skip, I'll explore on my own";
  const heading = isHint ? "Your first steps" : isIntro ? null : progress?.chapterLabel;
  const travelling = searching ? SECTION_LABELS[step.section] || "" : "";
  const showBack = !isHint && !progress?.isFirst;
  const showArrow = !isFinale && !isHint;

  return (
    <div
      className={[
        "rora-tour",
        `is-${viewport}`,
        `is-kind-${step.kind}`,
        centered ? "is-centered" : "is-spotlit",
        compact ? "is-compact" : "",
        sideBySide ? "is-side-by-side" : "",
        reducedMotion ? "is-reduced-motion" : "",
      ].filter(Boolean).join(" ")}
      data-tour-step={step.id}
      data-tour-phase={searching ? "searching" : "ready"}
      data-tour-anchor={target.anchor || undefined}
      data-tour-placement={placement?.placement || undefined}
      data-tour-fit={placement?.fit || undefined}
    >
      <div className="rora-tour__blocker" aria-hidden="true" />
      <div className="rora-tour__hole" style={holeStyle} aria-hidden="true" />

      {travelling ? (
        <p className="rora-tour__travel" role="status">
          <span className="rora-tour__travel-dot" aria-hidden="true" />
          Heading to {travelling}…
        </p>
      ) : null}

      <section
        ref={cardRef}
        className={`rora-tour-card${isIntro ? " is-intro" : ""}${isFinale ? " is-finale" : ""}${showArt ? " has-art" : ""}`}
        style={cardStyle}
        data-placement={placement?.placement || "pending"}
        data-ready={placement && !searching ? "true" : "false"}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        tabIndex={-1}
      >
        <header className="rora-tour-card__head">
          {isIntro ? (
            <p className="rora-tour-card__eyebrow">{isResume ? "Your tour" : step.eyebrow}</p>
          ) : (
            <p className="rora-tour-card__eyebrow">
              {heading}
              {/* A phone draws the chapters as a thin line along the card's top
                  edge and counts the steps up here, which saves a row. */}
              {phone && progress?.total ? (
                <span className="rora-tour-card__count">{progress.position}/{progress.total}</span>
              ) : null}
            </p>
          )}
          {!isIntro ? (
            <button
              type="button"
              className="rora-tour-card__close"
              onClick={onSkip}
              aria-label={isHint ? "Close" : "Skip the tour"}
              title={isHint ? "Close" : "Skip the tour"}
            >
              <X size={16} strokeWidth={2.2} />
            </button>
          ) : null}
        </header>

        {/* Only the words ever scroll: the header and the actions stay put,
            so the way forward is always on screen. */}
        <div className="rora-tour-card__main">
          {showArt ? <TutorialArt name={step.art} /> : null}
          <div className="rora-tour-card__text">
            <h2 id={titleId} className="rora-tour-card__title">{title}</h2>
            <div id={bodyId} className="rora-tour-card__body">
              {body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </div>
        </div>

        {isIntro ? (
          <div className="rora-tour-card__intro-actions">
            <button ref={primaryRef} type="button" className="rora-tour-btn is-primary" onClick={primary}>
              {primaryLabel}
              <ArrowRight size={16} strokeWidth={2.3} aria-hidden="true" />
            </button>
            <button type="button" className="rora-tour-btn is-quiet" onClick={onSkip}>
              {secondaryLabel}
            </button>
            {!isResume ? (
              <p className="rora-tour-card__meta">About two minutes. You can replay it any time from the menu.</p>
            ) : null}
          </div>
        ) : (
          <footer className="rora-tour-card__foot">
            <ProgressRail progress={progress} />
            <div className="rora-tour-card__nav">
              {showBack ? (
                <button type="button" className="rora-tour-btn is-ghost" onClick={onBack}>
                  <ArrowLeft size={16} strokeWidth={2.3} aria-hidden="true" />
                  Back
                </button>
              ) : null}
              <button ref={primaryRef} type="button" className="rora-tour-btn is-primary" onClick={primary}>
                {primaryLabel}
                {showArrow ? <ArrowRight size={16} strokeWidth={2.3} aria-hidden="true" /> : null}
              </button>
            </div>
          </footer>
        )}
      </section>

      <p className="rora-tour__sr-status" aria-live="polite">
        {!searching && progress?.position && !isIntro ? `Step ${progress.position} of ${progress.total}: ${title}` : ""}
      </p>
    </div>
  );
}

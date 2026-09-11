import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const DEFAULT_DURATION_MS = 280;
const SCROLL_SETTLE_MS = 96;

export function clampCarouselIndex(index, count) {
  const normalizedCount = Math.max(0, Math.floor(Number(count) || 0));
  if (normalizedCount === 0) return 0;
  const normalizedIndex = Number.isFinite(Number(index)) ? Math.round(Number(index)) : 0;
  return Math.max(0, Math.min(normalizedCount - 1, normalizedIndex));
}

/**
 * Small, framework-free cursor used by every desktop/tablet Aesthetic carousel.
 *
 * `target` is the slide requested by buttons/dots, `observed` is the slide
 * nearest the viewport's live offset, and `settled` is the last completed
 * destination. Keeping these values separate prevents intermediate scroll
 * events from erasing a rapid user's next intended destination.
 */
export function createAestheticCarouselController(initialCount = 0, initialIndex = 0) {
  let count = Math.max(0, Math.floor(Number(initialCount) || 0));
  const firstIndex = clampCarouselIndex(initialIndex, count);
  let cursor = {
    target: firstIndex,
    observed: firstIndex,
    settled: firstIndex,
  };

  const snapshot = () => ({ ...cursor });
  const setAll = (index) => {
    const next = clampCarouselIndex(index, count);
    cursor = { target: next, observed: next, settled: next };
    return snapshot();
  };

  return {
    snapshot,

    resize(nextCount) {
      count = Math.max(0, Math.floor(Number(nextCount) || 0));
      cursor = {
        target: clampCarouselIndex(cursor.target, count),
        observed: clampCarouselIndex(cursor.observed, count),
        settled: clampCarouselIndex(cursor.settled, count),
      };
      return snapshot();
    },

    reset(index = 0) {
      return setAll(index);
    },

    target(index) {
      cursor = { ...cursor, target: clampCarouselIndex(index, count) };
      return snapshot();
    },

    shift(delta, { wrap = false } = {}) {
      if (count <= 0) return setAll(0);
      let next = cursor.target + (Number(delta) || 0);
      if (wrap) next = ((next % count) + count) % count;
      cursor = { ...cursor, target: clampCarouselIndex(next, count) };
      return snapshot();
    },

    observe(index, { programmatic = false } = {}) {
      const observed = clampCarouselIndex(index, count);
      cursor = programmatic
        ? { ...cursor, observed }
        : { ...cursor, target: observed, observed };
      return snapshot();
    },

    settle(index = cursor.observed) {
      return setAll(index);
    },
  };
}

export function readPrefersReducedMotion(targetWindow = typeof window !== "undefined" ? window : null) {
  return Boolean(targetWindow?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => readPrefersReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    if (query.addEventListener) query.addEventListener("change", sync);
    else query.addListener?.(sync);
    return () => {
      if (query.removeEventListener) query.removeEventListener("change", sync);
      else query.removeListener?.(sync);
    };
  }, []);

  return reduced;
}

function sameCursor(left, right) {
  return left.target === right.target
    && left.observed === right.observed
    && left.settled === right.settled;
}

function viewportIndex(viewport, count) {
  const width = viewport?.clientWidth || viewport?.getBoundingClientRect?.().width || 1;
  return clampCarouselIndex(Math.round((viewport?.scrollLeft || 0) / Math.max(1, width)), count);
}

/**
 * Shared interaction contract for desktop/tablet carousels.
 *
 * Programmatic movement uses a cancellable RAF animation rather than native
 * smooth scrolling. That gives every new arrow/dot press a deterministic
 * cancellation point and lets it rebase from the viewport's actual offset.
 */
export function useAestheticCarousel({
  count = 0,
  resetKey = null,
  active = true,
  duration = DEFAULT_DURATION_MS,
  onIndexChange = null,
} = {}) {
  const normalizedCount = Math.max(0, Math.floor(Number(count) || 0));
  const viewportRef = useRef(null);
  const controllerRef = useRef(createAestheticCarouselController(normalizedCount));
  const animationRef = useRef({
    frame: null,
    token: 0,
    viewport: null,
    scrollBehavior: "",
    scrollSnapType: "",
  });
  const scrollFrameRef = useRef(null);
  const settleTimerRef = useRef(null);
  const previousResetKeyRef = useRef(resetKey);
  const onIndexChangeRef = useRef(onIndexChange);
  const [cursor, setCursor] = useState(() => controllerRef.current.snapshot());
  const reducedMotion = usePrefersReducedMotion();

  onIndexChangeRef.current = onIndexChange;

  const publish = useCallback((next = controllerRef.current.snapshot()) => {
    setCursor((previous) => (sameCursor(previous, next) ? previous : next));
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current != null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const clearScrollFrame = useCallback(() => {
    if (scrollFrameRef.current != null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    const animation = animationRef.current;
    animation.token += 1;
    if (animation.frame != null) {
      window.cancelAnimationFrame(animation.frame);
      animation.frame = null;
    }
    if (animation.viewport) {
      animation.viewport.style.scrollBehavior = animation.scrollBehavior;
      animation.viewport.style.scrollSnapType = animation.scrollSnapType;
    }
    animation.viewport = null;
    animation.scrollBehavior = "";
    animation.scrollSnapType = "";
  }, []);

  const settleAt = useCallback((index, viewport = viewportRef.current) => {
    const next = controllerRef.current.settle(index);
    if (viewport) {
      const width = viewport.clientWidth || viewport.getBoundingClientRect?.().width || 1;
      const previousBehavior = viewport.style.scrollBehavior;
      viewport.style.scrollBehavior = "auto";
      viewport.scrollLeft = next.settled * Math.max(1, width);
      viewport.style.scrollBehavior = previousBehavior;
    }
    publish(next);
    return next;
  }, [publish]);

  const scheduleManualSettle = useCallback((viewport) => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (!viewport?.isConnected) return;
      const observed = viewportIndex(viewport, normalizedCount);
      controllerRef.current.observe(observed, { programmatic: false });
      settleAt(observed, viewport);
    }, SCROLL_SETTLE_MS);
  }, [clearSettleTimer, normalizedCount, settleAt]);

  const animateToTarget = useCallback((targetIndex, { animate = true } = {}) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const width = viewport.clientWidth || viewport.getBoundingClientRect?.().width || 1;
    const destination = clampCarouselIndex(targetIndex, normalizedCount) * Math.max(1, width);
    const start = viewport.scrollLeft || 0;
    const delta = destination - start;

    clearSettleTimer();
    const previousAnimation = animationRef.current;
    const previousScrollBehavior = previousAnimation.viewport === viewport
      ? previousAnimation.scrollBehavior
      : viewport.style.scrollBehavior;
    const previousScrollSnapType = previousAnimation.viewport === viewport
      ? previousAnimation.scrollSnapType
      : viewport.style.scrollSnapType;
    stopAnimation();

    if (!animate || reducedMotion || Math.abs(delta) < 1) {
      settleAt(targetIndex, viewport);
      return;
    }

    const animation = animationRef.current;
    const token = animation.token;
    animation.viewport = viewport;
    animation.scrollBehavior = previousScrollBehavior;
    animation.scrollSnapType = previousScrollSnapType;
    viewport.style.scrollBehavior = "auto";
    viewport.style.scrollSnapType = "none";
    viewport.scrollLeft = start;

    const baseDuration = Math.max(120, Number(duration) || DEFAULT_DURATION_MS);
    const slideDistance = Math.max(1, Math.abs(delta) / Math.max(1, width));
    const animationDuration = Math.min(420, baseDuration + Math.max(0, slideDistance - 1) * 45);
    let startedAt = null;
    const easeOutCubic = (progress) => 1 - ((1 - progress) ** 3);

    const step = (timestamp) => {
      if (animationRef.current.token !== token || viewportRef.current !== viewport) return;
      if (startedAt == null) startedAt = timestamp;
      const progress = Math.min(1, Math.max(0, (timestamp - startedAt) / animationDuration));
      viewport.scrollLeft = start + delta * easeOutCubic(progress);
      controllerRef.current.observe(viewportIndex(viewport, normalizedCount), { programmatic: true });

      if (progress < 1) {
        animationRef.current.frame = window.requestAnimationFrame(step);
        return;
      }

      animationRef.current.frame = null;
      viewport.scrollLeft = destination;
      viewport.style.scrollBehavior = animationRef.current.scrollBehavior;
      viewport.style.scrollSnapType = animationRef.current.scrollSnapType;
      animationRef.current.viewport = null;
      animationRef.current.scrollBehavior = "";
      animationRef.current.scrollSnapType = "";
      settleAt(targetIndex, viewport);
    };

    animation.frame = window.requestAnimationFrame(step);
  }, [clearSettleTimer, duration, normalizedCount, reducedMotion, settleAt, stopAnimation]);

  const goToIndex = useCallback((index, options) => {
    const next = controllerRef.current.target(index);
    publish(next);
    animateToTarget(next.target, options);
    return next.target;
  }, [animateToTarget, publish]);

  const shiftBy = useCallback((delta, options = {}) => {
    const next = controllerRef.current.shift(delta, { wrap: options.wrap === true });
    publish(next);
    animateToTarget(next.target, options);
    return next.target;
  }, [animateToTarget, publish]);

  const onKeyDown = useCallback((event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      shiftBy(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      shiftBy(1);
    }
  }, [shiftBy]);

  const interruptForUserInput = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || animationRef.current.frame == null) return;
    stopAnimation();
    const observed = viewportIndex(viewport, normalizedCount);
    const next = controllerRef.current.observe(observed, { programmatic: false });
    publish(next);
    scheduleManualSettle(viewport);
  }, [normalizedCount, publish, scheduleManualSettle, stopAnimation]);

  const onScroll = useCallback((event) => {
    const viewport = event.currentTarget;
    clearScrollFrame();
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (!viewport?.isConnected) return;
      const programmatic = animationRef.current.frame != null;
      const observed = viewportIndex(viewport, normalizedCount);
      const next = controllerRef.current.observe(observed, { programmatic });
      if (!programmatic) {
        publish(next);
        scheduleManualSettle(viewport);
      }
    });
  }, [clearScrollFrame, normalizedCount, publish, scheduleManualSettle]);

  useEffect(() => {
    onIndexChangeRef.current?.(cursor.target);
  }, [cursor.target]);

  useLayoutEffect(() => {
    const resetChanged = !Object.is(previousResetKeyRef.current, resetKey);
    previousResetKeyRef.current = resetKey;
    stopAnimation();
    clearSettleTimer();
    clearScrollFrame();

    let next = resetChanged
      ? controllerRef.current.reset(0)
      : controllerRef.current.snapshot();
    controllerRef.current.resize(normalizedCount);
    next = controllerRef.current.snapshot();
    publish(next);

    if (active && viewportRef.current) settleAt(next.target, viewportRef.current);
  }, [active, clearScrollFrame, clearSettleTimer, normalizedCount, publish, resetKey, settleAt, stopAnimation]);

  useEffect(() => {
    if (!active || !viewportRef.current || typeof ResizeObserver === "undefined") return undefined;
    const viewport = viewportRef.current;
    let previousWidth = viewport.clientWidth || 0;
    const observer = new ResizeObserver(() => {
      const nextWidth = viewport.clientWidth || 0;
      if (nextWidth === previousWidth) return;
      previousWidth = nextWidth;
      stopAnimation();
      settleAt(controllerRef.current.snapshot().target, viewport);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [active, settleAt, stopAnimation]);

  useEffect(() => {
    if (!reducedMotion || animationRef.current.frame == null) return;
    const target = controllerRef.current.snapshot().target;
    stopAnimation();
    settleAt(target);
  }, [reducedMotion, settleAt, stopAnimation]);

  useEffect(() => () => {
    stopAnimation();
    clearSettleTimer();
    clearScrollFrame();
  }, [clearScrollFrame, clearSettleTimer, stopAnimation]);

  return {
    viewportRef,
    index: cursor.target,
    observedIndex: cursor.observed,
    settledIndex: cursor.settled,
    reducedMotion,
    goToIndex,
    shiftBy,
    viewportProps: {
      onScroll,
      onPointerDown: interruptForUserInput,
      onWheel: interruptForUserInput,
      onKeyDown,
    },
  };
}

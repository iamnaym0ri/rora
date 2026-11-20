import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import useBodyScrollLock from "./useBodyScrollLock.js";
import { registerNativeDismiss } from "../../platform/backStack.js";
import { exitMs, prefersReducedMotion } from "../../platform/motionPreference.js";
import useModalFocus from "./useModalFocus.js";
import useAnchoredSheetKeyboard from "./useAnchoredSheetKeyboard.js";
import useSheetHandle from "./useSheetHandle.js";
import { resolveOverlayRoot } from "./overlayRoot.js";

const SHEET_EXIT_MS = 260;

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function useMobileOverlayRoot(enabled = true, portalToBody = false, verseRoots = false) {
  const anchorRef = useRef(null);
  const [mountNode, setMountNode] = useState(undefined);
  // A render-time document query can find the outgoing route's shell, which
  // React then detaches during commit. Resolve from our committed anchor;
  // never mount a dialog or bind focus into that retiring tree.
  // Check every commit (including shell/viewport changes without new overlay
  // props); the identity guard bounds updates to actual host changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const next = anchor?.isConnected
      ? resolveOverlayRoot(anchor, { enabled, portalToBody, verseRoots, body: document.body })
      : undefined;
    if (next !== mountNode) setMountNode(next);
  });
  return { anchorRef, mountNode, ready: mountNode !== undefined };
}

function renderInMobileOverlayRoot(content, { anchorRef, mountNode, ready }) {
  // The shell is uncontained; inline rendering remains the fallback outside
  // a phone Main shell. Wait for the committed host before mounting content.
  return <>
    <span ref={anchorRef} hidden aria-hidden="true" />
    {ready ? mountNode ? createPortal(content, mountNode) : content : null}
  </>;
}

// The same, for an overlay a section renders inline, like a Feed post's
// comments: mounted at the shell root once that is in the document, so it is
// there from before it first opens. Off (`enabled` false) it renders in place.
export function MobileOverlayLayer({ enabled = true, children }) {
  const overlayRoot = useMobileOverlayRoot(enabled);
  return renderInMobileOverlayRoot(children, overlayRoot);
}

export function MobileOverlayStack({ active = false, children }) {
  return (
    <div
      className={cx("main-mobile-overlay-stack", active && "is-open")}
      data-mobile-overlay-stack="true"
      data-open={active ? "true" : "false"}
      aria-hidden={active ? "false" : "true"}
    >
      {children}
    </div>
  );
}

export function MobileBottomSheet({
  handleLabel = 'discussion',
  open = false,
  className = "",
  // Global decisions live above the router and must survive a route's shell.
  // The caller supplies scoped viewport styles; ordinary Main sheets retain
  // their committed nearest-shell host.
  portalToBody = false,
  layerClassName = "",
  title = "",
  titleClassName = "",
  titleStyle,
  kicker = "",
  onClose,
  onDismissStart,
  returnFocus,
  children,
  footer = null,
  labelledBy = "main-mobile-sheet-title",
  // The sheet's name is an element of its own content (2.2.19l Verse overlay: the title sits on the picture).
  labelledByContent = false,
  placement = "bottom",
  swipeToClose = true,
  dismissible = true,
  hideClose = false,
  expandable = false,
  expanded = false,
  onExpandedChange,
  resizeWithHandle = false,
  containViewport = false,
  minimumTypingHeight = 24,
  exitDuration = SHEET_EXIT_MS,
}) {
  const closeTimerRef = useRef(null);
  const sectionRef = useRef(null);
  const layerRef = useRef(null);
  const phaseRef = useRef(open ? "open" : "closed");
  const [phase, setPhase] = useState(open ? "open" : "closed");
  const overlayRoot = useMobileOverlayRoot(true, portalToBody, true);
  useAnchoredSheetKeyboard(sectionRef, phase !== "closed" && placement === "bottom", overlayRoot.mountNode);
  const canExpand = expandable && placement === "bottom";
  const canSwipe = (dismissible && swipeToClose) || canExpand;
  const resizeDetents = canExpand && resizeWithHandle;
  const detentSizes = () => {
    const section = sectionRef.current;
    const layer = section?.parentElement;
    if (!layer) return { half: 0, full: 0 };
    const style = getComputedStyle(layer);
    const full = Math.max(0, layer.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0));
    return { half: full * .5, full };
  };
  useLayoutEffect(() => {
    if (!resizeDetents || phase === "closed" || !overlayRoot.ready) return undefined;
    const section = sectionRef.current;
    if (!section?.isConnected) return undefined;
    const sync = () => {
      const { half, full } = detentSizes();
      section.style.setProperty('--sheet-half-height', `${half}px`);
      section.style.setProperty('--sheet-full-height', `${full}px`);
    };
    const observer = new ResizeObserver(sync);
    observer.observe(section.parentElement);
    observer.observe(document.documentElement);
    const threads = section.querySelector('.main-comments-threads');
    if (threads) observer.observe(threads);
    for (const chrome of section.querySelectorAll('.main-mobile-sheet-header, .main-mobile-sheet-footer')) observer.observe(chrome);
    const shell = section.closest('[data-mobile-keyboard]');
    const mutations = new MutationObserver(sync);
    if (shell) mutations.observe(shell, { attributes: true, attributeFilter: ['data-mobile-keyboard'] });
    sync();
    return () => { observer.disconnect(); mutations.disconnect(); };
    // Sizes are measured against the live portal host, not a retiring sheet.
  }, [resizeDetents, minimumTypingHeight, phase, overlayRoot.ready, overlayRoot.mountNode]);

  // The latest close handler, read at dismiss time. Registering once per open
  // keeps this sheet's place on the native back stack: re-registering on every
  // render would lift it above layers that opened after it.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismissStartRef = useRef(onDismissStart);
  dismissStartRef.current = onDismissStart;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;
  const rendered = phase !== "closed";
  useEffect(() => {
    if (!rendered) return undefined;
    return registerNativeDismiss(() => { if (dismissibleRef.current) requestCloseRef.current?.(); });
  }, [rendered]);

  // 2.2.19k F2: WebKit starts a CSS animation's clock when its style resolves,
  // not when the sheet is first painted. A heavy mount (comments, discussion)
  // delayed that paint by up to ~100 ms, so on iPhone a sheet first appeared
  // already part-way up instead of rising from the very bottom. Hold the rise
  // on its first keyframe until the sheet has been painted once, as the
  // Aesthetic sheet does with its two-frame open (AestheticBottomSheet).
  // Android's compositor already starts the clock at first paint.
  const { ready: overlayReady, mountNode: overlayMountNode } = overlayRoot;
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!rendered || !overlayReady || !section) return undefined;
    section.style.animationPlayState = "paused";
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => { section.style.animationPlayState = ""; });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      section.style.animationPlayState = "";
    };
  }, [rendered, overlayReady, overlayMountNode]);

  // Every sheet is a real dialog: focus moves in when it opens, Tab stays
  // inside, Escape asks it to close, the page behind is inert, and focus
  // returns to whatever opened it once it has gone.
  const requestCloseRef = useRef(null);
  useModalFocus({
    active: phase !== "closed" && overlayRoot.ready,
    containerRef: sectionRef,
    layerRef,
    portalRoot: overlayRoot.mountNode,
    returnFocus,
    onEscape: () => { if (dismissibleRef.current) requestCloseRef.current?.(); },
  });

  // Guarantee the modal contract for every sheet: while open, the page behind
  // is scroll-locked so you can't scroll/interact out of the overlay. Called
  // unconditionally (before the early return) to satisfy the rules of hooks.
  useBodyScrollLock(phase !== "closed");

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      phaseRef.current = "open";
      setPhase("open");
      if (sectionRef.current) {
        sectionRef.current.style.transform = "";
        sectionRef.current.style.transition = "";
        sectionRef.current.style.animation = "";
      }
      return;
    }

    // Preserve the mounted sheet briefly when its controlled state is closed
    // externally (route changes, action selection, Escape) so it still gets the
    // same directional exit animation as the X, scrim, and swipe paths.
    if (phaseRef.current !== "open") return;
    phaseRef.current = "closing";
    setPhase("closing");
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
    }, exitMs(exitDuration));
  }, [open, exitDuration]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  const handleProps = useSheetHandle({
    surfaceRef: sectionRef,
    enabled: phase === "open" && canSwipe,
    direction: placement === "top" ? "up" : "down",
    onDismiss: () => {
      if (canExpand && expanded) {
        sectionRef.current.style.transform = "";
        onExpandedChange?.(false);
      } else if (dismissible && swipeToClose) requestCloseRef.current?.();
      else if (sectionRef.current) sectionRef.current.style.transform = "";
    },
    onExpand: canExpand && !expanded ? () => onExpandedChange?.(true) : null,
    resizeDetents: resizeDetents ? detentSizes : null,
  });

  if (phase === "closed") return renderInMobileOverlayRoot(null, overlayRoot);

  const requestClose = () => {
    if (!dismissible || phaseRef.current !== "open") return;
    phaseRef.current = "closing";
    dismissStartRef.current?.();
    setPhase("closing");
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
      closeRef.current?.();
    }, exitMs(exitDuration));
  };
  requestCloseRef.current = requestClose;

  // Leaving: back off the edge it came from, or, with motion reduced, a short
  // fade where it stands (from where a drag left it; motionPreference.js).
  const sheetStyle = phase === "closing"
    ? prefersReducedMotion()
      ? { opacity: 0 }
      : {
          transform: placement === "top"
            ? "translateY(calc(-100% - var(--sheet-dismiss-offset, 32px)))"
            : "translateY(calc(100% + 32px))",
        }
    : undefined;

  const surface = (
      <section
        ref={sectionRef}
        className={cx(
          "main-mobile-sheet",
          className,
          placement && `is-${placement}`,
          canSwipe && "is-swipeable",
          canExpand && "is-expandable",
          canExpand && expanded && "is-expanded",
          phase === "closing" && "is-closing",
        )}
        data-sheet-expanded={canExpand ? (expanded ? "true" : "false") : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title || labelledByContent ? labelledBy : undefined}
        tabIndex={-1}
        style={sheetStyle}
      >
        <button type="button" className="main-mobile-sheet-handle"
          aria-label={resizeDetents ? expanded ? `Collapse ${handleLabel}` : `Expand ${handleLabel}` : 'Close overlay'}
          aria-expanded={resizeDetents ? expanded : undefined} {...handleProps}
          onClick={resizeDetents ? event => { if (event.detail === 0 && phase === 'open') onExpandedChange?.(!expanded); } : handleProps.onClick}>
          <span aria-hidden="true" />
        </button>
        <header className="main-mobile-sheet-header">
          <div>
            {kicker ? <p className="main-mobile-sheet-kicker">{kicker}</p> : null}
            {title ? <h2 id={labelledBy} className={titleClassName || undefined} style={titleStyle}>{title}</h2> : null}
          </div>
          {hideClose ? null : (
            <button
              type="button"
              className="main-mobile-icon-btn main-subtle-close"
              aria-label="Close"
              disabled={!dismissible}
              onClick={requestClose}
            >
              <X size={17} />
            </button>
          )}
        </header>
        <div className="main-mobile-sheet-body">
          {children}
        </div>
        {footer ? <footer className="main-mobile-sheet-footer">{footer}</footer> : null}
      </section>
  );
  return renderInMobileOverlayRoot(
    <div ref={layerRef} className={cx("main-mobile-sheet-layer", layerClassName, containViewport && "is-viewport-contained", placement && `is-${placement}`, phase === "closing" && "is-closing")} role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close overlay"
        disabled={!dismissible}
        onClick={requestClose}
      />
      {containViewport ? <div className="main-mobile-sheet-viewport">{surface}</div> : surface}
    </div>, overlayRoot,
  );
}

export function MobileDrawer({
  open = false,
  title = "",
  side = "right",
  onClose,
  children,
}) {
  const asideRef = useRef(null);
  const overlayRoot = useMobileOverlayRoot();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return undefined;
    return registerNativeDismiss(() => { closeRef.current?.(); });
  }, [open]);
  useModalFocus({
    active: open && overlayRoot.ready,
    containerRef: asideRef,
    portalRoot: overlayRoot.mountNode,
    onEscape: () => { closeRef.current?.(); },
  });

  if (!open) return renderInMobileOverlayRoot(null, overlayRoot);

  return renderInMobileOverlayRoot(
    <div className="main-mobile-drawer-layer" role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close drawer"
        onClick={onClose}
      />
      <aside
        ref={asideRef}
        className={cx("main-mobile-drawer", side && `is-${side}`)}
        role="dialog"
        aria-modal="true"
        aria-label={title || "Mobile drawer"}
        tabIndex={-1}
      >
        <header className="main-mobile-drawer-header">
          {title ? <h2>{title}</h2> : <span aria-hidden="true" />}
          <button
            type="button"
            className="main-mobile-icon-btn"
            aria-label="Close drawer"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="main-mobile-drawer-body">{children}</div>
      </aside>
    </div>, overlayRoot,
  );
}

export function MobileActionSheet({
  open = false,
  title = "",
  titleClassName = "",
  titleStyle,
  actions = [],
  onClose,
  swipeToClose = true,
  hideClose = false,
}) {
  return (
    <MobileBottomSheet
      open={open}
      title={title}
      titleClassName={titleClassName}
      titleStyle={titleStyle}
      onClose={onClose}
      swipeToClose={swipeToClose}
      hideClose={hideClose}
      labelledBy="main-mobile-action-sheet-title"
    >
      <div className="main-mobile-action-list">
        {actions.map((action) => (
          <button
            key={action.key || action.label}
            type="button"
            className={cx(
              "main-mobile-action-row",
              action.variant === "primary" && "is-primary",
              action.variant === "destructive" && "is-destructive",
            )}
            disabled={action.disabled}
            onClick={() => {
              action.onClick?.();
              if (action.closeOnSelect !== false) onClose?.();
            }}
          >
            {action.icon ? <span className="main-mobile-action-icon">{action.icon}</span> : null}
            <span>{action.label}</span>
          </button>
        ))}
        <button type="button" className="main-mobile-action-row is-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </MobileBottomSheet>
  );
}

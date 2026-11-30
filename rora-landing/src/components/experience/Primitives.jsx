import { useCallback, useEffect, useId, useRef, useState } from "react";

// The Rora logo as vector: the wordmark in its own typeface and the original
// star's geometry and gradient, traced from src/assets/rora-logo.png, so the
// mark stays crisp at any size (the source raster is 400 × 200).
export function Logo({ className = "", ...props }) {
  const gradient = `rora-logo-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox="96 60 206 84"
      className={`logo ${className}`}
      role="img"
      aria-label="Rora"
      {...props}
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a1030" />
          <stop offset="0.095" stopColor="#71163a" />
          <stop offset="0.147" stopColor="#8d1544" />
          <stop offset="0.2" stopColor="#a9154f" />
          <stop offset="0.4" stopColor="#cf1b74" />
          <stop offset="0.5" stopColor="#bc2385" />
          <stop offset="0.6" stopColor="#aa2b95" />
          <stop offset="0.75" stopColor="#822982" />
          <stop offset="0.85" stopColor="#5a1f59" />
          <stop offset="0.955" stopColor="#321530" />
          <stop offset="1" stopColor="#26102a" />
        </linearGradient>
      </defs>
      <text
        x="100.5"
        y="124.5"
        fontFamily="Pacifico, cursive"
        fontSize="61.5"
        letterSpacing="-1.25"
        fill="#fff"
      >
        Rora
      </text>
      <g transform="translate(267.5 103.1)">
        <path
          d="M0 -32.2 L10 -10.85 C10.1 -9.15 27.6 -4.1 29 0 C27.6 4.1 10.1 9.15 10 10.85 L0 32.2 L-10 10.85 C-10.1 9.15 -27.6 4.1 -29 0 C-27.6 -4.1 -10.1 -9.15 -10 -10.85 Z"
          fill={`url(#${gradient})`}
        />
        <path
          d="M0 -13.8 Q3.7 -3.8 13.5 0 Q3.7 3.8 0 13.8 Q-3.7 3.8 -13.5 0 Q-3.7 -3.8 0 -13.8 Z"
          fill="#000"
        />
      </g>
    </svg>
  );
}

export function Star({ className = "", ...props }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M50 4C58 32 68 42 96 50C68 58 58 68 50 96C42 68 32 58 4 50C32 42 42 32 50 4Z"
        fill="currentColor"
      />
      <path
        d="M50 31L56 44L69 50L56 56L50 69L44 56L31 50L44 44Z"
        fill="var(--star-center, #000)"
      />
    </svg>
  );
}
const ICONS = {
  arrow: <path d="M4 12h15M13 5l7 7-7 7" />,
  diagonal: <path d="M5 19 19 5M5 5h14v14" />,
  down: <path d="M12 4v16M5 13l7 7 7-7" />,
  back: <path d="M20 12H4m7-7-7 7 7 7" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="m8 5 11 7-11 7Z" />,
  check: <path d="m5 12 4 4L19 6" />,
  grid: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="14" y="14" width="6" height="6" rx="1" />
    </>
  ),
  book: (
    <path d="M12 5v15M12 6C9 3 4 4 3 4v15c4-1 7-1 9 1 2-2 5-2 9-1V4c-4-1-7 0-9 2Z" />
  ),
  chat: <path d="M4 4h16v12H9l-5 4Z" />,
  tune: (
    <>
      <path d="M4 7h7m5 0h4M4 17h3m5 0h8" />
      <circle cx="13" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="3" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>
  ),
  reset: <path d="M4 10a8 8 0 1 1 1 8M4 4v6h6" />,
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a8 6 0 0 1 16 0v2" />
    </>
  ),
  send: <path d="m3 11 18-8-8 18-2-8Z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  heart: (
    <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z" />
  ),
  bookmark: <path d="M6 4h12v17l-6-4-6 4Z" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6 5 0 0 0-4.5-4.8" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m21 16-5-5-8 8" />
    </>
  ),
  layers: <path d="m12 4 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5" />,
  folder: <path d="M3 6h6l2 2h10v11H3Z" />,
  share: (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.2 10.8 7.6-4.6M8.2 13.2l7.6 4.6" />
    </>
  ),
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4Zm4 3a2 2 0 0 0 4 0" />,
  home: <path d="m3 11 9-7 9 7v9h-6v-6H9v6H3Z" />,
  hash: <path d="M9 4 7 20M17 4l-2 16M4 9h17M3 15h17" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
};
export function Icon({ name = "arrow", size = 20, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
      {...props}
    >
      {ICONS[name] || ICONS.arrow}
    </svg>
  );
}
export function Media({
  name,
  alt,
  className = "",
  eager = false,
  style,
  ...props
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(eager);
  const shown = useRef(name);
  useEffect(() => {
    if (shown.current === name) return;
    shown.current = name;
    setFailed(false);
    setLoaded(eager);
  }, [name, eager]);
  const attach = useCallback((img) => {
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);
  return (
    <span
      className={`media ${className}${failed ? " media-failed" : ""}${loaded || failed ? " is-loaded" : ""}`}
      style={style}
    >
      {failed ? (
        <span className="media-fallback">
          <Star />
          <span>{alt}</span>
        </span>
      ) : (
        <img
          ref={attach}
          src={`${import.meta.env.BASE_URL}images/${name}.webp`}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          {...props}
        />
      )}
    </span>
  );
}
const ENTER = { duration: 560, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
const LEAVE = { duration: 240, easing: "cubic-bezier(0.4, 0, 0.7, 0.1)", fill: "forwards" };
function animateSafely(el, keyframes, options) {
  try {
    return el.animate(keyframes, options);
  } catch {
    return null;
  }
}
// One place: opens from the thing you chose, closes back toward it, keeps focus
// inside, and returns focus to where you were. Escape, the backdrop, Back and
// Close all take the same route out.
export function Dialog({
  title,
  onClose,
  children,
  className = "",
  motion = true,
  origin = null,
  backLabel = "Back to places",
}) {
  const ref = useRef(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const startRef = useRef("translateY(40px) scale(0.92)");
  const running = useRef([]);
  const timer = useRef(0);
  useEffect(() => {
    const el = ref.current,
      returnTo = document.activeElement,
      overflow = document.body.style.overflow;
    el.showModal();
    // Measure the resting box: a re-run (StrictMode) or a rapid reopen must not
    // read a frame that an earlier entrance animation is still transforming.
    running.current.forEach((animation) => animation?.cancel());
    running.current = [];
    if (motion) {
      const box = el.getBoundingClientRect();
      if (origin && box.width && box.height) {
        const dx = origin.left + origin.width / 2 - (box.left + box.width / 2);
        const dy = origin.top + origin.height / 2 - (box.top + box.height / 2);
        const scale = Math.min(0.9, Math.max(0.28, origin.width / box.width));
        startRef.current = `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${scale.toFixed(3)})`;
      }
      running.current = [
        animateSafely(
          el,
          [
            { opacity: 0, transform: startRef.current },
            { opacity: 1, transform: "none" },
          ],
          ENTER,
        ),
        animateSafely(el, [{ opacity: 0 }, { opacity: 1 }], {
          ...ENTER,
          pseudoElement: "::backdrop",
        }),
      ];
    }
    document.body.style.overflow = "hidden";
    document.documentElement.dataset.dialogOpen = "true";
    return () => {
      clearTimeout(timer.current);
      el.close();
      document.body.style.overflow = overflow;
      delete document.documentElement.dataset.dialogOpen;
      if (returnTo instanceof HTMLElement && returnTo.isConnected)
        returnTo.focus({ preventScroll: true });
    };
  }, []);
  const requestClose = () => {
    if (closingRef.current) return;
    if (!motion) {
      onClose();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    const el = ref.current;
    running.current.forEach((animation) => animation?.cancel());
    animateSafely(
      el,
      [
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: startRef.current },
      ],
      LEAVE,
    );
    animateSafely(el, [{ opacity: 1 }, { opacity: 0 }], {
      ...LEAVE,
      pseudoElement: "::backdrop",
    });
    timer.current = setTimeout(onClose, LEAVE.duration);
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={`experience-dialog ${className}`}
      data-motion={motion}
      data-closing={closing || undefined}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = [
          ...event.currentTarget.querySelectorAll(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
          ),
        ].filter(
          (element) =>
            element.getClientRects().length &&
            getComputedStyle(element).visibility !== "hidden",
        );
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-bar">
          <button className="text-button" onClick={requestClose} autoFocus>
            <Icon name="back" /> {backLabel}
          </button>
          <span>{title}</span>
          <button
            className="icon-button"
            aria-label="Close example"
            onClick={requestClose}
          >
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

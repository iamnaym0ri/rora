import { useCallback, useEffect, useId, useRef, useState } from "react";
import { imageSize, imageUrl } from "../../lib/asset.js";

// The Rora logo as vector: the wordmark as outlines of its typeface (Pacifico, 61.5 units, letter-spacing -1.25,
// as the SVG text drew it; no webfont needed, so it never paints in a fallback face) and the original star's
// geometry and gradient, traced from src/assets/rora-logo.png, so the mark stays crisp at any size.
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
      <path fill="#fff" d="M160.83 110.79Q161.63 110.79 162.09 111.52Q162.55 112.26 162.55 113.55L162.55 113.55Q162.55 115.95 161.38 117.37L161.38 117.37Q158.43 120.93 155.42 122.87Q152.41 124.81 148.29 124.81L148.29 124.81Q144.29 124.81 141.49 122.66Q138.69 120.50 136.17 115.28L136.17 115.28Q134.14 111.09 132.97 109.09Q131.80 107.10 130.67 106.23Q129.53 105.37 127.87 105.19L127.87 105.19Q127.62 106.48 126.45 113.31L126.45 113.31Q125.96 116.38 125.84 117.06L125.84 117.06Q125.22 120.81 123.38 122.81Q121.53 124.81 117.78 124.81L117.78 124.81Q113.66 124.81 110.49 122.38Q107.33 119.95 105.60 115.61Q103.88 111.28 103.88 105.74L103.88 105.74Q103.88 95.41 107.48 87.91Q111.08 80.40 117.57 76.44Q124.05 72.47 132.54 72.47L132.54 72.47Q138.45 72.47 142.44 74.25Q146.44 76.04 148.38 79.17Q150.31 82.31 150.31 86.25L150.31 86.25Q150.31 89.69 148.69 92.98Q147.06 96.27 143.80 98.79Q140.54 101.31 135.86 102.54L135.86 102.54Q138.81 103.34 140.41 105.13Q142.01 106.91 143.61 110.36L143.61 110.36Q145.33 114.05 147.02 115.77Q148.72 117.49 150.93 117.49L150.93 117.49Q152.90 117.49 154.68 116.17Q156.47 114.84 159.17 111.65L159.17 111.65Q159.91 110.79 160.83 110.79L160.83 110.79ZM117.72 114.35L119.38 105.13Q117.29 105.13 116.52 104.14Q115.75 103.16 115.75 101.93L115.75 101.93Q115.75 100.45 116.71 99.59Q117.66 98.73 118.89 98.73L118.89 98.73L120.43 98.73Q121.41 92.70 122.27 88.34L122.27 88.34Q123.07 84.34 127.44 84.34L127.44 84.34Q130.94 84.34 130.94 87.48L130.94 87.48Q130.94 88.15 130.88 88.52L130.88 88.52L129.04 98.73Q132.36 98.55 135.09 97.13Q137.83 95.72 139.46 93.20Q141.09 90.67 141.09 87.48L141.09 87.48Q141.09 83.60 138.45 81.39Q135.80 79.17 130.70 79.17L130.70 79.17Q124.67 79.17 120.15 82.16Q115.63 85.14 113.11 91.01Q110.59 96.89 110.59 105.31L110.59 105.31Q110.59 109.25 111.39 112.08Q112.19 114.91 113.35 116.32Q114.52 117.73 115.57 117.73L115.57 117.73Q116.37 117.73 116.89 116.94Q117.41 116.14 117.72 114.35L117.72 114.35Z M186.46 105.62Q187.26 105.62 187.69 106.42Q188.12 107.22 188.12 108.45L188.12 108.45Q188.12 111.40 186.33 111.95L186.33 111.95Q182.64 113.25 178.22 113.43L178.22 113.43Q177.05 118.60 173.60 121.70Q170.16 124.81 165.79 124.81L165.79 124.81Q162.10 124.81 159.49 123.02Q156.88 121.24 155.52 118.29Q154.17 115.34 154.17 111.89L154.17 111.89Q154.17 107.22 155.95 103.56Q157.74 99.90 160.87 97.84Q164.01 95.78 167.82 95.78L167.82 95.78Q172.50 95.78 175.36 99.01Q178.22 102.24 178.71 106.97L178.71 106.97Q181.60 106.79 185.60 105.74L185.60 105.74Q186.09 105.62 186.46 105.62L186.46 105.62ZM166.28 118.29Q168.25 118.29 169.70 116.69Q171.14 115.09 171.64 112.08L171.64 112.08Q169.73 110.79 168.71 108.69Q167.70 106.60 167.70 104.27L167.70 104.27Q167.70 103.28 167.88 102.30L167.88 102.30L167.58 102.30Q165.12 102.30 163.49 104.67Q161.86 107.03 161.86 111.34L161.86 111.34Q161.86 114.72 163.18 116.50Q164.50 118.29 166.28 118.29L166.28 118.29Z M185.94 124.81Q183.61 124.81 182.65 122.35Q181.70 119.89 181.70 114.48L181.70 114.48Q181.70 106.48 183.98 99.28L183.98 99.28Q184.53 97.50 185.79 96.67Q187.05 95.84 189.33 95.84L189.33 95.84Q190.56 95.84 191.05 96.15Q191.54 96.46 191.54 97.32L191.54 97.32Q191.54 98.30 190.62 101.75L190.62 101.75Q190.00 104.20 189.63 106.05Q189.27 107.89 189.02 110.60L189.02 110.60Q191.05 105.31 193.57 101.99Q196.09 98.67 198.52 97.26Q200.95 95.84 202.98 95.84L202.98 95.84Q206.98 95.84 206.98 99.84L206.98 99.84Q206.98 100.64 206.42 103.71L206.42 103.71Q205.93 106.17 205.93 106.79L205.93 106.79Q205.93 108.94 207.47 108.94L207.47 108.94Q209.19 108.94 211.90 106.23L211.90 106.23Q212.70 105.44 213.56 105.44L213.56 105.44Q214.36 105.44 214.82 106.14Q215.28 106.85 215.28 108.02L215.28 108.02Q215.28 110.29 214.05 111.59L214.05 111.59Q212.33 113.37 210.02 114.63Q207.72 115.89 205.13 115.89L205.13 115.89Q201.87 115.89 200.18 114.23Q198.49 112.57 198.49 109.74L198.49 109.74Q198.49 108.82 198.68 107.89L198.68 107.89Q198.80 106.66 198.80 106.23L198.80 106.23Q198.80 105.25 198.12 105.25L198.12 105.25Q197.20 105.25 195.69 107.31Q194.19 109.37 192.71 112.75Q191.23 116.14 190.31 119.89L190.31 119.89Q189.63 122.78 188.74 123.79Q187.85 124.81 185.94 124.81L185.94 124.81Z M215.88 124.81Q212.06 124.81 209.79 122.04Q207.51 119.27 207.51 114.78L207.51 114.78Q207.51 109.86 209.79 105.47Q212.06 101.07 215.84 98.39Q219.63 95.72 223.87 95.72L223.87 95.72Q225.22 95.72 225.68 96.24Q226.15 96.76 226.45 98.12L226.45 98.12Q227.74 97.87 229.16 97.87L229.16 97.87Q232.17 97.87 232.17 100.02L232.17 100.02Q232.17 101.31 231.25 106.17L231.25 106.17Q229.84 113.25 229.84 116.01L229.84 116.01Q229.84 116.94 230.30 117.49Q230.76 118.04 231.50 118.04L231.50 118.04Q232.66 118.04 234.33 116.54Q235.99 115.03 238.81 111.65L238.81 111.65Q239.55 110.79 240.48 110.79L240.48 110.79Q241.27 110.79 241.74 111.52Q242.20 112.26 242.20 113.55L242.20 113.55Q242.20 116.01 241.03 117.37L241.03 117.37Q238.51 120.50 235.68 122.66Q232.85 124.81 230.20 124.81L230.20 124.81Q228.18 124.81 226.48 123.42Q224.79 122.04 223.93 119.64L223.93 119.64Q220.73 124.81 215.88 124.81L215.88 124.81ZM218.09 118.60Q219.44 118.60 220.67 117.00Q221.90 115.40 222.46 112.75L222.46 112.75L224.73 101.44Q222.15 101.50 219.97 103.37Q217.78 105.25 216.49 108.33Q215.20 111.40 215.20 114.84L215.20 114.84Q215.20 116.75 215.97 117.67Q216.74 118.60 218.09 118.60L218.09 118.60Z" />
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
          src={imageUrl(name)}
          width={imageSize(name)?.[0]}
          height={imageSize(name)?.[1]}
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

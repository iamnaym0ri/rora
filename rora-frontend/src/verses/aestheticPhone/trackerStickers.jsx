// Release 2.2.19 (owner item 7): the core aesthetic card's stickers. "if its goth add bats and black animations and
// cartoon stickers ... if its scene make it vibrant with its own icons and stickers but not too much and if its Y2k
// the same thing".
//
// Each sticker is a die-cut cartoon: a filled shape inside a thick white edge (paint-order: stroke), drawn in the
// aesthetic's own colours through CSS variables the card sets:
//   --sk-1, --sk-2, --sk-3  the aesthetic's colours (its gradient stops, or its signature colour and lighter tints)
//   --sk-ink                 dark detail lines (eyes, seams)
// Shapes are 48x48. Nothing here animates; the card animates the wrapper (transform and opacity only).
import { useId } from "react";

const EDGE = { stroke: "#fff", strokeWidth: 3.2, strokeLinejoin: "round", strokeLinecap: "round", paintOrder: "stroke" };
const INK = "var(--sk-ink, #120d14)";
const C1 = "var(--sk-1)";
const C2 = "var(--sk-2, var(--sk-1))";
const C3 = "var(--sk-3, var(--sk-2, var(--sk-1)))";
const NIGHT = "#0d0b12";
const PALE = "#f4ecd8";

function Heart({ fill = C1, ...rest }) {
  return <path d="M24 40 C14 33 7 27 7 18.5 7 13 11 9 16 9c3.4 0 6.2 1.8 8 4.6C25.8 10.8 28.6 9 32 9c5 0 9 4 9 9.5C41 27 34 33 24 40z" fill={fill} {...EDGE} {...rest} />;
}

function Star({ fill = C1, points = 5, cx = 24, cy = 24, outer = 17, inner = 7.6, ...rest }) {
  const d = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI / points) * i - Math.PI / 2;
    d.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return <path d={`M${d.join("L")}Z`} fill={fill} {...EDGE} {...rest} />;
}

const SHAPES = {
  bat: () => (
    <g>
      <path
        d="M24 33c-2.4 0-4.1-1.9-4.6-4.2-1.9 2-5 2.6-7.4 1.3-.2 2.4-2.3 4.3-4.8 4.2 1.2-1.6 1.6-3.7 1-5.6-1.6-.2-3-1.1-3.8-2.5 3.3.4 6.6-.8 8.6-3.4 2-2.5 4.9-3.9 8-3.8l1.6-3.6 1.4 2.6h0.1l1.4-2.6 1.6 3.6c3.1-.1 6 1.3 8 3.8 2 2.6 5.3 3.8 8.6 3.4-.8 1.4-2.2 2.3-3.8 2.5-.6 1.9-.2 4 1 5.6-2.5.1-4.6-1.8-4.8-4.2-2.4 1.3-5.5.7-7.4-1.3-.5 2.3-2.2 4.2-4.6 4.2z"
        fill={NIGHT}
        {...EDGE}
      />
      <circle cx="22.2" cy="25.6" r="1.1" fill="var(--sk-eye, #ff3b5c)" />
      <circle cx="25.8" cy="25.6" r="1.1" fill="var(--sk-eye, #ff3b5c)" />
    </g>
  ),
  moon: () => <path d="M31 7a17 17 0 1 0 10.5 29.5A14 14 0 0 1 31 7z" fill={PALE} {...EDGE} />,
  web: () => (
    <g fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
      <path d="M4 4L44 44M4 4L44 22M4 4L22 44M4 4l40 9M4 4l9 40" />
      <path d="M14 7.5c-.5 2.6-3 5.6-6.5 6.5M24 9.5c-1 5-6.5 13-14.5 14.5M34 12c-1.5 8-10 19.5-22 22" />
    </g>
  ),
  cross: () => <path d="M20.5 5h7v11h11v7h-11v20h-7V23h-11v-7h11z" fill={C1} {...EDGE} />,
  candle: () => (
    <g>
      <path d="M17 22h14v19a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2z" fill={PALE} {...EDGE} />
      <path d="M24 6c3 4.5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5.5 5-10z" fill="#ffb02e" {...EDGE} />
      <path d="M24 12c1.3 2 2 3 2 4.3a2 2 0 0 1-4 0c0-1.3.7-2.3 2-4.3z" fill="#fff4c2" />
    </g>
  ),
  rose: () => (
    <g>
      <path d="M24 40V27" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M24 40V27" stroke="#3f7a46" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 34c3-4 7-4.5 9-3.5-1 3.5-5 5-9 3.5z" fill="#4f8f52" {...EDGE} />
      <path d="M24 29c-7 0-10-5-10-10 0-6 5-10 10-10s10 4 10 10c0 5-3 10-10 10z" fill={C1} {...EDGE} />
      <path d="M19 17c2-3 8-3.5 10 0M20 21c3 2 6 2 8 0M24 13c-2 1.5-2 5 0 6.5" fill="none" stroke={INK} strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  ),
  brokenHeart: () => (
    <g>
      <path d="M23 39.5C13.5 32.6 7 26.8 7 18.5 7 13 11 9 16 9c3.2 0 5.8 1.6 7.6 4.1L21 19l4 4-3 5 2 11.5z" fill={C1} {...EDGE} />
      <path d="M26.5 38.7 25 28l3-5-4-4 3.2-6.2C29 10.4 31.2 9 34 9c4 0 7 4 7 9.5 0 7.7-5.6 13.4-14.5 20.2z" fill={C1} {...EDGE} />
    </g>
  ),
  star: () => <Star fill={C1} />,
  heart: () => <Heart fill={C1} />,
  lightning: () => <path d="M27 4 11 27h11l-4 17 19-25H25.5z" fill={C2} {...EDGE} />,
  kandi: () => (
    <g {...EDGE} strokeWidth="2.4">
      {[["var(--sk-1)", 8, 30], ["var(--sk-2, #9dff00)", 16, 24], ["var(--sk-3, #00b7ff)", 24, 21], ["var(--sk-1)", 32, 24], ["var(--sk-2, #9dff00)", 40, 30]].map(([fill, cx, cy]) => (
        <rect key={cx} x={cx - 4.2} y={cy - 4.2} width="8.4" height="8.4" rx="2.4" fill={fill} />
      ))}
    </g>
  ),
  smiley: () => (
    <g>
      <circle cx="24" cy="24" r="16" fill={C1} {...EDGE} />
      <circle cx="18.5" cy="20.5" r="2.2" fill={INK} />
      <circle cx="29.5" cy="20.5" r="2.2" fill={INK} />
      <path d="M16.5 27c2 4 4.6 6 7.5 6s5.5-2 7.5-6" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    </g>
  ),
  sparkle: () => <path d="M24 4c1.5 9 5 12.5 16 20-11 7.5-14.5 11-16 20-1.5-9-5-12.5-16-20 11-7.5 14.5-11 16-20z" fill={C2} {...EDGE} />,
  butterfly: () => (
    <g>
      <path d="M23 24C18 13 7 9 6 15c-1 5 5 9 14 10-8 2-11 7-8 10 3.5 3.5 9-2 11-9z" fill={C1} {...EDGE} />
      <path d="M25 24c5-11 16-15 17-9 1 5-5 9-14 10 8 2 11 7 8 10-3.5 3.5-9-2-11-9z" fill={C2} {...EDGE} />
      <path d="M24 16v20" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    </g>
  ),
  chromeHeart: (uid) => (
    <g>
      <defs>
        <linearGradient id={`${uid}-chrome`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.35" stopColor="var(--sk-2, #d7dde8)" />
          <stop offset="0.62" stopColor="var(--sk-1)" />
          <stop offset="1" stopColor="var(--sk-3, #8fd3ff)" />
        </linearGradient>
      </defs>
      <Heart fill={`url(#${uid}-chrome)`} />
      <path d="M13.5 16c1-2.6 3.6-3.6 5.6-3" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  ),
  cloud: () => <path d="M14 36a8 8 0 0 1-1-15.9 11 11 0 0 1 21.2-3A8.5 8.5 0 0 1 35 36z" fill={PALE} {...EDGE} />,
  halo: () => (
    <g fill="none">
      <ellipse cx="24" cy="24" rx="17" ry="7" stroke="#fff" strokeWidth="7" />
      <ellipse cx="24" cy="24" rx="17" ry="7" stroke={C1} strokeWidth="3.6" />
    </g>
  ),
  wing: () => (
    <path d="M40 9C29 9 16 14 9 27c4 0 6-1 8-2.5-1 3-3.5 5.5-7 7.5 5 1 9-.5 11.5-3-1 3-3 5.5-6 7.5 9 0 17-6 21-15 2-4.5 3-8.5 3.5-12.5z" fill={PALE} {...EDGE} />
  ),
  eye: () => (
    <g>
      <path d="M4 24c5-8 12-12 20-12s15 4 20 12c-5 8-12 12-20 12S9 32 4 24z" fill="#fff" {...EDGE} />
      <circle cx="24" cy="24" r="8" fill={C1} />
      <circle cx="24" cy="24" r="3.6" fill={INK} />
      <circle cx="21.5" cy="21.5" r="1.6" fill="#fff" />
    </g>
  ),
  bow: () => (
    <g>
      <path d="M23 22C17 13 7 12 6 17c-1 4.5 5 8 13 7-5 4-8 10-6 12 3 2 7-4 10-10z" fill={C1} {...EDGE} />
      <path d="M25 22c6-9 16-10 17-5 1 4.5-5 8-13 7 5 4 8 10 6 12-3 2-7-4-10-10z" fill={C1} {...EDGE} />
      <rect x="20" y="18.5" width="8" height="8.5" rx="3.2" fill={C2} {...EDGE} />
    </g>
  ),
  pearl: () => (
    <g>
      {[[12, 30, 6.5], [24, 24, 7.5], [36, 30, 6.5]].map(([cx, cy, r]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r={r} fill="#f7f1ea" {...EDGE} />
          <circle cx={cx - r / 3} cy={cy - r / 3} r={r / 3.2} fill="#fff" />
        </g>
      ))}
    </g>
  ),
  cherry: () => (
    <g>
      <path d="M17 31c2-10 6-17 15-23M31 31c-1-9-1-16 1-23" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M17 31c2-10 6-17 15-23M31 31c-1-9-1-16 1-23" fill="none" stroke="#3f7a46" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="15.5" cy="34" r="7.5" fill="#e3263f" {...EDGE} />
      <circle cx="32.5" cy="34" r="7.5" fill="#e3263f" {...EDGE} />
      <circle cx="13" cy="31.5" r="1.8" fill="#fff" opacity="0.8" />
      <circle cx="30" cy="31.5" r="1.8" fill="#fff" opacity="0.8" />
    </g>
  ),
  strawberry: () => (
    <g>
      <path d="M24 42c-8-3-14-11-14-18 0-5 4-8 8-8 2.4 0 4.4 1 6 2.4C25.6 17 27.6 16 30 16c4 0 8 3 8 8 0 7-6 15-14 18z" fill="#ff5b7a" {...EDGE} />
      <path d="M16 15l4 3 4-5 4 5 4-3-2 5H18z" fill="#4f9a52" {...EDGE} />
      {[[18, 25], [24, 23], [30, 25], [21, 31], [27, 31], [24, 37]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.1" fill="#fff3c4" />)}
    </g>
  ),
  flower: () => (
    <g>
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse key={deg} cx="24" cy="13.5" rx="6.5" ry="9" fill={C1} transform={`rotate(${deg} 24 24)`} {...EDGE} />
      ))}
      <circle cx="24" cy="24" r="6" fill="#ffd25a" {...EDGE} strokeWidth="2.4" />
    </g>
  ),
  daisy: () => (
    <g>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <ellipse key={deg} cx="24" cy="12" rx="4.2" ry="8" fill="#fffaf0" transform={`rotate(${deg} 24 24)`} {...EDGE} strokeWidth="2.4" />
      ))}
      <circle cx="24" cy="24" r="6.2" fill="#ffc93c" {...EDGE} strokeWidth="2.4" />
    </g>
  ),
  mushroom: () => (
    <g>
      <path d="M19 26h10l1.5 13a2.5 2.5 0 0 1-2.5 2.8h-8a2.5 2.5 0 0 1-2.5-2.8z" fill={PALE} {...EDGE} />
      <path d="M6 27c0-10 8-18 18-18s18 8 18 18z" fill={C1} {...EDGE} />
      <circle cx="16" cy="19" r="2.6" fill="#fff" />
      <circle cx="27" cy="15" r="2.2" fill="#fff" />
      <circle cx="33" cy="22" r="2" fill="#fff" />
    </g>
  ),
  leaf: () => (
    <g>
      <path d="M9 39C9 21 20 9 41 8c0 21-12 32-30 32z" fill={C1} {...EDGE} />
      <path d="M12 36c7-9 14-16 24-23" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ),
  frog: () => (
    <g>
      <path d="M8 30c0-8 7-13 16-13s16 5 16 13-7 11-16 11S8 38 8 30z" fill="#6fbf5a" {...EDGE} />
      <circle cx="16" cy="17" r="6" fill="#6fbf5a" {...EDGE} />
      <circle cx="32" cy="17" r="6" fill="#6fbf5a" {...EDGE} />
      <circle cx="16" cy="17" r="2.6" fill={INK} />
      <circle cx="32" cy="17" r="2.6" fill={INK} />
      <path d="M18 31c3 2.5 9 2.5 12 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  ),
  sun: () => (
    <g>
      <g stroke="#fff" strokeWidth="6.4" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => <line key={deg} x1="24" y1="5" x2="24" y2="10" transform={`rotate(${deg} 24 24)`} />)}
      </g>
      <g stroke="#ffc23a" strokeWidth="3" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => <line key={deg} x1="24" y1="5" x2="24" y2="10" transform={`rotate(${deg} 24 24)`} />)}
      </g>
      <circle cx="24" cy="24" r="10" fill="#ffc23a" {...EDGE} />
    </g>
  ),
  shell: () => (
    <g>
      <path d="M24 40c-9 0-17-6-17-15C7 14 15 8 24 8s17 6 17 17c0 9-8 15-17 15z" fill="#ffd6c2" {...EDGE} />
      <path d="M24 39V10M24 39 13 13M24 39l11-26M24 39 8 21M24 39l16-18" fill="none" stroke="#e08a6a" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
  wave: () => (
    <path d="M5 33c4-12 13-20 24-20 8 0 13 5 13 11 0 5-4 8-8 8-3 0-5-2-5-4.5 0-2 1.5-3.5 3.5-3.5-1-2.5-3.5-3.5-6-3.5-7 0-12 6-14 12.5z" fill={C1} {...EDGE} />
  ),
  book: () => (
    <g>
      <path d="M10 9h22a5 5 0 0 1 5 5v25H15a5 5 0 0 1-5-5z" fill={C1} {...EDGE} />
      <path d="M15 39a5 5 0 0 1 0-10h22v10z" fill={PALE} {...EDGE} strokeWidth="2.4" />
      <path d="M17 15h13M17 20h9" stroke="#fff" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  quill: () => (
    <g>
      <path d="M40 6C26 8 15 18 12 34c6-1 10-3 13-6-1 0-3 0-4-1 5-1 9-4 12-8-1 0-3 0-4-1 6-2 9-6 11-12z" fill={PALE} {...EDGE} />
      <path d="M12 34 7 43" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M12 34 7 43M34 11 15 33" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ),
  key: () => (
    <g>
      <circle cx="15" cy="16" r="8.5" fill="#e3b85a" {...EDGE} />
      <circle cx="15" cy="16" r="3.4" fill={NIGHT} />
      <path d="M21 22 38 39M31 32l4-4M35 36l3-3" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      <path d="M21 22 38 39M31 32l4-4M35 36l3-3" stroke="#e3b85a" strokeWidth="4.2" strokeLinecap="round" />
    </g>
  ),
  camera: () => (
    <g>
      <path d="M8 16a3 3 0 0 1 3-3h5l2.5-4h11L32 13h5a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#2a2a30" {...EDGE} />
      <circle cx="24" cy="25" r="8" fill={C1} {...EDGE} strokeWidth="2.4" />
      <circle cx="24" cy="25" r="3.4" fill={NIGHT} />
      <circle cx="34.5" cy="18" r="1.6" fill="#fff" />
    </g>
  ),
  vinyl: () => (
    <g>
      <circle cx="24" cy="24" r="18" fill={NIGHT} {...EDGE} />
      <circle cx="24" cy="24" r="13" fill="none" stroke="#fff" strokeOpacity="0.18" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="9.5" fill="none" stroke="#fff" strokeOpacity="0.18" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="6" fill={C1} />
      <circle cx="24" cy="24" r="1.6" fill="#fff" />
    </g>
  ),
  palette: () => (
    <g>
      <path d="M24 7C13 7 6 14 6 23c0 9 7 17 16 17 3 0 4-2 3-4.5s0-4.5 3-4.5h4c5 0 9-3.5 9-9C41 13 33 7 24 7z" fill="#f2e2c4" {...EDGE} />
      <circle cx="15" cy="19" r="3" fill="#ff4d5e" />
      <circle cx="22.5" cy="14" r="3" fill="#ffd23a" />
      <circle cx="31" cy="16" r="3" fill="#3f8cff" />
      <circle cx="15.5" cy="28" r="3" fill={C1} />
    </g>
  ),
  gear: () => (
    <g>
      <path
        d="M21 5h6l1 5 4 1.7 4.3-2.8 4.2 4.2-2.8 4.3L39.4 21l5 1v6l-5 1-1.7 4 2.8 4.3-4.2 4.2-4.3-2.8L28 39.4 27 44h-6l-1-4.6-4-1.7-4.3 2.8-4.2-4.2 2.8-4.3L8.6 28 4 27v-6l4.6-1L10.3 16l-2.8-4.3 4.2-4.2 4.3 2.8L20 8.6z"
        fill="#c9a14a"
        {...EDGE}
      />
      <circle cx="24" cy="24" r="6" fill={NIGHT} />
    </g>
  ),
  crown: () => (
    <g>
      <path d="M7 35 5 14l10 9 9-14 9 14 10-9-2 21z" fill="#f2c94c" {...EDGE} />
      <circle cx="24" cy="27" r="3" fill={C1} />
      <circle cx="14" cy="29" r="2.2" fill={C2} />
      <circle cx="34" cy="29" r="2.2" fill={C2} />
    </g>
  ),
  diamond: () => (
    <g>
      <path d="M13 9h22l8 11-19 21L5 20z" fill={C2} {...EDGE} />
      <path d="M5 20h38M13 9l5 11 6 21 6-21 5-11M18 20l6-11 6 11" fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.4" strokeLinejoin="round" />
    </g>
  ),
  glass: () => (
    <g>
      <path d="M10 10h28c0 8-5 14-14 14S10 18 10 10z" fill="#ffe7a8" {...EDGE} />
      <path d="M24 24v13M16 40h16" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M24 24v13M16 40h16" stroke="#e8d6a8" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="18" cy="15" r="1.4" fill="#fff" />
      <circle cx="26" cy="13" r="1.1" fill="#fff" />
    </g>
  ),
  horseshoe: () => (
    <g>
      <path d="M12 8v14a12 12 0 0 0 24 0V8" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
      <path d="M12 8v14a12 12 0 0 0 24 0V8" fill="none" stroke="#c9a14a" strokeWidth="6.4" strokeLinecap="round" />
    </g>
  ),
  anchor: () => (
    <g>
      <path d="M24 13v26M16 19h16M9 29c2 7 8 10 15 10s13-3 15-10" fill="none" stroke="#fff" strokeWidth="7.4" strokeLinecap="round" />
      <path d="M24 13v26M16 19h16M9 29c2 7 8 10 15 10s13-3 15-10" fill="none" stroke={C1} strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="24" cy="10" r="4" fill="none" stroke="#fff" strokeWidth="6" />
      <circle cx="24" cy="10" r="4" fill="none" stroke={C1} strokeWidth="2.6" />
    </g>
  ),
  tennis: () => (
    <g>
      <circle cx="24" cy="24" r="16" fill="#d4f04a" {...EDGE} />
      <path d="M10 15c6 3 9 7 9 9s-3 6-9 9M38 15c-6 3-9 7-9 9s3 6 9 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  ),
  leopard: () => (
    <g>
      <circle cx="24" cy="24" r="17" fill="#e2b46a" {...EDGE} />
      {[[16, 17], [29, 15], [21, 27], [33, 27], [14, 31], [26, 35]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y}c2-3 6-2 6 1 0 2.5-3 3-4 1.6`} fill="none" stroke={NIGHT} strokeWidth="2.4" strokeLinecap="round" />
      ))}
    </g>
  ),
  safetyPin: () => (
    <g transform="rotate(-38 24 24)">
      <g fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round">
        <path d="M10 19.5h26M10 28.5h22" />
        <circle cx="9" cy="24" r="4.6" />
      </g>
      <g fill="none" stroke="#c8ced6" strokeWidth="2.8" strokeLinecap="round">
        <path d="M10 19.5h26M10 28.5h22" />
        <circle cx="9" cy="24" r="4.6" />
      </g>
      <rect x="31" y="15.5" width="11" height="17" rx="3.4" fill={C1} {...EDGE} />
    </g>
  ),
  tapeX: () => (
    <g {...EDGE}>
      <rect x="20" y="3" width="8" height="42" rx="1.2" fill="#f2e6c8" transform="rotate(45 24 24)" />
      <rect x="20" y="3" width="8" height="42" rx="1.2" fill="#f2e6c8" transform="rotate(-45 24 24)" />
    </g>
  ),
  guitar: () => <path d="M24 42C14 33 8 24 8 17 8 11 14 7 24 7s16 4 16 10c0 7-6 16-16 25z" fill={C1} {...EDGE} />,
  flame: () => (
    <g>
      <path d="M24 43c-9 0-15-6-15-14 0-7 5-11 7-17 3 3 3 6 3 8 3-4 4-10 3-16 8 5 14 13 14 24 0 9-5 15-12 15z" fill="#ff6a2b" {...EDGE} />
      <path d="M24 41c-4 0-7-3-7-7 0-3 2-5 4-8 1 3 3 4 4 4 2-2 3-4 3-6 3 3 3 6 3 9 0 5-3 8-7 8z" fill="#ffd24a" />
    </g>
  ),
  horns: () => (
    <g>
      <path d="M8 40C6 26 9 15 17 8c-2 7-1 13 3 17 2 2 3 6 2 10z" fill="#d1202e" {...EDGE} />
      <path d="M40 40c2-14-1-25-9-32 2 7 1 13-3 17-2 2-3 6-2 10z" fill="#d1202e" {...EDGE} />
    </g>
  ),
  crystal: () => (
    <g>
      <path d="M24 4 34 16 30 42H18L14 16z" fill={C1} {...EDGE} />
      <path d="M14 16h20M24 4l-4 12 4 26 4-26z" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.4" strokeLinejoin="round" />
    </g>
  ),
  pixel: () => (
    <g {...EDGE} strokeWidth="2.4">
      {[[12, 12], [32, 12], [8, 18], [16, 18], [28, 18], [36, 18], [8, 24], [16, 24], [24, 24], [32, 24], [12, 30], [20, 30], [28, 30], [16, 36], [24, 36], [20, 42]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="6" height="6" fill={C1} />
      ))}
    </g>
  ),
  cursor: () => <path d="M11 5v33l9-8 6 13 6-3-6-12h12z" fill="#fff" stroke={NIGHT} strokeWidth="2.2" strokeLinejoin="round" />,
  gridSun: (uid) => (
    <g>
      <defs>
        <linearGradient id={`${uid}-sunset`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sk-3, #ffd23a)" />
          <stop offset="1" stopColor="var(--sk-1)" />
        </linearGradient>
      </defs>
      <path d="M7 32a17 17 0 0 1 34 0z" fill={`url(#${uid}-sunset)`} {...EDGE} />
      <path d="M9 26h30M8 30h32" stroke={NIGHT} strokeWidth="2.2" />
      <path d="M4 36h40M6 41h36" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  palm: () => (
    <g>
      <path d="M25 43c0-10 1-18-1-26" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M25 43c0-10 1-18-1-26" stroke="#b07a4a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
      <path d="M24 17C19 9 11 9 6 13c6-1 11 1 14 5-6-1-11 2-13 7 5-4 11-5 17-6 4 5 6 11 5 16 3-5 3-12-1-17 6-1 11 1 15 5-1-6-7-10-14-9 4-4 10-5 15-3-6-5-15-3-20 6z" fill={C2} {...EDGE} />
    </g>
  ),
  planet: () => (
    <g>
      <circle cx="24" cy="24" r="12" fill={C1} {...EDGE} />
      <ellipse cx="24" cy="25" rx="21" ry="6.5" fill="none" stroke="#fff" strokeWidth="5.6" transform="rotate(-18 24 24)" />
      <ellipse cx="24" cy="25" rx="21" ry="6.5" fill="none" stroke={C2} strokeWidth="2.6" transform="rotate(-18 24 24)" />
    </g>
  ),
  disco: () => (
    <g>
      <circle cx="24" cy="24" r="16" fill="#d8dde6" {...EDGE} />
      <path d="M8 24h32M24 8v32M12 14h24M12 34h24M14 9.5c4 9 4 20 0 29M34 9.5c-4 9-4 20 0 29" fill="none" stroke="#8e97a6" strokeWidth="1.3" />
      <path d="M15 15h6v6h-6z" fill="var(--sk-1)" opacity="0.85" />
      <path d="M27 27h6v6h-6z" fill="var(--sk-2, #fff)" opacity="0.9" />
    </g>
  ),
  lollipop: () => (
    <g>
      <path d="M24 30v14" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M24 30v14" stroke="#f4ecd8" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="18" r="13" fill={C1} {...EDGE} />
      <path d="M24 18c0-3 4-3 4 0 0 5-8 5-8 0 0-7 12-7 12 0 0 9-16 9-16 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  ),
  droplet: () => (
    <g>
      <path d="M24 5c7 10 13 17 13 24a13 13 0 0 1-26 0c0-7 6-14 13-24z" fill="#cfe9ff" {...EDGE} />
      <path d="M17 29c0 4 2 6.5 5 7.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  ),
  door: () => (
    <g>
      <path d="M12 42V12c0-4 3-7 7-7h10c4 0 7 3 7 7v30z" fill={C2} {...EDGE} />
      <circle cx="30" cy="27" r="2" fill="#fff" />
    </g>
  ),
  spray: () => (
    <g>
      <rect x="15" y="15" width="16" height="28" rx="4" fill={C1} {...EDGE} />
      <rect x="19" y="8" width="8" height="7" rx="1.6" fill="#e6e6ea" {...EDGE} strokeWidth="2.4" />
      <circle cx="35" cy="9" r="1.6" fill={C2} />
      <circle cx="39" cy="12" r="1.3" fill={C2} />
      <circle cx="37" cy="5" r="1.1" fill={C2} />
    </g>
  ),
  circle: () => <circle cx="24" cy="24" r="15" fill={C1} {...EDGE} />,
  square: () => <rect x="10" y="10" width="28" height="28" rx="3" fill={C2} {...EDGE} transform="rotate(12 24 24)" />,
  triangle: () => <path d="M24 7 42 38H6z" fill={C3} {...EDGE} />,
};

/** Sticker names the research may use that are drawn as a near equivalent here. */
const ALIASES = {
  feather: "wing", bulb: "sparkle", brush: "quill", film: "camera", inkDrop: "droplet", stitch: "tapeX",
  moth: "butterfly", static: "pixel", dial: "vinyl", flash: "camera", sneaker: "lightning", wheat: "leaf",
};

export function hasSticker(name) {
  return Boolean(SHAPES[name] || SHAPES[ALIASES[name]]);
}

export default function TrackerSticker({ name, className = "", style }) {
  // Gradient ids are per sticker: two cards on one screen (the tracker and a DM) each keep their own colours.
  const uid = `sk${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const draw = SHAPES[name] || SHAPES[ALIASES[name]] || SHAPES.sparkle;
  return (
    <svg className={className} style={style} viewBox="0 0 48 48" aria-hidden="true" focusable="false" overflow="visible">
      {draw(uid)}
    </svg>
  );
}

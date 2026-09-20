// Rora's confetti: a short burst of the logo's four-point star, slim ribbons
// and a few sparks, in the logo's own rose-to-violet and white — nothing from
// a party-supplies palette. On a light page the white pieces would vanish, so
// they turn to ink there, as the wordmark does (tutorial.css decides). One
// canvas that never takes a click, torn down when the last piece has faded.
// It is drawn BEHIND the card it celebrates (the celebration hands over its
// own layer), so the words stay readable while the pieces fall.
//
// Dependency-free on purpose (the same call src/utils/verseTaskCelebration.js
// makes for Verse checklists): a celebration is not worth a package, and a
// canvas keeps a hundred pieces smooth where a hundred DOM nodes would not.
//
// Rules it holds itself to:
//   · it never decides anything — it is told to fire;
//   · `prefers-reduced-motion` means no confetti at all (the card that comes
//     with it carries the news);
//   · everything it creates is removed again, also when fired twice quickly.

const BRAND = ["#ff4f73", "#ff7a98", "#e0187c", "#b13cc4", "#8a36b0"];
const PAPER = ["#fff4f8", "#ffffff"];
const GRAVITY = 1500; // px / s²
const DRAG = 1.9; // how quickly a piece loses its launch speed
const LAYER_Z = 2147483400; // on its own: above every sheet, overlay and modal

function prefersReducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function random(min, max) {
  return min + Math.random() * (max - min);
}

// The two "paper" colours come from the celebration's layer, where the theme
// (and the last bow's dark scrim) has already been settled in CSS.
function readPalette(host) {
  if (!host || typeof window.getComputedStyle !== "function") return [...BRAND, ...PAPER];
  const style = window.getComputedStyle(host);
  const paper = ["--tour-confetti-paper-soft", "--tour-confetti-paper"]
    .map((name) => style.getPropertyValue(name).trim());
  return [...BRAND, ...(paper.every(Boolean) ? paper : PAPER)];
}

// The logo's star: four points, waisted between them.
function traceStar(ctx, size) {
  const waist = size * 0.26;
  ctx.beginPath();
  for (let point = 0; point < 4; point += 1) {
    const tip = (Math.PI / 2) * point;
    const dip = tip + Math.PI / 4;
    ctx.lineTo(Math.cos(tip) * size, Math.sin(tip) * size);
    ctx.lineTo(Math.cos(dip) * waist, Math.sin(dip) * waist);
  }
  ctx.closePath();
}

function makePiece(origin, { angle, spread, power }, palette) {
  const direction = angle + random(-spread / 2, spread / 2);
  const speed = power * random(0.45, 1);
  const roll = Math.random();
  return {
    x: origin.x + random(-6, 6),
    y: origin.y + random(-4, 4),
    vx: Math.cos(direction) * speed,
    vy: Math.sin(direction) * speed,
    shape: roll < 0.42 ? "star" : roll < 0.84 ? "ribbon" : "spark",
    size: random(4.5, 9.5),
    color: palette[Math.floor(Math.random() * palette.length)],
    rotation: random(0, Math.PI * 2),
    spin: random(-7, 7),
    // A flat piece turning in the air shows its face, then its edge.
    flip: random(0, Math.PI * 2),
    flipSpeed: random(5, 11),
    sway: random(0, Math.PI * 2),
    life: random(0.78, 1),
  };
}

function drawPiece(ctx, piece, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(piece.x, piece.y);
  ctx.rotate(piece.rotation);
  ctx.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(piece.flip)));
  ctx.fillStyle = piece.color;
  if (piece.shape === "star") {
    traceStar(ctx, piece.size);
    ctx.fill();
  } else if (piece.shape === "ribbon") {
    const width = piece.size * 2.1;
    const height = piece.size * 0.46;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, height / 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, piece.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

let activeLayer = null;

function removeLayer() {
  if (!activeLayer) return;
  window.cancelAnimationFrame(activeLayer.frame);
  activeLayer.canvas.remove();
  activeLayer = null;
}

/**
 * Fire a burst. `cannons` are { x, y, angle, spread, power, count } in layout
 * pixels (angle in radians, -π/2 is straight up). `duration` is how long the
 * slowest piece lives, in ms. `layer` is a full-screen element to draw inside,
 * and `under` the child of it to stay beneath (the card); without them the
 * canvas stands on <body> by itself. Returns a function that stops it early.
 */
export function fireConfetti({ cannons = [], duration = 2600, layer: host = null, under = null } = {}) {
  if (typeof document === "undefined" || prefersReducedMotion() || cannons.length === 0) return () => {};
  // A second celebration takes over from the first rather than piling on it.
  removeLayer();

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-role", "rora-confetti");
  if (host) {
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
    host.insertBefore(canvas, under && under.parentNode === host ? under : null);
  } else {
    canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:${LAYER_Z};`;
    document.body.appendChild(canvas);
  }

  const ctx = canvas.getContext("2d");
  if (!ctx || typeof ctx.roundRect !== "function") {
    canvas.remove();
    return () => {};
  }
  // Drawn in layout pixels (client size is unaffected by root zoom), at the
  // screen's density.
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  ctx.scale(density, density);

  const palette = readPalette(host);
  const pieces = cannons.flatMap((cannon) => (
    Array.from({ length: cannon.count || 40 }, () => makePiece(cannon, cannon, palette))
  ));
  const seconds = duration / 1000;
  const layer = { canvas, frame: 0 };
  activeLayer = layer;
  let startedAt = 0;
  let previous = 0;

  const tick = (now) => {
    if (activeLayer !== layer) return;
    if (!startedAt) {
      startedAt = now;
      previous = now;
    }
    const elapsed = (now - startedAt) / 1000;
    const step = Math.min((now - previous) / 1000, 0.034);
    previous = now;
    ctx.clearRect(0, 0, width, height);

    let alive = 0;
    for (const piece of pieces) {
      const age = elapsed / (seconds * piece.life);
      if (age >= 1 || piece.y > height + 40) continue;
      alive += 1;
      const slowdown = Math.exp(-DRAG * step);
      piece.vx *= slowdown;
      piece.vy = piece.vy * slowdown + GRAVITY * step * 0.42;
      piece.sway += step * 3.2;
      piece.x += (piece.vx + Math.sin(piece.sway) * 26) * step;
      piece.y += piece.vy * step;
      piece.rotation += piece.spin * step;
      piece.flip += piece.flipSpeed * step;
      // Full strength for most of its life, then a soft fade.
      drawPiece(ctx, piece, age < 0.7 ? 1 : Math.max(0, 1 - (age - 0.7) / 0.3));
    }

    if (alive > 0 && elapsed < seconds + 0.2) {
      layer.frame = window.requestAnimationFrame(tick);
    } else if (activeLayer === layer) {
      removeLayer();
    }
  };
  layer.frame = window.requestAnimationFrame(tick);

  return () => {
    if (activeLayer === layer) removeLayer();
  };
}

/** A single fan rising from a point (the card's top edge): one first step done. */
export function burstFrom(point, { count = 72, layer = null, under = null } = {}) {
  return fireConfetti({
    layer,
    under,
    duration: 2500,
    cannons: [{ x: point.x, y: point.y, angle: -Math.PI / 2, spread: Math.PI * 0.9, power: 980, count }],
  });
}

/**
 * All done: two cannons from the lower corners, and a crown rising from the
 * top of the card (`crown`, its top-centre) rather than through its words.
 */
export function grandFinale(viewport, { crown = null, layer = null, under = null } = {}) {
  const { width, height } = viewport;
  const top = crown || { x: width / 2, y: height * 0.3 };
  return fireConfetti({
    layer,
    under,
    duration: 3600,
    cannons: [
      { x: width * 0.08, y: height * 0.96, angle: -Math.PI * 0.32, spread: Math.PI * 0.34, power: 1500, count: 78 },
      { x: width * 0.92, y: height * 0.96, angle: -Math.PI * 0.68, spread: Math.PI * 0.34, power: 1500, count: 78 },
      { x: top.x, y: top.y + 8, angle: -Math.PI / 2, spread: Math.PI * 1.05, power: 1050, count: 64 },
    ],
  });
}

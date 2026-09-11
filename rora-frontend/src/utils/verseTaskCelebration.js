// SHARED — Verse setup-task celebration (toast + confetti).
//
// ONE celebration for every Verse checklist: Channel Hub's owner setup strip,
// Reader's archive setup, Collection Atlas's setup strip and Showcase's
// onboarding rail all call the same thing, so completing a task feels the same
// everywhere and no recipe grows its own copy.
//
// Deliberately dependency-free: the burst is a handful of absolutely positioned
// DOM nodes driven by a Web Animation, torn down when they finish. That keeps it
// out of the bundle-size and supply-chain conversation, and it means the module
// works in any recipe without a provider, a portal or a React context.
//
// Rules it holds itself to:
//   · it NEVER decides that a task is complete — it is told;
//   · `prefers-reduced-motion` suppresses the confetti entirely and keeps the
//     toast, because the toast is the information and the confetti is the
//     flourish;
//   · the toast is polite (`role="status"`), so it is announced without
//     interrupting whatever the user is doing;
//   · everything it creates is removed again, including if it is called twice in
//     quick succession.

import { readLayoutViewport } from "../displayScale/displayScale.js";

const ROOT_ID = "rora-verse-celebration-root";
const CONFETTI_COUNT = 26;
const CONFETTI_MS = 1400;
const TOAST_MS = 3200;

// The gallery/graphite family the Verse surfaces already share. Deliberately not
// recipe-specific: this is the one celebration all of them use.
const COLORS = ["#cf4a3a", "#e3e0d6", "#7bb089", "#caa14e", "#8aa4c8"];

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ensureRoot() {
  if (typeof document === "undefined") return null;
  let root = document.getElementById(ROOT_ID);
  if (root) return root;
  root = document.createElement("div");
  root.id = ROOT_ID;
  // `pointer-events: none` matters: the celebration must never swallow a click
  // meant for the surface underneath it.
  root.setAttribute("style", [
    "position:fixed", "inset:0", "pointer-events:none", "z-index:2147483000",
    "overflow:hidden", "contain:layout style",
  ].join(";"));
  document.body.appendChild(root);
  return root;
}

function burst(root) {
  if (typeof document === "undefined") return;
  const viewport = readLayoutViewport();
  const originX = viewport.width / 2;
  const originY = Math.min(viewport.height * 0.42, 420);
  const pieces = [];

  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    const piece = document.createElement("span");
    // Marked so a test (or a teardown) can tell a confetti piece from the
    // toast's own spans.
    piece.setAttribute("data-role", "verse-confetti");
    const size = 6 + Math.random() * 7;
    const color = COLORS[i % COLORS.length];
    const round = Math.random() > 0.6;
    piece.setAttribute("style", [
      "position:absolute",
      `left:${originX}px`,
      `top:${originY}px`,
      `width:${size}px`,
      `height:${round ? size : size * 0.5}px`,
      `background:${color}`,
      `border-radius:${round ? "50%" : "1px"}`,
      "opacity:0",
      "will-change:transform,opacity",
    ].join(";"));
    root.appendChild(piece);
    pieces.push(piece);

    const angle = (Math.PI * (0.15 + Math.random() * 0.7)) * -1; // upward fan
    const distance = 120 + Math.random() * 220;
    const dx = Math.cos(angle) * distance * (Math.random() > 0.5 ? 1 : -1);
    const dy = Math.sin(angle) * distance;
    const spin = (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 540);

    piece.animate(
      [
        { transform: "translate(-50%,-50%) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 260 + Math.random() * 160}px)) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: CONFETTI_MS + Math.random() * 420, easing: "cubic-bezier(.18,.7,.4,1)", fill: "forwards" },
    );
  }

  window.setTimeout(() => {
    for (const piece of pieces) piece.remove();
  }, CONFETTI_MS + 700);
}

let activeToast = null;

function toast(root, message, detail) {
  if (typeof document === "undefined") return;
  // A second completion replaces the first rather than stacking a pile.
  if (activeToast) {
    activeToast.node.remove();
    window.clearTimeout(activeToast.timer);
    activeToast = null;
  }

  const node = document.createElement("div");
  node.setAttribute("role", "status");
  node.setAttribute("data-role", "verse-task-toast");
  node.setAttribute("style", [
    "position:absolute", "left:50%", "bottom:38px", "transform:translateX(-50%)",
    "display:flex", "align-items:center", "gap:12px",
    "max-width:min(92vw,460px)", "padding:13px 18px",
    "border-radius:14px", "border:1px solid rgba(233,231,226,0.17)",
    "background:#16161c", "box-shadow:0 22px 48px -20px rgba(0,0,0,0.9)",
    "color:#ecebe6", "font-family:'Inter',system-ui,sans-serif", "font-size:14px",
    "line-height:1.4", "pointer-events:none",
  ].join(";"));

  const mark = document.createElement("span");
  mark.setAttribute("aria-hidden", "true");
  mark.setAttribute("style", [
    "flex:none", "width:26px", "height:26px", "border-radius:50%",
    "background:#7bb089", "color:#0a140c", "display:grid", "place-items:center",
    "font-size:15px", "font-weight:700",
  ].join(";"));
  mark.textContent = "✓";

  const text = document.createElement("span");
  const strong = document.createElement("strong");
  strong.style.fontWeight = "600";
  strong.textContent = message;
  text.appendChild(strong);
  if (detail) {
    const small = document.createElement("span");
    small.setAttribute("style", "display:block;color:rgba(236,235,230,0.70);font-size:12.5px;margin-top:2px");
    small.textContent = detail;
    text.appendChild(small);
  }

  node.append(mark, text);
  root.appendChild(node);

  if (!prefersReducedMotion()) {
    node.animate(
      [
        { opacity: 0, transform: "translateX(-50%) translateY(14px)" },
        { opacity: 1, transform: "translateX(-50%) translateY(0)" },
      ],
      { duration: 220, easing: "cubic-bezier(.22,.61,.36,1)", fill: "forwards" },
    );
  }

  const timer = window.setTimeout(() => {
    const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" });
    fade.onfinish = () => node.remove();
    if (activeToast?.node === node) activeToast = null;
  }, TOAST_MS);

  activeToast = { node, timer };
}

/**
 * Celebrate ONE completed Verse setup task.
 *
 * @param {object} options
 * @param {string} options.label     the task the user just finished
 * @param {number} [options.done]    how many steps are complete now
 * @param {number} [options.total]   how many steps there are
 */
export function celebrateVerseTask({ label, done, total } = {}) {
  const root = ensureRoot();
  if (!root) return;

  const finishedAll = Number.isFinite(done) && Number.isFinite(total) && done >= total;
  const heading = finishedAll ? "That’s everything — your space is set up." : (label || "Step complete");
  const detail = Number.isFinite(done) && Number.isFinite(total) && !finishedAll
    ? `${done} of ${total} steps done`
    : "";

  // Reduced motion keeps the message and drops the flourish.
  if (!prefersReducedMotion()) burst(root);
  toast(root, heading, detail);
}

/**
 * Build a watcher over a checklist.
 *
 * Returns a function you call with the CURRENT task list on every render. It
 * celebrates each key that has just flipped to done, and stays silent on the
 * very first list it sees — otherwise every page load would celebrate work the
 * user finished days ago.
 *
 * Framework-free on purpose so a React block, a plain module or a future
 * surface can all use it:
 *
 *   const watch = createVerseTaskWatcher();
 *   useEffect(() => { watch(tasks); }, [tasks]);
 *
 * @param {object} [options]
 * @param {Function} [options.onCelebrate] override the celebration (tests)
 */
export function createVerseTaskWatcher({ onCelebrate = celebrateVerseTask } = {}) {
  let seeded = false;
  let previous = new Map();

  return function watch(tasks) {
    const rows = Array.isArray(tasks) ? tasks : [];
    const next = new Map();
    for (const task of rows) {
      const key = String(task?.key ?? "");
      if (!key) continue;
      next.set(key, task?.done === true);
    }

    if (!seeded) {
      seeded = true;
      previous = next;
      return;
    }

    const total = next.size;
    const done = [...next.values()].filter(Boolean).length;
    for (const [key, isDone] of next) {
      // Only a genuine false → true transition celebrates. A key that appears
      // already-done (a late load, a re-fetch) is not a completion.
      if (isDone && previous.get(key) === false) {
        const task = rows.find((row) => String(row?.key ?? "") === key);
        onCelebrate({ label: task?.label || "Step complete", done, total });
      }
    }
    previous = next;
  };
}

export const VERSE_CELEBRATION_ROOT_ID = ROOT_ID;

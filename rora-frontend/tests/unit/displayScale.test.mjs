import assert from "node:assert/strict";
import test from "node:test";
import {
  computeDisplayScale,
  formatDisplayScale,
  getDisplayScale,
  publishDisplayScale,
  readLayoutViewport,
  toLayoutLength,
  toLayoutRect,
} from "../../src/displayScale/displayScale.js";
import { installDisplayScale, DISPLAY_SCALE_STORAGE_KEY } from "../../src/displayScale/displayScaleController.js";
import {
  isCssLengthLiteral,
  rewriteInlineViewportUnitLiterals,
  rewriteViewportUnits,
  viewportUnitsPostcss,
} from "../../scripts/viewportUnitsPlugin.mjs";

// --- the fit -------------------------------------------------------------

for (const [label, width, height, expected] of [
  ["phone", 390, 844, 1],
  ["tablet", 834, 1112, 1],
  ["1366x768", 1366, 768, 1],
  ["1440x900", 1440, 900, 1],
  ["1536x864", 1536, 864, 1],
  ["1920x1080 (reference)", 1920, 1080, 1],
  ["1920x1200 (16:10 at reference width)", 1920, 1200, 1],
  ["2560x1080 (wide, short)", 2560, 1080, 1],
  ["3840x1080 (32:9)", 3840, 1080, 1],
  ["1921x1081 (just above)", 1921, 1081, 1.0005],
  ["2560x1440", 2560, 1440, 1.3333],
  ["2560x1600", 2560, 1600, 1.3333],
  ["3440x1440 (ultrawide, height-bound)", 3440, 1440, 1.3333],
  ["3840x2160", 3840, 2160, 2],
  ["3840x2030 (4K with browser chrome)", 3840, 2030, 1.8796],
  ["5120x2880", 5120, 2880, 2.6666],
  ["7680x4320", 7680, 4320, 4],
]) {
  test(`fit: ${label} -> ${expected}`, () => {
    assert.equal(computeDisplayScale(width, height), expected);
  });
}

test("fit: invalid or empty measurements are scale 1", () => {
  assert.equal(computeDisplayScale(NaN, 2160), 1);
  assert.equal(computeDisplayScale(0, 0), 1);
  assert.equal(computeDisplayScale(undefined, undefined), 1);
});

test("fit: the layout viewport never falls below the reference (floored)", () => {
  for (const [w, h] of [[2560, 1440], [3440, 1440], [3840, 2030], [2561, 1441], [1999, 1123]]) {
    const s = computeDisplayScale(w, h);
    assert.ok(w / s >= 1920 - 1e-9, `${w}x${h}: ${w / s}`);
    assert.ok(h / s >= 1080 - 1e-9, `${w}x${h}: ${h / s}`);
  }
});

test("format: canonical text without trailing zeros", () => {
  assert.equal(formatDisplayScale(2), "2");
  assert.equal(formatDisplayScale(1.3333), "1.3333");
  assert.equal(formatDisplayScale(1.5), "1.5");
});

// --- the shared helpers --------------------------------------------------

test("helpers are the identity at scale 1 and divide at scale s", () => {
  publishDisplayScale(1);
  const rect = { x: 10, y: 20, left: 10, top: 20, width: 100, height: 50, right: 110, bottom: 70 };
  assert.equal(toLayoutRect(rect), rect);
  assert.equal(toLayoutLength(300), 300);
  assert.deepEqual(readLayoutViewport({ innerWidth: 1920, innerHeight: 1080 }), { width: 1920, height: 1080 });

  publishDisplayScale(2);
  assert.equal(getDisplayScale(), 2);
  assert.deepEqual(toLayoutRect(rect), { x: 5, y: 10, left: 5, top: 10, width: 50, height: 25, right: 55, bottom: 35 });
  assert.equal(toLayoutLength(300), 150);
  assert.deepEqual(readLayoutViewport({ innerWidth: 3840, innerHeight: 2160 }), { width: 1920, height: 1080 });
  publishDisplayScale(1);
});

// --- the controller ------------------------------------------------------

function fakeWindow({ width, height, dpr = 1, supported = true, stored = null } = {}) {
  const attributes = new Map();
  const style = new Map();
  const listeners = new Map();
  const frames = [];
  let geckoLikeHook = () => {};
  const storage = new Map(stored ? [[DISPLAY_SCALE_STORAGE_KEY, stored]] : []);
  const root = {
    currentCSSZoom: 1,
    getAttribute: (k) => (attributes.has(k) ? attributes.get(k) : null),
    setAttribute: (k, v) => { attributes.set(k, String(v)); geckoLikeHook(); },
    removeAttribute: (k) => { attributes.delete(k); geckoLikeHook(); },
    hasAttribute: (k) => attributes.has(k),
    style: {
      setProperty: (k, v) => style.set(k, String(v)),
      removeProperty: (k) => style.delete(k),
      getPropertyValue: (k) => style.get(k) || "",
    },
  };
  if (!supported) delete root.currentCSSZoom;
  // A scroller that behaves like Gecko: a root zoom change keeps the device
  // offset, so the layout offset is divided by the new scale.
  const scroller = { scrollTop: 0, scrollLeft: 0, scrollTo({ top, left }) { this.scrollTop = top; this.scrollLeft = left; } };
  let appliedScale = 1;
  const geckoLike = () => {
    const next = Number(attributes.get("data-rora-display-scale") || 1);
    if (next !== appliedScale) { scroller.scrollTop = scroller.scrollTop * appliedScale / next; appliedScale = next; }
  };
  geckoLikeHook = () => geckoLike();
  const win = {
    scroller,
    scrollX: 0,
    scrollY: 0,
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: dpr,
    CSS: { supports: (prop, value) => supported && prop === "zoom" && value === "2" },
    document: {
      documentElement: root,
      querySelectorAll: () => { geckoLike(); return [scroller]; },
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    cancelAnimationFrame: () => {},
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
    console: { info() {} },
    attributes,
    style,
    fire(type, event) { listeners.get(type)?.(event); },
    flush() { const pending = frames.splice(0); for (const fn of pending) fn(); },
    resize(w, h, nextDpr = win.devicePixelRatio) {
      win.innerWidth = w; win.innerHeight = h; win.devicePixelRatio = nextDpr;
      win.fire("resize"); win.flush();
    },
  };
  return win;
}

const attr = (win) => win.attributes.get("data-rora-display-scale") ?? null;
const prop = (win) => win.style.get("--rora-display-scale") ?? null;

test("controller: a protected desktop viewport leaves the root untouched", () => {
  const win = fakeWindow({ width: 1920, height: 1080 });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), null);
  assert.equal(prop(win), null);
  assert.equal(getDisplayScale(), 1);
  uninstall();
});

test("controller: a 4K viewport is written synchronously at install", () => {
  const win = fakeWindow({ width: 3840, height: 2160 });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), "2");
  assert.equal(prop(win), "2");
  assert.equal(getDisplayScale(), 2);
  uninstall();
  assert.equal(attr(win), null);
  assert.equal(prop(win), null);
  assert.equal(getDisplayScale(), 1);
});

test("controller: resizes are coalesced into one frame and re-fit across activation", () => {
  const win = fakeWindow({ width: 1920, height: 1080 });
  const uninstall = installDisplayScale({ win });
  win.innerWidth = 2560; win.innerHeight = 1440;
  win.fire("resize"); win.fire("resize"); win.fire("resize");
  assert.equal(attr(win), null, "nothing is written before the frame");
  win.flush();
  assert.equal(attr(win), "1.3333");
  win.resize(1920, 1080);
  assert.equal(attr(win), null, "returning to the reference removes every override");
  win.resize(3840, 2160);
  assert.equal(attr(win), "2");
  uninstall();
});

test("controller: browser zoom (resize with a devicePixelRatio change) keeps the last fit", () => {
  const win = fakeWindow({ width: 3840, height: 2160, dpr: 1 });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), "2");
  win.resize(2560, 1440, 1.5); // Ctrl+ to 150%: viewport shrinks, density rises
  assert.equal(attr(win), "2", "the user's magnification lands on top of the fit");
  win.resize(1920, 1080, 2); // 200%
  assert.equal(attr(win), "2");
  win.resize(1920, 1000, 2); // a plain window resize at 200% re-fits from the CSS viewport
  assert.equal(attr(win), null);
  uninstall();
});

test("controller: a scroller keeps its content position across a scale change (Gecko-style offsets)", () => {
  const win = fakeWindow({ width: 1920, height: 1080 });
  const uninstall = installDisplayScale({ win });
  win.scroller.scrollTop = 600;
  win.resize(3840, 2160);
  assert.equal(attr(win), "2");
  assert.equal(win.scroller.scrollTop, 600, "restored after the engine halved it");
  win.resize(1920, 1080);
  assert.equal(attr(win), null);
  assert.equal(win.scroller.scrollTop, 600, "restored after the engine doubled it");
  uninstall();
});

test("controller: density alone never enlarges", () => {
  const win = fakeWindow({ width: 1920, height: 1080, dpr: 2 });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), null);
  win.resize(1920, 1080, 3);
  assert.equal(attr(win), null);
  uninstall();
});

test("controller: the disable path removes overrides without new UI", () => {
  const win = fakeWindow({ width: 3840, height: 2160 });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), "2");
  win.__roraDisplayScale.disable();
  assert.equal(attr(win), null);
  assert.equal(win.localStorage.getItem(DISPLAY_SCALE_STORAGE_KEY), "off");
  win.resize(3840, 2000);
  assert.equal(attr(win), null, "stays off across resizes");
  win.__roraDisplayScale.enable();
  assert.equal(attr(win), "1.8518");
  uninstall();
});

test("controller: a stored 'off' flag is honoured at install", () => {
  const win = fakeWindow({ width: 3840, height: 2160, stored: "off" });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), null);
  assert.equal(win.__roraDisplayScale.state.disabled, true);
  uninstall();
});

test("controller: an unsupported browser stays at scale 1 and reports why", () => {
  const win = fakeWindow({ width: 3840, height: 2160, supported: false });
  const uninstall = installDisplayScale({ win });
  assert.equal(attr(win), null);
  assert.equal(win.__roraDisplayScale.state.supported, false);
  assert.match(win.__roraDisplayScale.state.reason, /scale 1/);
  uninstall();
});

// --- the viewport-unit adapter -----------------------------------------

for (const [input, expected] of [
  ["100vh", "calc(100 * var(--rora-vh, 1vh))"],
  ["92vw", "calc(92 * var(--rora-vw, 1vw))"],
  ["100dvh", "calc(100 * var(--rora-dvh, 1dvh))"],
  ["1.5vmin", "calc(1.5 * var(--rora-vmin, 1vmin))"],
  [".5vw", "calc(.5 * var(--rora-vw, 1vw))"],
  ["-50vh", "calc(-50 * var(--rora-vh, 1vh))"],
  ["calc(100dvh - 48px)", "calc(calc(100 * var(--rora-dvh, 1dvh)) - 48px)"],
  ["min(92vw, 1380px)", "min(calc(92 * var(--rora-vw, 1vw)), 1380px)"],
  ["clamp(1rem, 2vw, 2rem)", "clamp(1rem, calc(2 * var(--rora-vw, 1vw)), 2rem)"],
  ["0 auto 10vh", "0 auto calc(10 * var(--rora-vh, 1vh))"],
  ["translateY(100vh) scale(1)", "translateY(calc(100 * var(--rora-vh, 1vh))) scale(1)"],
  ["url(x.png?h=100vh) 100vh", "url(x.png?h=100vh) calc(100 * var(--rora-vh, 1vh))"],
  ["\"100vh\"", "\"100vh\""],
  ["var(--rora-vh)", "var(--rora-vh)"],
  ["var(--rora-vh, 1vh)", "var(--rora-vh, 1vh)"],
  ["calc(80 * var(--rora-vh, 1vh))", "calc(80 * var(--rora-vh, 1vh))"],
  ["100vhx", "100vhx"],
  ["a100vh", "a100vh"],
  ["--x-100vh", "--x-100vh"],
  ["16px", "16px"],
]) {
  test(`adapter: ${input} -> ${expected}`, () => {
    assert.equal(rewriteViewportUnits(input), expected);
  });
}

test("adapter: the rewrite is idempotent", () => {
  const once = rewriteViewportUnits("min(88vh, calc(100dvh - 16px))");
  assert.equal(rewriteViewportUnits(once), once);
});

test("adapter: the PostCSS plugin rewrites declarations but never its own tokens", () => {
  const plugin = viewportUnitsPostcss();
  const decl = (prop, value) => ({ prop, value });
  const a = decl("height", "100dvh"); plugin.Declaration(a); assert.equal(a.value, "calc(100 * var(--rora-dvh, 1dvh))");
  const b = decl("--rora-vh", "1vh"); plugin.Declaration(b); assert.equal(b.value, "1vh");
  const c = decl("--panel-h", "80vh"); plugin.Declaration(c); assert.equal(c.value, "calc(80 * var(--rora-vh, 1vh))");
  const d = decl("width", "100%"); plugin.Declaration(d); assert.equal(d.value, "100%");
});

for (const [body, expected] of [
  ["88vh", true],
  ["min(88vh, 920px)", true],
  ["calc(100dvh - 48px)", true],
  ["max-width:min(92vw,520px)", true],
  ["min(540px, 92vw)", true],
  ["Room 5vw", false],
  ["a3vh", false],
  ["12vh-thing", false],
  ["Set the panel to 80vh tall", false],
  ["920px", false],
]) {
  test(`inline literal: ${JSON.stringify(body)} -> ${expected}`, () => {
    assert.equal(isCssLengthLiteral(body), expected);
  });
}

test("inline literal transform touches only CSS-length strings", () => {
  const source = [
    'const a = { maxHeight: "88vh", width: "min(92vw, 1380px)", label: "Room 5vw", id: \'a3vh\' };',
    "const t = `${x}vh`; // template literals are never touched",
    'el.setAttribute("style", "max-width:min(92vw,520px)");',
  ].join("\n");
  const out = rewriteInlineViewportUnitLiterals(source);
  assert.match(out, /maxHeight: "calc\(88 \* var\(--rora-vh, 1vh\)\)"/);
  assert.match(out, /width: "min\(calc\(92 \* var\(--rora-vw, 1vw\)\), 1380px\)"/);
  assert.match(out, /label: "Room 5vw"/);
  assert.match(out, /id: 'a3vh'/);
  assert.match(out, /`\$\{x\}vh`/);
  assert.match(out, /"max-width:min\(calc\(92 \* var\(--rora-vw, 1vw\)\),520px\)"/);
});

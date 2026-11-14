import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { animateSwipeBack, useSwipeBack } from "../mobile/swipeGestures.js";

/**
 * A back button and Android's Back go back the way a finished swipe does
 * (release 2.2.18, owner item 13: going back from a chat to the DM list was
 * too rough). `animateSwipeBack` slides the page off to the right while
 * --swipe-back-progress follows where the page is, so what it uncovers (the
 * DM list, the screen before) comes in from the left and brightens as under a
 * finger (main.css, "Swipe back on a phone"); then it goes back as a released
 * swipe does. `useSwipeBack` returns it as `goBack` for the page it registers.
 *
 * The page, the document and the browser's clock below are only what
 * swipeGestures.js touches: frames and timers run when the test says.
 *
 * Run: node --test src/main/contracts/swipeBackButton.test.mjs
 */

const SCREEN = 390;

let clock = 0;
let nextId = 1;
let timers = [];
let frames = [];
let reduced = false;
let observers = [];

const classList = () => {
  const names = new Set();
  return {
    add: (...list) => list.forEach((name) => names.add(name)),
    remove: (...list) => list.forEach((name) => names.delete(name)),
    contains: (name) => names.has(name),
  };
};

const root = { classList: classList(), props: {} };
root.style = {
  setProperty: (name, value) => { root.props[name] = value; },
  removeProperty: (name) => { delete root.props[name]; },
};

globalThis.document = { documentElement: root };
globalThis.window = {
  innerWidth: SCREEN,
  matchMedia: () => ({ matches: reduced }),
  setTimeout(fn, ms = 0) {
    const id = nextId++;
    timers.push({ id, at: clock + ms, fn });
    return id;
  },
  clearTimeout(id) { timers = timers.filter((timer) => timer.id !== id); },
  requestAnimationFrame(fn) {
    const id = nextId++;
    frames.push({ id, fn });
    return id;
  },
  cancelAnimationFrame(id) { frames = frames.filter((frame) => frame.id !== id); },
  // Where the page is drawn this frame: the test moves it as the slide would.
  getComputedStyle: (node) => ({ translate: node.drawnAt }),
};
globalThis.MutationObserver = class {
  constructor(callback) { this.callback = callback; observers.push(this); }
  observe() { this.watching = true; }
  disconnect() { this.watching = false; }
};

// One frame: the clock moves on, timers that are due run, then frame callbacks.
function frame(ms = 16) {
  clock += ms;
  for (const timer of timers.filter((entry) => entry.at <= clock)) {
    timers = timers.filter((entry) => entry !== timer);
    timer.fn();
  }
  const due = frames;
  frames = [];
  due.forEach((entry) => entry.fn(clock));
}

function wait(ms) {
  for (let spent = 0; spent < ms; spent += 16) frame(16);
}

function reset() {
  for (let i = 0; i < 200 && (timers.length || frames.length); i += 1) frame(100);
  timers = [];
  frames = [];
  observers = [];
  reduced = false;
  root.props = {};
  root.classList = classList();
}

// A page: a DM pane inside its section by default, or a whole screen.
function page({ left = 0, width = SCREEN, wholeScreen = false } = {}) {
  const listeners = new Map();
  const node = {
    isConnected: true,
    shown: true,
    drawnAt: "none",
    style: { transition: "", translate: "" },
    classList: classList(),
    returns: [],
    getBoundingClientRect: () => (node.shown ? { left, width, top: 0, height: 800, bottom: 800 } : { left: 0, width: 0, top: 0, height: 0, bottom: 0 }),
    getClientRects: () => (node.shown && node.isConnected ? [{}] : []),
    closest: (selector) => (selector === ".main-section" ? (wholeScreen ? node : { section: true }) : null),
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) || []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) || []).filter((entry) => entry !== fn)),
    transitionEnd: (target = node) => (listeners.get("transitionend") || []).forEach((fn) => fn({ target, propertyName: "translate" })),
    animate: (keyframes, options) => { node.returns.push({ keyframes, options }); return {}; },
  };
  return node;
}

const progress = () => root.props["--swipe-back-progress"];

test("Back slides an open DM off the screen while its list comes in under it, then closes it once", () => {
  reset();
  const chat = page();
  let backs = 0;
  animateSwipeBack({ element: chat, back: () => { backs += 1; } });

  // The whole way off, shadow included, as a released swipe goes.
  assert.equal(chat.style.translate, `${SCREEN + 56}px 0`);
  assert.equal(chat.style.transition, "translate 300ms cubic-bezier(.32, .72, 0, 1)");
  assert.ok(chat.classList.contains("rora-swipe-page"), "the page casts its shadow");
  assert.ok(root.classList.contains("is-swipe-back-active"), "the list underneath shows");
  assert.equal(progress(), "0.000", "from the start, as a swipe starts");
  assert.equal(backs, 0, "it goes back once the page is off");

  // The list follows where the page is drawn, as under a finger.
  for (const [at, expected] of [[0, "0.000"], [97.5, "0.250"], [195, "0.500"], [351, "0.900"], [420, "1.000"]]) {
    chat.drawnAt = at ? `${at}px` : "none";
    frame();
    assert.equal(progress(), expected, `at ${at}px`);
  }

  // A second press while it runs does nothing.
  let secondBacks = 0;
  animateSwipeBack({ element: chat, back: () => { secondBacks += 1; } });
  assert.equal(secondBacks, 0);

  // A transition ending inside the page (its pressed back button) is not its slide.
  chat.transitionEnd({ inside: true });
  assert.equal(backs, 0, "a child's transitionend does not cut the slide short");

  chat.transitionEnd();
  assert.equal(backs, 1);
  assert.equal(secondBacks, 0, "the ignored press never goes back");
  assert.equal(progress(), "1.000");
  assert.ok(root.classList.contains("is-swipe-back-uncovering"), "the list's own entrance does not replay");
  assert.ok(!root.classList.contains("is-swipe-back-returning"), "a pane is no whole screen");
  assert.equal(chat.style.translate, `${SCREEN + 56}px 0`, "the chat stays off until React hides it");

  // Pressed again while the chat waits off the screen for React: still nothing.
  animateSwipeBack({ element: chat, back: () => { secondBacks += 1; } });
  assert.equal(secondBacks, 0);

  // React hides the chat: the page is cleared, and Back works again.
  chat.shown = false;
  frame();
  assert.equal(secondBacks, 0);
  assert.equal(chat.style.translate, "");
  assert.ok(!chat.classList.contains("rora-swipe-page"));
  assert.ok(!root.classList.contains("is-swipe-back-active"));
  assert.equal(progress(), undefined);
  wait(400);
  assert.ok(!root.classList.contains("is-swipe-back-uncovering"), "only for the slide's length");
  assert.equal(frames.length, 0, "nothing follows the page any more");

  const again = page();
  let againBacks = 0;
  animateSwipeBack({ element: again, back: () => { againBacks += 1; } });
  assert.equal(again.style.translate, `${SCREEN + 56}px 0`, "the next press animates");
  wait(400);
  assert.equal(againBacks, 1, "the slide ends on its own when transitionend never comes");
});

test("a whole screen brings the screen before in; a page that stays comes back in from the left", () => {
  reset();
  // Someone else's profile, inset 8px: it moves the rest of the screen and its shadow.
  const profile = page({ left: 8, width: SCREEN - 16, wholeScreen: true });
  let backs = 0;
  animateSwipeBack({ element: () => profile, back: () => { backs += 1; } });
  assert.equal(profile.style.translate, `${SCREEN - 8 + 56}px 0`);
  profile.transitionEnd();
  assert.equal(backs, 1);
  assert.ok(root.classList.contains("is-swipe-back-returning"), "the screen it went back to slides in");
  profile.isConnected = false;
  frame();
  wait(400);
  assert.ok(!root.classList.contains("is-swipe-back-returning"));

  // Settings closing a section onto its list: the same page, with new content.
  reset();
  const settings = page({ wholeScreen: true });
  let asked = 0;
  animateSwipeBack({ element: { current: settings }, back: () => {}, stays: () => { asked += 1; return true; } });
  assert.equal(asked, 0, "stays is asked just before going back");
  settings.transitionEnd();
  assert.equal(asked, 1);
  assert.ok(!root.classList.contains("is-swipe-back-returning"), "no screen-wide return for a page that stays");
  observers.at(-1).callback();
  frame();
  frame();
  frame();
  assert.equal(settings.returns.length, 1, "it comes back in from the left");
  assert.deepEqual(settings.returns[0].keyframes[0], { translate: "-22% 0", opacity: 0.55 });
  assert.equal(settings.style.translate, "");
});

test("reduced motion, no page or a hidden page goes back at once", () => {
  reset();
  let backs = 0;
  const back = () => { backs += 1; };
  reduced = true;
  const chat = page();
  animateSwipeBack({ element: chat, back });
  assert.equal(backs, 1);
  assert.equal(chat.style.translate, "", "nothing slides with motion reduced");
  assert.ok(!root.classList.contains("is-swipe-back-active"));
  reduced = false;

  animateSwipeBack({ element: null, back });
  animateSwipeBack({ element: { current: null }, back });
  animateSwipeBack({ element: () => null, back });
  const hidden = page();
  hidden.shown = false;
  animateSwipeBack({ element: hidden, back });
  const detached = page();
  detached.isConnected = false;
  animateSwipeBack({ element: detached, back });
  assert.equal(backs, 6);
  assert.equal(timers.length + frames.length, 0, "nothing was started");
});

test("a page that leaves on its own during the slide does not go back from elsewhere", () => {
  reset();
  const chat = page();
  let backs = 0;
  animateSwipeBack({ element: chat, back: () => { backs += 1; } });
  chat.isConnected = false;
  chat.transitionEnd();
  assert.equal(backs, 0);
  assert.ok(!root.classList.contains("is-swipe-back-active"), "what the slide showed is undone");
  assert.equal(frames.length, 0);
  let next = 0;
  animateSwipeBack({ element: null, back: () => { next += 1; } });
  assert.equal(next, 1, "Back works again");
});

// The hook's goBack: rendered once to get it (effects do not run on the server,
// so no page is registered); it reads the hook's latest props when pressed.
function goBackFor(props) {
  let goBack = null;
  const Probe = () => {
    goBack = useSwipeBack(props);
    return null;
  };
  renderToString(createElement(Probe));
  return goBack;
}

test("useSwipeBack returns goBack: animated where the swipe is on, the plain close elsewhere", () => {
  reset();
  let closes = 0;
  const desktop = goBackFor({ enabled: false, element: { current: page() }, onBack: () => { closes += 1; } });
  assert.equal(typeof desktop, "function");
  desktop();
  assert.equal(closes, 1, "no phone: the back action at once");
  assert.equal(timers.length + frames.length, 0);

  const chat = page();
  const phone = goBackFor({ element: { current: chat }, onBack: () => { closes += 1; }, stays: () => false });
  phone();
  assert.equal(closes, 1, "on a phone it slides first");
  assert.equal(chat.style.translate, `${SCREEN + 56}px 0`);
  chat.transitionEnd();
  assert.equal(closes, 2);

  // Existing callers pass nothing new, and ignore what it returns.
  assert.doesNotThrow(() => goBackFor({ element: () => null, onBack: () => {} }));
});

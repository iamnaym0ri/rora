#!/usr/bin/env node

// Phase 4A-R6A — pure focus-containment + display-name normalization contract.
//
// Proves the WRAP resolver (the deterministic core of the modal Tab trap) and
// the modality classifier without a DOM, plus the R6A display-name hint
// normalization at the intent-owner boundary. The DOM collector + live trap are
// browser-proven in tests/visual/switchboard-r6a.spec.ts.

import assert from "node:assert/strict";
import {
  collectModalBackgroundElements,
  isolateModalBackground,
  resolveWrapTarget,
  isModalPosition,
} from "../focusContainment.js";
import { mapContextIntentToOwner } from "../../runtime/context/contextControlAdapter.js";

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error.message}`); }
}

// Model focusable elements as opaque tokens; the resolver only uses identity +
// order, exactly as the DOM path does.
const els = ["first", "mid", "last"];

// ── Forward wrap: last -> first ─────────────────────────────────────────────
check("forward Tab on the last focusable wraps to the first", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: "last", shiftKey: false }), "first");
});
check("reverse Shift+Tab on the first focusable wraps to the last", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: "first", shiftKey: true }), "last");
});

// ── Interior moves are NOT trapped (browser default advances) ───────────────
check("forward Tab in the interior returns null (native advance)", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: "first", shiftKey: false }), null);
  assert.equal(resolveWrapTarget({ elements: els, active: "mid", shiftKey: false }), null);
});
check("reverse Tab in the interior returns null (native advance)", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: "last", shiftKey: true }), null);
  assert.equal(resolveWrapTarget({ elements: els, active: "mid", shiftKey: true }), null);
});

// ── Stranded focus (row removed -> body) is pulled back to the boundary ──────
check("stranded forward Tab pulls focus to the first element", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: null, shiftKey: false }), "first");
  assert.equal(resolveWrapTarget({ elements: els, active: "gone", shiftKey: false }), "first");
});
check("stranded reverse Tab pulls focus to the last element", () => {
  assert.equal(resolveWrapTarget({ elements: els, active: null, shiftKey: true }), "last");
});

// ── Single-focusable surface keeps focus on that element both directions ─────
check("single focusable keeps focus on itself in both directions", () => {
  assert.equal(resolveWrapTarget({ elements: ["only"], active: "only", shiftKey: false }), "only");
  assert.equal(resolveWrapTarget({ elements: ["only"], active: "only", shiftKey: true }), "only");
});

// ── Empty surface never throws and never wraps ──────────────────────────────
check("empty focusable list returns null (no trap possible)", () => {
  assert.equal(resolveWrapTarget({ elements: [], active: null, shiftKey: false }), null);
  assert.equal(resolveWrapTarget({ elements: undefined, active: null, shiftKey: true }), null);
});

// ── Modality classifier binds focus modality to visual modality ─────────────
check("absolute/fixed positions are modal; relative/static are not", () => {
  assert.equal(isModalPosition("absolute"), true);
  assert.equal(isModalPosition("fixed"), true);
  assert.equal(isModalPosition("relative"), false);
  assert.equal(isModalPosition("static"), false);
  assert.equal(isModalPosition("sticky"), false);
  assert.equal(isModalPosition(undefined), false);
});

// ── Modal background isolation is bounded and exactly reversible ────────────
function fakeElement(className = "") {
  const attributes = new Map();
  return {
    className,
    children: [],
    parentElement: null,
    hasAttribute(name) { return attributes.has(name); },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    removeAttribute(name) { attributes.delete(name); },
    closest(selector) {
      let current = this;
      while (current) {
        if (selector === ".sbw-shell" && current.className === "sbw-shell") return current;
        current = current.parentElement;
      }
      return null;
    },
  };
}

check("modal isolation targets shell background but never the pane or external owners", () => {
  const shell = fakeElement("sbw-shell");
  const mast = fakeElement("sbw-mast");
  const body = fakeElement("sbw-body");
  const stage = fakeElement("sbw-stagewrap");
  const pane = fakeElement("sbw-context");
  const external = fakeElement("command-portal");
  shell.children = [mast, body];
  mast.parentElement = shell;
  body.parentElement = shell;
  body.children = [stage, pane];
  stage.parentElement = body;
  pane.parentElement = body;
  assert.deepEqual(collectModalBackgroundElements(pane), [mast, stage]);
  assert.ok(!collectModalBackgroundElements(pane).includes(external));
  assert.ok(!collectModalBackgroundElements(pane).includes(pane));
});

check("modal isolation restores exact prior inert and aria-hidden attributes", () => {
  const shell = fakeElement("sbw-shell");
  const mast = fakeElement("sbw-mast");
  const body = fakeElement("sbw-body");
  const stage = fakeElement("sbw-stagewrap");
  const pane = fakeElement("sbw-context");
  shell.children = [mast, body];
  mast.parentElement = shell;
  body.parentElement = shell;
  body.children = [stage, pane];
  stage.parentElement = body;
  pane.parentElement = body;
  mast.setAttribute("inert", "");
  mast.setAttribute("aria-hidden", "false");
  const restore = isolateModalBackground(pane);
  for (const element of [mast, stage]) {
    assert.equal(element.hasAttribute("inert"), true);
    assert.equal(element.getAttribute("aria-hidden"), "true");
  }
  restore();
  assert.equal(mast.hasAttribute("inert"), true);
  assert.equal(mast.getAttribute("aria-hidden"), "false");
  assert.equal(stage.hasAttribute("inert"), false);
  assert.equal(stage.getAttribute("aria-hidden"), null);
});

// ── R6A display-name hint normalization at the intent boundary ──────────────
function routeProfile(displayName) {
  const people = { members: [{ subaccountId: 41002, displayName, role: "moderator" }] };
  return mapContextIntentToOwner({
    intent: { intent: "open_profile", target: { verseId: 41, subaccountId: 41002 } },
    people,
  });
}

check("open_profile emits BOTH displayName and display_name from one source", () => {
  const routed = routeProfile("Ada Owner");
  const member = routed.dispatch.payload.member;
  assert.equal(routed.dispatch.type, "OPEN_CHANNEL_HUB_ACCOUNT");
  assert.equal(member.displayName, "Ada Owner");
  assert.equal(member.display_name, "Ada Owner");
  // The two hint keys always agree — a single authoritative source.
  assert.equal(member.displayName, member.display_name);
});

check("subaccount_id remains the authority identity and role is preserved", () => {
  const member = routeProfile("Ada Owner").dispatch.payload.member;
  assert.equal(member.subaccount_id, 41002);
  assert.equal(member.role, "moderator");
  // No private/authority-inflating fields leak into the hint payload.
  for (const k of Object.keys(member)) {
    assert.ok(["subaccount_id", "displayName", "display_name", "role"].includes(k), `unexpected key ${k}`);
  }
});

check("a blank/absent display name emits neither hint key (no empty label)", () => {
  for (const blank of ["", "   ", null, undefined]) {
    const member = routeProfile(blank).dispatch.payload.member;
    assert.equal("displayName" in member, false);
    assert.equal("display_name" in member, false);
    assert.equal(member.subaccount_id, 41002); // authority identity still present
  }
});

check("normalization cannot promote a label into a capability", () => {
  // A hostile display name is still only a hint; no control/owner is produced
  // beyond the profile-open dispatch, and no capability field appears.
  const member = routeProfile("owner moderator admin").dispatch.payload.member;
  assert.equal(member.role, "moderator"); // role echoed as identity, unchanged
  assert.equal(member.displayName, "owner moderator admin");
  assert.ok(!("capability" in member) && !("access" in member) && !("owner" in member));
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) { process.stderr.write(`${failures.join("\n")}\n`); process.exit(1); }
